/**
 * Estadisticas agregadas de uso de `/admin` (024, Bloque M, T4136, #181; contrato `admin-usage-stats` 0.1.0 APPROVED; REQ-EST24-004, INV-024-003, SC-024-012, EDGE-024-035). Solo lectura de totales por metrica y dia civil de
 * Bogota; rango maximo de 366 dias (422 `ERR-EST24-RANGE-INVALID`). El rol (SUPER_ADMIN y OPERATOR; SUPPORT = 403) lo aplica la puerta unica de `/admin`. Sin identificadores de persona.
 * En el rango TOTAL el mensual de usuarios activos se reporta como el MAXIMO del rango (no se suma entre meses, contrato x-sdd-derived (a)); el resto se suma.
 *
 * @implements REQ-EST24-004, INV-024-003, SC-024-012, EDGE-024-035, ERR-EST24-RANGE-INVALID
 */
import { DomainError } from '../../generated/v47/index.ts';
import { parseUsageRange } from '../../domain/admin/usage-stats.ts';
import { USAGE_METRICS, type UsageMetric } from '../ports/usage-counter.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface UsageTotalView {
  readonly metric: UsageMetric;
  readonly total: number;
}
export interface UsageStatsView {
  readonly from: string;
  readonly to: string;
  readonly totals: readonly UsageTotalView[];
  readonly days: readonly { readonly day: string; readonly totals: readonly UsageTotalView[] }[];
}

export class GetUsageStatsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(query: { readonly from?: unknown; readonly to?: unknown; readonly granularity?: unknown }): Promise<UsageStatsView> {
    const range = parseUsageRange(query.from, query.to);
    if (!range.ok) throw new DomainError('ERR-EST24-RANGE-INVALID');
    const granularity = query.granularity ?? 'TOTAL';
    if (granularity !== 'TOTAL' && granularity !== 'DAY') throw new DomainError('ERR-EST24-RANGE-INVALID');
    const rows = await this.deps.uow.runInTransaction((r) => r.usageCounters.readRange(range.from, range.to));
    const sums = new Map<UsageMetric, number>();
    const byDay = new Map<string, Map<UsageMetric, number>>();
    for (const row of rows) {
      sums.set(row.metric, row.metric === 'ACTIVE_USERS_MONTHLY' ? Math.max(sums.get(row.metric) ?? 0, row.total) : (sums.get(row.metric) ?? 0) + row.total);
      const day = byDay.get(row.day) ?? new Map<UsageMetric, number>();
      day.set(row.metric, row.total);
      byDay.set(row.day, day);
    }
    const toTotals = (map: ReadonlyMap<UsageMetric, number>): UsageTotalView[] => USAGE_METRICS.map((metric) => ({ metric, total: map.get(metric) ?? 0 }));
    return {
      from: range.from,
      to: range.to,
      totals: toTotals(sums),
      days: granularity === 'DAY' ? [...byDay.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, map]) => ({ day, totals: toTotals(map) })) : [],
    };
  }
}
