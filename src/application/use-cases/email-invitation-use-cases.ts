/**
 * Invitaciones por correo (feature 023, Bloque F, T3627..T3629, T3632; contrato `email-invitations` 0.2.0 APPROVED; REQ-INV23-002, REQ-INV23-003, REQ-INV23-005, REQ-INV23-006, REQ-INV23-007, REQ-INV23-008,
 * REQ-INV23-009, REQ-INV23-010, INV-023-003, INV-023-004, EDGE-023-001, EDGE-023-002, EDGE-023-007, D23-27).
 * - Respuesta neutra `202 { received: true }` exista o no la cuenta: la fila se escribe SIEMPRE; solo el envío (después de la respuesta, sin latencia distinguible) depende de que el correo no tenga cuenta.
 * - Del token solo se guarda el hash; del correo, un HMAC (deduplicar, limitar, comparar) y, SOLO mientras la invitación está PENDING, el correo CIFRADO con AES-256-GCM (D23-27, clave en Secret Manager; nunca en la base).
 *   La ÚNICA respuesta con el correo en claro es `GET /invitations/email`, hacia su titular emisor y solo PENDING y vigente (0.2.0). El token y el correo no aparecen en auditoría ni en logs.
 * - Fallo cerrado (trinity): una fila que no descifra se omite sin hash ni enmascarado y deja un evento sin PII; sin clave global (cifrador ausente) crear falla y listar responde un 5xx genérico; ningún mensaje distingue la causa.
 * - Reenviar rota el token y exige reescribir el correo: se compara con el HMAC (cualquier desajuste es el mismo 404 `ERR-INV23-NOT-FOUND`) y se vuelve a cifrar con nonce nuevo (cura la fila previa a 0.2.0 sin ciphertext).
 *
 * @implements REQ-INV23-002, REQ-INV23-003, REQ-INV23-005, REQ-INV23-006, REQ-INV23-007, REQ-INV23-008, REQ-INV23-009, REQ-INV23-010, INV-023-003, INV-023-004, ERR-INV23-LIMIT-REACHED, REQ-INV23-029
 */
import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { buildInvitationEmail } from '../../domain/invitations/email-invitation-template.ts';
import {
  EMAIL_INVITATION_CONTEXT_KINDS,
  EMAIL_INVITATION_IP_PER_HOUR_DEFAULT,
  EMAIL_INVITATION_MAX_ACTIVE_DEFAULT,
  EMAIL_INVITATION_TTL_DAYS_DEFAULT,
  addDaysIso,
  hashInviteToken,
  isInviteTokenShape,
  normalizeInviteEmail,
  type EmailInvitationContextKind,
} from '../../domain/invitations/email-invitation.ts';
import { hashInviteEmail } from '../../domain/invitations/email-invitation.ts';
import type { EmailInvitationRecord } from '../ports/email-invitation.port.ts';
import type { InviteEmailCipherPort } from '../ports/invite-email-cipher.port.ts';
import { emailHashOf, inviteKeyOf, matchesEmailHash, previousInviteKeyOf } from './invite-key.ts';
import { EmailSendError } from '../ports/email-sender.port.ts';
import { readEmailSendingMode } from './transactional-email.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** T-2 (orden de Neo): enfriamiento entre reenvios de la MISMA invitacion (60 s) y tope de reenvios por invitacion (5). */
export const RESEND_COOLDOWN_SECONDS = 60;
export const RESEND_MAX_PER_INVITATION = 5;

/** 429 `ERR-RATE-LIMITED` del enfriamiento de reenvio; `retryAfterSeconds` viaja en `Retry-After`. */
export class ResendCooldownError extends DomainError {
  constructor(readonly retryAfterSeconds: number) {
    super('ERR-RATE-LIMITED');
    this.name = 'ResendCooldownError';
  }
}

/** Cuerpo del 202 neutro. */
export interface InvitationAccepted {
  readonly received: true;
}
const ACCEPTED: InvitationAccepted = { received: true };

