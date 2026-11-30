/**
 * Repositorio SQLite de `notifications` (feature 016, Bloque B, T2222; migración 0047): mismo contrato que PostgreSQL y memoria. Los predicados de acceso y de vigencia y cada sentencia salen de
 * `notification-sql.ts` (una sola redacción compartida con PostgreSQL). `markRead` es UN `UPDATE … RETURNING` (REQ-NOT16-011); la lista y el resumen, UNA consulta con `EXISTS` (NFR-016-004).
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-010, REQ-NOT16-011, REQ-EMI16-007, REQ-EMI16-010, INV-NOT16-002, NFR-016-002, NFR-016-004, SC-016-003, SC-016-027
 */
import type { NotificationRepositoryPort } from '../../../application/ports/notification.port.ts';
import { INSERT_COLUMNS, QUESTION, actorRowsSql, deleteWithoutAccessSql, evictionCandidateSql, insertValues, listSql, markAllReadSql, markReadSql, purgeBatchSql, resolveBySourceSql, summarySql, toNotificationRecord } from '../notification-sql.ts';
import { paramsWithoutActorName } from '../../../domain/notifications/notification-policy.ts';
import type { NotificationParams } from '../../../domain/notifications/notification-policy.ts';
import type { SqliteDatabase } from './sqlite-database.ts';
import { NOTIFICATION_SWEEP_PROTECT_DAYS } from '../../../domain/platform/feature-016-limits.ts';
import { shiftIsoTimestamp } from '../../../domain/shared/date-utils.ts';

const DAY_MS = 86_400_000;

