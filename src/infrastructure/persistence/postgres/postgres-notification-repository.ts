/**
 * Repositorio PostgreSQL de `notifications` (feature 016, Bloque B, T2222; migración 0043): mismo contrato que SQLite y memoria. Los predicados de acceso y de vigencia y cada sentencia salen de
 * `notification-sql.ts` (una sola redacción compartida con SQLite). `markRead` es UN `UPDATE … RETURNING` (REQ-NOT16-011); la lista y el resumen, UNA consulta con `EXISTS` (NFR-016-004).
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-010, REQ-NOT16-011, REQ-EMI16-007, REQ-EMI16-010, INV-NOT16-002, NFR-016-002, NFR-016-004, SC-016-003, SC-016-027
 */
import type { NotificationRepositoryPort } from '../../../application/ports/notification.port.ts';
import { DOLLAR, INSERT_COLUMNS, actorRowsSql, deleteWithoutAccessSql, evictionCandidateSql, insertValues, listSql, markAllReadSql, markReadSql, resolveBySourceSql, summarySql, toNotificationRecord } from '../notification-sql.ts';
import { paramsWithoutActorName } from '../../../domain/notifications/notification-policy.ts';
import type { NotificationParams } from '../../../domain/notifications/notification-policy.ts';
import { purgeExpiredNotificationBatch } from './postgres-maintenance.ts';
import type { PoolClientLike } from './postgres-database.ts';
import { NOTIFICATION_SWEEP_PROTECT_DAYS } from '../../../domain/platform/feature-016-limits.ts';
import { shiftIsoTimestamp } from '../../../domain/shared/date-utils.ts';

const DAY_MS = 86_400_000;