/** Limitador por IP inyectado por la composición (HTTP); el tope por hora sale del parámetro de `/admin`. */
export interface InvitationIpLimiter {
  consume(clientIp: string, maxPerHour: number): void;
}

export interface EmailInvitationParameters {
  readonly ttlDays: number;
  readonly maxActive: number;
  readonly ipPerHour: number;
  /** Modo efectivo PAUSED (`email.sending_paused = true` o `email.sending_mode = PAUSED`): no sale nada. */
  readonly sendingPaused: boolean;
  /** Las invitaciones solo salen en `ALL`: `CRITICAL_ONLY` y `PAUSED` las bloquean (T3772, REQ-INV23-029). */
  readonly invitationsBlocked: boolean;
}

const canonicalInt = (raw: string | undefined, fallback: number, min: number, max: number): number => (raw !== undefined && /^[1-9][0-9]{0,6}$/.test(raw) && Number(raw) >= min && Number(raw) <= max ? Number(raw) : fallback);

/** Parámetros vigentes de las filas EN CADA petición; fila ausente o ilegible = defecto del código (INV-CFG9-003). */
export async function readEmailInvitationParameters(r: RepositorySet): Promise<EmailInvitationParameters> {
  const raw = async (key: string): Promise<string | undefined> => (await r.adminParameters.find(key))?.value;
  const mode = await readEmailSendingMode(r);
  return {
    ttlDays: canonicalInt(await raw('invitations.email.ttl_days'), EMAIL_INVITATION_TTL_DAYS_DEFAULT, 1, 30),
    maxActive: canonicalInt(await raw('invitations.email.max_active_per_user'), EMAIL_INVITATION_MAX_ACTIVE_DEFAULT, 1, 100),
    ipPerHour: canonicalInt(await raw('invitations.email.ip_limit_per_hour'), EMAIL_INVITATION_IP_PER_HOUR_DEFAULT, 1, 1000),
    sendingPaused: mode === 'PAUSED',
    invitationsBlocked: mode !== 'ALL',
  };
}

/**
 * Falla cerrada sin clave de cifrado en el proceso (global): 5xx generico (`ERR-INTERNAL-UNEXPECTED` por el manejador comun), sin correo, sin detalle y sin distinguir la causa hacia el cliente.
 * Solo ocurre sin `ARGOS_INVITE_EMAIL_ENC_KEY` en desarrollo: en produccion y con Resend la app no arranca sin ella.
 */
class InviteEmailKeyUnavailableError extends Error {
  constructor() {
    super('invite email cipher unavailable');
    this.name = 'InviteEmailKeyUnavailableError';
  }
}
const requireCipher = (deps: Pick<ApplicationDeps, 'inviteEmailCipher'>): InviteEmailCipherPort => {
  if (deps.inviteEmailCipher === undefined) throw new InviteEmailKeyUnavailableError();
  return deps.inviteEmailCipher;
};

const notFound = (): DomainErrorV46 => new DomainErrorV46('ERR-INV23-NOT-FOUND');
const sendingPaused = (): DomainErrorV46 => new DomainErrorV46('ERR-INV23-SENDING-PAUSED');
const invalid = (detail: string, field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);

/** Contexto que fijan las integraciones internas (Tipi, cuidador, co-propiedad); el endpoint público no lo acepta (se ignora). */
export interface InvitationContext {
  readonly kind: EmailInvitationContextKind;
  readonly ref: string;
  readonly role: string | null;
}

/** Datos mínimos para entregar el correo tras la respuesta. */
export interface PendingDelivery {
  readonly to: string;
  readonly token: string;
  readonly inviterDisplayName: string;
  readonly inviterUsername: string;
  readonly ttlDays: number;
}

/** Piezas compartidas: emisión de la fila (dentro de la transacción) y entrega (después de la respuesta). */
export class EmailInvitationService {
  constructor(private readonly deps: ApplicationDeps) {}

