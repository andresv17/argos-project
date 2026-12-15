/**
 * Repositorio SQLite de `usage_daily_counters` (migracion 0086; 024 Bloque M, T4133). El incremento es un `UPSERT` que suma, dentro del `BEGIN IMMEDIATE` de la unidad de trabajo.
 *
 * @implements REQ-EST24-001, REQ-EST24-002, REQ-EST24-005, INV-024-003, INV-ARCH-005, EDGE-024-033
 */
import type { UsageCounterRepository, UsageCounterRow, UsageMetric } from '../../../application/ports/usage-counter.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteUsageCounterRepository(db: SqliteDatabase): UsageCounterRepository {
  const upsert = db.prepare('INSERT INTO usage_daily_counters (day, metric, total) VALUES (?, ?, ?) ON CONFLICT (day, metric) DO UPDATE SET total = total + excluded.total');
  const range = db.prepare<[string, string], { day: string; metric: string; total: number }>('SELECT day, metric, total FROM usage_daily_counters WHERE day >= ? AND day <= ? ORDER BY day ASC, metric ASC');
  const purge = db.prepare('DELETE FROM usage_daily_counters WHERE day < ?');
  return {
    async increment(day, metric, by) {
      upsert.run(day, metric, by);
    },
    async readRange(from, to): Promise<readonly UsageCounterRow[]> {
      return range.all(from, to).map((row) => ({ day: row.day, metric: row.metric as UsageMetric, total: Number(row.total) }));
    },
    async purgeBefore(cutoffDay) {
      return purge.run(cutoffDay).changes;
    },
  };
}
