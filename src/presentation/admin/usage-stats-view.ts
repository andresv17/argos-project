/**
 * Textos y reglas puras de «Estadísticas» en /admin (024, Bloque M, T4136 parte web; prototipo APROBADO `claude/prototipos-024-bloque-m/`, puntos a..i con los valores por defecto).
 * Defecto a: entrada propia «Estadísticas» en la barra (oculta a SUPPORT; si llega por URL se redirige a una sección visible; el aviso 403 solo si el servidor lo devolviera). b: rango inicial = últimos 30 días. c: «por mes» se agrupa en el cliente (suma; el mensual usa el máximo).
 * d: «usuarios activos (día)» = suma diaria y «(mes)» = máximo del rango, con el texto que lo aclara. e: «Vínculos por QR» se muestra. f: detalle en tabla con barra decorativa. g: detalle limitado a las últimas 31 filas.
 * h: el 403 de SUPPORT usa el mensaje del prototipo. i: sin exportación ni comparación (backlog). El día civil es el de Bogotá; el reloj llega inyectado. Sin datos personales ni dinero.
 *
 * @implements REQ-EST24-001, REQ-EST24-004, REQ-EST24-005, INV-024-003, NFR-024-004
 */
import { bogotaDay } from './promo-view.ts';
import type { UsageDay, UsageMetric, UsageStats } from './usage-stats-api.ts';

export const STATS_HEADING = 'Estadísticas de uso';
export const STATS_INTRO = 'Totales agregados de la plataforma. No hay datos por persona ni listados nominales. Los días se cuentan con el huso horario de Colombia (UTC−5).';
export const STATS_LOADING = 'Cargando estadísticas…';
export const STATS_FORBIDDEN_TITLE = 'No tienes permiso para ver las estadísticas.';
export const STATS_FORBIDDEN_BODY = 'Esta sección es solo para los roles Super administrador y Operador. Pide acceso a un Super administrador.';
export const STATS_RATE_TITLE = 'Demasiadas consultas seguidas.';
export const STATS_RATE_BODY = 'Espera unos segundos y vuelve a intentar.';
export const STATS_ERROR = 'No pudimos cargar las estadísticas. Intenta de nuevo.';
export const STATS_EMPTY_TITLE = 'Sin actividad en este rango';
export const RANGE_HINT = 'Máximo 366 días, extremos incluidos. Zona horaria: America/Bogota.';
export const RANGE_INVALID_TITLE = 'Rango no válido.';
export const DETAIL_BARS_NOTE = 'Los días sin datos se muestran como 0. Las barras son solo un apoyo visual: el valor siempre está en texto.';
export const MAX_RANGE_DAYS = 366;
export const DEFAULT_RANGE_DAYS = 30;
export const PRESET_DAYS = [7, 30, 90, 366] as const;
export const DETAIL_MAX_ROWS = 31;

export const METRIC_LABEL: Readonly<Record<UsageMetric, string>> = {
  LOGINS: 'Inicios de sesión',
  ACTIVE_USERS_DAILY: 'Usuarios activos (día)',
  ACTIVE_USERS_MONTHLY: 'Usuarios activos (mes)',
  PETS_CREATED: 'Mascotas creadas',
  HOUSEHOLDS_CREATED: 'Manadas creadas',
  LINKS_VET: 'Vínculos con veterinario',
  LINKS_CARE: 'Vínculos de cuidado',
  LINKS_QR: 'Vínculos por QR',
  CARE_ACTIONS: 'Acciones de cuidado',
  SCENES_GENERATED: 'Escenas generadas',
  ASSISTANT_QUERIES_OWNER: 'Consultas al asistente (dueño)',
  ASSISTANT_QUERIES_VET: 'Consultas al asistente (veterinario)',
  EMAILS_TRANSACTIONAL: 'Correos transaccionales',
  EMAILS_NOTIFICATION: 'Correos de notificación',
  EMAILS_LIST: 'Correos de lista',
};

export const METRIC_GROUPS: ReadonlyArray<{ readonly title: string; readonly metrics: readonly UsageMetric[] }> = [
  { title: 'Actividad', metrics: ['LOGINS', 'ACTIVE_USERS_DAILY', 'ACTIVE_USERS_MONTHLY'] },
  { title: 'Altas', metrics: ['PETS_CREATED', 'HOUSEHOLDS_CREATED'] },
  { title: 'Vínculos', metrics: ['LINKS_VET', 'LINKS_CARE', 'LINKS_QR'] },
  { title: 'Uso del producto', metrics: ['CARE_ACTIONS', 'SCENES_GENERATED'] },
  { title: 'Asistente', metrics: ['ASSISTANT_QUERIES_OWNER', 'ASSISTANT_QUERIES_VET'] },
  { title: 'Correos por familia', metrics: ['EMAILS_TRANSACTIONAL', 'EMAILS_NOTIFICATION', 'EMAILS_LIST'] },
];