  emailHash(email: string): string {
    return emailHashOf(this.deps, email);
  }

  /** Busca una invitacion vigente del mismo invitador y correo con `hash IN (h_nueva, h_prev)` (024, T4174): la `_PREV` cubre las filas firmadas antes de derivar la clave por HKDF. */
  async findActiveDuplicate(r: RepositorySet, inviterUserId: string, email: string, now: string): Promise<EmailInvitationRecord | null> {
    const found = await r.emailInvitations.findActiveByInviterAndEmail(inviterUserId, this.emailHash(email), now);
    if (found !== null) return found;
    const previous = previousInviteKeyOf(this.deps);
    return previous === null ? null : r.emailInvitations.findActiveByInviterAndEmail(inviterUserId, hashInviteEmail(email, previous.secret, previous.version), now);
  }

  /** Inserta la fila `PENDING` con un token nuevo. Devuelve lo necesario para entregar, o `null` si el correo ya tiene cuenta (la fila igual se escribió: neutralidad). */
  async issue(r: RepositorySet, input: { readonly inviterUserId: string; readonly email: string; readonly context: InvitationContext | null; readonly params: EmailInvitationParameters; readonly now: string }): Promise<PendingDelivery | null> {
    const cipher = requireCipher(this.deps); // falla cerrado ANTES de escribir nada: nunca una invitacion sin ciphertext
    const token = this.deps.tokens.nextConfirmationToken();
    const inviter = await r.users.findById(input.inviterUserId);
    const inUse = await r.users.isEmailInUse(input.email, null);
    const id = this.deps.ids.nextId();
    await r.emailInvitations.insert({
      id,
      inviterUserId: input.inviterUserId,
      emailHash: this.emailHash(input.email),
      emailHashVersion: inviteKeyOf(this.deps).version,
      tokenHash: hashInviteToken(token),
      expiresAt: addDaysIso(input.now, input.params.ttlDays),
      status: 'PENDING',
      contextKind: input.context?.kind ?? null,
      contextRef: input.context?.ref ?? null,
      contextRole: input.context?.role ?? null,
      createdAt: input.now,
      lastSentAt: input.now,
      resendCount: 0,
      consumedAt: null,
      consumedByUserId: null,
    }, cipher.seal(input.email, { id, inviterUserId: input.inviterUserId }));
    return inUse || inviter === null ? null : { to: input.email, token, inviterDisplayName: inviter.displayName, inviterUsername: inviter.username, ttlDays: input.params.ttlDays };
  }

  /** Entrega después de la respuesta (misma latencia exista o no la cuenta). Un fallo no altera la respuesta y se registra sin correo ni token. */
  deliverAfterResponse(delivery: PendingDelivery | null): void {
    const email = this.deps.email;
    if (delivery === null || email === undefined) return;
    const task = async (): Promise<void> => {
      try {
        // H-07 (/lock): la pausa se reevalua al ENVIAR (el envio es diferido): si /admin la activo despues de aceptar la peticion, el correo no sale.
        if ((await this.deps.uow.runInTransaction((r) => readEmailInvitationParameters(r))).invitationsBlocked) return;
        if (email.suppression !== undefined && (await email.suppression.isSuppressed(delivery.to, 'ALL'))) return; // rebote duro: no se escribe a esa direccion (H-R4-02)
        const content = buildInvitationEmail({ inviterDisplayName: delivery.inviterDisplayName, inviterUsername: delivery.inviterUsername, publicBaseUrl: email.publicBaseUrl, token: delivery.token, ttlDays: delivery.ttlDays });
        await email.sender.send({ to: delivery.to, ...content });
      } catch (error) {
        this.deps.structuredLog?.warn('email_invitation_send_failed', { reason: error instanceof EmailSendError ? error.reason : 'UNKNOWN', providerStatus: error instanceof EmailSendError ? error.providerStatus : null });
      }
    };
    if (this.deps.emitAfterResponse !== undefined) this.deps.emitAfterResponse(task);
    else void Promise.resolve().then(task);
  }
}