export function sqliteNotificationRepository(db: SqliteDatabase): NotificationRepositoryPort {
  const exists = db.prepare<[string, string], { one: number }>('SELECT 1 AS one FROM notifications WHERE recipient_user_id = ? AND dedupe_key = ?');
  const count = db.prepare<[string], { c: number }>('SELECT COUNT(*) AS c FROM notifications WHERE recipient_user_id = ?');
  const discard = db.prepare<[string]>('DELETE FROM notifications WHERE id = ?');
  const insert = db.prepare(`INSERT INTO notifications (${INSERT_COLUMNS}) VALUES (${INSERT_COLUMNS.split(', ').map(() => '?').join(', ')}) ON CONFLICT (recipient_user_id, dedupe_key) DO NOTHING`);
  const all = db.prepare<[], Record<string, unknown>>(`SELECT ${INSERT_COLUMNS} FROM notifications ORDER BY created_at ASC, id ASC`);
  const getPrefs = db.prepare<[string], { caregiver: number; activity: number; health_qr: number }>('SELECT caregiver, activity, health_qr FROM notification_preferences WHERE user_id = ?');
  const putPrefs = db.prepare(
    'INSERT INTO notification_preferences (user_id, caregiver, activity, health_qr, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET caregiver = excluded.caregiver, activity = excluded.activity, health_qr = excluded.health_qr, updated_at = excluded.updated_at',
  );
  return {
    async insert(record, maxPerRecipient) {
      if (exists.get(record.recipientUserId, record.dedupeKey) !== undefined) return 'DUPLICATE';
      // Tope por destinatario (REQ-EMI16-010): descarta primero la leída más antigua y luego la informativa no leída más antigua; nunca una ACTION_REQUIRED abierta.
      while ((count.get(record.recipientUserId)?.c ?? 0) >= maxPerRecipient) {
        const built = evictionCandidateSql(QUESTION, record.recipientUserId, shiftIsoTimestamp(record.createdAt, -NOTIFICATION_SWEEP_PROTECT_DAYS * DAY_MS));
        const candidate = db.prepare<Array<string | number>, { id: string }>(built.sql).get(...built.values);
        if (candidate === undefined) {
          if (record.category === 'ACTION_REQUIRED') break; // la acota el límite del caso de uso de origen
          return 'CAP_REACHED';
        }
        discard.run(candidate.id);
      }
      return insert.run(...insertValues(record)).changes === 1 ? 'CREATED' : 'DUPLICATE';
    },
    async list(query) {
      const built = listSql(QUESTION, query);
      return db.prepare<Array<string | number>, Record<string, unknown>>(built.sql).all(...built.values).map(toNotificationRecord);
    },
    async summary(recipientUserId, nowIso) {
      const built = summarySql(QUESTION, recipientUserId, nowIso);
      const row = db.prepare<Array<string | number>, { unread: number; pending_action: number; attention: number }>(built.sql).get(...built.values);
      return { unread: Number(row?.unread ?? 0), pendingAction: Number(row?.pending_action ?? 0), attention: Number(row?.attention ?? 0) };
    },
    async markRead(id, recipientUserId, nowIso) {
      const built = markReadSql(QUESTION, id, recipientUserId, nowIso);
      const row = db.prepare<Array<string | number>, Record<string, unknown>>(built.sql).get(...built.values);
      return row === undefined ? null : toNotificationRecord(row);
    },
    async markAllRead(recipientUserId, nowIso) {
      const built = markAllReadSql(QUESTION, recipientUserId, nowIso);
      return Number(db.prepare(built.sql).run(...built.values).changes);
    },
    async resolveBySource(sourceId, nowIso) {
      const built = resolveBySourceSql(QUESTION, sourceId, nowIso);
      return Number(db.prepare(built.sql).run(...built.values).changes);
    },
    async getPreferences(userId) {
      const row = getPrefs.get(userId);
      return row === undefined ? { caregiver: true, activity: true, healthQr: true } : { caregiver: row.caregiver === 1, activity: row.activity === 1, healthQr: row.health_qr === 1 };
    },
    async putPreferences(userId, preferences, nowIso) {
      putPrefs.run(userId, preferences.caregiver ? 1 : 0, preferences.activity ? 1 : 0, preferences.healthQr ? 1 : 0, nowIso);
    },
    async purgeExpired(nowIso, limit) {
      const built = purgeBatchSql(QUESTION, nowIso, limit);
      return Number(db.prepare(built.sql).run(...built.values).changes);
    },
    async deleteWithoutAccess(scope) {
      const built = deleteWithoutAccessSql(QUESTION, scope);
      return Number(db.prepare(built.sql).run(...built.values).changes);
    },
    async deleteByDedupeKey(dedupeKey) {
      return Number(db.prepare('DELETE FROM notifications WHERE dedupe_key = ?').run(dedupeKey).changes);
    },
    async anonymizeActor(actorUserId, label, householdId) {
      const built = actorRowsSql(QUESTION, actorUserId, householdId);
      const rows = db.prepare<Array<string | number>, { id: string; params: string }>(built.sql).all(...built.values);
      const update = db.prepare('UPDATE notifications SET params = ?, actor_user_id = NULL WHERE id = ?');
      for (const row of rows) update.run(JSON.stringify(paramsWithoutActorName(JSON.parse(row.params) as NotificationParams, label) ?? JSON.parse(row.params)), row.id);
      return rows.length;
    },
    async listAll() {
      return all.all().map(toNotificationRecord);
    },
    async sweepPetIdsWithActiveRoutines(afterPetId, limit) {
      return db.prepare<[string, number], { pet_id: string }>('SELECT DISTINCT pet_id FROM care_routines WHERE active = 1 AND effective_to IS NULL AND pet_id > ? ORDER BY pet_id LIMIT ?').all(afterPetId ?? '', limit).map((row) => row.pet_id);
    },
    async sweepLinksExpiring(fromExclusive, toInclusive, limit) {
      return db
        .prepare<[string, string, number], { id: string; pet_id: string; created_by_user_id: string | null; expires_at: string }>('SELECT id, pet_id, created_by_user_id, expires_at FROM care_links WHERE revoked_at IS NULL AND expires_at > ? AND expires_at <= ? ORDER BY expires_at, id LIMIT ?')
        .all(fromExclusive, toInclusive, limit)
        .map((row) => ({ id: row.id, petId: row.pet_id, createdByUserId: row.created_by_user_id, expiresAt: row.expires_at }));
    },
    async sweepPetIdsWithDueRecords(fromDate, toDate, afterPetId, limit) {
      return db
        .prepare<[string, string, string, string, string, number], { pet_id: string }>(
          'SELECT pet_id FROM (SELECT pet_id FROM vaccinations WHERE next_booster_at >= ? AND next_booster_at <= ? UNION SELECT pet_id FROM dewormings WHERE next_suggested_dose_at >= ? AND next_suggested_dose_at <= ?) WHERE pet_id > ? ORDER BY pet_id LIMIT ?',
        )
        .all(fromDate, toDate, fromDate, toDate, afterPetId ?? '', limit)
        .map((row) => row.pet_id);
    },
    async sweepPendingChipClaimIds(createdSince, limit) {
      return db.prepare<[string, number], { id: string }>("SELECT id FROM owner_requests WHERE action = 'CLAIM_CO_OWNERSHIP' AND status = 'PENDING' AND created_at >= ? ORDER BY created_at, id LIMIT ?").all(createdSince, limit).map((row) => row.id);
    },
  };
}
