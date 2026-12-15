/**
 * Mantenimiento de retención (ADR-002-14): purga sesiones expiradas o revocadas con más de 7 días, tokens de
 * confirmación vencidos, membresías e invitaciones terminales con más de 90 días y auditoría (`audit_log` y `admin_audit_entries`, sumadas en `auditRowsPurged`) con más de 24 meses.
 * Devuelve solo conteos; no es una mutación del usuario, por eso no escribe fila de auditoría ni registra identificadores.
 *
 * @implements REQ-AUD-001, INV-AUD-001, INV-ARCH-001
 */

import { inviteKeyOf, previousInviteKeyOf } from './invite-key.ts';
import { readEmailInvitationParameters } from './email-invitation-use-cases.ts';
import { sweepCareActionPhotoDays } from './care-action-photo-maintenance.ts';
import { RECONCILED_PREFIXES, isMediaObjectKey, reconciliationAgeMinutes } from '../../domain/media/index.ts';
import { adminAvatarObjectKey } from '../../domain/media/media-keys.ts';
import { NO_PASSWORD_SENTINEL } from '../../domain/auth/password-sentinel.ts';
import {
  ARBITER_AUDIT_RETENTION_DAYS,
  CARE_LOG_MEDICATION_RETENTION_DAYS,
  CARE_LOG_OTHER_RETENTION_DAYS,
  CARE_LOG_REVERTED_RETENTION_DAYS,
  CARE_ROUTINE_INACTIVE_RETENTION_DAYS,
  DISPUTE_ABSENCE_RETENTION_DAYS,
  OWNERSHIP_TERMINAL_RETENTION_DAYS,
} from '../../domain/platform/feature-012-limits.ts';
import { CARE_LINK_AUDIT_RETENTION_DAYS, CARE_LINK_PURGE_BATCH, CARE_LINK_PURGE_DAYS, CO_OWNER_UNRESOLVED_RETENTION_DAYS, INVITEE_SEARCH_IP_RETENTION_DAYS, PROMO_VISITS_RETENTION_DAYS } from '../../domain/platform/feature-015-limits.ts';
import { adminSessionPurgeCutoff } from '../../domain/auth/admin-session-policy.ts';
import { loginAttemptsExpiryCutoff } from '../../domain/auth/auth-policies.ts';
import { purgeDueCareLinks } from '../../domain/care/care-link-lifecycle.ts';
import { purgeIpRateEvents } from './chip-ip-rate-limit.ts';
import { purgeSceneEmailQuota } from './scene-email-quota-support.ts';
import { purgeAiAssistantTurns, purgeAiUsage } from './ai-maintenance.ts';
import { purgeUserExistenceTrace } from './user-existence-trace-maintenance.ts';
import { purgeExpiredSuggestions } from './suggestion-retention.ts';
import { runNotificationSweep } from './notification-sweep.ts';
import { ADMIN_NOTIFICATION_READ_PURGE_BATCH, ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS, ADMIN_NOTIFICATION_READ_PURGE_STEP_BUDGET_MS, EMAIL_INVITATION_PURGE_BATCH, EMAIL_INVITATION_PURGE_LOCK_TIMEOUT_MS, EMAIL_INVITATION_PURGE_STEP_BUDGET_MS } from '../../domain/platform/feature-021-limits.ts';
import { ADMIN_NOTIFICATION_RETENTION_DAYS } from '../../domain/admin/admin-notification-read.ts';
import { NOTIFICATION_PURGE_BATCH, NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS } from '../../domain/platform/feature-016-limits.ts';
import { QR_CONTACT_LIMIT_KEY_RETENTION_HOURS, platformDayOf } from '../../domain/emergency/finder-contact.ts';
import { executeDueDisputeDecisions } from './chip-dispute-admin-use-cases.ts';
import { RotatePhoneHmacKeyUseCase, RunEmergencyMaintenanceUseCase } from './emergency-use-cases.ts';
import { expireLapsedDisputes, purgeExpiredDisputeEvidence, sweepOrphanDisputeEvidence } from './chip-dispute-retention.ts';
import { retentionCutoffs } from '../../domain/sharing/share-link.ts';
import { EMAIL_DISPATCH_RETENTION_DAYS } from '../../domain/notifications/email-topics.ts';
import { EMAIL_LISTS_RETENTION_DAYS } from '../../domain/email/unsubscribe-token.ts';
import { monthlyAnniversary, parseIsoCalendarDate, shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { MaintenanceCounts, MaintenanceCutoffs } from '../ports/unit-of-work.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const AUDIT_RETENTION_MONTHS = 24;

/** Umbral de auditoría: mismo día y hora, 24 meses de calendario antes (fin de mes si el día no existe). Sin objetos Date. */
export function maintenanceCutoffs(nowIsoTimestamp: string): MaintenanceCutoffs {
  const { year, month, day } = monthlyAnniversary(parseIsoCalendarDate(nowIsoTimestamp.slice(0, 10), 'now'), -AUDIT_RETENTION_MONTHS);
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  return { now: nowIsoTimestamp, auditBefore: `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}${nowIsoTimestamp.slice(10)}` };
}

const NO_PURGE: MaintenanceCounts = { sessionsPurged: 0, confirmationTokensPurged: 0, membershipsPurged: 0, invitationsPurged: 0, auditRowsPurged: 0 };

/** Conteos de la cola de borrado de medios en una pasada (E3-04): solo números, nunca claves ni identificadores. */
export interface MediaQueueResult {
  /** Filas `INTENT` con más de 1 h que pasaron a `DELETE`. */
  readonly promoted: number;
  /** Objetos borrados y filas retiradas de la cola. */
  readonly deleted: number;
  /** Intentos fallidos (la fila sigue con `attempts + 1`). */
  readonly failed: number;
  /** Filas con más de 48 h en la cola: motivo de la alerta a Neo (REQ-GCS-004). */
  readonly overdue: number;
  /** Objetos de más de 24 h sin referencia que la conciliación encoló con `DELETE` (REQ-GCS-006). */
  readonly reconciled: number;
}

const NO_MEDIA_QUEUE: MediaQueueResult = { promoted: 0, deleted: 0, failed: 0, overdue: 0, reconciled: 0 };
/** Una pasada procesa hasta este número de filas; el resto sigue en la cola para la siguiente (el reintento por fila no tiene tope). */
const MEDIA_QUEUE_BATCH = 1000;
const HOUR_MS = 3_600_000;
const INTENT_STALE_HOURS = 1;
const OVERDUE_HOURS = 48;
const MINUTE_MS = 60_000;

/**
 * Conciliación diaria (REQ-GCS-006, INV-GCS-002, SC-ALM-031; 006: REQ-ESC6-029, EDGE-ESC6-021): lista los prefijos `pets/`, `scenes/`, `households/`, `about/` y `users/` (una sola
 * rutina, `RECONCILED_PREFIXES`) y encola con `DELETE` todo objeto más antiguo que su ventana (24 h en `pets/`, 15 min en `scenes/`, `households/`, `about/` y `users/`, porque un
 * worker zombi puede subir un objeto tras vencer el arrendamiento) cuya clave no esté referenciada: `pet_media` (derivada) o `pets.avatar_object_id` en `pets/`;
 * `home_scenes.image_id` en `scenes/`; `household_photos.object_id` en `households/`; `about_content.photo_object_key` en `about/` (010, H-ARCH-ACE-KEY); `users.avatar_object_id` en `users/` (011, ENM-004-MINOR); ni en la cola (incluidas las filas `INTENT`). Las claves que no tienen el
 * formato de los objetos de medios no se tocan. La comprobación y el encolado van en una misma transacción por objeto. Si `list` falla en un prefijo, ese
 * prefijo se omite: la siguiente pasada lo reintenta. Nunca lanza.
 */
async function reconcileObjects(deps: Pick<ApplicationDeps, 'uow' | 'media'>, now: string): Promise<number> {
  const media = deps.media;
  if (media === undefined) return 0;
  let enqueued = 0;
  for (const prefix of RECONCILED_PREFIXES) {
    let entries: Awaited<ReturnType<typeof media.storage.list>>;
    try {
      entries = await media.storage.list(prefix);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!isMediaObjectKey(entry.key) || entry.createdAt >= shiftIsoTimestamp(now, -reconciliationAgeMinutes(entry.key) * MINUTE_MS)) continue;
      const [root, ownerId, folder, objectId] = entry.key.split('/') as [string, string, string, string];
      const aboutKey = root === 'about';
      try {
        const orphan = await deps.uow.runInTransaction(async (r) => {
          if ((await r.mediaQueue.findByKey(entry.key)) !== null) return false;
          if (aboutKey) return (await r.aboutContent.get())?.photoObjectKey !== entry.key;
          if (root === 'scenes') return (await r.scenes.findById(ownerId))?.image?.id !== objectId;
          if (root === 'households') return (await r.scenes.findHouseholdPhoto(ownerId))?.objectId !== objectId;
          if (root === 'care') return !(await r.careActionPhotos.existsByObjectKey(entry.key)); // 023 I (T3695): `care/<petId>/photo/<objectId>` sin fila de `care_action_photos`
          if (root === 'users') return (await r.users.findAvatar(ownerId))?.objectId !== objectId; // ENM-004-MINOR (011, #78)
          if (root === 'admins') return (await r.adminProfiles.find(ownerId))?.avatarObjectId !== objectId; // 021 (I-bis, INV-021-013)
          if (folder === 'avatar') return (await r.pets.findAvatar(ownerId))?.objectId !== objectId;
          return (await r.media.findById(ownerId, objectId))?.kind !== (folder === 'photos' ? 'PHOTO' : 'FILE');
        });
        if (!orphan) continue;
        await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(entry.key, 'DELETE', now));
        enqueued += 1;
      } catch {
        // la siguiente pasada lo reintenta
      }
    }
  }
  return enqueued;
}

