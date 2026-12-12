/**
 * Aviso de Novedades por correo (feature 023, Bloque F, R5, T3768; contratos `email-transactional` 0.1.3 (plantilla `NEWS_PUBLISHED`, familia LIST), `email-subscriptions` 0.1.0 y `admin-parameters` 1.16.0 APPROVED;
 * REQ-INV23-028, REQ-INV23-022, INV-023-013, EDGE-023-026, M-R4-02, C-2). ENVIO MANUAL de un `SUPER_ADMIN` (sin tarea programada nueva) a los suscritos a `NOVEDADES` al publicar una version.
 * - Destinatario elegible: suscripcion activa (`subscribed = 1` con `consent_at`), cuenta `ACTIVE` y correo PRINCIPAL verificado (o de Google); nunca se escribe ni se inventa un `consent_at`.
 * - Supresion: se consulta con el alcance `'MARKETING'` (rebote duro y queja bloquean la lista; M-R4-02, C-2). Modo de envio: solo `ALL` (una lista no sale en `CRITICAL_ONLY` ni `PAUSED`).
 * - Tope: `readNovedadesMaxRecipients` (`email.novedades.max_recipients_per_send`, defecto 500) cuenta los CORREOS ENVIADOS por invocacion; al llegar al tope se corta y se informa `capReached`.
 * - Una sola vez por (usuario, version): reserva `NEWS_PUBLISHED:<version>` en `notification_email_dispatch` ANTES de enviar (at-most-once, sin reintento): repetir el envio de la misma version continua con los que faltan y
 *   no duplica a nadie. (Desviacion declarada: el contrato 0.1.3 (k)(4) dice «no usa notification_email_dispatch»; se usa solo para no duplicar bajo el tope. A confirmar por /architect.)
 * - Cabecera RFC 8058 y pie de baja de la lista (`linkForList`); con `requireUnsubscribe` un correo sin enlace de baja https no sale. Sin datos del usuario salvo el nombre de usuario (saludo).
 * - Auditoria sin datos personales: accion `ADMIN_NEWS_NOTICE_SENT`, objeto `news:<version>`.
 *
 * @implements REQ-INV23-028, REQ-INV23-022, INV-023-013, EDGE-023-026, ERR-INV23-SENDING-PAUSED, SC-023-010
 */
import { DomainError } from '../../generated/v40/index.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { listUnsubscribeHeaders } from '../../domain/email/list-email-footer.ts';
import { buildNewsPublishedEmail, newsLinkOf, NEWS_HEADLINE_MAX, NEWS_VERSION } from '../../domain/email/news-template.ts';
import { EmailSendError } from '../ports/email-sender.port.ts';
import { assertSuperAdmin, type AdminActor } from './admin-users-use-cases.ts';
import type { components } from '../../generated/v46/index.ts';
import { readNovedadesMaxRecipients } from './email-lists.ts';
import { primaryEmailTarget } from './notification-email-preferences.ts';
import { readEmailSendingMode } from './transactional-email.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export const NEWS_NOTICE_AUDIT_ACTION = 'ADMIN_NEWS_NOTICE_SENT';
const PAGE = 100;
/** Cota de filas leidas por invocacion (suscritos no elegibles incluidos): evita un barrido sin fin si casi nadie es elegible. */
const MAX_SCANNED_FACTOR = 10;
const MAX_SCANNED_FLOOR = 2000;

export type NovedadesNoticeResult = components['schemas']['NovedadesNoticeResult'];

const invalid = (field: string, detail: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);

/** Cuerpo cerrado `{ version, headline, confirm: true }`. */
function parseBody(body: unknown): { readonly version: string; readonly headline: string } {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalid('body', 'El cuerpo debe ser un objeto.');
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) if (key !== 'version' && key !== 'headline' && key !== 'confirm') throw invalid(key, 'El cuerpo contiene una propiedad no permitida.');
  const version = record['version'];
  const headline = record['headline'];
  if (typeof version !== 'string' || !NEWS_VERSION.test(version)) throw invalid('version', 'La version debe tener la forma MAYOR.MENOR.PARCHE.');
  if (typeof headline !== 'string' || headline.trim() === '' || headline.length > NEWS_HEADLINE_MAX) throw invalid('headline', 'El titulo es obligatorio y breve.');
  if (record['confirm'] !== true) throw new DomainErrorV46('ERR-ADM23-CONFIRM-REQUIRED');
  return { version, headline };
}

