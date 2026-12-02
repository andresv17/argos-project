/**
 * Repositorios PostgreSQL de la escena (feature 006, T834; migración 0009), con paridad con SQLite (0013). SQL parametrizado `$n` sin interpolación.
 * `lockScene` toma `SELECT ... FOR UPDATE` de la fila de la escena, el último candado del orden propietario -> mascota -> hogar -> escena (ADR-006-07,
 * INV-ESC6-003). El compare-and-set de T1 y el claim son `UPDATE` condicionados cuyo `rowCount` decide; con 0 filas no se escribe nada más.
 *
 * @implements INV-ESC6-003, INV-ESC6-004, INV-ESC6-012, REQ-ESC6-012, REQ-ESC6-034, REQ-ESC6-036, EDGE-ESC6-016, EDGE-ESC6-033, REQ-PG-002, INV-ARCH-005
 */
import type { SceneConsentRepository, SceneRepository } from '../../../application/ports/scene-repositories.port.ts';
import {
  ATTEMPT_COLUMN_LIST as ATTEMPT_COLUMNS,
  CONSENT_COLUMN_LIST as CONSENT_COLUMNS,
  HOUSEHOLD_PHOTO_COLUMN_LIST as PHOTO_COLUMNS,
  SCENE_COLUMN_LIST as SCENE_COLUMNS,
  attemptValues,
  consentValues,
  householdPhotoValues,
  sceneValues,
  toAttemptRecord,
  toConsentRecord,
  toHouseholdPhotoRecord,
  toSceneRecord,
} from '../scene-row-mappers.ts';
import type { PoolClientLike } from './postgres-database.ts';

const placeholders = (columns: string): string => columns.split(', ').map((_c, i) => `$${i + 1}`).join(', ');