/**
 * Mantenimiento de la cola de borrado (E3-04, REQ-GCS-004, REQ-GCS-006): convierte en `DELETE` los `INTENT` de más de 1 h (proceso caído, EDGE-012);
 * para cada `DELETE` borra el objeto (inexistente = éxito) y retira la fila, y si falla suma un intento sin tope; informa el conteo de filas con más
 * de 48 h. Sin medios conectados no hace nada. Nunca lanza por un fallo del almacenamiento.
 * @implements REQ-GCS-004, REQ-GCS-006, INV-GCS-002
 */
export async function runMediaQueueMaintenance(deps: Pick<ApplicationDeps, 'uow' | 'clock' | 'media'>): Promise<MediaQueueResult> {
  const media = deps.media;
  if (media === undefined) return NO_MEDIA_QUEUE;
  const now = deps.clock.nowIsoTimestamp();
  const before = (hours: number) => shiftIsoTimestamp(now, -hours * HOUR_MS);
  const reconciled = await reconcileObjects(deps, now);
  const { promoted, entries } = await deps.uow.runInTransaction(async (r) => ({
    promoted: await r.mediaQueue.promoteStaleIntents(before(INTENT_STALE_HOURS)),
    entries: await r.mediaQueue.listPending(MEDIA_QUEUE_BATCH),
  }));
  let deleted = 0;
  let failed = 0;
  for (const entry of entries) {
    if (entry.reason !== 'DELETE' && !(entry.reason === 'INTENT' && entry.enqueuedAt < before(INTENT_STALE_HOURS))) continue;
    try {
      await media.storage.delete(entry.objectKey);
      await deps.uow.runInTransaction((r) => r.mediaQueue.remove(entry.objectKey));
      deleted += 1;
    } catch {
      failed += 1;
      try {
        await deps.uow.runInTransaction((r) => r.mediaQueue.recordFailure(entry.objectKey));
      } catch {
        // la fila queda como estaba; la siguiente pasada la reintenta
      }
    }
  }
  const overdue = await deps.uow.runInTransaction((r) => r.mediaQueue.countOlderThan(before(OVERDUE_HOURS)));
  return { promoted, deleted, failed, overdue, reconciled };
}

/**
 * Purga diaria del enlace veterinario (feature 005, REQ-CLD-007, REQ-VET-013, SC-005-042): enlaces vencidos o revocados a 30 días, auditoría sin IP a 90 días y
 * toda fila con `ip_hmac` a 30 (PN-06). Una transacción; no escribe auditoría ni registra identificadores. Nunca lanza: la siguiente pasada lo reintenta.
 * @implements REQ-VET-013, REQ-VET-010, REQ-CLD-007, SC-005-042
 */
export async function purgeShareData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<void> {
  try {
    const cutoffs = retentionCutoffs(deps.clock.nowIsoTimestamp());
    await deps.uow.runInTransaction(async (r) => {
      await r.shareLinks.purge(cutoffs.links);
      await r.shareAudit.purge({ withoutIpBefore: cutoffs.auditWithoutIp, withIpBefore: cutoffs.auditWithIp });
    });
  } catch {
    // la siguiente pasada diaria lo reintenta
  }
}

export { purgeSceneEmailQuota };

/** Retención de los intentos terminales de la escena (N2-11 ratificada por Neo): 30 días. */
const SCENE_ATTEMPT_RETENTION_DAYS = 30;
const DAY_MS = 86_400_000;

/** Conteos de la purga de la escena: solo números (SC-ESC6-095). */
export interface SceneMaintenanceResult {
  readonly attemptsPurged: number;
  readonly hashesCleared: number;
  readonly carryPurged: number;
}

const NO_SCENE_PURGE: SceneMaintenanceResult = { attemptsPurged: 0, hashesCleared: 0, carryPurged: 0 };

/**
 * Purga diaria de la escena (feature 006, `N2-11`, SC-ESC6-095, REQ-ESC6-012, INV-ESC6-016): intentos terminales de más de 30 días (salvo el vigente de la
 * escena), hashes de clave de idempotencia vencidos (a las 24 h; la fila se conserva) y arrastres de cuota de ventanas anteriores a la actual (`YYYY-MM` en
 * APP_TIMEZONE, de `todayIsoDate`). Una transacción; no escribe auditoría ni registra identificadores. Nunca lanza: la siguiente pasada lo reintenta.
 * @implements REQ-ESC6-012, INV-ESC6-016, SC-ESC6-095
 */
export async function purgeSceneData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<SceneMaintenanceResult> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    const currentWindow = deps.clock.todayIsoDate().slice(0, 7);
    return await deps.uow.runInTransaction(async (r) => ({
      attemptsPurged: await r.scenes.purgeTerminalAttempts(shiftIsoTimestamp(now, -SCENE_ATTEMPT_RETENTION_DAYS * DAY_MS)),
      hashesCleared: await r.scenes.clearExpiredIdempotencyHashes(now),
      carryPurged: await r.scenes.purgeQuotaCarryBefore(currentWindow),
    }));
  } catch {
    return NO_SCENE_PURGE;
  }
}

/** Conteos de la purga de delegados: solo números, nunca correos ni identificadores. */
export interface DelegateMaintenanceResult {
  readonly invitationsPurged: number;
  readonly disabledAnonymized: number;
  /** 021 (T-RET-1): cuentas con contrasena de `admin_credentials` dadas de baja en la MISMA transaccion. */
  readonly credentialsAnonymized: number;
}

const NO_DELEGATE_PURGE: DelegateMaintenanceResult = { invitationsPurged: 0, disabledAnonymized: 0, credentialsAnonymized: 0 };

/**
 * Retención por defecto de delegados cuando no se inyecta `adminDelegateRetention` (autorizado por Neo, Nivel 2). Duplica a propósito los valores de
 * `ADMIN_DELEGATE_*` de `infrastructure/config/app-config.ts` (la capa de aplicación no importa infraestructura); si cambian allí, cambian aquí.
 */
