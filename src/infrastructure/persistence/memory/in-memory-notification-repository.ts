/**
 * Repositorio en memoria de `notifications` (feature 016, Bloque B, T2222): mismas reglas observables que SQLite y PostgreSQL (NFR-016-002): `CHECK` replicados desde `notification-policy.ts`, claves foráneas
 * (destinatario, mascota, hogar y actor deben existir), idempotencia por (destinatario, `dedupe_key`), tope por destinatario, predicado de acceso único y predicado de vigencia único (Q16-01 = A) compartidos por
 * `list`, `summary`, `markRead` y `markAllRead`. Las cascadas por FK las ejecutan los repositorios de usuarios, mascotas y hogares (`in-memory-unit-of-work.ts`).
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-010, REQ-NOT16-011, REQ-EMI16-007, REQ-EMI16-010, INV-NOT16-002, NFR-016-002, SC-016-003, SC-016-027
 */
import type { OwnerRequestRecord, PetCoOwnerRecord } from '../../../application/ports/co-ownership.port.ts';
import type { CareLinkRecord } from '../../../application/ports/care-link.port.ts';
import type { CareRoutineRecord } from '../../../application/ports/care.port.ts';
import type { NotificationRecord, NotificationRepositoryPort } from '../../../application/ports/notification.port.ts';
import type { PetAssignmentRecord } from '../../../application/ports/repositories.port.ts';
import { NOTIFICATION_SWEEP_TYPES, isNotificationAlive, isOpenAction, notificationRowViolation, paramsWithoutActorName } from '../../../domain/notifications/notification-policy.ts';
import { NOTIFICATION_SWEEP_PROTECT_DAYS } from '../../../domain/platform/feature-016-limits.ts';
import { shiftIsoTimestamp } from '../../../domain/shared/date-utils.ts';

export interface NotificationMemoryState {
  /** `notifications` (feature 016); opcional: ausente = vacía. */
  notifications?: NotificationRecord[] | undefined;
  users: readonly { readonly id: string }[];
  pets: readonly { readonly id: string; readonly ownerUserId: string }[];
  households: readonly { readonly id: string }[];
  memberships: readonly { readonly userId: string; readonly householdId: string; readonly status: string }[];
  assignments: readonly PetAssignmentRecord[];
  coOwners?: PetCoOwnerRecord[] | undefined;
  /** `notification_preferences` (feature 016, T2252); opcional: ausente = vacía (todo activo). */
  notificationPreferences?: { userId: string; caregiver: boolean; activity: boolean; healthQr: boolean; updatedAt: string }[] | undefined;
  /** Fuentes del barrido (016, T2234): rutinas, enlaces temporales y solicitudes; opcionales (ausentes = vacías). */
  careRoutines?: CareRoutineRecord[] | undefined;
  careLinks?: CareLinkRecord[] | undefined;
  ownerRequests?: OwnerRequestRecord[] | undefined;
  /** Fechas de vencimiento de vacunas y desparasitaciones (016, T2243): fuente del barrido `DUE_SOON`; opcional (ausente = vacía). */
  records?: {
    readonly vaccinations: readonly { readonly petId: string; readonly nextBoosterAt?: string | null | undefined }[];
    readonly dewormings: readonly { readonly petId: string; readonly nextSuggestedDoseAt?: string | null | undefined }[];
  } | undefined;
}

const DAY_MS = 86_400_000;
const copy = <T>(value: T): T => structuredClone(value);
const constraint = (what: string): Error => new Error(`notifications: ${what} constraint failed`);

