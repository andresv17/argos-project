/**
 * Repositorios en memoria del enlace temporal de cuidador (Feature 015, Bloque E, GH #90; T2055). Mismas reglas observables que SQLite y PostgreSQL: UNIQUE de `token_hash`, FK a la rutina del opt-in, traza idempotente por (enlace, evento)
 * y estado derivado. Las cascadas de mascota, cuenta y rutina las aplica `in-memory-unit-of-work.ts`.
 *
 * @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, REQ-ENL15-009, INV-ENL15-003, ADR-015-07, NFR-015-002, MAG-E-01
 */
import type {
  CareLinkAuditRecord,
  CareLinkAuditRepositoryPort,
  CareLinkRecord,
  CareLinkRepositoryPort,
  CareLinkRoutineOptInRecord,
  CareLinkRoutineOptInRepositoryPort,
} from '../../../application/ports/care-link.port.ts';
import type { CareMemoryState } from './in-memory-care-repositories.ts';
import type { CareActionPhotoMemoryState } from './in-memory-care-action-photo-repository.ts';

const copy = <T>(value: T): T => structuredClone(value);
const unique = (message: string): Error => Object.assign(new Error(message), { code: 'SQLITE_CONSTRAINT_UNIQUE' });
const isActive = (l: CareLinkRecord, now: string): boolean => l.revokedAt === null && l.expiresAt > now;

export function memoryCareLinkRepository(state: CareMemoryState): CareLinkRepositoryPort {
  const rows = (): CareLinkRecord[] => (state.careLinks ??= []);
  const revokeWhere = (predicate: (l: CareLinkRecord) => boolean, r: { revokedAt: string; revokedByUserId: string | null; reason: string }): CareLinkRecord[] => {
    const revoked: CareLinkRecord[] = [];
    state.careLinks = rows().map((l) => {
      if (!predicate(l)) return l;
      const next = { ...l, revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, revokeReason: r.reason as CareLinkRecord['revokeReason'], version: l.version + 1 };
      revoked.push(copy(next));
      return next;
    });
    return revoked.sort((a, b) => a.id.localeCompare(b.id));
  };
  return {
    async insert(row) {
      if (rows().some((l) => l.id === row.id)) throw unique('UNIQUE constraint failed: care_links.id');
      if (rows().some((l) => l.tokenHash === row.tokenHash)) throw unique('UNIQUE constraint failed: care_links.token_hash');
      rows().push(copy(row));
    },
    async findById(petId, id) {
      const found = rows().find((l) => l.id === id && l.petId === petId);
      return found === undefined ? null : copy(found);
    },
    async findByTokenHash(tokenHash) {
      const found = rows().find((l) => l.tokenHash === tokenHash);
      return found === undefined ? null : copy(found);
    },
    async listByPet(petId) {
      return copy(rows().filter((l) => l.petId === petId).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)));
    },
    async countActive(petId, now) {
      return rows().filter((l) => l.petId === petId && isActive(l, now)).length;
    },
    async revoke(petId, id, r) {
      return revokeWhere((l) => l.id === id && l.petId === petId && l.revokedAt === null, { revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, reason: r.reason }).length > 0;
    },
    async revokeActiveOfCreatorOnPet(petId, userId, r) {
      return revokeWhere((l) => l.petId === petId && l.createdByUserId === userId && isActive(l, r.revokedAt), { revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, reason: r.reason });
    },
    async revokeActiveOfCreator(userId, r, now) {
      return revokeWhere((l) => l.createdByUserId === userId && isActive(l, now), { revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, reason: r.reason });
    },
    async revokeActiveOfPet(petId, r, now) {
      return revokeWhere((l) => l.petId === petId && isActive(l, now), { revokedAt: r.revokedAt, revokedByUserId: r.revokedByUserId, reason: r.reason });
    },
    async listPurgeableIds(cutoff, limit) {
      const base = (l: CareLinkRecord): string => (l.revokedAt !== null && l.revokedAt < l.expiresAt ? l.revokedAt : l.expiresAt);
      return rows().filter((l) => base(l) <= cutoff).map((l) => l.id).sort().slice(0, limit);
    },
    async deleteByIds(ids) {
      const gone = new Set(ids);
      const before = rows().length;
      state.careLinks = rows().filter((l) => !gone.has(l.id));
      // Como ON DELETE SET NULL de `care_action_photos.uploaded_by_link_id` (023 I, 0.2.0: la foto sobrevive a la purga del enlace).
      const photoState = state as CareMemoryState & CareActionPhotoMemoryState;
      if (photoState.careActionPhotos !== undefined) photoState.careActionPhotos = photoState.careActionPhotos.map((p) => (p.uploadedByLinkId !== null && gone.has(p.uploadedByLinkId) ? { ...p, uploadedByLinkId: null } : p));
      // Como ON DELETE SET NULL de `care_log_entries.performed_by_link_id` y `reverted_by_link_id`.
      if (state.careLog !== undefined) {
        state.careLog = state.careLog.map((e) =>
          (e.performedByLinkId !== undefined && e.performedByLinkId !== null && gone.has(e.performedByLinkId)) || (e.revertedByLinkId !== undefined && e.revertedByLinkId !== null && gone.has(e.revertedByLinkId))
            ? { ...e, performedByLinkId: e.performedByLinkId !== undefined && e.performedByLinkId !== null && gone.has(e.performedByLinkId) ? null : e.performedByLinkId, revertedByLinkId: e.revertedByLinkId !== undefined && e.revertedByLinkId !== null && gone.has(e.revertedByLinkId) ? null : e.revertedByLinkId }
            : e,
        );
      }
      return before - state.careLinks.length;
    },
  };
}

