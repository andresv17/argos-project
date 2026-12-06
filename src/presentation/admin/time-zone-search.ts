/**
 * Lista y búsqueda de zonas IANA del selector de zona horaria (020, T2794; REQ-LOC20-005, EDGE-020-004, AD-20-13). Módulo puro: zonas frecuentes primero y luego `Intl.supportedValuesOf('timeZone')`
 * (con respaldo estático si el navegador no la ofrece). La búsqueda es tolerante a tildes, mayúsculas, guiones bajos y barras. Sin DOM ni red.
 *
 * @implements REQ-LOC20-005, EDGE-020-004
 *
 * Copia literal de `web/time-zone-search.ts` para /admin (021, ajuste de Neo 2026-12-05): la guarda T1235 prohíbe importar de `web/` desde `admin/`; el comportamiento debe ser idéntico (lo vigila `ux-admin-ajustes-neo-021.spec.ts`).
 */
import { FALLBACK_TIME_ZONE, isKnownTimeZone, timeZoneLabel } from './time-zone.ts';

/** Zonas frecuentes de las personas usuarias (Latinoamérica, España y Estados Unidos), en este orden y tras la del navegador. */
export const FREQUENT_TIME_ZONES: readonly string[] = [
  'America/Bogota',
  'America/Mexico_City',
  'America/Lima',
  'America/Guayaquil',
  'America/Argentina/Buenos_Aires',
  'America/Santiago',
  'America/Caracas',
  'America/Panama',
  'Europe/Madrid',
  'America/New_York',
  'America/Los_Angeles',
];

/** Respaldo cuando `Intl.supportedValuesOf` no existe: las frecuentes más las zonas principales del mundo. */
export const STATIC_TIME_ZONES: readonly string[] = [
  ...FREQUENT_TIME_ZONES,
  'America/Chicago',
  'America/Denver',
  'America/Sao_Paulo',
  'America/Montevideo',
  'America/La_Paz',
  'America/Asuncion',
  'America/Costa_Rica',
  'America/Havana',
  'America/Santo_Domingo',
  'America/Toronto',
  'Atlantic/Canary',
  'Europe/Lisbon',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Rome',
  'Africa/Johannesburg',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
];

export interface TimeZoneItem {
  readonly id: string;
  /** «America/Bogota (UTC−5)». */
  readonly label: string;
  readonly frequent: boolean;
}

/** Minúsculas, sin tildes y con `_`/`/` como espacios: «mexico city» encuentra America/Mexico_City. */
export function foldZone(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[_/]+/g, ' ').trim();
}

export function supportedTimeZones(read: () => readonly string[] | undefined = () => (Intl as unknown as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.('timeZone')): readonly string[] {
  let found: readonly string[] | undefined;
  try {
    found = read();
  } catch {
    found = undefined;
  }
  const list = (found === undefined || found.length === 0 ? STATIC_TIME_ZONES : found).filter(isKnownTimeZone);
  return list.includes('UTC') ? list : [...list, 'UTC'];
}

/** Orden de pantalla sin consulta: la zona del navegador, las frecuentes y el resto alfabético, sin repetir. */
export function orderedTimeZones(browserZone: string, all: readonly string[] = supportedTimeZones()): readonly TimeZoneItem[] {
  const head = [browserZone, ...FREQUENT_TIME_ZONES].filter((zone, index, list) => list.indexOf(zone) === index && isKnownTimeZone(zone));
  const rest = all.filter((zone) => !head.includes(zone)).sort((a, b) => a.localeCompare(b, 'en'));
  return [...head, ...rest].map((id) => ({ id, label: timeZoneLabel(id), frequent: head.includes(id) }));
}

/** Zonas que coinciden con la consulta; vacía = todas en el orden de pantalla. Relevancia: prefijo de la ciudad (tras «/») > prefijo del nombre > prefijo de palabra > contiene. */
export function searchTimeZones(query: string, browserZone: string, all: readonly string[] = supportedTimeZones()): readonly TimeZoneItem[] {
  const q = foldZone(query);
  const ordered = orderedTimeZones(browserZone, all);
  if (q === '') return ordered;
  const scored: Array<{ item: TimeZoneItem; score: number; index: number; extra: number }> = [];
  ordered.forEach((item, index) => {
    const name = foldZone(item.id);
    const city = foldZone(item.id.slice(item.id.lastIndexOf('/') + 1));
    const score = city.startsWith(q) ? 0 : name.startsWith(q) ? 1 : name.split(' ').some((word) => word.startsWith(q)) ? 2 : name.includes(q) ? 3 : -1;
    if (score >= 0) scored.push({ item, score, index, extra: score === 0 ? city.length : 0 });
  });
  return scored.sort((a, b) => a.score - b.score || a.extra - b.extra || a.index - b.index).map((s) => s.item);
}

/** Texto del selector cuando la zona elegida es el respaldo por falta de zona del navegador (EDGE-020-004). */
export const FALLBACK_MARK = 'zona por defecto';

export const timeZoneOptionText = (item: TimeZoneItem, fallbackMarked: boolean): string => (fallbackMarked && item.id === FALLBACK_TIME_ZONE ? `${item.label} · ${FALLBACK_MARK}` : item.label);

/** Texto del campo del selector de zona: lo que la persona escribe (aunque quede vacío al borrar) o, sin edición, la zona ya elegida. */
export function zoneInputText(editing: string | null, shown: string): string {
  return editing ?? shown;
}
