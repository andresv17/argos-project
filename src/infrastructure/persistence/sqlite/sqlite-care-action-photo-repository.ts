/**
 * Repositorio SQLite de `care_action_photos` y `care_action_photo_daily` (023, Bloque I, T3693; migracion 0078). Mismo contrato que PostgreSQL y memoria. SQL siempre parametrizado.
 *
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005
 */
import type { CareActionPhotoRecord, CareActionPhotoRepositoryPort, CareActionRef } from '../../../application/ports/care-action-photo.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

type Row = Record<string, unknown>;
const text = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

export const CARE_ACTION_PHOTO_COLUMNS = 'id, care_log_entry_id, pet_id, object_key, mime, size_bytes, uploaded_by_kind, care_access_ref, uploaded_by_user_id, uploaded_by_link_id, created_at, hard_purge_at';
export const toCareActionPhoto = (r: Row): CareActionPhotoRecord => ({
  id: String(r['id']),
  careLogEntryId: String(r['care_log_entry_id']),
  petId: String(r['pet_id']),
  objectKey: String(r['object_key']),
  mime: String(r['mime']),
  sizeBytes: Number(r['size_bytes']),
  uploadedBy: r['uploaded_by_kind'] === 'LINK' ? 'LINK' : 'ACCOUNT',
  careAccessRef: String(r['care_access_ref']),
  uploadedByUserId: text(r['uploaded_by_user_id']),
  uploadedByLinkId: text(r['uploaded_by_link_id']),
  createdAt: String(r['created_at']),
  purgeAfter: String(r['hard_purge_at']),
});
export const ACTION_REF_SELECT = 'SELECT e.id AS id, r.pet_id AS pet_id, e.status AS status, e.performed_by_user_id AS performed_by_user_id, e.performed_by_link_id AS performed_by_link_id, e.performed_at AS performed_at, e.reverted_at AS reverted_at FROM care_log_entries e JOIN care_routines r ON r.id = e.routine_id';
export const toActionRef = (r: Row): CareActionRef => ({
  id: String(r['id']),
  petId: String(r['pet_id']),
  status: r['status'] === 'SKIPPED' ? 'SKIPPED' : 'DONE',
  performedByUserId: text(r['performed_by_user_id']),
  performedByLinkId: text(r['performed_by_link_id']),
  performedAt: String(r['performed_at']),
  revertedAt: text(r['reverted_at']),
});

export function sqliteCareActionPhotoRepository(db: SqliteDatabase): CareActionPhotoRepositoryPort {
  const ref = db.prepare<[string], Row>(`${ACTION_REF_SELECT} WHERE e.id = ?`);
  const byAction = db.prepare<[string], Row>(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE care_log_entry_id = ?`);
  const insert = db.prepare(`INSERT INTO care_action_photos (${CARE_ACTION_PHOTO_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const live = db.prepare<[string, string, number], Row>(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE pet_id = ? AND hard_purge_at > ? ORDER BY created_at DESC, id DESC LIMIT ?`);
  const byKey = db.prepare<[string], Row>('SELECT 1 AS one FROM care_action_photos WHERE object_key = ?');
  const capLink = db.prepare('UPDATE care_action_photos SET hard_purge_at = ? WHERE uploaded_by_link_id = ? AND hard_purge_at > ?');
  const capUser = db.prepare('UPDATE care_action_photos SET hard_purge_at = ? WHERE uploaded_by_user_id = ? AND pet_id = ? AND hard_purge_at > ?');
  const keysByUser = db.prepare<[string], Row>('SELECT object_key FROM care_action_photos WHERE uploaded_by_user_id = ? ORDER BY object_key');
  const due = db.prepare<[string, number], Row>(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE hard_purge_at <= ? ORDER BY hard_purge_at ASC, id ASC LIMIT ?`);
  const dayCount = db.prepare<[string, string], Row>('SELECT uploaded FROM care_action_photo_daily WHERE scope = ? AND day = ?');
  const bump = db.prepare('INSERT INTO care_action_photo_daily (scope, day, uploaded) VALUES (?, ?, 1) ON CONFLICT (scope, day) DO UPDATE SET uploaded = uploaded + 1 WHERE uploaded < ?');
  const purgeDays = db.prepare('DELETE FROM care_action_photo_daily WHERE day < ?');
  return {
    async findActionRef(actionId) {
      const row = ref.get(actionId);
      return row === undefined ? null : toActionRef(row);
    },
    async findByAction(actionId) {
      const row = byAction.get(actionId);
      return row === undefined ? null : toCareActionPhoto(row);
    },
    async insert(r) {
      insert.run(r.id, r.careLogEntryId, r.petId, r.objectKey, r.mime, r.sizeBytes, r.uploadedBy, r.careAccessRef, r.uploadedByUserId, r.uploadedByLinkId, r.createdAt, r.purgeAfter);
    },
    async listLiveByPet(petId, now, actionIds, limit) {
      const rows = live.all(petId, now, actionIds === null ? limit : 1000).map(toCareActionPhoto);
      const wanted = actionIds === null ? null : new Set(actionIds);
      return (wanted === null ? rows : rows.filter((r) => wanted.has(r.careLogEntryId))).slice(0, limit);
    },
    async existsByObjectKey(objectKey) {
      return byKey.get(objectKey) !== undefined;
    },
    async capPurgeForLink(linkId, at) {
      return Number(capLink.run(at, linkId, at).changes);
    },
    async capPurgeForUserOnPet(userId, petId, at) {
      return Number(capUser.run(at, userId, petId, at).changes);
    },
    async listObjectKeysByUser(userId) {
      return keysByUser.all(userId).map((r) => String(r['object_key']));
    },
    async listDue(now, limit) {
      return due.all(now, limit).map(toCareActionPhoto);
    },
    async deleteByIds(ids) {
      let n = 0;
      for (const id of ids) n += Number(db.prepare('DELETE FROM care_action_photos WHERE id = ?').run(id).changes);
      return n;
    },
    async uploadedOnDay(scope, day) {
      const row = dayCount.get(scope, day);
      return row === undefined ? 0 : Number(row['uploaded']);
    },
    async bumpDay(scope, day, limit) {
      return bump.run(scope, day, limit ?? 2_147_483_647).changes > 0; // atomico: sin cupo no cambia ninguna fila
    },
    async purgeDaysBefore(dayExclusive) {
      return Number(purgeDays.run(dayExclusive).changes);
    },
  };
}