const DEFAULT_DELEGATE_RETENTION = { invitationTtlHours: 72, expiredInvitationRetentionDays: 30, disabledRetentionDays: 365 } as const;

/**
 * Purga diaria de delegados de `/admin` (feature 011, DEUDA-011-PURGA-DELEGADOS, D-1 y D-2): borra las invitaciones `INVITED` con más de `expiredInvitationRetentionDays` días tras su caducidad
 * (`invited_at` + `invitationTtlHours`) y anonimiza correo y `sub` de los delegados `DISABLED` con más de `disabledRetentionDays` días, retirando su identidad de acceso (`admin_identities`).
 * Se conserva el `admin_id` opaco (la auditoría lo referencia). Nunca toca filas `ACTIVE`. Sin `adminDelegateRetention` en las deps aplica `DEFAULT_DELEGATE_RETENTION`; la inyectada gana. Una transacción; no escribe auditoría ni
 * registra correos ni identificadores. Nunca lanza: la siguiente pasada lo reintenta.
 * @implements REQ-ADM11-001, INV-ARCH-006
 */
export async function purgeDelegateData(deps: Pick<ApplicationDeps, 'uow' | 'clock' | 'adminDelegateRetention'> & Partial<Pick<ApplicationDeps, 'admin'>>): Promise<DelegateMaintenanceResult> {
  const retention = deps.adminDelegateRetention ?? DEFAULT_DELEGATE_RETENTION;
  try {
    const now = deps.clock.nowIsoTimestamp();
    const invitedBefore = shiftIsoTimestamp(now, -(retention.invitationTtlHours * HOUR_MS + retention.expiredInvitationRetentionDays * DAY_MS));
    const disabledBefore = shiftIsoTimestamp(now, -retention.disabledRetentionDays * DAY_MS);
    return await deps.uow.runInTransaction(async (r) => {
      const invitationsPurged = await r.adminDelegates.purgeExpiredInvitations(invitedBefore);
      const anonymized = await r.adminDelegates.anonymizeDisabledBefore(disabledBefore);
      // D8 (012): con expedientes (`resolved_by_admin_id` / `second_approver_admin_id`, FK RESTRICT) la identidad NO se borra: se anonimiza y se conserva el vínculo. Sin expedientes, se retira.
      const requests = anonymized.length > 0 ? await r.ownerRequests.listAll() : [];
      for (const adminId of anonymized) {
        if (requests.some((x) => x.resolvedByAdminId === adminId || x.secondApproverAdminId === adminId)) await r.adminIdentities.anonymizeIdentity(adminId);
        else await r.adminIdentities.deleteById(adminId);
      }
      // 021 (T-RET-1, DD-21-32..35): baja definitiva unificada. Mismo plazo y misma transaccion: las cuentas con contrasena se anonimizan y, para ellas y para los delegados de Google, se borran el
      // perfil (y se encola la foto) y los intentos del usuario antiguo. Los raices (`ARGOS_ADMIN_EMAILS`, resueltos por su identidad) quedan fuera aunque su fila `DISABLED` este vencida (H-RAMA-02, DD-21-35).
      const now = deps.clock.nowIsoTimestamp();
      const rootIdentities = await Promise.all((deps.admin?.allowedEmails ?? []).map((email) => r.adminIdentities.findByEmail(email)));
      const rootAdminIds = rootIdentities.flatMap((identity) => (identity === null ? [] : [identity.adminId]));
      const retiredCredentials = await r.adminCredentials.anonymizeDisabledBefore(disabledBefore, now, undefined, rootAdminIds);
      for (const { adminId, formerUsernameLower } of retiredCredentials) {
        await r.adminCredentials.replaceFailures(formerUsernameLower, []);
        await r.adminCredentials.deleteSessionsByAdminId(adminId);
      }
      for (const adminId of [...anonymized, ...retiredCredentials.map((c) => c.adminId)]) await eraseAdminProfile(r, adminId, now);
      await releaseExpiredPersonIds(r, deps.clock.nowIsoTimestamp());
      return { invitationsPurged, disabledAnonymized: anonymized.length, credentialsAnonymized: retiredCredentials.length };
    });
  } catch (error) {
    reportMaintenanceFailure('purgeDelegateData', error);
    return NO_DELEGATE_PURGE;
  }
}

/**
 * 021 (T-RET-1, DD-21-34, INV-021-015): borra la fila de `admin_profiles` del administrador dado de baja y ENCOLA el borrado de su foto (cola de claves existente, nunca dentro de la transaccion de
 * la base: el borrado real lo hace el drenaje). Idempotente: sin perfil no hace nada. Tambien borra, en la misma transaccion, las lecturas de la campana del administrador (`admin_notification_reads`, H-RAMA-03); se hace aunque no tenga perfil.
 */
async function eraseAdminProfile(r: Pick<RepositorySet, 'adminProfiles' | 'mediaQueue' | 'adminNotificationReads'>, adminId: string, now: string): Promise<void> {
  await r.adminNotificationReads.deleteByAdminId(adminId);
  const profile = await r.adminProfiles.find(adminId);
  if (profile === null) return;
  if (profile.avatarObjectId !== null) await r.mediaQueue.enqueue(adminAvatarObjectKey(adminId, profile.avatarObjectId), 'DELETE', now);
  await r.adminProfiles.deleteByAdminId(adminId);
}

export type AdminErasureOutcome = 'WOULD_RETIRE' | 'RETIRED' | 'NOT_FOUND' | 'ROOT_PROTECTED' | 'NOT_DISABLED' | 'ALREADY_RETIRED';

/**
 * 021 (T-RET-2, DD-21-36, DD-21-37): supresion A PETICION de un administrador con contrasena ya `DISABLED`, SIN esperar los 365 dias y SOLO a ese `admin_id`. Reusa la misma baja que la purga programada
 * (`anonymizeDisabledBefore` con `onlyAdminId`, intentos, sesiones y `eraseAdminProfile`) en UNA transaccion. El usuario raiz (`rootEmails`, resuelto por su identidad) nunca se da de baja por aqui.
 * `apply = false` (simulacro) solo lee. No exige el acta: eso lo hace el script (la orden de Neo es del operador, no de la capa de aplicacion).
 * @implements REQ-ADM21-010, INV-021-015, INV-ARCH-006
 */
export async function anonymizeAdminOnRequest(
  deps: Pick<ApplicationDeps, 'uow' | 'clock'>,
  input: { readonly adminId: string; readonly rootEmails: readonly string[]; readonly apply: boolean },
): Promise<AdminErasureOutcome> {
  return deps.uow.runInTransaction(async (r) => {
    const credential = await r.adminCredentials.findByAdminId(input.adminId);
    if (credential === null) return 'NOT_FOUND';
    const rootIdentities = await Promise.all(input.rootEmails.map((email) => r.adminIdentities.findByEmail(email)));
    if (rootIdentities.some((identity) => identity?.adminId === input.adminId)) return 'ROOT_PROTECTED';
    if (credential.passwordHash === NO_PASSWORD_SENTINEL) return 'ALREADY_RETIRED';
    if (credential.status !== 'DISABLED') return 'NOT_DISABLED';
    if (!input.apply) return 'WOULD_RETIRE';
    const now = deps.clock.nowIsoTimestamp();
    const retired = await r.adminCredentials.anonymizeDisabledBefore(shiftIsoTimestamp(now, 1), now, input.adminId);
    for (const { adminId, formerUsernameLower } of retired) {
      await r.adminCredentials.replaceFailures(formerUsernameLower, []);
      await r.adminCredentials.deleteSessionsByAdminId(adminId);
      await eraseAdminProfile(r, adminId, now);
    }
    return retired.length === 1 ? 'RETIRED' : 'NOT_FOUND';
  });
}

/**
 * 021 (Bloque O, H-RAMA-021O-03): retención sin job de `admin_credential_sessions` (vida absoluta vencida, `adminSessionPurgeCutoff`) y `admin_credential_attempts` (fallos fuera de la ventana de bloqueo,
 * `loginAttemptsExpiryCutoff`). Solo filas caducadas; NO toca `admin_credentials` ni `admin_profiles`. Una transacción, solo conteos, nunca lanza.
 */