export function memoryNotificationRepository(state: NotificationMemoryState): NotificationRepositoryPort {
  const rows = (): NotificationRecord[] => (state.notifications ??= []);

  /** Predicado de acceso único (REQ-NOT16-010): lo que `JOIN`/`EXISTS` hacen en SQL. */
  const hasAccess = (n: NotificationRecord): boolean => {
    const activeHouseholds = (): Set<string> => new Set(state.memberships.filter((m) => m.userId === n.recipientUserId && m.status === 'ACTIVE').map((m) => m.householdId));
    if (n.petId !== null) {
      const pet = state.pets.find((p) => p.id === n.petId);
      if (pet === undefined) return false;
      const owner = pet.ownerUserId === n.recipientUserId || (state.coOwners ?? []).some((c) => c.petId === pet.id && c.userId === n.recipientUserId && c.status === 'ACTIVE');
      const viaHousehold = n.category === 'ACTIVITY' && state.assignments.some((a) => a.petId === pet.id && activeHouseholds().has(a.householdId));
      if (!owner && !viaHousehold) return false;
    }
    return n.householdId === null || activeHouseholds().has(n.householdId);
  };
  const visible = (n: NotificationRecord, recipientUserId: string, nowIso: string): boolean => n.recipientUserId === recipientUserId && isNotificationAlive(n, nowIso) && hasAccess(n);
  const newestFirst = (a: NotificationRecord, b: NotificationRecord): number => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.createdAt < b.createdAt ? 1 : -1);

  return {
    async insert(record, maxPerRecipient) {
      const violation = notificationRowViolation(record);
      if (violation !== null) throw constraint(`CHECK (${violation})`);
      if (!state.users.some((u) => u.id === record.recipientUserId)) throw constraint('FOREIGN KEY (recipient_user_id)');
      if (record.petId !== null && !state.pets.some((p) => p.id === record.petId)) throw constraint('FOREIGN KEY (pet_id)');
      if (record.householdId !== null && !state.households.some((h) => h.id === record.householdId)) throw constraint('FOREIGN KEY (household_id)');
      if (record.actorUserId !== null && !state.users.some((u) => u.id === record.actorUserId)) throw constraint('FOREIGN KEY (actor_user_id)');
      if (rows().some((n) => n.id === record.id)) throw constraint('PRIMARY KEY (id) UNIQUE');
      if (rows().some((n) => n.recipientUserId === record.recipientUserId && n.dedupeKey === record.dedupeKey)) return 'DUPLICATE';
      // Tope por destinatario (REQ-EMI16-010): primero la leída más antigua, luego la informativa no leída más antigua; nunca una ACTION_REQUIRED abierta.
      for (;;) {
        const mine = rows().filter((n) => n.recipientUserId === record.recipientUserId);
        if (mine.length < maxPerRecipient) break;
        const protectedSince = shiftIsoTimestamp(record.createdAt, -NOTIFICATION_SWEEP_PROTECT_DAYS * DAY_MS);
        const candidate = mine
          .filter((n) => !isOpenAction(n) && !((NOTIFICATION_SWEEP_TYPES as readonly string[]).includes(n.type) && n.createdAt >= protectedSince))
          .sort((a, b) => (a.readAt === null ? 1 : 0) - (b.readAt === null ? 1 : 0) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0))[0];
        if (candidate === undefined) {
          if (record.category === 'ACTION_REQUIRED') break; // la acota el límite del caso de uso de origen
          return 'CAP_REACHED';
        }
        state.notifications = rows().filter((n) => n.id !== candidate.id);
      }
      state.notifications = [...rows(), copy(record)];
      return 'CREATED';
    },
    async list({ recipientUserId, nowIso, section, limit, after }) {
      return copy(
        rows()
          .filter((n) => visible(n, recipientUserId, nowIso))
          .filter((n) => section === 'all' || (section === 'pending') === isOpenAction(n))
          .filter((n) => after === null || n.createdAt < after.createdAt || (n.createdAt === after.createdAt && n.id < after.id))
          .sort(newestFirst)
          .slice(0, limit),
      );
    },
    async summary(recipientUserId, nowIso) {
      const mine = rows().filter((n) => visible(n, recipientUserId, nowIso));
      return {
        unread: mine.filter((n) => n.readAt === null).length,
        pendingAction: mine.filter(isOpenAction).length,
        attention: mine.filter((n) => n.readAt === null || isOpenAction(n)).length,
      };
    },
    async markRead(id, recipientUserId, nowIso) {
      const target = rows().find((n) => n.id === id && visible(n, recipientUserId, nowIso));
      if (target === undefined) return null;
      const updated: NotificationRecord = { ...target, readAt: target.readAt ?? nowIso };
      state.notifications = rows().map((n) => (n.id === id ? updated : n));
      return copy(updated);
    },
    async markAllRead(recipientUserId, nowIso) {
      let marked = 0;
      state.notifications = rows().map((n) => {
        if (n.readAt !== null || isOpenAction(n) || !visible(n, recipientUserId, nowIso)) return n;
        marked += 1;
        return { ...n, readAt: nowIso };
      });
      return marked;
    },
    async resolveBySource(sourceId, nowIso) {
      let resolved = 0;
      state.notifications = rows().map((n) => {
        if (n.sourceId !== sourceId || !isOpenAction(n)) return n;
        resolved += 1;
        return { ...n, resolvedAt: nowIso, readAt: n.readAt ?? nowIso };
      });
      return resolved;
    },
    async getPreferences(userId) {
      const row = (state.notificationPreferences ?? []).find((p) => p.userId === userId);
      return row === undefined ? { caregiver: true, activity: true, healthQr: true } : { caregiver: row.caregiver, activity: row.activity, healthQr: row.healthQr };
    },
    async putPreferences(userId, preferences, nowIso) {
      if (!state.users.some((u) => u.id === userId)) throw constraint('FOREIGN KEY (user_id)');
      const next = { userId, caregiver: preferences.caregiver, activity: preferences.activity, healthQr: preferences.healthQr, updatedAt: nowIso };
      state.notificationPreferences = [...(state.notificationPreferences ?? []).filter((p) => p.userId !== userId), next];
    },
    async purgeExpired(nowIso, limit) {
      const expired = rows().filter((n) => !isNotificationAlive(n, nowIso)).slice(0, limit);
      const gone = new Set(expired.map((n) => n.id));
      state.notifications = rows().filter((n) => !gone.has(n.id));
      return gone.size;
    },
    async deleteWithoutAccess(scope) {
      if (scope.recipientUserId === undefined && scope.petId === undefined && scope.householdId === undefined) throw new RangeError('El borrado por pérdida de acceso exige un alcance.');
      const inScope = (n: NotificationRecord): boolean =>
        (scope.recipientUserId === undefined || n.recipientUserId === scope.recipientUserId) && (scope.petId === undefined || n.petId === scope.petId) && (scope.householdId === undefined || n.householdId === scope.householdId);
      const before = rows().length;
      state.notifications = rows().filter((n) => !inScope(n) || hasAccess(n));
      return before - rows().length;
    },
    async deleteByDedupeKey(dedupeKey) {
      const before = rows().length;
      state.notifications = rows().filter((n) => n.dedupeKey !== dedupeKey);
      return before - rows().length;
    },
    async anonymizeActor(actorUserId, label, householdId) {
      const assigned = householdId === null ? new Set<string>() : new Set(state.assignments.filter((a) => a.householdId === householdId).map((a) => a.petId));
      let changed = 0;
      state.notifications = rows().map((n) => {
        if (n.actorUserId !== actorUserId) return n;
        if (householdId !== null && n.householdId !== householdId && !(n.category === 'ACTIVITY' && n.petId !== null && assigned.has(n.petId))) return n;
        changed += 1;
        return { ...n, params: paramsWithoutActorName(n.params, label) ?? n.params, actorUserId: null };
      });
      return changed;
    },
    async listAll() {
      return copy(rows()).sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
    },
    async sweepPetIdsWithActiveRoutines(afterPetId, limit) {
      const ids = new Set((state.careRoutines ?? []).filter((r) => r.active && r.effectiveTo === null && r.petId > (afterPetId ?? '')).map((r) => r.petId));
      return [...ids].sort().slice(0, limit);
    },
    async sweepLinksExpiring(fromExclusive, toInclusive, limit) {
      return (state.careLinks ?? [])
        .filter((l) => l.revokedAt === null && l.expiresAt > fromExclusive && l.expiresAt <= toInclusive)
        .sort((a, b) => (a.expiresAt === b.expiresAt ? (a.id < b.id ? -1 : 1) : a.expiresAt < b.expiresAt ? -1 : 1))
        .slice(0, limit)
        .map((l) => ({ id: l.id, petId: l.petId, createdByUserId: l.createdByUserId, expiresAt: l.expiresAt }));
    },
    async sweepPetIdsWithDueRecords(fromDate, toDate, afterPetId, limit) {
      const within = (date: string | null | undefined): boolean => typeof date === 'string' && date >= fromDate && date <= toDate;
      const ids = new Set<string>();
      for (const v of state.records?.vaccinations ?? []) if (within(v.nextBoosterAt)) ids.add(v.petId);
      for (const d of state.records?.dewormings ?? []) if (within(d.nextSuggestedDoseAt)) ids.add(d.petId);
      return [...ids].filter((id) => id > (afterPetId ?? '')).sort().slice(0, limit);
    },
    async sweepPendingChipClaimIds(createdSince, limit) {
      return (state.ownerRequests ?? [])
        .filter((r) => r.action === 'CLAIM_CO_OWNERSHIP' && r.status === 'PENDING' && r.createdAt >= createdSince)
        .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? -1 : 1) : a.createdAt < b.createdAt ? -1 : 1))
        .slice(0, limit)
        .map((r) => r.id);
    },
  };
}
