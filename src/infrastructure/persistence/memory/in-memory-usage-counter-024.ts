/**
 * Repositorio en memoria de `usage_daily_counters` (024 Bloque M, T4133): misma semantica que SQLite (0086) y PostgreSQL (0082). Opera sobre el borrador de la unidad de trabajo.
 *
 * @implements REQ-EST24-001, REQ-EST24-005, INV-024-003
 */
import type { UsageCounterRepository, UsageCounterRow, UsageMetric } from '../../../application/ports/usage-counter.port.ts';

export interface UsageCounterMemoryState {
  usageDailyCounters?: Map<string, number>;
}

export function memoryUsageCounterRepository(state: UsageCounterMemoryState): UsageCounterRepository {
  const table = (): Map<string, number> => (state.usageDailyCounters ??= new Map());
  return {
    async increment(day, metric, by) {
      const key = `${day}|${metric}`;
      table().set(key, (table().get(key) ?? 0) + by);
    },
    async readRange(from, to): Promise<readonly UsageCounterRow[]> {
      return [...table().entries()]
        .map(([key, total]) => ({ day: key.slice(0, 10), metric: key.slice(11) as UsageMetric, total }))
        .filter((row) => row.day >= from && row.day <= to)
        .sort((a, b) => (a.day === b.day ? (a.metric < b.metric ? -1 : 1) : a.day < b.day ? -1 : 1));
    },
    async purgeBefore(cutoffDay) {
      let purged = 0;
      for (const key of [...table().keys()]) {
        if (key.slice(0, 10) < cutoffDay) {
          table().delete(key);
          purged += 1;
        }
      }
      return purged;
    },
  };
}