export function postgresSceneRepository(client: PoolClientLike): SceneRepository {
  return {
    async findById(sceneId) {
      const { rows } = await client.query(`SELECT ${SCENE_COLUMNS} FROM home_scenes WHERE id = $1`, [sceneId]);
      return rows[0] === undefined ? null : toSceneRecord(rows[0]);
    },
    async findByHouseholdId(householdId) {
      const { rows } = await client.query(`SELECT ${SCENE_COLUMNS} FROM home_scenes WHERE household_id = $1`, [householdId]);
      return rows[0] === undefined ? null : toSceneRecord(rows[0]);
    },
    async findByOwnerUserId(ownerUserId) {
      const { rows } = await client.query(`SELECT ${SCENE_COLUMNS} FROM home_scenes WHERE owner_user_id = $1`, [ownerUserId]);
      return rows[0] === undefined ? null : toSceneRecord(rows[0]);
    },
    async insert(scene) {
      const result = await client.query(`INSERT INTO home_scenes (${SCENE_COLUMNS}) VALUES (${placeholders(SCENE_COLUMNS)}) ON CONFLICT DO NOTHING`, sceneValues(scene));
      return result.rowCount === 1;
    },
    async lockScene(sceneId) {
      await client.query('SELECT id FROM home_scenes WHERE id = $1 FOR UPDATE', [sceneId]);
    },
    async beginGeneration({ sceneId, attempt, now, leaseExpiresAt }) {
      const result = await client.query(
        "UPDATE home_scenes SET run_state = 'generating', current_attempt_id = $1, lease_expires_at = $2, updated_at = $3 WHERE id = $4 AND (run_state IS NULL OR run_state = 'failed' OR (run_state = 'generating' AND lease_expires_at <= $3))",
        [attempt.id, leaseExpiresAt, now, sceneId],
      );
      if (result.rowCount !== 1) return false;
      await client.query('UPDATE scene_attempts SET idempotency_key_hash = NULL, idempotency_expires_at = NULL WHERE scene_id = $1 AND idempotency_key_hash IS NOT NULL', [sceneId]);
      await client.query(`INSERT INTO scene_attempts (${ATTEMPT_COLUMNS}) VALUES (${placeholders(ATTEMPT_COLUMNS)})`, attemptValues(attempt));
      return true;
    },
    async claimAttempt({ sceneId, attemptId, now, leaseExpiresAt }) {
      const result = await client.query("UPDATE scene_attempts SET phase = 'RUNNING', claimed_at = $1 WHERE id = $2 AND scene_id = $3 AND phase = 'PENDING'", [now, attemptId, sceneId]);
      if (result.rowCount !== 1) return false;
      await client.query("UPDATE home_scenes SET lease_expires_at = $1 WHERE id = $2 AND current_attempt_id = $3 AND run_state = 'generating'", [leaseExpiresAt, sceneId, attemptId]);
      return true;
    },
    async findAttemptById(attemptId) {
      const { rows } = await client.query(`SELECT ${ATTEMPT_COLUMNS} FROM scene_attempts WHERE id = $1`, [attemptId]);
      return rows[0] === undefined ? null : toAttemptRecord(rows[0]);
    },
    async findAttemptByIdempotencyKeyHash(hash) {
      const { rows } = await client.query(`SELECT ${ATTEMPT_COLUMNS} FROM scene_attempts WHERE idempotency_key_hash = $1`, [hash]);
      return rows[0] === undefined ? null : toAttemptRecord(rows[0]);
    },
    async expireLease(sceneId, now) {
      const { rows } = await client.query(
        "SELECT s.current_attempt_id AS current_attempt_id, a.result_object_id AS result_object_id FROM home_scenes s JOIN scene_attempts a ON a.id = s.current_attempt_id WHERE s.id = $1 AND s.run_state = 'generating' AND s.lease_expires_at <= $2",
        [sceneId, now],
      );
      const row = rows[0];
      if (row === undefined) return null;
      await client.query("UPDATE scene_attempts SET phase = 'DONE', outcome = 'FAILED', error_code = 'ERR-SCENE-LEASE-EXPIRED', finished_at = $1 WHERE id = $2 AND outcome IS NULL", [now, row['current_attempt_id']]);
      await client.query("UPDATE home_scenes SET run_state = 'failed', lease_expires_at = NULL, updated_at = $1 WHERE id = $2", [now, sceneId]);
      const closed = await client.query(`SELECT ${ATTEMPT_COLUMNS} FROM scene_attempts WHERE id = $1`, [row['current_attempt_id']]);
      return closed.rows[0] === undefined ? null : toAttemptRecord(closed.rows[0]);
    },
    async markProviderCall(attemptId, now, call) {
      await client.query('UPDATE scene_attempts SET provider_call_started_at = $1, provider_model = $2, provider_location = $3, provider_cost_micro_usd = $4 WHERE id = $5', [now, call.model, call.location, call.costMicroUsd ?? null, attemptId]);
    },
    async closeAttempt({ sceneId, attemptId, outcome, errorCode, degraded, now }) {
      const closed = await client.query("UPDATE scene_attempts SET phase = 'DONE', outcome = $1, error_code = $2, degraded = $3, finished_at = $4 WHERE id = $5 AND scene_id = $6 AND outcome IS NULL", [
        outcome,
        errorCode,
        degraded ? 1 : 0,
        now,
        attemptId,
        sceneId,
      ]);
      if (closed.rowCount !== 1) return false;
      if (outcome === 'FAILED') await client.query("UPDATE home_scenes SET run_state = 'failed', lease_expires_at = NULL, updated_at = $1 WHERE id = $2 AND current_attempt_id = $3", [now, sceneId, attemptId]);
      else await client.query('UPDATE home_scenes SET run_state = NULL, current_attempt_id = NULL, lease_expires_at = NULL, updated_at = $1 WHERE id = $2 AND current_attempt_id = $3', [now, sceneId, attemptId]);
      return true;
    },
    async publishImage({ sceneId, attemptId, image, degraded, consumedGenerations, quotaWindow, ownerUserIds, now }) {
      const { rows } = await client.query('SELECT image_id FROM home_scenes WHERE id = $1', [sceneId]);
      const previous = rows[0]?.['image_id'] === null || rows[0] === undefined ? null : String(rows[0]['image_id']);
      await client.query(
        'UPDATE home_scenes SET image_id = $1, image_mime = $2, image_size_bytes = $3, image_fingerprint = $4, image_inputs_snapshot = $5, image_created_at = $6, image_degraded = $7, consumed_generations = $8, quota_window = $9, run_state = NULL, current_attempt_id = NULL, lease_expires_at = NULL, updated_at = $10 WHERE id = $11',
        [image.id, image.mime, image.sizeBytes, image.fingerprint, image.inputsSnapshot, image.createdAt, degraded ? 1 : 0, consumedGenerations, quotaWindow, now, sceneId],
      );
      await client.query("UPDATE scene_attempts SET phase = 'DONE', outcome = 'SUCCEEDED', error_code = NULL, degraded = $1, finished_at = $2 WHERE id = $3", [degraded ? 1 : 0, now, attemptId]);
      await client.query('DELETE FROM scene_image_sources WHERE scene_id = $1', [sceneId]);
      for (const owner of new Set(ownerUserIds)) await client.query('INSERT INTO scene_image_sources (scene_id, owner_user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [sceneId, owner]);
      return previous;
    },
    async lastAttemptStartedAt(sceneId, actorUserId) {
      const { rows } = actorUserId === undefined
        ? await client.query('SELECT max(started_at) AS m FROM scene_attempts WHERE scene_id = $1', [sceneId])
        : await client.query('SELECT max(started_at) AS m FROM scene_attempts WHERE scene_id = $1 AND actor_user_id = $2', [sceneId, actorUserId]);
      return typeof rows[0]?.['m'] === 'string' ? rows[0]['m'] : null;
    },
    async lastAttemptOutcome(sceneId, actorUserId) {
      const { rows } = actorUserId === undefined
        ? await client.query('SELECT outcome AS o FROM scene_attempts WHERE scene_id = $1 ORDER BY started_at DESC, id DESC LIMIT 1', [sceneId])
        : await client.query('SELECT outcome AS o FROM scene_attempts WHERE scene_id = $1 AND actor_user_id = $2 ORDER BY started_at DESC, id DESC LIMIT 1', [sceneId, actorUserId]);
      return (typeof rows[0]?.['o'] === 'string' ? rows[0]['o'] : null) as 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | null;
    },
    async findLimitResetMarks(sceneId, actorUserId) {
      const scene = await client.query('SELECT limits_reset_at AS m FROM home_scenes WHERE id = $1', [sceneId]);
      const actor = await client.query('SELECT limits_reset_at AS m FROM scene_actor_limit_marks WHERE user_id = $1', [actorUserId]);
      return { scene: typeof scene.rows[0]?.['m'] === 'string' ? scene.rows[0]['m'] : null, actor: typeof actor.rows[0]?.['m'] === 'string' ? actor.rows[0]['m'] : null };
    },
    async oldestActorAttemptAt(actorUserId, since) {
      const { rows } = await client.query('SELECT min(started_at) AS m FROM scene_attempts WHERE actor_user_id = $1 AND started_at >= $2', [actorUserId, since]);
      return typeof rows[0]?.['m'] === 'string' ? rows[0]['m'] : null;
    },
    async countAttemptsByScene(sceneId, since) {
      const { rows } = await client.query('SELECT count(*) AS n FROM scene_attempts WHERE scene_id = $1 AND started_at >= $2', [sceneId, since]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async countFailedAttemptsByScene(sceneId, since, actorUserId) {
      const { rows } = await client.query(
        `SELECT count(*) AS n, min(started_at) AS oldest FROM scene_attempts WHERE scene_id = $1 AND outcome = 'FAILED' AND provider_call_started_at IS NOT NULL AND started_at >= $2${actorUserId === undefined ? '' : ' AND actor_user_id = $3'}`,
        actorUserId === undefined ? [sceneId, since] : [sceneId, since, actorUserId],
      );
      const count = Number(rows[0]?.['n'] ?? 0);
      const oldest = rows[0]?.['oldest'];
      return { count, oldestAt: count === 0 || typeof oldest !== 'string' ? null : oldest };
    },
    async countAttemptsByActor(actorUserId, since) {
      const { rows } = await client.query('SELECT count(*) AS n FROM scene_attempts WHERE actor_user_id = $1 AND started_at >= $2 AND (provider_call_started_at IS NOT NULL OR outcome IS NULL)', [actorUserId, since]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async countSucceededAttemptsByActor(actorUserId, quotaWindow) {
      const { rows } = await client.query("SELECT count(*) AS n FROM scene_attempts WHERE actor_user_id = $1 AND outcome = 'SUCCEEDED' AND quota_window = $2", [actorUserId, quotaWindow]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async countClosedWithoutCallByScene(sceneId, since, actorUserId) {
      const { rows } = await client.query(
        `SELECT count(*) AS n, min(started_at) AS oldest FROM scene_attempts WHERE scene_id = $1 AND outcome IS NOT NULL AND provider_call_started_at IS NULL AND started_at >= $2${actorUserId === undefined ? '' : ' AND actor_user_id = $3'}`,
        actorUserId === undefined ? [sceneId, since] : [sceneId, since, actorUserId],
      );
      const count = Number(rows[0]?.['n'] ?? 0);
      const oldest = rows[0]?.['oldest'];
      return { count, oldestAt: count === 0 || typeof oldest !== 'string' ? null : oldest };
    },
    async cancelStaleUnmarkedAttempts(sceneId, actorUserId, startedBefore, now) {
      const { rows } = await client.query(
        "UPDATE scene_attempts SET phase = 'DONE', outcome = 'CANCELLED', finished_at = $1 WHERE (scene_id = $2 OR actor_user_id = $3) AND outcome IS NULL AND provider_call_started_at IS NULL AND started_at <= $4 RETURNING id, scene_id",
        [now, sceneId, actorUserId, startedBefore],
      );
      for (const row of rows) {
        await client.query('UPDATE home_scenes SET run_state = NULL, current_attempt_id = NULL, lease_expires_at = NULL, updated_at = $1 WHERE id = $2 AND current_attempt_id = $3', [now, row['scene_id'], row['id']]);
      }
      return rows.length;
    },
    async upsertQuotaCarry(ownerUserId, quotaWindow, consumedGenerations) {
      await client.query(
        'INSERT INTO scene_quota_carry (owner_user_id, quota_window, consumed_generations) VALUES ($1, $2, $3) ON CONFLICT (owner_user_id, quota_window) DO UPDATE SET consumed_generations = GREATEST(scene_quota_carry.consumed_generations, EXCLUDED.consumed_generations)',
        [ownerUserId, quotaWindow, consumedGenerations],
      );
    },
    async findQuotaCarry(ownerUserId, quotaWindow) {
      const { rows } = await client.query('SELECT consumed_generations FROM scene_quota_carry WHERE owner_user_id = $1 AND quota_window = $2', [ownerUserId, quotaWindow]);
      return rows[0] === undefined ? null : Number(rows[0]['consumed_generations']);
    },
    async purgeTerminalAttempts(finishedBefore) {
      const result = await client.query(
        'DELETE FROM scene_attempts WHERE outcome IS NOT NULL AND finished_at < $1 AND id NOT IN (SELECT current_attempt_id FROM home_scenes WHERE current_attempt_id IS NOT NULL)',
        [finishedBefore],
      );
      return result.rowCount ?? 0;
    },
    async clearExpiredIdempotencyHashes(now) {
      const result = await client.query('UPDATE scene_attempts SET idempotency_key_hash = NULL, idempotency_expires_at = NULL WHERE idempotency_key_hash IS NOT NULL AND idempotency_expires_at <= $1', [now]);
      return result.rowCount ?? 0;
    },
    async purgeQuotaCarryBefore(quotaWindow) {
      const result = await client.query('DELETE FROM scene_quota_carry WHERE quota_window < $1', [quotaWindow]);
      return result.rowCount ?? 0;
    },
    async findHouseholdPhoto(householdId) {
      const { rows } = await client.query(`SELECT ${PHOTO_COLUMNS} FROM household_photos WHERE household_id = $1`, [householdId]);
      return rows[0] === undefined ? null : toHouseholdPhotoRecord(rows[0]);
    },
    async putHouseholdPhoto(photo) {
      await client.query(
        `INSERT INTO household_photos (${PHOTO_COLUMNS}) VALUES (${placeholders(PHOTO_COLUMNS)}) ON CONFLICT (household_id) DO UPDATE SET object_id = EXCLUDED.object_id, mime = EXCLUDED.mime, size_bytes = EXCLUDED.size_bytes, uploaded_by_user_id = EXCLUDED.uploaded_by_user_id, created_at = EXCLUDED.created_at`,
        householdPhotoValues(photo),
      );
    },
    async findImageSources(sceneId) {
      const { rows } = await client.query('SELECT owner_user_id FROM scene_image_sources WHERE scene_id = $1 ORDER BY owner_user_id', [sceneId]);
      return rows.map((row) => String(row['owner_user_id']));
    },
    async replaceImageSources(sceneId, ownerUserIds) {
      await client.query('DELETE FROM scene_image_sources WHERE scene_id = $1', [sceneId]);
      for (const owner of new Set(ownerUserIds)) await client.query('INSERT INTO scene_image_sources (scene_id, owner_user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [sceneId, owner]);
    },
    async retireImage(sceneId, now) {
      const { rows } = await client.query('SELECT image_id FROM home_scenes WHERE id = $1', [sceneId]);
      const id = rows[0]?.['image_id'] === null || rows[0] === undefined ? null : String(rows[0]['image_id']);
      await client.query('DELETE FROM scene_image_sources WHERE scene_id = $1', [sceneId]);
      if (id === null) return null;
      await client.query(
        'UPDATE home_scenes SET image_id = NULL, image_mime = NULL, image_size_bytes = NULL, image_fingerprint = NULL, image_inputs_snapshot = NULL, image_created_at = NULL, image_degraded = 0, updated_at = $1 WHERE id = $2 AND image_id IS NOT NULL',
        [now, sceneId],
      );
      return id;
    },
    async cancelInFlight(sceneId, now) {
      const { rows } = await client.query(
        "SELECT s.current_attempt_id AS current_attempt_id, a.result_object_id AS result_object_id FROM home_scenes s JOIN scene_attempts a ON a.id = s.current_attempt_id WHERE s.id = $1 AND s.run_state = 'generating'",
        [sceneId],
      );
      const row = rows[0];
      if (row === undefined) return null;
      await client.query("UPDATE scene_attempts SET phase = 'DONE', outcome = 'CANCELLED', finished_at = $1 WHERE id = $2 AND outcome IS NULL", [now, row['current_attempt_id']]);
      await client.query('UPDATE home_scenes SET run_state = NULL, current_attempt_id = NULL, lease_expires_at = NULL, updated_at = $1 WHERE id = $2', [now, sceneId]);
      return { attemptId: String(row['current_attempt_id']), resultObjectId: String(row['result_object_id']) };
    },
    async adoptOwnerScene(ownerUserId, householdId, now) {
      const { rows } = await client.query('SELECT id FROM home_scenes WHERE owner_user_id = $1', [ownerUserId]);
      if (rows[0] === undefined) return null;
      const id = String(rows[0]['id']);
      await client.query('DELETE FROM home_scenes WHERE household_id = $1 AND id <> $2', [householdId, id]);
      await client.query('UPDATE home_scenes SET household_id = $1, owner_user_id = NULL, updated_at = $2 WHERE id = $3', [householdId, now, id]);
      return id;
    },
    async raiseConsumed(sceneId, quotaWindow, consumed) {
      await client.query('UPDATE home_scenes SET consumed_generations = $1 WHERE id = $2 AND quota_window = $3 AND consumed_generations < $1', [consumed, sceneId, quotaWindow]);
    },
    async deleteScene(sceneId) {
      await client.query('DELETE FROM home_scenes WHERE id = $1', [sceneId]);
    },
    async deleteHouseholdPhoto(householdId) {
      await client.query('DELETE FROM household_photos WHERE household_id = $1', [householdId]);
    },
    async pseudonymizeUser(userId, pseudonym) {
      await client.query('DELETE FROM scene_image_sources WHERE owner_user_id = $1 AND scene_id IN (SELECT scene_id FROM scene_image_sources WHERE owner_user_id = $2)', [userId, pseudonym]);
      await client.query('UPDATE scene_image_sources SET owner_user_id = $1 WHERE owner_user_id = $2', [pseudonym, userId]);
      await client.query('UPDATE household_photos SET uploaded_by_user_id = $1 WHERE uploaded_by_user_id = $2', [pseudonym, userId]);
      await client.query('UPDATE scene_attempts SET actor_user_id = $1 WHERE actor_user_id = $2', [pseudonym, userId]);
    },
  };
}

export function postgresSceneConsentRepository(client: PoolClientLike): SceneConsentRepository {
  return {
    async findByUserId(userId) {
      const { rows } = await client.query(`SELECT ${CONSENT_COLUMNS} FROM scene_consents WHERE user_id = $1 ORDER BY granted_at DESC, id DESC LIMIT 1`, [userId]);
      return rows[0] === undefined ? null : toConsentRecord(rows[0]);
    },
    async findActive(userId, scope, providerId, noticeVersion) {
      const { rows } = await client.query(
        `SELECT ${CONSENT_COLUMNS} FROM scene_consents WHERE user_id = $1 AND scope = $2 AND provider_id = $3 AND notice_version = $4 AND revoked_at IS NULL`,
        [userId, scope, providerId, noticeVersion],
      );
      return rows[0] === undefined ? null : toConsentRecord(rows[0]);
    },
    async grant(consent) {
      const result = await client.query(
        `INSERT INTO scene_consents (${CONSENT_COLUMNS}) VALUES (${placeholders(CONSENT_COLUMNS)}) ON CONFLICT (user_id, scope, provider_id, notice_version) WHERE revoked_at IS NULL DO NOTHING`,
        consentValues(consent),
      );
      return result.rowCount === 1;
    },
    async revoke(consentId, revokedAt) {
      const result = await client.query('UPDATE scene_consents SET revoked_at = $1 WHERE id = $2 AND revoked_at IS NULL', [revokedAt, consentId]);
      return result.rowCount === 1;
    },
  };
}