/** Aclaración bajo la cifra de los usuarios activos (punto d). */
export const METRIC_UNIT: Readonly<Partial<Record<UsageMetric, string>>> = { ACTIVE_USERS_DAILY: 'suma diaria', ACTIVE_USERS_MONTHLY: 'máximo del rango' };

const COUNT_FORMAT = new Intl.NumberFormat('es-CO');
export const formatCount = (value: number): string => COUNT_FORMAT.format(value);

const DAY_MS = 86_400_000;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const toMs = (iso: string): number | null => {
  const m = ISO.exec(iso);
  if (m === null) return null;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== iso ? null : ms;
};

/** Días del rango con extremos incluidos; `null` si una fecha no es ISO válida. */
export function rangeDays(from: string, to: string): number | null {
  const a = toMs(from);
  const b = toMs(to);
  return a === null || b === null ? null : Math.round((b - a) / DAY_MS) + 1;
}

export const addDays = (iso: string, n: number): string => new Date((toMs(iso) ?? 0) + n * DAY_MS).toISOString().slice(0, 10);

/** Valida el rango en el cliente (espejo de `ERR-EST24-RANGE-INVALID`); `null` = válido. */
export function validateRange(from: string, to: string): string | null {
  const n = from === '' || to === '' ? null : rangeDays(from, to);
  if (n === null) return 'Indica las dos fechas en formato AAAA-MM-DD.';
  if (n < 1) return 'La fecha «Desde» no puede ser posterior a «Hasta».';
  if (n > MAX_RANGE_DAYS) return `El rango máximo es de ${MAX_RANGE_DAYS} días. Reduce el rango (ahora son ${n} días).`;
  return null;
}

/** Rango por defecto: los últimos `days` días terminando hoy (Bogotá). */
export function presetRange(nowMs: number, days: number): { readonly from: string; readonly to: string } {
  const to = bogotaDay(nowMs);
  return { from: addDays(to, -(days - 1)), to };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTH_NAMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function formatDay(iso: string): string {
  const m = ISO.exec(iso);
  return m === null ? iso : `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ''} ${m[1]}`;
}
export function formatMonth(key: string): string {
  const [y, mo] = key.split('-');
  return `${MONTH_NAMES[Number(mo) - 1] ?? ''} ${y ?? ''}`;
}

export const dayCountText = (n: number): string => `${n} ${n === 1 ? 'día' : 'días'}`;

/** Total de la métrica en el rango (0 si no llega). */
export const totalOf = (stats: UsageStats, metric: UsageMetric): number => stats.totals.find((t) => t.metric === metric)?.total ?? 0;
export const isEmptyStats = (stats: UsageStats): boolean => stats.totals.every((t) => t.total === 0);

const valueOf = (day: UsageDay, metric: UsageMetric): number => day.totals.find((t) => t.metric === metric)?.total ?? 0;

export type Granularity = 'DAY' | 'MONTH';
export interface DetailRow {
  readonly label: string;
  readonly value: number;
}
export interface DetailTable {
  readonly rows: readonly DetailRow[];
  readonly totalRows: number;
  readonly max: number;
}

/** Detalle por día o por mes de una métrica (punto c: el mes se agrupa aquí; suma, salvo «activos del mes» = máximo). Las últimas 31 filas (punto g). */
export function detailTable(stats: UsageStats, metric: UsageMetric, granularity: Granularity): DetailTable {
  let all: DetailRow[];
  if (granularity === 'DAY') all = stats.days.map((d) => ({ label: formatDay(d.day), value: valueOf(d, metric) }));
  else {
    const order: string[] = [];
    const sums = new Map<string, number>();
    for (const d of stats.days) {
      const key = d.day.slice(0, 7);
      if (!sums.has(key)) order.push(key);
      const v = valueOf(d, metric);
      sums.set(key, metric === 'ACTIVE_USERS_MONTHLY' ? Math.max(sums.get(key) ?? 0, v) : (sums.get(key) ?? 0) + v);
    }
    all = order.map((key) => ({ label: formatMonth(key), value: sums.get(key) ?? 0 }));
  }
  const rows = all.length > DETAIL_MAX_ROWS ? all.slice(-DETAIL_MAX_ROWS) : all;
  return { rows, totalRows: all.length, max: Math.max(1, ...rows.map((r) => r.value)) };
}

export const barPercent = (value: number, max: number): number => (max <= 0 ? 0 : Math.round((100 * value) / max));

/** Aviso del encabezado del detalle: «(últimos 31 de N)» cuando se recorta. */
export const detailCaption = (metric: UsageMetric, granularity: Granularity, table: DetailTable): string =>
  `${METRIC_LABEL[metric]} por ${granularity === 'DAY' ? 'día' : 'mes'}${table.totalRows > table.rows.length ? ` (últimos ${DETAIL_MAX_ROWS} de ${table.totalRows})` : ''}`;