/**
 * Integración con invitar a Tipi, co-propiedad y cuidador (T3629): la fila de la invitación por correo se escribe SIEMPRE que haya correo conectado, sin pausa y con cupo (mismas lecturas y escrituras exista o no la cuenta,
 * INV-020-005); no cambia el `202` ni lanza errores propios (tope, duplicado y pausa se omiten en silencio). Devuelve la entrega pendiente si el correo no tiene cuenta.
 */
export async function issueForIntegration(deps: ApplicationDeps, r: RepositorySet, input: { readonly inviterUserId: string; readonly email: string; readonly context: InvitationContext; readonly now: string }): Promise<PendingDelivery | null> {
  const params = await readEmailInvitationParameters(r);
  const service = new EmailInvitationService(deps);
  const active = await r.emailInvitations.countActiveByInviter(input.inviterUserId, input.now);
  const duplicate = await service.findActiveDuplicate(r, input.inviterUserId, input.email, input.now);
  if (deps.email === undefined || params.invitationsBlocked || active >= params.maxActive || duplicate !== null) return null;
  return service.issue(r, { ...input, params });
}

/** Entrega posterior a la respuesta de una integración (misma ruta que el envío directo). */
export const deliverIntegrationInvitation = (deps: ApplicationDeps, delivery: PendingDelivery | null): void => new EmailInvitationService(deps).deliverAfterResponse(delivery);

/** Fuerza el 503 cuando el correo no está conectado o el interruptor `email.sending_paused` está activo (solo lo ve el invitador). */
function assertSendingAllowed(deps: ApplicationDeps, params: EmailInvitationParameters): void {
  if (deps.email === undefined || params.invitationsBlocked) throw sendingPaused();
}

/** Esquema cerrado del cuerpo de envío: `email` obligatorio (≤ 254); `contextKind`/`contextRef` se validan y se ignoran. */
function parseSendBody(input: unknown): string {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw invalid('El cuerpo debe ser un objeto.', 'email');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) if (!['email', 'contextKind', 'contextRef'].includes(key)) throw invalid(`Campo no permitido: ${key}.`, key);
  const email = normalizeInviteEmail(body['email']);
  if (email === null) throw invalid('El correo no es válido.', 'email');
  if (body['contextKind'] !== undefined && !(EMAIL_INVITATION_CONTEXT_KINDS as readonly unknown[]).includes(body['contextKind'])) throw invalid('contextKind no es válido.', 'contextKind');
  if (body['contextRef'] !== undefined && typeof body['contextRef'] !== 'string') throw invalid('contextRef no es válido.', 'contextRef');
  return email;
}

/** @implements REQ-INV23-002, REQ-INV23-003, REQ-INV23-009, REQ-INV23-010, INV-023-004, EDGE-023-001 */
export class SendEmailInvitationUseCase {
  private readonly service: EmailInvitationService;
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {
    this.service = new EmailInvitationService(deps);
  }

  async execute(userId: string, input: unknown, clientIp: string): Promise<InvitationAccepted> {
    const email = parseSendBody(input);
    const delivery = await this.deps.uow.runInTransaction(async (r) => {
      const now = this.deps.clock.nowIsoTimestamp(); // H-08 (/lock): el instante se toma dentro de la transaccion
      const params = await readEmailInvitationParameters(r);
      assertSendingAllowed(this.deps, params);
      this.ipLimiter.consume(clientIp, params.ipPerHour);
      if ((await r.emailInvitations.countActiveByInviter(userId, now)) >= params.maxActive) throw new DomainErrorV46('ERR-INV23-LIMIT-REACHED');
      // Ya hay una vigente del mismo invitador para el mismo correo: respuesta idéntica sin segunda fila ni segundo correo (solo ve lo suyo).
      if ((await this.service.findActiveDuplicate(r, userId, email, now)) !== null) return null;
      return this.service.issue(r, { inviterUserId: userId, email, context: null, params, now });
    });
    this.service.deliverAfterResponse(delivery);
    return ACCEPTED;
  }
}