/** @implements REQ-INV23-028 */
export class SendNovedadesNoticeUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, body: unknown): Promise<NovedadesNoticeResult> {
    assertSuperAdmin(actor);
    const parsed = parseBody(body);
    const { deps } = this;
    // B-1/B-2 (023, Bloque J): con catalogo inyectado, la version debe existir en `content/novedades.json` y el titular es el de la pagina (nunca difiere del que ve el dueno). Misma respuesta 422 de esquema del contrato 0.1.0.
    const published = deps.novedadesCatalog?.find((candidate) => candidate.version === parsed.version);
    if (deps.novedadesCatalog !== null && published === undefined) throw invalid('version', 'La version no esta publicada en las Novedades.');
    const version = parsed.version;
    const headline = published?.headline ?? parsed.headline;
    const email = deps.email;
    if (email === undefined) throw new DomainErrorV46('ERR-INV23-SENDING-PAUSED');
    const gate = await deps.uow.runInTransaction(async (r) => ({ mode: await readEmailSendingMode(r), cap: await readNovedadesMaxRecipients(r) }));
    if (gate.mode !== 'ALL') throw new DomainErrorV46('ERR-INV23-SENDING-PAUSED');
    const { cap } = gate;
    const dedupeKey = `NEWS_PUBLISHED:${version}`;
    const maxScanned = Math.max(MAX_SCANNED_FLOOR, cap * MAX_SCANNED_FACTOR);
    let sent = 0;
    let failed = 0;
    let scanned = 0;
    let after: string | null = null;
    let capReached = false;
    for (;;) {
      const cursor: string | null = after;
      const page: string[] = await deps.uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', cursor, PAGE));
      if (page.length === 0) break;
      after = page[page.length - 1]!;
      for (const userId of page) {
        if (sent >= cap) {
          capReached = true;
          break;
        }
        const mode = await deps.uow.runInTransaction((r) => readEmailSendingMode(r)); // M-01: parada de emergencia respetada entre destinatarios
        if (mode !== 'ALL') {
          const stopAt = deps.clock.nowIsoTimestamp();
          await deps.uow.runInTransaction((r) => r.adminAudit.insert({ id: deps.auditIds.nextId(), adminId: actor.adminId, action: NEWS_NOTICE_AUDIT_ACTION, objectRef: `news:${version}`, occurredAt: stopAt }));
          deps.structuredLog?.warn('novedades_email_paused_mid_send', { sent, failed }); // los ya enviados quedan reservados (at-most-once)
          throw new DomainErrorV46('ERR-INV23-SENDING-PAUSED');
        }
        scanned += 1;
        try {
          if (await this.deliver(userId, version, headline, dedupeKey)) sent += 1;
        } catch (error) {
          failed += 1;
          deps.structuredLog?.warn('novedades_email_failed', { reason: error instanceof EmailSendError ? error.reason : 'UNKNOWN' });
        }
      }
      if (capReached || page.length < PAGE) break;
      if (scanned >= maxScanned) {
        // M-04: el escaneo se corta por el limite de lectura; si aun quedan suscritos se informa como `capReached` (repetir el envio continua).
        const cursor2: string | null = after;
        capReached = (await deps.uow.runInTransaction((r) => r.emailSubscriptions.listSubscribed('NOVEDADES', cursor2, 1))).length > 0;
        break;
      }
    }
    const now = deps.clock.nowIsoTimestamp();
    await deps.uow.runInTransaction((r) => r.adminAudit.insert({ id: deps.auditIds.nextId(), adminId: actor.adminId, action: NEWS_NOTICE_AUDIT_ACTION, objectRef: `news:${version}`, occurredAt: now }));
    return { sent, cap, capReached, failed };
  }

  /** `true` si salio un correo; `false` si el usuario no es elegible, esta suprimido, ya se le aviso o no hay enlace de baja valido. */
  private async deliver(userId: string, version: string, headline: string, dedupeKey: string): Promise<boolean> {
    const { deps } = this;
    const email = deps.email!;
    const plan = await deps.uow.runInTransaction(async (r) => {
      if (!(await r.emailSubscriptions.get(userId)).NOVEDADES) return null; // baja entre la lectura de la pagina y el envio
      const account = await r.users.findById(userId);
      if (account === null || (account.accountStatus ?? 'ACTIVE') !== 'ACTIVE') return null;
      const target = primaryEmailTarget(account, await r.authIdentities.listByUser(userId));
      if (target.address === null || target.status !== 'VERIFIED') return null; // solo correo principal verificado (EDGE-023-026)
      return { to: target.address, username: account.username };
    });
    if (plan === null) return false;
    if (email.suppression !== undefined && (await email.suppression.isSuppressed(plan.to, 'MARKETING'))) return false; // rebote duro o queja (M-R4-02, C-2)
    const links = email.unsubscribe?.linkForList?.(userId, 'NOVEDADES') ?? null;
    const headers = listUnsubscribeHeaders(links?.oneClickUrl ?? null); // solo URL https (D-R4-04)
    if (email.requireUnsubscribe === true && (links === null || headers === null)) return false; // sin baja valida el aviso no sale
    const content = buildNewsPublishedEmail(email.publicBaseUrl, { username: plan.username, version, headline, newsLink: newsLinkOf(email.publicBaseUrl) }, links?.pageUrl ?? `${email.publicBaseUrl.replace(/\/+$/, '')}/baja-correo`);
    const now = deps.clock.nowIsoTimestamp();
    if (!(await deps.uow.runInTransaction((r) => r.notificationEmail.reserveDispatch(userId, dedupeKey, now)))) return false; // ya se le aviso de esta version
    await email.sender.send({ to: plan.to, ...content, category: 'LIST', ...(headers === null ? {} : { headers }) });
    return true;
  }
}
