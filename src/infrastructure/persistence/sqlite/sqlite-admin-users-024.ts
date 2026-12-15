/**
 * Repositorios SQLite del Bloque B de la 024 (#179): historial de reinicios de cuota (`admin_quota_reset_log`, migracion 0082) y ultima actividad (`users.last_active_at`, migracion 0083). SQL parametrizado, sin interpolacion;
 * todo dentro del `BEGIN IMMEDIATE` de la unidad de trabajo. Sin correo, nombre de usuario, texto libre ni IP (INV-024-002, INV-024-004).
 *
 * @implements REQ-USR24-003, REQ-USR24-007, REQ-USR24-009, EDGE-024-003, INV-024-002, INV-ARCH-005
 */
import type { AdminQuotaResetLogRepository, QuotaResetFeature, QuotaResetLogRow } from '../../../application/ports/admin-quota-reset-log.port.ts';
import type { UserActivityRepository } from '../../../application/ports/user-activity.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface LogDbRow {
  readonly id: string;
  readonly target_ref: string | null;
  readonly actor_ref: string;
  readonly feature: QuotaResetFeature;
  readonly reset_at: string;
  readonly value_before: number;
  readonly value_after: number;
  readonly purge_after: string;
}

const toRow = (r: LogDbRow): QuotaResetLogRow => ({ id: r.id, targetRef: r.target_ref, actorRef: r.actor_ref, feature: r.feature, resetAt: r.reset_at, valueBefore: r.value_before, valueAfter: r.value_after, purgeAfter: r.purge_after });

export function sqliteAdminQuotaResetLogRepository(db: SqliteDatabase): AdminQuotaResetLogRepository {
  const insert = db.prepare('INSERT INTO admin_quota_reset_log (id, target_ref, actor_ref, feature, reset_at, value_before, value_after, purge_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const first = db.prepare<[string, number], LogDbRow>('SELECT * FROM admin_quota_reset_log WHERE target_ref = ? ORDER BY reset_at DESC, id DESC LIMIT ?');
  const next = db.prepare<[string, string, string, string, number], LogDbRow>('SELECT * FROM admin_quota_reset_log WHERE target_ref = ? AND (reset_at < ? OR (reset_at = ? AND id < ?)) ORDER BY reset_at DESC, id DESC LIMIT ?');
  const anonymize = db.prepare('UPDATE admin_quota_reset_log SET target_ref = NULL WHERE target_ref = ?');
  const purge = db.prepare('DELETE FROM admin_quota_reset_log WHERE purge_after <= ?');
  return {
    async insert(row) {
      insert.run(row.id, row.targetRef, row.actorRef, row.feature, row.resetAt, row.valueBefore, row.valueAfter, row.purgeAfter);
    },
    async listByTarget(targetRef, after, limit) {
      return (after === null ? first.all(targetRef, limit) : next.all(targetRef, after.resetAt, after.resetAt, after.id, limit)).map(toRow);
    },
    async anonymizeTarget(targetRef) {
      return anonymize.run(targetRef).changes;
    },
    async purgeDue(now) {
      return purge.run(now).changes;
    },
  };
}

export function sqliteUserActivityRepository(db: SqliteDatabase): UserActivityRepository {
  const read = db.prepare<[string], { last_active_at: string | null }>('SELECT last_active_at FROM users WHERE id = ?');
  const write = db.prepare('UPDATE users SET last_active_at = ? WHERE id = ? AND (last_active_at IS NULL OR last_active_at < ? OR last_active_at < ?)');
  return {
    async touch(userId, window) {
      const previous = read.get(userId)?.last_active_at ?? null;
      const written = write.run(window.now, userId, window.hourCutoff, window.bogotaDayStart).changes === 1;
      return { written, previous };
    },
    async lastActiveOf(userIds) {
      const out = new Map<string, string | null>();
      for (const id of userIds) out.set(id, read.get(id)?.last_active_at ?? null);
      return out;
    },
  };
}
