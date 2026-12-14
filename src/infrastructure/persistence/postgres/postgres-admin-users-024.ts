/**
 * Repositorios PostgreSQL del Bloque B de la 024 (#179): historial de reinicios de cuota (`admin_quota_reset_log`, migracion 0078) y ultima actividad (`users.last_active_at`, migracion 0079), con paridad con SQLite (0082/0083) y memoria.
 * SQL parametrizado `$n`, sin interpolacion. NO VERIFICADO EN VIVO contra PostgreSQL (solo con `TEST_DATABASE_URL`). Sin correo, nombre de usuario, texto libre ni IP (INV-024-002, INV-024-004).
 *
 * @implements REQ-USR24-003, REQ-USR24-007, REQ-USR24-009, EDGE-024-003, INV-024-002, REQ-PG-002, INV-ARCH-005
 */
import type { AdminQuotaResetLogRepository, QuotaResetFeature, QuotaResetLogRow } from '../../../application/ports/admin-quota-reset-log.port.ts';
import type { UserActivityRepository } from '../../../application/ports/user-activity.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

const toRow = (r: Record<string, unknown>): QuotaResetLogRow => ({
  id: String(r['id']),
  targetRef: r['target_ref'] === null || r['target_ref'] === undefined ? null : String(r['target_ref']),
  actorRef: String(r['actor_ref']),
  feature: String(r['feature']) as QuotaResetFeature,
  resetAt: String(r['reset_at']),
  valueBefore: Number(r['value_before']),
  valueAfter: Number(r['value_after']),
  purgeAfter: String(r['purge_after']),
});

export function postgresAdminQuotaResetLogRepository(client: PoolClientLike): AdminQuotaResetLogRepository {
  return {
    async insert(row) {
      await client.query('INSERT INTO admin_quota_reset_log (id, target_ref, actor_ref, feature, reset_at, value_before, value_after, purge_after) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)', [row.id, row.targetRef, row.actorRef, row.feature, row.resetAt, row.valueBefore, row.valueAfter, row.purgeAfter]);
    },
    async listByTarget(targetRef, after, limit) {
      if (after === null) return (await client.query('SELECT * FROM admin_quota_reset_log WHERE target_ref = $1 ORDER BY reset_at DESC, id DESC LIMIT $2', [targetRef, limit])).rows.map(toRow);
      return (await client.query('SELECT * FROM admin_quota_reset_log WHERE target_ref = $1 AND (reset_at < $2 OR (reset_at = $2 AND id < $3)) ORDER BY reset_at DESC, id DESC LIMIT $4', [targetRef, after.resetAt, after.id, limit])).rows.map(toRow);
    },
    async anonymizeTarget(targetRef) {
      return (await client.query('UPDATE admin_quota_reset_log SET target_ref = NULL WHERE target_ref = $1', [targetRef])).rowCount ?? 0;
    },
    async purgeDue(now) {
      return (await client.query('DELETE FROM admin_quota_reset_log WHERE purge_after <= $1', [now])).rowCount ?? 0;
    },
  };
}

async function touchInner(client: PoolClientLike, userId: string, window: Parameters<UserActivityRepository['touch']>[1]): Promise<{ written: boolean; previous: string | null }> {
  // Una sola sentencia atomica: el CTE lee el valor anterior (la instantanea de la sentencia no ve su propia escritura) y el WHERE aplica la regla condicional; solo bloquea la fila cuando la escritura procede.
  const { rows } = await client.query(
    'WITH prev AS (SELECT last_active_at FROM users WHERE id = $1) UPDATE users SET last_active_at = $2 WHERE id = $1 AND (last_active_at IS NULL OR last_active_at < $3 OR last_active_at < $4) RETURNING (SELECT last_active_at FROM prev) AS previous',
    [userId, window.now, window.hourCutoff, window.bogotaDayStart],
  );
  const row = rows[0];
  if (row !== undefined) return { written: true, previous: row['previous'] === null || row['previous'] === undefined ? null : String(row['previous']) };
  const { rows: current } = await client.query('SELECT last_active_at FROM users WHERE id = $1', [userId]);
  const value = current[0]?.['last_active_at'];
  return { written: false, previous: value === null || value === undefined ? null : String(value) };
}

export function postgresUserActivityRepository(client: PoolClientLike): UserActivityRepository {
  return {
    async touch(userId, window) {
      // SAVEPOINT (lock MEDIA-2): un error SQL de la escritura (timeout, deadlock) no deja abortada la transaccion de autenticacion; se revierte al punto y se propaga para que el llamador lo absorba.
      await client.query('SAVEPOINT user_activity_touch');
      try {
        const result = await touchInner(client, userId, window);
        await client.query('RELEASE SAVEPOINT user_activity_touch');
        return result;
      } catch (error) {
        try {
          await client.query('ROLLBACK TO SAVEPOINT user_activity_touch');
          await client.query('RELEASE SAVEPOINT user_activity_touch');
        } catch {
          // Si ni el rollback al punto procede, el error original manda.
        }
        throw error;
      }
    },
    async lastActiveOf(userIds) {
      const out = new Map<string, string | null>();
      if (userIds.length === 0) return out;
      const { rows } = await client.query('SELECT id, last_active_at FROM users WHERE id = ANY($1::text[])', [[...userIds]]);
      for (const id of userIds) out.set(id, null);
      for (const row of rows) out.set(String(row['id']), row['last_active_at'] === null || row['last_active_at'] === undefined ? null : String(row['last_active_at']));
      return out;
    },
  };
}