/** Elemento de la lista (email-invitations 0.2.0): el correo COMPLETO, solo para su titular emisor; sin token, hashes ni codigo. */
export interface EmailInvitationItem {
  readonly id: string;
  readonly email: string;
  readonly status: 'PENDING';
  readonly expiresAt: string;
}

/**
 * `GET /invitations/email` (0.2.0, D23-27): el correo se descifra en el servidor SOLO para el titular de la sesion que envio la invitacion, y solo `PENDING` y vigente (el filtro es SQL en el metodo dedicado del repositorio, M-3).
 * Una fila que no descifra se OMITE (sin hash ni enmascarado) y deja `invitation.email_decrypt_failed` con id y version de clave, sin correo ni blob; cifrador ausente = 5xx generico. Una fila abierta con la version anterior
 * se re-cifra con la vigente en una transaccion aparte (si falla, no afecta la respuesta).
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-004
 */
export class ListEmailInvitationsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string): Promise<{ readonly items: readonly EmailInvitationItem[] }> {
    const cipher = requireCipher(this.deps);
    const now = this.deps.clock.nowIsoTimestamp();
    const rows = await this.deps.uow.runInTransaction((r) => r.emailInvitations.listPendingSealedByInviter(userId, now));
    const items: EmailInvitationItem[] = [];
    for (const row of rows) {
      const context = { id: row.id, inviterUserId: row.inviterUserId };
      const opened = cipher.open(row.sealed, context);
      if (opened === null) {
        this.deps.structuredLog?.warn('invitation.email_decrypt_failed', { invitationId: row.id, keyVersion: row.sealed.keyVersion });
        continue;
      }
      items.push({ id: row.id, email: opened.email, status: 'PENDING', expiresAt: row.expiresAt });
      if (opened.stale) await this.rewrite(cipher, context, opened.email, row.sealed.keyVersion);
    }
    return { items };
  }

  /** Re-cifrado perezoso (rotacion de clave): nonce nuevo y AAD nuevo con la version vigente; un fallo no bloquea la respuesta. */
  private async rewrite(cipher: InviteEmailCipherPort, context: { readonly id: string; readonly inviterUserId: string }, email: string, fromKeyVersion: number): Promise<void> {
    try {
      const sealed = cipher.seal(email, context);
      await this.deps.uow.runInTransaction((r) => r.emailInvitations.rewriteSealed(context.id, fromKeyVersion, sealed));
    } catch {
      this.deps.structuredLog?.warn('invitation.email_rewrap_failed', { invitationId: context.id });
    }
  }
}

/** @implements REQ-INV23-003, REQ-INV23-005, REQ-INV23-009, INV-023-003 */
export class ResendEmailInvitationUseCase {
  private readonly service: EmailInvitationService;
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {
    this.service = new EmailInvitationService(deps);
  }

