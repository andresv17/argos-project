/**
 * Despachador del canal de correo de notificaciones (feature 023, Bloque F, R3, T3753; contratos `notification-email-preferences` 0.1.0 y `email-transactional` 0.1.1; D23-26, REQ-INV23-019, REQ-INV23-020, INV-023-011, INV-023-013, EDGE-023-026).
 * - SE SUSCRIBE al emisor de 016 sin cambiar su firma: `emitNotifications` anota un candidato por destinatario cuyo tipo tiene tema de correo (`collectEmailCandidate`, sin E/S) y `withNotificationEmail` (decorador de la
 *   unidad de trabajo) lo entrega DESPUES del commit, fuera de la ruta critica (`emitAfterResponse`, sin cola ni reintento). Si la UoW revierte, no sale nada.
 * - Por candidato, en este orden: tema encendido (defecto del dominio si no hay fila, recargado al entregar), cuenta ACTIVE, correo principal VERIFICADO, modo `ALL` (en `CRITICAL_ONLY` y `PAUSED` no sale una `NOTIFICATION`),
 *   direccion no suprimida (puerto; rebote duro o queja), plantilla del catalogo cerrado, reserva `INSERT ... ON CONFLICT DO NOTHING` en `notification_email_dispatch` y SOLO si reservo, envio unico. Un fallo del envio
 *   se registra (tipo y motivo, sin correo) y se descarta: la notificacion in-app es el respaldo.
 * - R5 (T3767; contrato `email-transactional` 0.1.3): 11 tipos de 016 -> 8 plantillas NOTIFICATION (`templateOfNotificationType`); los de ACTION_REQUIRED llevan texto generico con enlace a Solicitudes (sin mascota
 *   del hogar, invitador, contraparte ni microchip) y los recordatorios solo `petName`, fecha y enlace a la ficha. Un tipo sin plantilla no se envia ni reserva.
 * - Deduplicacion (EDGE-023-029): la clave de 016 (usuario + tipo + objeto + ventana) y, en los cuatro recordatorios, ademas (usuario, tipo, mascota, DIA CIVIL de vencimiento en Bogota; M-02): dos objetos del mismo dia no duplican el correo.
 *   `CARE_LINK_EXPIRING` de un enlace ya revocado, vencido o inexistente al entregar NO sale.
 *
 * @implements REQ-INV23-019, REQ-INV23-020, REQ-INV23-025, REQ-INV23-026, REQ-INV23-027, INV-023-011, INV-023-013, EDGE-023-026, EDGE-023-029, SC-023-014
 */
import { bogotaCivilDate } from '../../domain/care/care-time.ts';
import { listUnsubscribeHeaders } from '../../domain/email/list-email-footer.ts';
import { buildNotificationEmail, petLinkOf, REMINDER_TEMPLATES, requestsLinkOf, templateOfNotificationType, NOTIFICATION_TEMPLATE_CATALOG, type NotificationFields } from '../../domain/email/notification-templates.ts';
import { effectiveEmailTopics, emailTopicOfType } from '../../domain/notifications/email-topics.ts';
import { EmailSendError } from '../ports/email-sender.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port.ts';
import { primaryEmailTarget } from './notification-email-preferences.ts';
import { readEmailSendingMode } from './transactional-email.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Candidato a correo: solo lo que la plantilla necesita; nunca el correo (se resuelve al entregar) ni datos del lector. */
export interface EmailCandidate {
  readonly userId: string;
  readonly type: string;
  readonly dedupeKey: string;
  readonly petId: string | null;
  readonly petName: string | null;
  readonly occurredAt: string | null;
  /** Solo `CARE_LINK_EXPIRING`: id del enlace, para no avisar de uno revocado entre la emision y la entrega (EDGE-023-029). Nunca viaja en el correo. */
  readonly careLinkId?: string | null;
}

const pending = new WeakMap<RepositorySet, EmailCandidate[]>();

/** Anota un candidato en la UoW en curso (sin E/S). Lo llama `emitNotifications`; sin el decorador de la UoW no se entrega nada. */
export function collectEmailCandidate(repositories: RepositorySet, candidate: EmailCandidate): void {
  if (emailTopicOfType(candidate.type) === null) return;
  const list = pending.get(repositories);
  if (list === undefined) pending.set(repositories, [candidate]);
  else list.push(candidate);
}

