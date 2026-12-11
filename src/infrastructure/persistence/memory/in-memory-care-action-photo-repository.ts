/**
 * Repositorio en memoria de `care_action_photos` y `care_action_photo_daily` (023, Bloque I, T3693): mismas reglas observables que SQLite y PostgreSQL (UNIQUE por accion y por clave, FK a la accion).
 *
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005
 */
import type { CareActionPhotoRecord, CareActionPhotoRepositoryPort } from '../../../application/ports/care-action-photo.port.ts';
import type { CareLogRecord } from '../../../application/ports/care.port.ts';

export interface CareActionPhotoMemoryState {
  careActionPhotos?: CareActionPhotoRecord[] | undefined;
  careActionPhotoDays?: Array<{ scope: string; day: string; uploaded: number }> | undefined;
  careLog?: CareLogRecord[] | undefined;
}

const constraint = (message: string): Error => Object.assign(new Error(message), { code: 'SQLITE_CONSTRAINT' });

export function memoryCareActionPhotoRepository(state: CareActionPhotoMemoryState): CareActionPhotoRepositoryPort {
  const rows = (): CareActionPhotoRecord[] => (state.careActionPhotos ??= []);
  const byRecency = (a: CareActionPhotoRecord, b: CareActionPhotoRecord): number => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1);
  return {
    async findActionRef(actionId) {
      const e = (state.careLog ?? []).find((r) => r.id === actionId);
      return e === undefined
        ? null
        : { id: e.id, petId: e.petId, status: e.status, performedByUserId: e.performedByUserId, performedByLinkId: e.performedByLinkId ?? null, performedAt: e.performedAt, revertedAt: e.revertedAt };
    },
    async findByAction(actionId) {
      const found = rows().find((r) => r.careLogEntryId === actionId);
      return found === undefined ? null : { ...found };
    },
    async insert(record) {
      if (!(state.careLog ?? []).some((e) => e.id === record.careLogEntryId)) throw constraint('FOREIGN KEY constraint failed: care_action_photos.care_log_entry_id');
      if (rows().some((r) => r.careLogEntryId === record.careLogEntryId)) throw constraint('UNIQUE constraint failed: care_action_photos.care_log_entry_id');
      if (rows().some((r) => r.id === record.id || r.objectKey === record.objectKey)) throw constraint('UNIQUE constraint failed: care_action_photos.id');
      if (record.sizeBytes < 1 || record.sizeBytes > 2_097_152 || !['image/jpeg', 'image/png', 'image/webp'].includes(record.mime)) throw constraint('CHECK constraint failed: care_action_photos');
      const accountOk = record.uploadedBy === 'ACCOUNT' && record.uploadedByUserId !== null && record.uploadedByLinkId === null;
      const linkOk = record.uploadedBy === 'LINK' && record.uploadedByLinkId !== null && record.uploadedByUserId === null;
      if (!accountOk && !linkOk) throw constraint('CHECK constraint failed: care_action_photos');
      state.careActionPhotos = [...rows(), { ...record }];
    },
    async listLiveByPet(petId, now, actionIds, limit) {
      const wanted = actionIds === null ? null : new Set(actionIds);
      return rows()
        .filter((r) => r.petId === petId && r.purgeAfter > now && (wanted === null || wanted.has(r.careLogEntryId)))
        .sort(byRecency)
        .slice(0, limit)
        .map((r) => ({ ...r }));
    },
    async existsByObjectKey(objectKey) {
      return rows().some((r) => r.objectKey === objectKey);
    },
    async capPurgeForLink(linkId, at) {
      let changed = 0;
      state.careActionPhotos = rows().map((r) => {
        if (r.uploadedByLinkId !== linkId || r.purgeAfter <= at) return r;
        changed += 1;
        return { ...r, purgeAfter: at };
      });
      return changed;
    },
    async capPurgeForUserOnPet(userId, petId, at) {
      let changed = 0;
      state.careActionPhotos = rows().map((r) => {
        if (r.uploadedByUserId !== userId || r.petId !== petId || r.purgeAfter <= at) return r;
        changed += 1;
        return { ...r, purgeAfter: at };
      });
      return changed;
    },
    async listObjectKeysByUser(userId) {
      return rows().filter((r) => r.uploadedByUserId === userId).map((r) => r.objectKey).sort();
    },
    async listDue(now, limit) {
      return rows()
        .filter((r) => r.purgeAfter <= now)
        .sort((a, b) => (a.purgeAfter === b.purgeAfter ? (a.id < b.id ? -1 : 1) : a.purgeAfter < b.purgeAfter ? -1 : 1))
        .slice(0, limit)
        .map((r) => ({ ...r }));
    },
    async deleteByIds(ids) {
      const gone = new Set(ids);
      const before = rows().length;
      state.careActionPhotos = rows().filter((r) => !gone.has(r.id));
      return before - state.careActionPhotos.length;
    },
    async uploadedOnDay(scope, day) {
      return (state.careActionPhotoDays ?? []).find((d) => d.scope === scope && d.day === day)?.uploaded ?? 0;
    },
    async bumpDay(scope, day, limit) {
      const days = (state.careActionPhotoDays ??= []);
      const row = days.find((d) => d.scope === scope && d.day === day);
      if (row === undefined) days.push({ scope, day, uploaded: 1 });
      else if (limit !== undefined && row.uploaded >= limit) return false;
      else row.uploaded += 1;
      return true;
    },
    async purgeDaysBefore(dayExclusive) {
      const before = (state.careActionPhotoDays ?? []).length;
      state.careActionPhotoDays = (state.careActionPhotoDays ?? []).filter((d) => d.day >= dayExclusive);
      return before - state.careActionPhotoDays.length;
    },
  };
}