export async function purgeAdminCredentialData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<{ readonly sessionsPurged: number; readonly attemptsPurged: number }> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    return await deps.uow.runInTransaction(async (r) => ({
      sessionsPurged: await r.adminCredentials.purgeSessionsCreatedBefore(adminSessionPurgeCutoff(now)),
      attemptsPurged: await r.adminCredentials.purgeFailuresBefore(loginAttemptsExpiryCutoff(now)),
    }));
  } catch (error) {
    reportMaintenanceFailure('purgeAdminCredentialData', error);
    return { sessionsPurged: 0, attemptsPurged: 0 };
  }
}

/** Traza de un fallo de mantenimiento sin PII: solo la tarea y el nombre del tipo de error (nunca el mensaje, que puede traer correos o identificadores). La transacción ya se revirtió; la siguiente pasada reintenta. */
function reportMaintenanceFailure(task: string, error: unknown): void {
  console.error(`[maintenance] ${task} falló y se revirtió (${error instanceof Error ? error.name : 'Unknown'}); se reintenta en la próxima pasada`);
}

/**
 * D8 (012): `person_id = NULL` en las identidades de operador ya anonimizadas cuando venció el plazo de su ÚLTIMO expediente: `closed_at` (= `resolved_at ?? decided_at ?? expires_at`) + 1095 días en
 * apropiación de chip (`ARBITER_AUDIT_RETENTION_DAYS`), + 90 días en ausencia (`DISPUTE_ABSENCE_RETENTION_DAYS`) o en cualquier otro expediente (`OWNERSHIP_TERMINAL_RETENTION_DAYS`). Un expediente
 * aún abierto lo retiene. Sin expedientes restantes (ya purgados) el plazo venció. Nunca toca a operadores activos.
 */
async function releaseExpiredPersonIds(r: RepositorySet, now: string): Promise<void> {
  const candidates = await r.adminIdentities.listAnonymizedWithPersonId();
  if (candidates.length === 0) return;
  const requests = await r.ownerRequests.listAll();
  for (const adminId of candidates) {
    let releaseAt = '';
    let open = false;
    for (const x of requests) {
      if (x.resolvedByAdminId !== adminId && x.secondApproverAdminId !== adminId) continue;
      if (x.status === 'PENDING' || x.status === 'UNDER_REVIEW') {
        open = true;
        break;
      }
      const closedAt = x.resolvedAt ?? x.decidedAt ?? x.expiresAt;
      const days = x.action === 'CHIP_DISPUTE' && x.disputeReason === 'CHIP_APPROPRIATION' ? ARBITER_AUDIT_RETENTION_DAYS : x.action === 'CHIP_DISPUTE' ? DISPUTE_ABSENCE_RETENTION_DAYS : OWNERSHIP_TERMINAL_RETENTION_DAYS;
      const due = shiftIsoTimestamp(closedAt, days * DAY_MS);
      if (due > releaseAt) releaseAt = due;
    }
    if (!open && releaseAt < now) await r.adminIdentities.clearPersonId(adminId);
  }
}

/** Conteos de la purga de co-propiedad: solo números, nunca identificadores. */
export interface OwnershipMaintenanceResult {
  readonly coOwnersPurged: number;
  readonly requestsPurged: number;
}

const NO_OWNERSHIP_PURGE: OwnershipMaintenanceResult = { coOwnersPurged: 0, requestsPurged: 0 };

/**
 * Purga diaria de co-propiedad (feature 012, NFR-012-009, T1623; patrón de `purgeDelegateData`, sin job nuevo): filas terminales de `pet_co_owners` y solicitudes de `owner_requests` terminales (`APPROVED`,
 * `REJECTED`, `EXPIRED`, `CANCELLED`, o `PENDING` ya vencida) con más de `OWNERSHIP_TERMINAL_RETENTION_DAYS` = 90 días desde su decisión, y las disputas por ausencia resueltas con más de
 * `DISPUTE_ABSENCE_RETENTION_DAYS` = 90 días desde su `RESOLVED`/`EXPIRED`. **H-08 de `trinity` T1612 (`P-2`)**: la purga EXCLUYE toda solicitud referenciada por `trigger_request_ids` de una disputa no terminal, y la
 * retención de la solicitud sellada cuenta desde el `RESOLVED`/`EXPIRED` de la disputa (`TRIGGER_LOST` nunca puede originarse en la purga). Las disputas de apropiación de chip (365 días con evidencia) las purga el Bloque #23.
 * Una transacción; no escribe auditoría ni registra identificadores. Nunca lanza: la siguiente pasada lo reintenta.
 * @implements NFR-012-009, REQ-OWN12-009, REQ-CHP12-008
 */
export async function purgeOwnershipData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<OwnershipMaintenanceResult> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    const cutoff = shiftIsoTimestamp(now, -OWNERSHIP_TERMINAL_RETENTION_DAYS * DAY_MS);
    const unrealizedCutoff = shiftIsoTimestamp(now, -CO_OWNER_UNRESOLVED_RETENTION_DAYS * DAY_MS);
    return await deps.uow.runInTransaction(async (r) => {
      // 015 (C3 = A, C6, R-1): paso uniforme de 30 días para las invitaciones que nunca llegaron a propietario (filas no resueltas y `pet_co_owners` DECLINED/CANCELLED/EXPIRED o INVITED vencida
      // nunca tocada) y de 2 días para los contadores diarios por IP; LEFT/PROMOTED/ENDED siguen a 90. No cuenta lo no resuelto en `coOwnersPurged` (solo `pet_co_owners`).
      await r.coOwnerUnresolved.purgeBefore(unrealizedCutoff);
      await r.rateLimits.purgeScopesBefore(['INVITEE_SEARCH_DAILY_USER', 'INVITEE_SEARCH_DAILY_IP'], shiftIsoTimestamp(now, -INVITEE_SEARCH_IP_RETENTION_DAYS * DAY_MS));
      const unrealizedPurged = await r.coOwners.purgeUnrealizedInvitationsBefore(unrealizedCutoff);
      const coOwnersPurged = unrealizedPurged + (await r.coOwners.purgeTerminalBefore(cutoff));
      const requests = await r.ownerRequests.listAll();
      const NON_TERMINAL_DISPUTE = new Set(['PENDING', 'UNDER_REVIEW']);
      const terminalDate = (request: (typeof requests)[number]): string => request.resolvedAt ?? request.decidedAt ?? request.expiresAt;
      // Solicitudes selladas por una disputa: protegidas mientras la disputa siga viva; después, 90 días desde que ella terminó.
      const retainedUntil = new Map<string, string>();
      for (const dispute of requests.filter((x) => x.action === 'CHIP_DISPUTE' && x.triggerRequestIds !== null)) {
        const stamp = NON_TERMINAL_DISPUTE.has(dispute.status) ? '9999-12-31T23:59:59.999Z' : terminalDate(dispute);
        for (const id of dispute.triggerRequestIds ?? []) if ((retainedUntil.get(id) ?? '') < stamp) retainedUntil.set(id, stamp);
      }
      const TERMINAL = new Set(['APPROVED', 'REJECTED', 'EXPIRED', 'CANCELLED', 'RESOLVED']);
      const withEvidence = new Set<string>();
      for (const x of requests) if (x.action === 'CHIP_DISPUTE' && (await r.disputeEvidence.listByRequest(x.id)).length > 0) withEvidence.add(x.id);
      const doomed = requests
        .filter((x) => {
          if (x.action === 'CHIP_DISPUTE' && x.disputeReason === 'CHIP_APPROPRIATION') return TERMINAL.has(x.status) && !withEvidence.has(x.id) && terminalDate(x) < shiftIsoTimestamp(now, -ARBITER_AUDIT_RETENTION_DAYS * DAY_MS);
          if (x.action === 'CHIP_DISPUTE') return x.disputeReason !== 'CHIP_APPROPRIATION' && TERMINAL.has(x.status) && terminalDate(x) < cutoff;
          // Bloque B (#23): las reclamaciones terminales siguen la misma retención de 90 días; el expediente de una disputa de chip se conserva ARBITER_AUDIT_RETENTION_DAYS (1095) desde su
          // cierre (`closed_at`) y SOLO cuando su evidencia ya fue purgada (`dispute_evidence` es RESTRICT: primero las filas de evidencia, SC-012-118).
          if (x.action === 'CLAIM_CO_OWNERSHIP') return TERMINAL.has(x.status) && terminalDate(x) < cutoff;
          const terminal = TERMINAL.has(x.status) || (x.status === 'PENDING' && x.expiresAt < now);
          if (!terminal) return false;
          const reference = retainedUntil.get(x.id);
          const effective = reference !== undefined && reference > terminalDate(x) ? reference : terminalDate(x);
          return effective < cutoff;
        })
        .map((x) => x.id);
      return { coOwnersPurged, requestsPurged: await r.ownerRequests.deleteByIds(doomed) };
    });
  } catch (error) {
    reportMaintenanceFailure('purgeOwnershipData', error);
    return NO_OWNERSHIP_PURGE;
  }
}

