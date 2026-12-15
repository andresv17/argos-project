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
/** Calendario gregoriano proleptico por aritmetica entera (sin `Date`, INV-ARCH-001): dias desde 1970-01-01 <-> (anio, mes, dia). */
function civilFromDays(days: number): [number, number, number] {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor((doe - Math.floor(doe / 1_460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (month <= 2 ? 1 : 0), month, day];
}
function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}
const daysInMonth = (year: number, month: number): number => daysFromCivil(month === 12 ? year + 1 : year, month === 12 ? 1 : month + 1, 1) - daysFromCivil(year, month, 1);
const dayOfMillis = (millis: number): string => {
  const [y, m, d] = civilFromDays(Math.floor(millis / MS_PER_DAY));
  return `${pad(y, 4)}-${pad(m)}-${pad(d)}`;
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
  return `${pad(year, 4)}-${pad(month + 1)}-${pad(Math.min(d, daysInMonth(year, month + 1)))}`;
}

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
function dayToMillis(value: unknown): number | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DAY.exec(value);
  if (match === null) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return daysFromCivil(year, month, day) * MS_PER_DAY;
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
