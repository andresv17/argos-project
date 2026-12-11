/**
 * Repositorio PostgreSQL de `care_action_photos` y `care_action_photo_daily` (023, Bloque I, T3693; migracion 0074). Mismo contrato que SQLite y memoria. SQL siempre parametrizado con `$n`.
 *
 * @implements REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005
 */
import type { CareActionPhotoRepositoryPort } from '../../../application/ports/care-action-photo.port.ts';
import { ACTION_REF_SELECT, CARE_ACTION_PHOTO_COLUMNS, toActionRef, toCareActionPhoto } from '../sqlite/sqlite-care-action-photo-repository.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresCareActionPhotoRepository(client: PoolClientLike): CareActionPhotoRepositoryPort {
  return {
    async findActionRef(actionId) {
      const { rows } = await client.query(`${ACTION_REF_SELECT} WHERE e.id = $1`, [actionId]);
      return rows[0] === undefined ? null : toActionRef(rows[0]);
    },
    async findByAction(actionId) {
      const { rows } = await client.query(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE care_log_entry_id = $1`, [actionId]);
      return rows[0] === undefined ? null : toCareActionPhoto(rows[0]);
    },
    async insert(r) {
      await client.query(`INSERT INTO care_action_photos (${CARE_ACTION_PHOTO_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`, [
        r.id, r.careLogEntryId, r.petId, r.objectKey, r.mime, r.sizeBytes, r.uploadedBy, r.careAccessRef, r.uploadedByUserId, r.uploadedByLinkId, r.createdAt, r.purgeAfter,
      ]);
    },
    async listLiveByPet(petId, now, actionIds, limit) {
      if (actionIds === null) {
        const { rows } = await client.query(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE pet_id = $1 AND hard_purge_at > $2 ORDER BY created_at DESC, id DESC LIMIT $3`, [petId, now, limit]);
        return rows.map(toCareActionPhoto);
      }
      const { rows } = await client.query(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE pet_id = $1 AND hard_purge_at > $2 AND care_log_entry_id = ANY($3::text[]) ORDER BY created_at DESC, id DESC LIMIT $4`, [petId, now, [...actionIds], limit]);
      return rows.map(toCareActionPhoto);
    },
    async existsByObjectKey(objectKey) {
      const { rows } = await client.query('SELECT 1 AS one FROM care_action_photos WHERE object_key = $1', [objectKey]);
      return rows[0] !== undefined;
    },
    async capPurgeForLink(linkId, at) {
      const result = await client.query('UPDATE care_action_photos SET hard_purge_at = $1 WHERE uploaded_by_link_id = $2 AND hard_purge_at > $1', [at, linkId]);
      return result.rowCount ?? 0;
    },
    async capPurgeForUserOnPet(userId, petId, at) {
      const result = await client.query('UPDATE care_action_photos SET hard_purge_at = $1 WHERE uploaded_by_user_id = $2 AND pet_id = $3 AND hard_purge_at > $1', [at, userId, petId]);
      return result.rowCount ?? 0;
    },
    async listObjectKeysByUser(userId) {
      const { rows } = await client.query('SELECT object_key FROM care_action_photos WHERE uploaded_by_user_id = $1 ORDER BY object_key', [userId]);
      return rows.map((r) => String(r['object_key']));
    },
    async listDue(now, limit) {
      const { rows } = await client.query(`SELECT ${CARE_ACTION_PHOTO_COLUMNS} FROM care_action_photos WHERE hard_purge_at <= $1 ORDER BY hard_purge_at ASC, id ASC LIMIT $2`, [now, limit]);
      return rows.map(toCareActionPhoto);
    },
    async deleteByIds(ids) {
      if (ids.length === 0) return 0;
      const result = await client.query('DELETE FROM care_action_photos WHERE id = ANY($1::text[])', [[...ids]]);
      return result.rowCount ?? 0;
    },
    async uploadedOnDay(scope, day) {
      const { rows } = await client.query('SELECT uploaded FROM care_action_photo_daily WHERE scope = $1 AND day = $2', [scope, day]);
      return rows[0] === undefined ? 0 : Number(rows[0]['uploaded']);
    },
    async bumpDay(scope, day, limit) {
      // Atomico: la fila del contador es el candado por ambito (usuario o enlace); el `WHERE` impide pasar del tope aunque dos subidas de mascotas distintas coincidan.
      const result = await client.query(
        'INSERT INTO care_action_photo_daily (scope, day, uploaded) VALUES ($1, $2, 1) ON CONFLICT (scope, day) DO UPDATE SET uploaded = care_action_photo_daily.uploaded + 1 WHERE care_action_photo_daily.uploaded < $3',
        [scope, day, limit ?? 2_147_483_647],
      );
      return (result.rowCount ?? 0) > 0;
    },
    async purgeDaysBefore(dayExclusive) {
      const result = await client.query('DELETE FROM care_action_photo_daily WHERE day < $1', [dayExclusive]);
      return result.rowCount ?? 0;
    },
  };
}
