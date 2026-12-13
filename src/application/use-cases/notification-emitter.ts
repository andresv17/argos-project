/**
 * Emisor ÚNICO de notificaciones (feature 016, Bloque C, T2232; `ADR-016-02`): `emitNotifications(deps, repositories, evento)` se invoca DENTRO de la misma unidad de trabajo que la mutación de origen
 * (si la mutación revierte, no queda aviso) con los destinatarios ya calculados con el acceso vigente leído en esa misma UoW. Aplica, por destinatario: exclusión del autor (`INV-NOT16-004`), exclusión de
 * cuentas no `ACTIVE` (`EDGE-016-038`), validación cerrada de `params` (`INV-NOT16-001`: un borrador inválido OMITE la fila sin abortar la mutación y solo cuenta el rechazo, sin identificadores), la
 * `dedupe_key` única por destinatario (idempotencia) y el tope por destinatario (`REQ-EMI16-010`, lo aplica el repositorio). Sin bus de eventos, sin reloj propio (`now` llega por argumento).
 *
 * Las tres excepciones best-effort de `REQ-EMI16-009` usan `emitAfterResponse`: la emisión corre DESPUÉS de la respuesta, en UoW propia, y un fallo nunca altera la respuesta.
 *
 * @implements REQ-EMI16-001, REQ-EMI16-006, REQ-EMI16-007, REQ-EMI16-009, REQ-EMI16-010, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004, INV-NOT16-007, EDGE-016-038, REQ-PRE16-003, EDGE-016-006, EDGE-016-007, EDGE-016-009, EDGE-016-010, EDGE-016-021, EDGE-016-025, SC-016-008, SC-016-013, SC-016-014, SC-016-018, SC-016-028
 */
import { validateNotificationDraft, type NotificationParams, type NotificationRecipientClass, type NotificationTargetKind, type NotificationType } from '../../domain/notifications/notification-policy.ts';
import { NOTIFICATION_MAX_PER_RECIPIENT } from '../../domain/platform/feature-016-limits.ts';
import type { NotificationPreferenceSet, NotificationRecord } from '../ports/notification.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { ownersOf } from './co-ownership-support.ts';
import { collectEmailCandidate } from './notification-email-dispatch.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface NotificationRecipient {
  readonly userId: string;
  /** `MEMBER` (titular, co-propietario o miembro con acceso: lleva `pet_id` y `petName`) o `DIRECTED` (solicitud dirigida: aviso genérico, sin mascota ni nombre). */
  readonly recipientClass: NotificationRecipientClass;
}

export interface NotificationEvent {
  readonly type: NotificationType;
  readonly now: string;
  /** Autor de la acción: nunca recibe el aviso y queda en `actor_user_id` (`NULL` para el enlace temporal). */
  readonly actorUserId: string | null;
  /** `false` = el autor se EXCLUYE pero NO se persiste en `actor_user_id` (reclamaciones y disputas: «no se guarda la identidad de la contraparte», `data-model.md`). Por defecto `true`. */
  readonly storeActor?: boolean;
  readonly recipients: readonly NotificationRecipient[];
  /** Destino para la clase `MEMBER`; la clase `DIRECTED` siempre va a `SOLICITUDES` con `directedAnchor`. */
  readonly target?: { readonly kind: NotificationTargetKind; readonly ref: string | null };
  readonly directedAnchor?: 'co-propiedad' | 'tipi' | 'disputas' | 'aprobaciones';
  readonly petId?: string | null;
  readonly householdId?: string | null;
  readonly sourceId: string | null;
  /** Clave opaca (`REQ-EMI16-011`); nunca token, hash, microchip ni id del enlace. */
  readonly dedupeKey: string;
  readonly params?: Readonly<Record<string, string>>;
  /** Parámetros OPCIONALES de contenido libre (p. ej. `routineName`): si el borrador con ellos falla la política, se reintenta SIN ellos en vez de omitir la fila. */
  readonly optionalParams?: Readonly<Record<string, string>>;
  /** El origen ya está cerrado al emitir (resultado de una disputa, promoción sin acuse): la fila nace con `resolved_at` fijado y no queda como pendiente eterno. */
  readonly resolvedAtCreation?: boolean;
  /** `CARE_LINK_EXPIRING`: id del enlace; solo lo lee el canal de correo para no avisar de un enlace ya revocado (023 R5, EDGE-023-029). No se persiste ni sale en el correo. */
  readonly emailCareLinkId?: string;
}

/** Valor de la preferencia de una categoría informativa (`ACTION_REQUIRED` no se consulta). */
const preferenceOf = (preferences: NotificationPreferenceSet, category: NotificationRecord['category']): boolean =>
  category === 'CAREGIVER' ? preferences.caregiver : category === 'ACTIVITY' ? preferences.activity : category === 'HEALTH_QR' ? preferences.healthQr : true;

/** Id de las filas: generador propio si la composición lo da; si no, el de auditoría (CSPRNG en producción). */
const idOf = (deps: ApplicationDeps): string => (deps.notificationIds ?? deps.auditIds).nextId();

/** Registro sin identificadores (INV-NOT16-001: solo el motivo y el `type`). */
function logRejected(deps: ApplicationDeps, type: string, reason: string): void {
  deps.structuredLog?.warn('notification.draft_rejected', { type, reason });
}

/**
 * Emite una fila por destinatario autorizado. Devuelve cuántas creó. Cuentas no `ACTIVE` y el autor se excluyen aquí (no solo en la API). Idempotente por (`destinatario`, `dedupe_key`).
 */