  async execute(userId: string, id: string, input: unknown, clientIp: string): Promise<InvitationAccepted> {
    const email = parseSendBody(input);
    const delivery = await this.deps.uow.runInTransaction(async (r) => {
      // H-08 (/lock): el instante se toma DENTRO de la transaccion (el candado), no antes: una invitacion que vence mientras se espera el candado ya no se reenvia.
      const now = this.deps.clock.nowIsoTimestamp();
      const params = await readEmailInvitationParameters(r);
      assertSendingAllowed(this.deps, params);
      this.ipLimiter.consume(clientIp, params.ipPerHour);
      const row = await r.emailInvitations.findById(id);
      // Ajena, inexistente, ya no pendiente, VENCIDA (H-01: reenviar no resucita una invitacion vencida) o con otro correo: el mismo 404 (no revela cuál).
      if (row === null || row.inviterUserId !== userId || row.status !== 'PENDING' || row.expiresAt <= now || !matchesEmailHash(this.deps, row, email)) throw notFound();
      // T-2: tope de reenvios por invitacion y enfriamiento de 60 s (frontera: a los 60 s exactos ya se puede; con 5 reenvios hechos, no).
      if (row.resendCount >= RESEND_MAX_PER_INVITATION) throw new DomainErrorV46('ERR-INV23-LIMIT-REACHED');
      const waitMs = Date.parse(row.lastSentAt) + RESEND_COOLDOWN_SECONDS * 1000 - Date.parse(now);
      if (waitMs > 0) throw new ResendCooldownError(Math.ceil(waitMs / 1000));
      // H-01: el tope de activas rige tambien al reenviar. La fila reenviada ya cuenta como activa; si las DEMAS ya llenan el tope (p. ej. /admin lo bajo), no se reenvia.
      if ((await r.emailInvitations.countActiveByInviter(userId, now)) - 1 >= params.maxActive) throw new DomainErrorV46('ERR-INV23-LIMIT-REACHED');
      const token = this.deps.tokens.nextConfirmationToken();
      // Vuelve a cifrar con nonce nuevo y la version vigente (cura la fila previa a 0.2.0). Sin cifrador el reenvio sigue (el HMAC basta): la fila conserva lo que tenia.
      const sealed = this.deps.inviteEmailCipher === undefined ? null : this.deps.inviteEmailCipher.seal(email, { id, inviterUserId: userId });
      if (!(await r.emailInvitations.rotateToken(id, hashInviteToken(token), addDaysIso(now, params.ttlDays), now, sealed))) throw notFound();
      const inviter = await r.users.findById(userId);
      const inUse = await r.users.isEmailInUse(email, null);
      return inUse || inviter === null ? null : { to: email, token, inviterDisplayName: inviter.displayName, inviterUsername: inviter.username, ttlDays: params.ttlDays };
    });
    this.service.deliverAfterResponse(delivery);
    return ACCEPTED;
  }
}

/** @implements REQ-INV23-005 */
export class RevokeEmailInvitationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, id: string): Promise<void> {
    await this.deps.uow.runInTransaction(async (r) => {
      const row = await r.emailInvitations.findById(id);
      if (row === null || row.inviterUserId !== userId || row.status !== 'PENDING') throw notFound();
      if (!(await r.emailInvitations.revoke(id))) throw notFound();
    });
  }
}

/** Resultado de validar un token: quien invita (sin correo: no se guarda) y el vencimiento. */
export interface ValidatedInvitation {
  readonly inviter: { readonly displayName: string; readonly username: string };
  readonly expiresAt: string;
}

/** Busca la invitación vigente de un token o `null` (inválido, vencido, usado o revocado: indistinguibles, EDGE-023-002). */
export async function findLiveInvitation(r: RepositorySet, token: unknown, now: string): Promise<EmailInvitationRecord | null> {
  if (!isInviteTokenShape(token)) return null;
  const row = await r.emailInvitations.findByTokenHash(hashInviteToken(token));
  return row !== null && row.status === 'PENDING' && row.expiresAt > now ? row : null;
}

/** @implements REQ-INV23-006, EDGE-023-002 */
export class ValidateInvitationTokenUseCase {
  constructor(private readonly deps: ApplicationDeps, private readonly ipLimiter: InvitationIpLimiter) {}

  async execute(input: unknown, clientIp: string): Promise<ValidatedInvitation> {
    this.ipLimiter.consume(clientIp, 60);
    const token = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>)['token'] : undefined;
    if (typeof token !== 'string') throw invalid('Falta el token.', 'token');
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const row = await findLiveInvitation(r, token, now);
      const inviter = row === null ? null : await r.users.findById(row.inviterUserId);
      if (row === null || inviter === null) throw notFound();
      return { inviter: { displayName: inviter.displayName, username: inviter.username }, expiresAt: row.expiresAt };
    });
  }
}
