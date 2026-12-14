/**
 * Cliente de /admin para las estadísticas de uso (024, Bloque M, T4136 parte web; contrato `admin-usage-stats` 0.1.0, APPROVED). `GET /api/admin/stats/usage?from&to&granularity=DAY` devuelve solo totales
 * agregados por métrica y día (nunca filas por persona, INV-024-003). La respuesta se valida en forma y solo se conservan los campos del contrato.
 * `SESSION_LOST`: 401/404; `FORBIDDEN`: 403 (SUPPORT); `INVALID`: 422 (`ERR-EST24-RANGE-INVALID`); `RATE_LIMITED`: 429; `FAILED`: red, 5xx o forma inesperada.
 *
 * @implements REQ-EST24-001, REQ-EST24-004, INV-024-003
 */
export const USAGE_METRICS = [
  'LOGINS',
  'ACTIVE_USERS_DAILY',
  'ACTIVE_USERS_MONTHLY',
  'PETS_CREATED',
  'HOUSEHOLDS_CREATED',
  'LINKS_VET',
  'LINKS_CARE',
  'LINKS_QR',
  'CARE_ACTIONS',
  'SCENES_GENERATED',
  'ASSISTANT_QUERIES_OWNER',
  'ASSISTANT_QUERIES_VET',
  'EMAILS_TRANSACTIONAL',
  'EMAILS_NOTIFICATION',
  'EMAILS_LIST',
] as const;
export type UsageMetric = (typeof USAGE_METRICS)[number];

export interface UsageTotals {
  readonly metric: UsageMetric;
  readonly total: number;
}
export interface UsageDay {
  readonly day: string;
  readonly totals: readonly UsageTotals[];
}
export interface UsageStats {
  readonly from: string;
  readonly to: string;
  readonly totals: readonly UsageTotals[];
  readonly days: readonly UsageDay[];
}
export type UsageOutcome =
  | { readonly kind: 'OK'; readonly value: UsageStats }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'RATE_LIMITED' }
  | { readonly kind: 'FAILED' };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const isMetric = (value: unknown): value is UsageMetric => typeof value === 'string' && (USAGE_METRICS as readonly string[]).includes(value);

function parseTotals(raw: unknown): readonly UsageTotals[] | null {
  if (!Array.isArray(raw) || raw.length > USAGE_METRICS.length) return null;
  const out: UsageTotals[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) return null;
    const { metric, total } = item as Record<string, unknown>;
    if (!isMetric(metric) || typeof total !== 'number' || !Number.isInteger(total) || total < 0) return null;
    out.push({ metric, total });
  }
  return out;
}

export function parseUsageStats(body: unknown): UsageStats | null {
  if (typeof body !== 'object' || body === null) return null;
  const { from, to, totals, days } = body as Record<string, unknown>;
  if (typeof from !== 'string' || typeof to !== 'string' || !ISO_DAY.test(from) || !ISO_DAY.test(to)) return null;
  const parsedTotals = parseTotals(totals);
  if (parsedTotals === null || !Array.isArray(days) || days.length > 366) return null;
  const parsedDays: UsageDay[] = [];
  for (const raw of days) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { day, totals: dayTotals } = raw as Record<string, unknown>;
    const rowTotals = parseTotals(dayTotals);
    if (typeof day !== 'string' || !ISO_DAY.test(day) || rowTotals === null) return null;
    parsedDays.push({ day, totals: rowTotals });
  }
  return { from, to, totals: parsedTotals, days: parsedDays };
}

export async function fetchUsageStats(from: string, to: string): Promise<UsageOutcome> {
  try {
    const response = await fetch(`/api/admin/stats/usage?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&granularity=DAY`, { method: 'GET', headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (response.status === 200) {
      const value = parseUsageStats(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    if (response.status === 401 || response.status === 404) return { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (response.status === 422) return { kind: 'INVALID' };
    if (response.status === 429) return { kind: 'RATE_LIMITED' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}