export async function emitNotifications(deps: ApplicationDeps, repositories: RepositorySet, event: NotificationEvent): Promise<number> {
  const wanted = new Map<string, NotificationRecipient>();
  for (const recipient of event.recipients) if (recipient.userId !== event.actorUserId && !wanted.has(recipient.userId)) wanted.set(recipient.userId, recipient);
  if (wanted.size === 0) return 0;
  const accounts = await repositories.users.listByIds([...wanted.keys()]);
  const active = new Set(accounts.filter((a) => (a.accountStatus ?? 'ACTIVE') === 'ACTIVE').map((a) => a.id));
  let created = 0;
  const cache = new Map<string, Promise<NotificationPreferenceSet>>();
  /** Una lectura por destinatario y emisión, dentro de la UoW en curso (no hay caché entre emisiones). */
  const preferencesFor = (userId: string): Promise<NotificationPreferenceSet> => {
    const known = cache.get(userId) ?? repositories.notifications.getPreferences(userId);
    cache.set(userId, known);
    return known;
  };
  for (const recipient of wanted.values()) {
    if (!active.has(recipient.userId)) continue;
    const directed = recipient.recipientClass === 'DIRECTED';
    const target = directed ? { kind: 'SOLICITUDES' as const, ref: event.directedAnchor ?? null } : (event.target ?? { kind: 'SOLICITUDES' as const, ref: null });
    const draftWith = (params: Readonly<Record<string, string>>) =>
      validateNotificationDraft({
        type: event.type,
        recipientClass: recipient.recipientClass,
        target,
        petId: directed ? null : (event.petId ?? null),
        householdId: directed ? null : (event.householdId ?? null),
        sourceId: event.sourceId,
        params: directed ? {} : params,
        dedupeKey: event.dedupeKey,
      });
    let verdict = draftWith({ ...(event.params ?? {}), ...(event.optionalParams ?? {}) });
    if (!verdict.ok && event.optionalParams !== undefined && Object.keys(event.optionalParams).length > 0) verdict = draftWith(event.params ?? {});
    if (!verdict.ok) {
      logRejected(deps, event.type, verdict.reason);
      continue;
    }
    const value = verdict.value;
    // Canal de correo (023 R3, T3753): independiente de la preferencia in-app; solo se ANOTA (sin E/S) y se entrega tras el commit por `withNotificationEmail`.
    if (deps.email !== undefined) collectEmailCandidate(repositories, { userId: recipient.userId, type: value.type, dedupeKey: value.dedupeKey, petId: value.petId, petName: value.params.petName ?? null, occurredAt: value.params.occurredAt ?? null, careLinkId: event.emailCareLinkId ?? null });
    // Preferencias (`Q16-06` = A, `INV-NOT16-005`): leídas por `repositories` en la MISMA UoW; una categoría informativa apagada NO crea fila (ni leída ni oculta) y `ACTION_REQUIRED` nunca se omite.
    const optedOut = value.category === 'ACTION_REQUIRED' ? false : !preferenceOf(await preferencesFor(recipient.userId), value.category);
    if (optedOut) continue;
    const record: NotificationRecord = {
      id: idOf(deps),
      recipientUserId: recipient.userId,
      category: value.category,
      type: value.type,
      targetKind: value.targetKind,
      targetRef: value.targetRef,
      petId: value.petId,
      householdId: value.householdId,
      sourceId: value.sourceId,
      params: value.params as NotificationParams,
      dedupeKey: value.dedupeKey,
      createdAt: event.now,
      readAt: null,
      resolvedAt: event.resolvedAtCreation === true && value.category === 'ACTION_REQUIRED' ? event.now : null,
      actorUserId: event.storeActor === false ? null : event.actorUserId,
    };
    if ((await repositories.notifications.insert(record, NOTIFICATION_MAX_PER_RECIPIENT)) === 'CREATED') created += 1;
  }
  return created;
}

/** Titulares de la mascota (principal y co-propietarios `ACTIVE`) con las reglas vigentes, leídas en la UoW en curso. */
export async function titularsOf(repositories: RepositorySet, petId: string): Promise<string[]> {
  const state = await repositories.pets.findOwnership(petId);
  if (state === null) return [];
  return ownersOf(state.ownerUserId, await repositories.coOwners.listByPet(petId));
}

export const asMembers = (userIds: readonly string[]): NotificationRecipient[] => userIds.map((userId) => ({ userId, recipientClass: 'MEMBER' as const }));
export const asDirected = (userIds: readonly string[]): NotificationRecipient[] => userIds.map((userId) => ({ userId, recipientClass: 'DIRECTED' as const }));

/** Nombre de la mascota para `params.petName` (`null` si ya no existe). */
export async function petNameOf(repositories: RepositorySet, petId: string): Promise<string | null> {
  return (await repositories.pets.findById(petId))?.name ?? null;
}

/** `username` visible entre miembros que ya se ven (`actorLabel`); `null` si la cuenta ya no existe. */
export async function usernameOf(repositories: RepositorySet, userId: string): Promise<string | null> {
  return (await repositories.users.findById(userId))?.username ?? null;
}

/**
 * Emisión best-effort FUERA de la ruta crítica (`REQ-EMI16-009`): la ejecuta `deps.emitAfterResponse` (la composición impone el plazo de `NOTIFICATION_BESTEFFORT_TIMEOUT_MS`) o, sin él, una microtarea posterior
 * a la respuesta. `work` abre su propia UoW; un fallo se registra SIN identificadores y nunca se propaga al llamador ni altera la respuesta.
 */
export function emitAfterResponse(deps: ApplicationDeps, work: () => Promise<void>): void {
  const guarded = async (): Promise<void> => {
    try {
      await work();
    } catch {
      deps.structuredLog?.warn('notification.best_effort_failed', {});
    }
  };
  if (deps.emitAfterResponse !== undefined) deps.emitAfterResponse(guarded);
  else void Promise.resolve().then(guarded);
}
