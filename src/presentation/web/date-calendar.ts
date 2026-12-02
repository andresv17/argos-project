/**
 * Lógica pura del calendario propio de `DateField` (Feature 017, Bloque J2, AD-17-44, acta /sati Bloque J §3.3): grilla de un mes con la semana desde el lunes, desplazamientos de
 * día, mes y año con ajuste al último día, «hoy» en America/Bogotá, nombres es-CO constantes (sin `Intl`: determinismo en pruebas) y la tabla de teclado del patrón APG
 * «Date Picker Dialog». Sin DOM, sin `Date` dependiente de zona: solo aritmética civil (`civil-days.ts`). Las fechas son cadenas ISO `YYYY-MM-DD`.
 *
 * @implements REQ-PAR17-006, REQ-PAR17-007, EDGE-017-027, EDGE-017-028
 */
import { civilFromDays, daysFromCivil } from './civil-days.ts';

export const MONTH_NAMES: readonly string[] = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** Semana desde el lunes. */
export const WEEKDAY_NAMES: readonly string[] = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const WEEKDAY_ABBR: readonly string[] = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

export interface CivilParts {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
const toIso = (year: number, month: number, day: number): string => `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;

export const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export const daysInMonth = (year: number, month: number): number => (month === 2 ? (isLeapYear(year) ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31);

/** `YYYY-MM-DD` válida en el calendario (29 de febrero solo en bisiesto) → partes; cualquier otra cosa → `null`. */
export function parseCivil(iso: string): CivilParts | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (found === null) return null;
  const year = Number(found[1]);
  const month = Number(found[2]);
  const day = Number(found[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

const daysOf = (iso: string): number => {
  const p = parseCivil(iso);
  return p === null ? Number.NaN : daysFromCivil(p.year, p.month, p.day);
};

/** Filas de 7 celdas (lunes primero) del mes `month` (1..12): ISO del día o `null` fuera del mes. */
export function monthGrid(year: number, month: number): ReadonlyArray<ReadonlyArray<string | null>> {
  const lead = weekdayMondayFirst(toIso(year, month, 1));
  const total = daysInMonth(year, month);
  const cells: Array<string | null> = [...Array.from({ length: lead }, () => null), ...Array.from({ length: total }, (_, i) => toIso(year, month, i + 1))];
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, row) => cells.slice(row * 7, row * 7 + 7));
}

/** Día de la semana con el lunes = 0 … domingo = 6 (1970-01-01 fue jueves). */
export function weekdayMondayFirst(iso: string): number {
  return (((daysOf(iso) + 3) % 7) + 7) % 7;
}

/** Suma `n` días civiles. */
export const shiftDay = (iso: string, n: number): string => civilFromDays(daysOf(iso) + n);

/** Suma `n` meses; si el día no existe en el mes destino se ajusta al último (31 mar − 1 mes = 28/29 feb). */
export function shiftMonth(iso: string, n: number): string {
  const p = parseCivil(iso);
  if (p === null) return iso;
  const index = p.year * 12 + (p.month - 1) + n;
  const year = Math.floor(index / 12);
  const month = (((index % 12) + 12) % 12) + 1;
  return toIso(year, month, Math.min(p.day, daysInMonth(year, month)));
}

export const shiftYear = (iso: string, n: number): string => shiftMonth(iso, n * 12);

/** Fecha civil de Bogotá (UTC−5, sin horario de verano) a partir de un instante en milisegundos. Único uso de reloj del calendario (lo inyecta quien lo llama). */
export const todayBogota = (nowMs: number): string => civilFromDays(Math.floor((nowMs - 5 * 3_600_000) / 86_400_000));

/** «viernes 4 de diciembre de 2026» (nombre accesible de la celda). */
export function dayLabel(iso: string): string {
  const p = parseCivil(iso);
  return p === null ? iso : `${WEEKDAY_NAMES[weekdayMondayFirst(iso)]!} ${p.day} de ${MONTH_NAMES[p.month - 1]!} de ${p.year}`;
}

/** «diciembre de 2026». */
export const monthLabel = (year: number, month: number): string => `${MONTH_NAMES[month - 1]!} de ${year}`;

/** `true` si el día queda fuera de `[min, max]` (cotas ISO opcionales, inclusivas; EDGE-017-027). */
export const isDayDisabled = (iso: string, min?: string, max?: string): boolean => (min !== undefined && min !== '' && iso < min) || (max !== undefined && max !== '' && iso > max);

/** Lleva `iso` al rango `[min, max]` (si las cotas se contradicen gana `min`). */
export function clampIso(iso: string, min?: string, max?: string): string {
  const upper = max !== undefined && max !== '' && iso > max ? max : iso;
  return min !== undefined && min !== '' && upper < min ? min : upper;
}

/** Día con el foco al abrir: el valor si es válido; si es vacío, parcial o inválido, hoy (EDGE-017-028); siempre dentro de `[min, max]`. */
export function initialFocusIso(value: string, todayIso: string, min?: string, max?: string): string {
  return clampIso(parseCivil(value) === null ? todayIso : value, min, max);
}

/** Años del selector: 1990 hasta el año actual + 10, ampliado para incluir siempre el año del valor, y recortado por `min`/`max`. */
export function yearOptions(valueYear: number, nowYear: number, min?: string, max?: string): readonly number[] {
  const minYear = min !== undefined && parseCivil(min) !== null ? parseCivil(min)!.year : null;
  const maxYear = max !== undefined && parseCivil(max) !== null ? parseCivil(max)!.year : null;
  const from = minYear ?? Math.min(1990, valueYear);
  const to = maxYear ?? Math.max(nowYear + 10, valueYear);
  const years: number[] = [];
  for (let y = from; y <= to; y += 1) years.push(y);
  return years;
}

export type CalendarKeyAction = { readonly type: 'move'; readonly iso: string } | { readonly type: 'select' } | { readonly type: 'close' } | { readonly type: 'none' };

/**
 * Tabla de teclado de la grilla (APG): ← → ↑ ↓, Inicio/Fin (lunes/domingo de la semana), RePág/AvPág (mes; con Mayús, año), Entrar o Espacio (elige) y Escape (cierra).
 * El destino se ajusta a `[min, max]`: el foco nunca cae en un día deshabilitado.
 */
export function keyAction(key: string, shift: boolean, iso: string, min?: string, max?: string): CalendarKeyAction {
  const move = (target: string): CalendarKeyAction => ({ type: 'move', iso: clampIso(target, min, max) });
  switch (key) {
    case 'ArrowLeft':
      return move(shiftDay(iso, -1));
    case 'ArrowRight':
      return move(shiftDay(iso, 1));
    case 'ArrowUp':
      return move(shiftDay(iso, -7));
    case 'ArrowDown':
      return move(shiftDay(iso, 7));
    case 'Home':
      return move(shiftDay(iso, -weekdayMondayFirst(iso)));
    case 'End':
      return move(shiftDay(iso, 6 - weekdayMondayFirst(iso)));
    case 'PageUp':
      return move(shift ? shiftYear(iso, -1) : shiftMonth(iso, -1));
    case 'PageDown':
      return move(shift ? shiftYear(iso, 1) : shiftMonth(iso, 1));
    case 'Enter':
    case ' ':
      return isDayDisabled(iso, min, max) ? { type: 'none' } : { type: 'select' };
    case 'Escape':
      return { type: 'close' };
    default:
      return { type: 'none' };
  }
}