export function postgresNotificationRepository(client: PoolClientLike): NotificationRepositoryPort {
  const placeholders = INSERT_COLUMNS.split(', ').map((_, index) => `$${index + 1}`).join(', ');
  return {
    async insert(record, maxPerRecipient) {
      const existing = await client.query('SELECT 1 AS one FROM notifications WHERE recipient_user_id = $1 AND dedupe_key = $2', [record.recipientUserId, record.dedupeKey]);
      if (existing.rows.length > 0) return 'DUPLICATE';
      // Tope por destinatario (REQ-EMI16-010): descarta primero la leída más antigua y luego la informativa no leída más antigua; nunca una ACTION_REQUIRED abierta.
      for (;;) {
        const counted = await client.query('SELECT COUNT(*) AS c FROM notifications WHERE recipient_user_id = $1', [record.recipientUserId]);
        if (Number(counted.rows[0]?.['c'] ?? 0) < maxPerRecipient) break;
        const built = evictionCandidateSql(DOLLAR, record.recipientUserId, shiftIsoTimestamp(record.createdAt, -NOTIFICATION_SWEEP_PROTECT_DAYS * DAY_MS));
        const candidate = await client.query(built.sql, built.values);
        if (candidate.rows.length === 0) {
          if (record.category === 'ACTION_REQUIRED') break; // la acota el límite del caso de uso de origen
          return 'CAP_REACHED';
        }
        await client.query('DELETE FROM notifications WHERE id = $1', [candidate.rows[0]?.['id']]);
      }
      const inserted = await client.query(`INSERT INTO notifications (${INSERT_COLUMNS}) VALUES (${placeholders}) ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING`, insertValues(record));
      return (inserted.rowCount ?? 0) === 1 ? 'CREATED' : 'DUPLICATE';
    },
    async list(query) {
      const built = listSql(DOLLAR, query);
      const { rows } = await client.query(built.sql, built.values);
      return rows.map((row: Record<string, unknown>) => toNotificationRecord(row));
    },
    async summary(recipientUserId, nowIso) {
      const built = summarySql(DOLLAR, recipientUserId, nowIso);
      const { rows } = await client.query(built.sql, built.values);
      const row = rows[0] as Record<string, unknown> | undefined;
      return { unread: Number(row?.['unread'] ?? 0), pendingAction: Number(row?.['pending_action'] ?? 0), attention: Number(row?.['attention'] ?? 0) };
    },
    async markRead(id, recipientUserId, nowIso) {
      const built = markReadSql(DOLLAR, id, recipientUserId, nowIso);
      const { rows } = await client.query(built.sql, built.values);
      const row = rows[0] as Record<string, unknown> | undefined;
      return row === undefined ? null : toNotificationRecord(row);
    },
    async markAllRead(recipientUserId, nowIso) {
      const built = markAllReadSql(DOLLAR, recipientUserId, nowIso);
      return (await client.query(built.sql, built.values)).rowCount ?? 0;
    },
    async resolveBySource(sourceId, nowIso) {
      const built = resolveBySourceSql(DOLLAR, sourceId, nowIso);
      return (await client.query(built.sql, built.values)).rowCount ?? 0;
    },
    async getPreferences(userId) {
      const { rows } = await client.query('SELECT caregiver, activity, health_qr FROM notification_preferences WHERE user_id = $1', [userId]);
      const row = rows[0] as Record<string, unknown> | undefined;
      return row === undefined ? { caregiver: true, activity: true, healthQr: true } : { caregiver: Number(row['caregiver']) === 1, activity: Number(row['activity']) === 1, healthQr: Number(row['health_qr']) === 1 };
    },
    async putPreferences(userId, preferences, nowIso) {
      await client.query(
        'INSERT INTO notification_preferences (user_id, caregiver, activity, health_qr, updated_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (user_id) DO UPDATE SET caregiver = EXCLUDED.caregiver, activity = EXCLUDED.activity, health_qr = EXCLUDED.health_qr, updated_at = EXCLUDED.updated_at',
        [userId, preferences.caregiver ? 1 : 0, preferences.activity ? 1 : 0, preferences.healthQr ? 1 : 0, nowIso],
      );
    },
    async purgeExpired(nowIso, limit) {
      return purgeExpiredNotificationBatch(client, nowIso, limit);
    },
    async deleteWithoutAccess(scope) {
      const built = deleteWithoutAccessSql(DOLLAR, scope);
      return (await client.query(built.sql, built.values)).rowCount ?? 0;
    },
    async deleteByDedupeKey(dedupeKey) {
      return (await client.query('DELETE FROM notifications WHERE dedupe_key = $1', [dedupeKey])).rowCount ?? 0;
    },
    async anonymizeActor(actorUserId, label, householdId) {
      const built = actorRowsSql(DOLLAR, actorUserId, householdId);
      const { rows } = await client.query(built.sql, built.values);
      for (const row of rows as Array<Record<string, unknown>>) {
        const params = JSON.parse(String(row['params'])) as NotificationParams;
        await client.query('UPDATE notifications SET params = $1, actor_user_id = NULL WHERE id = $2', [JSON.stringify(paramsWithoutActorName(params, label) ?? params), row['id']]);
      }
      return rows.length;
    },
    async listAll() {
      const { rows } = await client.query(`SELECT ${INSERT_COLUMNS} FROM notifications ORDER BY created_at ASC, id ASC`);
      return rows.map((row: Record<string, unknown>) => toNotificationRecord(row));
    },
    async sweepPetIdsWithActiveRoutines(afterPetId, limit) {
      const { rows } = await client.query('SELECT DISTINCT pet_id FROM care_routines WHERE active = 1 AND effective_to IS NULL AND pet_id > $1 ORDER BY pet_id LIMIT $2', [afterPetId ?? '', limit]);
      return rows.map((row: Record<string, unknown>) => String(row['pet_id']));
    },
    async sweepLinksExpiring(fromExclusive, toInclusive, limit) {
      const { rows } = await client.query('SELECT id, pet_id, created_by_user_id, expires_at FROM care_links WHERE revoked_at IS NULL AND expires_at > $1 AND expires_at <= $2 ORDER BY expires_at, id LIMIT $3', [fromExclusive, toInclusive, limit]);
      return rows.map((row: Record<string, unknown>) => ({ id: String(row['id']), petId: String(row['pet_id']), createdByUserId: row['created_by_user_id'] === null ? null : String(row['created_by_user_id']), expiresAt: String(row['expires_at']) }));
    },
    async sweepPetIdsWithDueRecords(fromDate, toDate, afterPetId, limit) {
      const { rows } = await client.query(
        'SELECT pet_id FROM (SELECT pet_id FROM vaccinations WHERE next_booster_at >= $1 AND next_booster_at <= $2 UNION SELECT pet_id FROM dewormings WHERE next_suggested_dose_at >= $1 AND next_suggested_dose_at <= $2) due WHERE pet_id > $3 ORDER BY pet_id LIMIT $4',
        [fromDate, toDate, afterPetId ?? '', limit],
      );
      return rows.map((row: Record<string, unknown>) => String(row['pet_id']));
    },
    async sweepPendingChipClaimIds(createdSince, limit) {
      const { rows } = await client.query("SELECT id FROM owner_requests WHERE action = 'CLAIM_CO_OWNERSHIP' AND status = 'PENDING' AND created_at >= $1 ORDER BY created_at, id LIMIT $2", [createdSince, limit]);
      return rows.map((row: Record<string, unknown>) => String(row['id']));
    },
  };
}