/** Conteo de la caducidad de invitaciones de hogar por correo: solo números, nunca identificadores ni correos. */
export interface EmailInvitationMaintenanceResult {
  readonly invitationsPurged: number;
}

/**
 * Caducidad de 30 días de las invitaciones de hogar POR CORREO sin aceptar (021, D-A, REQ-CAD21-001/002/004; INV-021-002). Borrado duro e inclusivo (`created_at <= ahora − 30 d`) de toda fila `INVITED` de canal
 * `EMAIL`, con cuenta resuelta o no, para que ninguna fila distinga al correo con cuenta del inerte; reutiliza `CO_OWNER_UNRESOLVED_RETENTION_DAYS`. No toca estados terminales ni el canal `USERNAME`.
 * BORRA (no solo resuelve) la notificación `HOUSEHOLD_INVITE_RECEIVED` de cada fila caducada por su `dedupe_key`: esa fila liga `actor_user_id` del invitador a una invitación ya inexistente (H-RAMA-T2938-01).
 * Por LOTES de `EMAIL_INVITATION_PURGE_BATCH`, una UoW con `lock_timeout` corto por lote (nunca una global, patrón de 016) y con presupuesto de tiempo entre lotes (H-RAMA-T2938-02): idempotente y reanudable (un
 * lote fallido o un presupuesto agotado termina la pasada; la siguiente continúa). Sin identificadores, correos ni hashes en logs ni auditoría (solo el conteo). Nunca lanza.
 * @implements REQ-CAD21-001, REQ-CAD21-002, REQ-CAD21-004, INV-021-002
 */
export async function purgeEmailInvitations(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<EmailInvitationMaintenanceResult> {
  const startedAt = deps.clock.nowIsoTimestamp();
  const cutoff = shiftIsoTimestamp(startedAt, -CO_OWNER_UNRESOLVED_RETENTION_DAYS * DAY_MS);
  let invitationsPurged = 0;
  for (;;) {
    let batch: number;
    try {
      batch = await deps.uow.runInTransaction(
        async (r) => {
          const purged = await r.invitations.purgeEmailInvitedBefore(cutoff, EMAIL_INVITATION_PURGE_BATCH);
          for (const id of purged) await r.notifications.deleteByDedupeKey(`HOUSEHOLD_INVITE_RECEIVED:${id}`);
          return purged.length;
        },
        { lockTimeoutMs: EMAIL_INVITATION_PURGE_LOCK_TIMEOUT_MS },
      );
    } catch (error) {
      reportMaintenanceFailure('purgeEmailInvitations', error); // sin identificadores; la siguiente pasada reanuda
      return { invitationsPurged };
    }
    invitationsPurged += batch;
    if (batch < EMAIL_INVITATION_PURGE_BATCH) return { invitationsPurged };
    if (Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_INVITATION_PURGE_STEP_BUDGET_MS) return { invitationsPurged };
  }
}

/** Conteos de la retención de las invitaciones por correo (`email_invitations`) y de los tokens de verificación de correo: solo números. */
export interface EmailInvitationRowsMaintenanceResult {
  readonly rowsPurged: number;
  readonly verificationTokensPurged: number;
}
const EMAIL_ROWS_PURGE_BATCH = 200;
const EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS = 2_000;
const EMAIL_ROWS_PURGE_STEP_BUDGET_MS = 10_000;
/** Los tokens de verificación se conservan mientras pueda existir su solicitud PENDING (ventana de 30 días de REQ-APR9-007): así `hasAny` no deja aprobar una cuenta cuyo token venció. */
const EMAIL_VERIFICATION_RETENTION_DAYS = 30;

/**
 * Retención de `email_invitations` (023, Bloque F; REQ-INV23-010, INV-023-003): borra, por lotes, las filas CONSUMED o REVOKED y las PENDING ya vencidas con `created_at <= ahora − invitations.email.ttl_days` (el plazo
 * de la clave del catálogo, 7 por defecto, leída en cada pasada; ilegible = defecto). Una PENDING vigente no se toca; las PENDING VENCIDAS pasan a EXPIRED y pierden el correo cifrado (M-1). Y de `email_verification_tokens` (consumidos o vencidos con más de 30 días). Una UoW con
 * `lock_timeout` corto por lote, presupuesto de tiempo entre lotes, idempotente y reanudable; solo conteos, sin identificadores, correos ni hashes en logs. Nunca lanza.
 * @implements REQ-INV23-010, INV-023-003
 */
export async function purgeEmailInvitationRows(deps: Pick<ApplicationDeps, 'uow' | 'clock'> & Partial<Pick<ApplicationDeps, 'inviteHmac' | 'auditHmacSecret'>>): Promise<EmailInvitationRowsMaintenanceResult> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let rowsPurged = 0;
  let verificationTokensPurged = 0;
  try {
    // C-4: tras rotar la clave (otra version) las PENDING y los tokens firmados con la anterior no pueden coincidir nunca: se retiran.
    const version = inviteKeyOf(deps).version;
    const keepVersion = previousInviteKeyOf(deps)?.version ?? version;
    await deps.uow.runInTransaction(async (r) => {
      await r.emailInvitations.retireOtherKeyVersions(version, keepVersion);
      await r.emailVerifications.retireOtherKeyVersions(version, startedAt, keepVersion);
      // M-1 (trinity, D23-27): el vencimiento por reloj no genera un evento de estado; este barrido pasa a EXPIRED las PENDING vencidas y pone en NULL su correo cifrado (el CHECK de la base lo exige).
      await r.emailInvitations.expireDue(startedAt);
    });
    const ttlDays = (await deps.uow.runInTransaction((r) => readEmailInvitationParameters(r))).ttlDays;
    const invitationCutoff = shiftIsoTimestamp(startedAt, -ttlDays * DAY_MS);
    const tokenCutoff = shiftIsoTimestamp(startedAt, -EMAIL_VERIFICATION_RETENTION_DAYS * DAY_MS);
    for (;;) {
      const batch = await deps.uow.runInTransaction((r) => r.emailInvitations.purgeBefore(invitationCutoff, EMAIL_ROWS_PURGE_BATCH), { lockTimeoutMs: EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS });
      rowsPurged += batch;
      if (batch < EMAIL_ROWS_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_ROWS_PURGE_STEP_BUDGET_MS) break;
    }
    for (;;) {
      const batch = await deps.uow.runInTransaction((r) => r.emailVerifications.purgeBefore(tokenCutoff, EMAIL_ROWS_PURGE_BATCH), { lockTimeoutMs: EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS });
      verificationTokensPurged += batch;
      if (batch < EMAIL_ROWS_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_ROWS_PURGE_STEP_BUDGET_MS) break;
    }
  } catch (error) {
    reportMaintenanceFailure('purgeEmailInvitationRows', error); // sin identificadores; la siguiente pasada reanuda
  }
  return { rowsPurged, verificationTokensPurged };
}

