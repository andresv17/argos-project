/**
 * Repositorio PostgreSQL de `usage_daily_counters` (migracion 0082; 024 Bloque M, T4133), con paridad con SQLite (0086) y memoria. SQL parametrizado `$n`; el incremento es un `UPSERT` que suma.
 * NO VERIFICADO EN VIVO contra PostgreSQL (solo con `TEST_DATABASE_URL`).
 *
 * @implements REQ-EST24-001, REQ-EST24-002, REQ-EST24-005, INV-024-003, REQ-PG-002, EDGE-024-033
 */
import type { UsageCounterRepository, UsageCounterRow, UsageMetric } from '../../../application/ports/usage-counter.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresUsageCounterRepository(client: PoolClientLike): UsageCounterRepository {
  return {
    async increment(day, metric, by) {
      // SAVEPOINT: un error SQL del contador (timeout, bloqueo) no deja abortada la transaccion de la operacion principal (best-effort, EDGE-024-017); se revierte al punto y se propaga para que el llamador lo absorba.
      await client.query('SAVEPOINT usage_counter_increment');
      try {
        await client.query('INSERT INTO usage_daily_counters (day, metric, total) VALUES ($1, $2, $3) ON CONFLICT (day, metric) DO UPDATE SET total = usage_daily_counters.total + EXCLUDED.total', [day, metric, by]);
        await client.query('RELEASE SAVEPOINT usage_counter_increment');
      } catch (error) {
        try {
          await client.query('ROLLBACK TO SAVEPOINT usage_counter_increment');
          await client.query('RELEASE SAVEPOINT usage_counter_increment');
        } catch {
          // Si ni el rollback al punto procede, el error original manda.
        }
        throw error;
      }
    },
    async readRange(from, to): Promise<readonly UsageCounterRow[]> {
      const rows = (await client.query('SELECT day, metric, total FROM usage_daily_counters WHERE day >= $1 AND day <= $2 ORDER BY day ASC, metric ASC', [from, to])).rows as { day: string; metric: string; total: number | string }[];
      return rows.map((row) => ({ day: row.day, metric: row.metric as UsageMetric, total: Number(row.total) }));
    },
    async purgeBefore(cutoffDay) {
      return (await client.query('DELETE FROM usage_daily_counters WHERE day < $1', [cutoffDay])).rowCount ?? 0;
    },
  };
}