async function deliverOne(deps: ApplicationDeps, candidate: EmailCandidate): Promise<void> {
  const email = deps.email;
  const topic = emailTopicOfType(candidate.type);
  const mapped = templateOfNotificationType(candidate.type);
  if (email === undefined || topic === null || mapped === null) return;
  const type = mapped.template;
  const plan = await deps.uow.runInTransaction(async (r) => {
    if (!effectiveEmailTopics(await r.notificationEmail.listStored(candidate.userId))[topic]) return null; // tema apagado (recargado al entregar, EDGE-023-026)
    const account = await r.users.findById(candidate.userId);
    if (account === null || (account.accountStatus ?? 'ACTIVE') !== 'ACTIVE') return null;
    const target = primaryEmailTarget(account, await r.authIdentities.listByUser(candidate.userId));
    if (target.address === null || target.status !== 'VERIFIED') return null; // solo correo verificado o de Google (H-R3-02)
    if ((await readEmailSendingMode(r)) !== 'ALL') return null; // CRITICAL_ONLY y PAUSED no dejan salir una NOTIFICATION
    if (type === 'CARE_LINK_EXPIRING') {
      // Enlace ya revocado, vencido o purgado al entregar: no se avisa (EDGE-023-029).
      if (candidate.careLinkId === undefined || candidate.careLinkId === null || candidate.petId === null) return null;
      const link = await r.careLinks.findById(candidate.petId, candidate.careLinkId);
      if (link === null || link.revokedAt !== null || link.expiresAt <= deps.clock.nowIsoTimestamp()) return null;
    }
    return { to: target.address, username: account.username };
  });
  if (plan === null) return;
  if (email.suppression !== undefined && (await email.suppression.isSuppressed(plan.to, 'MARKETING'))) return; // rebote duro o queja
  const fields: Record<string, string> = { username: plan.username };
  for (const key of NOTIFICATION_TEMPLATE_CATALOG[type].fields as readonly string[]) {
    if (key === 'petName' && candidate.petName !== null) fields[key] = candidate.petName;
    else if (key === 'petLink' && candidate.petId !== null) fields[key] = petLinkOf(email.publicBaseUrl, candidate.petId);
    else if (key === 'occurredAt' && candidate.occurredAt !== null) fields[key] = candidate.occurredAt;
    else if (key === 'appLink') fields[key] = requestsLinkOf(email.publicBaseUrl);
    else if (key === 'inviteKind' && mapped.inviteKind !== undefined) fields[key] = mapped.inviteKind;
  }
  const links = email.unsubscribe?.linkFor(candidate.userId, topic) ?? null;
  const headers = listUnsubscribeHeaders(links?.oneClickUrl ?? null); // solo URL https (D-R4-04)
  if (email.requireUnsubscribe === true && (links === null || headers === null)) return; // R4: sin enlace de baja valido el correo NO sale (falla cerrado, antes de reservar)
  const content = buildNotificationEmail(type, email.publicBaseUrl, fields as NotificationFields, { unsubscribeUrl: links?.pageUrl ?? null }); // falla cerrado antes de reservar
  const now = deps.clock.nowIsoTimestamp();
  const windowKey = REMINDER_TEMPLATES.includes(type) && candidate.petId !== null && candidate.occurredAt !== null ? `W:${type}:${candidate.petId}:${bogotaCivilDate(candidate.occurredAt)}` : null;
  const reserved = await deps.uow.runInTransaction(async (r) => {
    if (!(await r.notificationEmail.reserveDispatch(candidate.userId, candidate.dedupeKey, now))) return false; // ya se envio (o se intento) una vez
    return windowKey === null || (await r.notificationEmail.reserveDispatch(candidate.userId, windowKey, now)); // otro objeto del mismo tipo, mascota y vencimiento ya avisó
  });
  if (!reserved) return;
  await email.sender.send({ to: plan.to, ...content, category: 'NOTIFICATION', ...(headers === null ? {} : { headers }) });
}

/** Entrega posterior a la respuesta, cada candidato por separado (el fallo de uno no frena a los demas); nunca lanza. */
export function deliverNotificationEmails(deps: ApplicationDeps, candidates: readonly EmailCandidate[]): void {
  if (deps.email === undefined || candidates.length === 0) return;
  const task = async (): Promise<void> => {
    for (const candidate of candidates) {
      try {
        await deliverOne(deps, candidate);
      } catch (error) {
        deps.structuredLog?.warn('notification_email_failed', { type: candidate.type, reason: error instanceof EmailSendError ? error.reason : 'UNKNOWN' });
      }
    }
  };
  if (deps.emitAfterResponse !== undefined) deps.emitAfterResponse(task);
  else void Promise.resolve().then(task);
}

/**
 * Decorador de la unidad de trabajo: tras un `runInTransaction` CONFIRMADO entrega los candidatos anotados en ese conjunto de repositorios. Una transaccion que lanza (o revierte) no entrega nada.
 * `getDeps` es perezoso: la composicion lo conecta al objeto de dependencias final.
 */
export function withNotificationEmail(inner: UnitOfWorkPort, getDeps: () => ApplicationDeps): UnitOfWorkPort {
  return {
    async runInTransaction(work, options) {
      let used: RepositorySet | undefined;
      const result = await inner.runInTransaction((r) => {
        pending.delete(r); // un reintento de la UoW parte sin candidatos del intento fallido
        used = r;
        return work(r);
      }, options);
      const candidates = used === undefined ? undefined : pending.get(used);
      if (used !== undefined) pending.delete(used);
      if (candidates !== undefined && candidates.length > 0) deliverNotificationEmails(getDeps(), candidates);
      return result;
    },
    ...(inner.runReadOnly === undefined ? {} : { runReadOnly: inner.runReadOnly.bind(inner) }),
    ...(inner.checkpointAfterCommit === undefined ? {} : { checkpointAfterCommit: inner.checkpointAfterCommit.bind(inner) }),
    ...(inner.purgeExpired === undefined ? {} : { purgeExpired: inner.purgeExpired.bind(inner) }),
  };
}