/** Retención de `password_reset_tokens` (023, R1): consumidos o vencidos con más de 7 días (contrato `auth-password-reset` 0.1.0, derivado a). */
const PASSWORD_RESET_RETENTION_DAYS = 7;

/**
 * Retención de las reservas de envío del canal de correo de notificaciones (023, Bloque F, R3, T3753; H-R3-01, INV-023-013): borra por lotes las filas de `notification_email_dispatch` con `sent_at <= ahora − 45 días`. Mismo patrón que
 * `purgePasswordResetTokens` (UoW con `lock_timeout` corto por lote, presupuesto de tiempo, idempotente, solo un conteo, nunca lanza).
 * @implements REQ-INV23-019, INV-023-013
 */
export async function purgeNotificationEmailDispatch(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let purged = 0;
  try {
    const cutoff = shiftIsoTimestamp(startedAt, -EMAIL_DISPATCH_RETENTION_DAYS * DAY_MS);
    for (;;) {
      const batch = await deps.uow.runInTransaction((r) => r.notificationEmail.purgeDispatchBefore(cutoff, EMAIL_ROWS_PURGE_BATCH), { lockTimeoutMs: EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS });
      purged += batch;
      if (batch < EMAIL_ROWS_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_ROWS_PURGE_STEP_BUDGET_MS) break;
    }
  } catch (error) {
    reportMaintenanceFailure('purgeNotificationEmailDispatch', error); // sin identificadores; la siguiente pasada reanuda
  }
  return purged;
}

/**
 * Retención de las listas de correo y la supresión (023, Bloque F, R4, T3761; D-R4-05, INV-023-013): borra por lotes las filas de BAJA de `email_subscriptions` con `updated_at` de más de 24 meses y las direcciones de
 * `email_suppressions` sin nuevos eventos en 24 meses. Mismo patrón que `purgeNotificationEmailDispatch` (UoW con `lock_timeout` corto por lote, presupuesto de tiempo, idempotente, solo conteos, nunca lanza).
 * @implements REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
export async function purgeEmailLists(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let purged = 0;
  try {
    const cutoff = shiftIsoTimestamp(startedAt, -EMAIL_LISTS_RETENTION_DAYS * DAY_MS);
    for (const step of [(r: RepositorySet) => r.emailSubscriptions.purgeUnsubscribedBefore(cutoff, EMAIL_ROWS_PURGE_BATCH), (r: RepositorySet) => r.emailSuppressions.purgeBefore(cutoff, EMAIL_ROWS_PURGE_BATCH)]) {
      for (;;) {
        const batch = await deps.uow.runInTransaction(step, { lockTimeoutMs: EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS });
        purged += batch;
        if (batch < EMAIL_ROWS_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_ROWS_PURGE_STEP_BUDGET_MS) break;
      }
    }
  } catch (error) {
    reportMaintenanceFailure('purgeEmailLists', error); // sin identificadores; la siguiente pasada reanuda
  }
  return purged;
}

/**
 * Retención de los tokens de restablecimiento de contraseña (023, Bloque F, R1, T3738; REQ-INV23-013, INV-023-013): borra, por lotes, los consumidos o vencidos con `created_at <= ahora − 7 días`; un token vigente no
 * se toca. Mismo patrón que `purgeEmailInvitationRows` (UoW con `lock_timeout` corto por lote, presupuesto de tiempo, idempotente, solo un conteo, nunca lanza).
 * @implements REQ-INV23-013, INV-023-013
 */
export async function purgePasswordResetTokens(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let purged = 0;
  try {
    const cutoff = shiftIsoTimestamp(startedAt, -PASSWORD_RESET_RETENTION_DAYS * DAY_MS);
    for (;;) {
      const batch = await deps.uow.runInTransaction((r) => r.passwordResets.purgeBefore(cutoff, EMAIL_ROWS_PURGE_BATCH), { lockTimeoutMs: EMAIL_ROWS_PURGE_LOCK_TIMEOUT_MS });
      purged += batch;
      if (batch < EMAIL_ROWS_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= EMAIL_ROWS_PURGE_STEP_BUDGET_MS) break;
    }
  } catch (error) {
    reportMaintenanceFailure('purgePasswordResetTokens', error); // sin identificadores; la siguiente pasada reanuda
  }
  return purged;
}

/** Conteos de la retención de los contactos del lector del QR: solo números. */
export interface FinderContactMaintenanceResult {
  readonly contactsPurged: number;
  readonly limitKeysCleared: number;
}
const FINDER_CONTACT_PURGE_BATCH = 200;
const FINDER_CONTACT_PURGE_LOCK_TIMEOUT_MS = 2_000;
const FINDER_CONTACT_PURGE_STEP_BUDGET_MS = 10_000;

/**
 * Retención de los contactos del lector del QR (023, Bloque G, T3655; REQ-QRC23-004, D23-14; patrón de `purgeOwnershipData`/`purgeEmailInvitationRows`, sin planificador nuevo): borra, por lotes, las filas de
 * `pet_finder_contacts` con `expires_at` <= ahora (`created_at` + 45 días) y anula `limit_key` en las creadas hace más de 2 h (la ventana del limitador es 1 h; la huella de la IP no vive 45 días). Una UoW con
 * `lock_timeout` corto por lote, presupuesto de tiempo entre lotes, idempotente y reanudable; solo conteos, sin identificadores ni datos del lector en logs. Nunca lanza.
 * @implements REQ-QRC23-004
 */
