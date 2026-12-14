/**
 * Reglas puras de las estadisticas agregadas de uso (024, Bloque M, #181; D24-06; REQ-EST24-001..005, EDGE-024-034, EDGE-024-035): dia y mes civiles de `America/Bogota` (UTC-5 fijo, sin horario de verano),
 * validacion del rango (maximo 366 dias, extremos incluidos), corte de la retencion de 24 meses y cuando una escritura de `last_active_at` cuenta como usuario activo nuevo. Sin reloj del sistema (INV-ARCH-001).
 *
 * @implements REQ-EST24-001, REQ-EST24-003, REQ-EST24-004, REQ-EST24-005, EDGE-024-034, EDGE-024-035, INV-024-003
 */
import { MS_PER_DAY, toEpochMillis } from '../auth/utc-timestamp.ts';

const BOGOTA_OFFSET_MS = 5 * 3_600_000;
export const USAGE_MAX_RANGE_DAYS = 366;
export const USAGE_RETENTION_MONTHS = 24;

const pad = (value: number, size = 2): string => String(value).padStart(size, '0');
const dayOfMillis = (millis: number): string => {
  const d = new Date(millis);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Dia civil `YYYY-MM-DD` de Bogota de un instante UTC. */
export function bogotaDay(nowIso: string): string {
  return dayOfMillis(toEpochMillis(nowIso, 'now') - BOGOTA_OFFSET_MS);
}

/** Mes civil `YYYY-MM` de Bogota de un instante UTC. */
export function bogotaMonth(nowIso: string): string {
  return bogotaDay(nowIso).slice(0, 7);
}

/**
 * Una escritura ganada de `last_active_at` suma `ACTIVE_USERS_DAILY` si el dia civil de Bogota cambio (o no habia valor) y `ACTIVE_USERS_MONTHLY` si cambio el mes civil (o no habia valor): una persona cuenta una vez por dia y por mes.
 */
export function activeUserIncrements(previous: string | null, nowIso: string): { readonly daily: boolean; readonly monthly: boolean } {
  if (previous === null) return { daily: true, monthly: true };
  const before = bogotaDay(previous);
  return { daily: before !== bogotaDay(nowIso), monthly: before.slice(0, 7) !== bogotaMonth(nowIso) };
}

/** Primer dia a CONSERVAR: se purgan los dias anteriores a `hoy - 24 meses` (mismo dia del mes; el 29..31 se ajusta al ultimo dia del mes de destino). */
export function retentionCutoffDay(nowIso: string): string {
  const [y, m, d] = bogotaDay(nowIso).split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) - USAGE_RETENTION_MONTHS;
  const year = Math.floor(total / 12);
  const month = total % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${pad(year, 4)}-${pad(month + 1)}-${pad(Math.min(d, lastDay))}`;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
function dayToMillis(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DAY.exec(value);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const millis = Date.UTC(year, month - 1, day);
  const back = new Date(millis);
  return back.getUTCFullYear() === year && back.getUTCMonth() === month - 1 && back.getUTCDate() === day ? millis : null;
}

export type UsageRangeResult = { readonly ok: true; readonly from: string; readonly to: string; readonly days: number } | { readonly ok: false };

/** `from <= to`, fechas ISO reales y como maximo 366 dias con extremos incluidos (367 o mas es invalido). */
export function parseUsageRange(from: unknown, to: unknown): UsageRangeResult {
  const start = dayToMillis(from);
  const end = dayToMillis(to);
  if (start === null || end === null || start > end) return { ok: false };
  const days = Math.round((end - start) / MS_PER_DAY) + 1;
  return days > USAGE_MAX_RANGE_DAYS ? { ok: false } : { ok: true, from: from as string, to: to as string, days };
}
