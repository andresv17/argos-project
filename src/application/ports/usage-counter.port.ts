/**
 * Contadores diarios agregados de uso (024, Bloque M, T4133, #181; D24-06; tabla `usage_daily_counters`, clave `(day, metric)`; REQ-EST24-001, REQ-EST24-002, REQ-EST24-005, INV-024-003).
 * Solo numeros por dia civil de `America/Bogota` y metrica: ningun identificador de persona. El incremento es un `UPSERT` que SUMA (exacto con escrituras concurrentes). Todo es `Promise` (INV-ARCH-005).
 *
 * @implements REQ-EST24-001, REQ-EST24-002, REQ-EST24-005, INV-024-003
 */
export const USAGE_METRICS = ['LOGINS', 'EMAILS_TRANSACTIONAL', 'EMAILS_NOTIFICATION', 'EMAILS_LIST', 'SCENES_GENERATED', 'ASSISTANT_QUERIES_OWNER', 'ASSISTANT_QUERIES_VET', 'LINKS_VET', 'LINKS_CARE', 'LINKS_QR', 'PETS_CREATED', 'HOUSEHOLDS_CREATED', 'CARE_ACTIONS', 'ACTIVE_USERS_DAILY', 'ACTIVE_USERS_MONTHLY'] as const;
export type UsageMetric = (typeof USAGE_METRICS)[number];

export interface UsageCounterRow {
  /** Dia civil `YYYY-MM-DD` (America/Bogota). */
  readonly day: string;
  readonly metric: UsageMetric;
  readonly total: number;
}

export interface UsageCounterRepository {
  /** `INSERT ... ON CONFLICT (day, metric) DO UPDATE SET total = total + :by`. */
  increment(day: string, metric: UsageMetric, by: number): Promise<void>;
  /** Filas con `from <= day <= to` (extremos incluidos), por dia y metrica ascendente; dias sin datos no existen. */
  readRange(from: string, to: string): Promise<readonly UsageCounterRow[]>;
  /** Borra los dias ANTERIORES a `cutoffDay` (retencion de 24 meses); devuelve cuantas filas se purgaron. */
  purgeBefore(cutoffDay: string): Promise<number>;
}