export function memoryCareLinkRoutineOptInRepository(state: CareMemoryState): CareLinkRoutineOptInRepositoryPort {
  const rows = (): CareLinkRoutineOptInRecord[] => (state.careLinkOptIns ??= []);
  return {
    async enable(row) {
      if (!(state.careRoutines ?? []).some((r) => r.id === row.routineId)) throw new Error('FOREIGN KEY constraint failed: care_link_routine_optins.routine_id');
      if (rows().some((o) => o.routineId === row.routineId)) return;
      rows().push(copy(row));
    },
    async disable(routineId) {
      const before = rows().length;
      state.careLinkOptIns = rows().filter((o) => o.routineId !== routineId);
      return state.careLinkOptIns.length < before;
    },
    async find(routineId) {
      const found = rows().find((o) => o.routineId === routineId);
      return found === undefined ? null : copy(found);
    },
    async listByPet(petId) {
      const mine = new Set((state.careRoutines ?? []).filter((r) => r.petId === petId).map((r) => r.id));
      return copy(rows().filter((o) => mine.has(o.routineId)).sort((a, b) => a.enabledAt.localeCompare(b.enabledAt) || a.routineId.localeCompare(b.routineId)));
    },
  };
}

export function memoryCareLinkAuditRepository(state: CareMemoryState): CareLinkAuditRepositoryPort {
  const rows = (): CareLinkAuditRecord[] => (state.careLinkAudit ??= []);
  return {
    async record(row) {
      if (rows().some((a) => a.linkId === row.linkId && a.event === row.event)) return;
      rows().push(copy(row));
    },
    async recordExpired(now) {
      let written = 0;
      for (const l of state.careLinks ?? []) {
        if (l.revokedAt !== null || l.expiresAt > now || rows().some((a) => a.linkId === l.id && a.event === 'EXPIRED')) continue;
        rows().push({ linkId: l.id, event: 'EXPIRED', petId: l.petId, actorUserId: null, occurredAt: l.expiresAt, expiresAt: l.expiresAt, revokeReason: null });
        written += 1;
      }
      return written;
    },
    async listByLink(linkId) {
      return copy(rows().filter((a) => a.linkId === linkId).sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.event.localeCompare(b.event)));
    },
    async purgeBefore(before) {
      const count = rows().length;
      state.careLinkAudit = rows().filter((a) => a.occurredAt >= before);
      return count - state.careLinkAudit.length;
    },
  };
}