export async function purgeFinderContacts(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<FinderContactMaintenanceResult> {
  const startedAt = deps.clock.nowIsoTimestamp();
  let contactsPurged = 0;
  let limitKeysCleared = 0;
  try {
    limitKeysCleared = await deps.uow.runInTransaction((r) => r.finderContacts.clearLimitKeysBefore(shiftIsoTimestamp(startedAt, -QR_CONTACT_LIMIT_KEY_RETENTION_HOURS * HOUR_MS)), { lockTimeoutMs: FINDER_CONTACT_PURGE_LOCK_TIMEOUT_MS });
  } catch (error) {
    reportMaintenanceFailure('purgeFinderContacts', error); // sin identificadores; la siguiente pasada reanuda
  }
  // Contadores del tope diario (sin datos personales): fuera los de mas de 2 dias. Aislado: su fallo no salta la purga de contactos.
  try {
    await deps.uow.runInTransaction((r) => r.finderContacts.purgeDaysBefore(platformDayOf(shiftIsoTimestamp(startedAt, -2 * 24 * HOUR_MS))), { lockTimeoutMs: FINDER_CONTACT_PURGE_LOCK_TIMEOUT_MS });
  } catch (error) {
    reportMaintenanceFailure('purgeFinderContacts', error);
  }
  try {
    for (;;) {
      const batch = await deps.uow.runInTransaction((r) => r.finderContacts.purgeExpired(startedAt, FINDER_CONTACT_PURGE_BATCH), { lockTimeoutMs: FINDER_CONTACT_PURGE_LOCK_TIMEOUT_MS });
      contactsPurged += batch;
      if (batch < FINDER_CONTACT_PURGE_BATCH || Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= FINDER_CONTACT_PURGE_STEP_BUDGET_MS) break;
    }
  } catch (error) {
    reportMaintenanceFailure('purgeFinderContacts', error); // sin identificadores; la siguiente pasada reanuda
  }
  return { contactsPurged, limitKeysCleared };
}

/** Conteo de la purga de lecturas de la campana de /admin: solo un número. */
export interface AdminNotificationReadMaintenanceResult {
  readonly readsPurged: number;
}

/**
 * Retención de las lecturas de la campana de /admin (021, T3162, EDGE-021-034, NFR-021-010; sin planificador nuevo): borra `admin_notification_reads` con `event_created_at` ESTRICTAMENTE anterior a
 * ahora − `ADMIN_NOTIFICATION_RETENTION_DAYS` (90; el borde exacto se conserva, igual que la ventana de lectura). Por LOTES de `ADMIN_NOTIFICATION_READ_PURGE_BATCH`, una UoW con `lock_timeout` corto por lote y
 * presupuesto de tiempo entre lotes: idempotente y reanudable (un lote fallido o un presupuesto agotado termina la pasada; la siguiente continúa). Solo el conteo, sin identificadores. Nunca lanza.
 * @implements REQ-ADM21-015, EDGE-021-034, NFR-021-010
 */
export async function purgeAdminNotificationReads(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<AdminNotificationReadMaintenanceResult> {
  const startedAt = deps.clock.nowIsoTimestamp();
  const cutoff = shiftIsoTimestamp(startedAt, -ADMIN_NOTIFICATION_RETENTION_DAYS * DAY_MS);
  let readsPurged = 0;
  for (;;) {
    let batch: number;
    try {
      batch = await deps.uow.runInTransaction((r) => r.adminNotificationReads.purgeEventsCreatedBefore(cutoff, ADMIN_NOTIFICATION_READ_PURGE_BATCH), { lockTimeoutMs: ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS });
    } catch (error) {
      reportMaintenanceFailure('purgeAdminNotificationReads', error); // sin identificadores; la siguiente pasada reanuda
      return { readsPurged };
    }
    readsPurged += batch;
    if (batch < ADMIN_NOTIFICATION_READ_PURGE_BATCH) return { readsPurged };
    if (Date.parse(deps.clock.nowIsoTimestamp()) - Date.parse(startedAt) >= ADMIN_NOTIFICATION_READ_PURGE_STEP_BUDGET_MS) return { readsPurged };
  }
}

/** Conteos de la purga de cuidado: solo números. */
export interface CareMaintenanceResult {
  readonly entriesPurged: number;
  readonly routinesPurged: number;
}

const NO_CARE_PURGE: CareMaintenanceResult = { entriesPurged: 0, routinesPurged: 0 };

/**
 * Purga diaria del Modo Cuidador (feature 012, T1661, REQ-CAR12-007, SC-012-089; techo máximo, no piso; sin job nuevo ni columna de retención): borra los registros de `MEDICATION` con `occurrence_date` anterior a hoy - 1095 días,
 * los de `MEAL`/`WALK`/`OTHER` anterior a hoy - 365, los revertidos con `reverted_at` anterior a ahora - 30 días y, después, las rutinas inactivas (`active = false`) desactivadas hace más de 365 días (`updated_at`; lectura del
 * data-model, reserva para Architect: x-sdd-constants dice «desde su última ocurrencia») que ninguna versión posterior referencia y que ya no tienen registros vivos (D-D(b), Neo: una rutina con registros se conserva hasta que el último venza). Un registro con exactamente N días de antigüedad aún se conserva. «Hoy» es `todayIsoDate`
 * (America/Bogota). Los registros van antes que las rutinas para contar cada borrado donde corresponde (la cascada de la rutina solo arrastra lo que aún queda). Una transacción; no escribe auditoría ni registra identificadores.
 * Nunca lanza: la siguiente pasada lo reintenta.
 * @implements REQ-CAR12-007, SC-012-089
 */
export async function purgeCareData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<CareMaintenanceResult> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    const dateBefore = (days: number): string => shiftIsoTimestamp(`${deps.clock.todayIsoDate()}T00:00:00.000Z`, -days * DAY_MS).slice(0, 10);
    return await deps.uow.runInTransaction(async (r) => {
      const entriesPurged = await r.careLog.purgeExpired({
        medicationBefore: dateBefore(CARE_LOG_MEDICATION_RETENTION_DAYS),
        otherBefore: dateBefore(CARE_LOG_OTHER_RETENTION_DAYS),
        revertedBefore: shiftIsoTimestamp(now, -CARE_LOG_REVERTED_RETENTION_DAYS * DAY_MS),
      });
      const routinesPurged = await r.careRoutines.purgeInactiveBefore(shiftIsoTimestamp(now, -CARE_ROUTINE_INACTIVE_RETENTION_DAYS * DAY_MS));
      return { entriesPurged, routinesPurged };
    });
  } catch (error) {
    reportMaintenanceFailure('purgeCareData', error);
    return NO_CARE_PURGE;
  }
}

/** Conteos de la purga del enlace temporal: solo números. */
export interface CareLinkMaintenanceResult {
  readonly linksPurged: number;
  readonly auditPurged: number;
}

const NO_CARE_LINK_PURGE: CareLinkMaintenanceResult = { linksPurged: 0, auditPurged: 0 };

/**
 * Purga del enlace temporal de cuidador (feature 015, T2055, REQ-ENL15-008, REQ-ENL15-009, D1, N-1): primero escribe la traza `EXPIRED` de los enlaces vencidos (vencer genera traza, idempotente); después purga por lotes, cada lote en
 * UNA transacción e idempotente, los enlaces ya no activos a `CARE_LINK_PURGE_DAYS` desde `min(expires_at, revoked_at)`: sustituye `performed_by_label` por «Cuidador temporal», pone `performed_by_link_id` en NULL y borra el enlace;
 * por último borra la traza con más de `CARE_LINK_AUDIT_RETENTION_DAYS`. El reloj es el del servidor (`America/Bogota` solo para el día civil, NFR-015-004). Nunca lanza: la siguiente pasada lo reintenta.
 */
export async function purgeCareLinkData(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<CareLinkMaintenanceResult> {
  try {
    const now = deps.clock.nowIsoTimestamp();
    await deps.uow.runInTransaction((r) => r.careLinkAudit.recordExpired(now));
    // Reutiliza el módulo de dominio (lotes, anonimización y borrado en una transacción por lote); cada puerto recibe el `RepositorySet` de esa transacción.
    const { purged: linksPurged } = await purgeDueCareLinks(
      {
        transaction: (fn) => deps.uow.runInTransaction((r) => fn(r)),
        listDueLinkIds: (tx, input) => (tx as RepositorySet).careLinks.listPurgeableIds(shiftIsoTimestamp(input.now, -input.purgeDays * DAY_MS), input.limit),
        anonymizeEntriesOfLinks: async (tx, linkIds, label) => {
          await (tx as RepositorySet).careLog.anonymizeLinkAuthorship(linkIds, label);
        },
        deleteLinks: (tx, linkIds) => (tx as RepositorySet).careLinks.deleteByIds(linkIds),
      },
      { now, purgeDays: CARE_LINK_PURGE_DAYS, batchSize: CARE_LINK_PURGE_BATCH },
    );
    const auditPurged = await deps.uow.runInTransaction((r) => r.careLinkAudit.purgeBefore(shiftIsoTimestamp(now, -CARE_LINK_AUDIT_RETENTION_DAYS * DAY_MS)));
    return { linksPurged, auditPurged };
  } catch (error) {
    reportMaintenanceFailure('purgeCareLinkData', error);
    return NO_CARE_LINK_PURGE;
  }
}

/**
 * Purga diaria de `promo_visits` (feature 015, Bloque G, T2093; VR-3, REQ-PUB15-004, NFR-015-004): borra las filas con `day < hoy_Bogotá − PROMO_VISITS_RETENTION_DAYS` (400; se conserva `hoy − 400`). El día de hoy es el civil de
 * `America/Bogota` con el reloj del servidor. Idempotente; nunca lanza (la siguiente pasada lo reintenta). Devuelve cuántas filas borró.
 * @implements REQ-PUB15-004, NFR-015-004
 */
export async function purgePromoVisits(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const cutoff = shiftIsoTimestamp(`${deps.clock.todayIsoDate()}T00:00:00.000Z`, -PROMO_VISITS_RETENTION_DAYS * DAY_MS).slice(0, 10);
    return await deps.uow.runInTransaction((r) => r.promoVisits.purgeBefore(cutoff));
  } catch (error) {
    reportMaintenanceFailure('purgePromoVisits', error);
    return 0;
  }
}

/**
 * Ejecuta una pasada de mantenimiento con el reloj de la aplicación; sin almacenamiento con purga devuelve ceros. Con medios conectados recorre también
 * la cola de borrado y entrega su resultado a `onMediaQueue` (la respuesta de `/internal/maintenance` conserva sus 5 conteos).
 */
/**
 * Purga de notificaciones (feature 016, Bloque G, T2281; `REQ-RET16-001`, `REQ-RET16-002`, `NFR-016-004`): borra las VENCIDAS con el predicado único de `Q16-01` = A (`created_at < now−60d OR read_at < now−30d`, salvo
 * `ACTION_REQUIRED` con fuente abierta) por lotes de `NOTIFICATION_PURGE_BATCH`, cada lote en SU PROPIA UoW con `lock_timeout` corto (nunca una UoW global: PostgreSQL toma el candado asesor global en toda escritura,
 * `EDGE-016-032`). Idempotente. El fallo de un lote (p. ej. `55P03`) no lanza: termina la pasada y reintenta en la siguiente. No suma a los 5 conteos del contrato 003 ni escribe auditoría (`INV-AUD-001`). Devuelve cuántas borró.
 *
 * @implements REQ-RET16-001, REQ-RET16-002, NFR-016-004, EDGE-016-012, EDGE-016-032, SC-016-019, SC-016-020
 */
export async function purgeExpiredNotifications(deps: Pick<ApplicationDeps, 'uow' | 'clock'> & Partial<Pick<ApplicationDeps, 'structuredLog'>>): Promise<number> {
  const now = deps.clock.nowIsoTimestamp();
  let total = 0;
  for (;;) {
    let deleted: number;
    try {
      deleted = await deps.uow.runInTransaction((r) => r.notifications.purgeExpired(now, NOTIFICATION_PURGE_BATCH), { lockTimeoutMs: NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS });
    } catch {
      deps.structuredLog?.warn('notification.purge_batch_failed', {}); // sin identificadores; el lote se reintenta en la próxima pasada
      return total;
    }
    total += deleted;
    if (deleted < NOTIFICATION_PURGE_BATCH) return total;
  }
}

/** Registra solo el nombre del error (nunca identificadores ni mensajes) y sigue: el barrido se reintenta en la próxima pasada. */
const logEmergencyMaintenanceFailure = (error: unknown): null => {
  console.error(`[maintenance] barrido de la ficha QR falló (${error instanceof Error ? error.name : 'Unknown'}); se reintenta en la próxima pasada`);
  return null;
};

export async function runMaintenance(
  deps: Pick<ApplicationDeps, 'uow' | 'clock' | 'media' | 'adminDelegateRetention'> & Partial<Pick<ApplicationDeps, 'admin'>>,
  onMediaQueue?: (result: MediaQueueResult) => void,
): Promise<MaintenanceCounts> {
  // Bloque B (#23) ANTES de la cola de medios: contadores por IP (25 h), vencimiento de disputas (60 d), evidencia vencida (365 d desde `closed_at`: filas físicas + claves a la cola en una unidad, SC-012-118)
  // y barrido de huérfanos del área de espera (24 h). La cola de medios que sigue borra los objetos. Nunca lanzan.
  await purgeIpRateEvents(deps);
  await expireLapsedDisputes(deps).catch(() => 0);
  await purgeExpiredDisputeEvidence(deps).catch(() => 0);
  await sweepOrphanDisputeEvidence(deps);
  if ((deps as Partial<ApplicationDeps>).ids !== undefined) await executeDueDisputeDecisions(deps as unknown as ApplicationDeps).catch(() => 0);
  const queue = await runMediaQueueMaintenance(deps);
  if (deps.media !== undefined) onMediaQueue?.(queue);
  await purgeShareData(deps);
  await purgeSceneData(deps);
  await purgeAiAssistantTurns(deps); // 022 E1 (REQ-IAD22-017): barrido diario del historial del asistente (> D dias); nunca lanza
  await purgeUserExistenceTrace(deps); // 023 (Bloque C, T3574, REQ-USR23-005): traza de usuarios con baja de mas de 36 meses (reserva del nombre 30 dias; historial/purga 36 meses); solo conteo
  await purgeAiUsage(deps); // 022 (T3268, REQ-IAD22-007): retencion de 62 dias de ai_usage (solo contadores); solo conteo
  await purgeExpiredSuggestions(deps); // 022 (T3316, D22-14): retencion de 12 meses de sugerencias y grupos sin autores; nunca lanza
  await purgeSceneEmailQuota(deps); // 017 (AD-17-30, opcion A): ventanas vencidas de la cuota por correo
  await purgeDelegateData(deps);
  await purgeAdminCredentialData(deps); // 021 (H-RAMA-021O-03): sesiones e intentos caducados del acceso con contrasena
  await purgeOwnershipData(deps);
  await purgeAdminNotificationReads(deps); // 021 (T3162): lecturas de la campana de /admin con evento de mas de 90 dias; solo conteo
  await purgeEmailInvitations(deps); // 021 (D-A): caducidad de 30 días de las invitaciones de hogar por correo; solo conteo
  await purgeFinderContacts(deps); // 023 G (T3655, REQ-QRC23-004): contactos del lector del QR vencidos (45 días) y claves del limitador de más de 2 h; solo conteos
  await purgeEmailInvitationRows(deps); // 023 F: retención de email_invitations (plazo = invitations.email.ttl_days) y de email_verification_tokens; solo conteos
  await purgeNotificationEmailDispatch(deps); // 023 F R3: reservas de envío de correo de notificaciones con más de 45 días; solo un conteo
  await purgeEmailLists(deps); // 023 F R4: bajas de Novedades y direcciones suprimidas con 24 meses sin eventos; solo conteos
  await purgePasswordResetTokens(deps); // 023 F R1: retención de password_reset_tokens (7 días); solo un conteo
  await sweepCareActionPhotoDays(deps); // 023 I (0.2.0, REQ-FOT23-003): sin purga de fotos; solo los contadores diarios de mas de 2 dias; solo un conteo
  await purgeCareData(deps);
  await purgeCareLinkData(deps);
  await purgePromoVisits(deps);
  // Feature 016 (Bloque G, T2281; REQ-RET16-001): purga de notificaciones vencidas ANTES del barrido (así el barrido, con su ventana fija de 14 días, nunca recrea lo purgado, EDGE-016-029). Una UoW por lote; nunca lanza.
  await purgeExpiredNotifications(deps).catch(() => 0);
  // Feature 016 (Bloque C, T2234; REQ-EMI16-008): barrido de notificaciones (rutina vencida, enlace por vencer, reconciliación de reclamaciones). Una UoW por lote, idempotente, sin cambiar los 5 conteos; nunca lanza.
  if ((deps as Partial<ApplicationDeps>).ids !== undefined && (deps as Partial<ApplicationDeps>).auditIds !== undefined) await runNotificationSweep(deps as unknown as ApplicationDeps).catch(() => null);
  // Feature 012 (Bloque D, #32): barrido de la ficha QR (consentimientos en espera vencidos, reconciliación, historial de 90 días, topes QR_*) y recálculo idempotente de `phone_hmac` tras una rotación de clave. Solo con la ficha configurada; nunca lanzan.
  if ((deps as Partial<ApplicationDeps>).emergency !== undefined && (deps as Partial<ApplicationDeps>).ids !== undefined) {
    await new RunEmergencyMaintenanceUseCase(deps as unknown as ApplicationDeps).execute().catch(logEmergencyMaintenanceFailure);
    await new RotatePhoneHmacKeyUseCase(deps as unknown as ApplicationDeps).execute().catch(logEmergencyMaintenanceFailure);
  }
  if (deps.uow.purgeExpired === undefined) return NO_PURGE;
  return deps.uow.purgeExpired(maintenanceCutoffs(deps.clock.nowIsoTimestamp()));
}
