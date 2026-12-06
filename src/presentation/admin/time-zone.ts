/**
 * Zona horaria del navegador y conversión de la hora del síntoma (020, T2793; REQ-LOC20-002, EDGE-020-004, AD-20-13). Módulo puro: sin DOM ni red; la zona se resuelve con `Intl` y recibe sus lectores como
 * parámetro para probar los respaldos. La hora se captura y se muestra en la zona del navegador; si esta no existe o no es válida, el respaldo es `America/Bogota` y se marca como respaldo.
 *
 * @implements REQ-LOC20-002, EDGE-020-004
 *
 * Copia literal de `web/time-zone.ts` para /admin (021, ajuste de Neo 2026-12-05): la guarda T1235 prohíbe importar de `web/` desde `admin/`; el comportamiento debe ser idéntico (lo vigila `ux-admin-ajustes-neo-021.spec.ts`).
 */
export const FALLBACK_TIME_ZONE = 'America/Bogota';

/**
 * ¿Se envía `occurredTimeZone` al servidor? Activa desde T2801: el servidor acepta y valida el campo (REQ-LOC20-002).
 */
export const SYMPTOM_TIME_ZONE_ACTIVE = true as boolean;

export interface BrowserTimeZone {
  readonly zone: string;
  /** `true` si el navegador no informó una zona válida y se usa `America/Bogota`. */
  readonly isFallback: boolean;
}

/** ¿El identificador lo reconoce el runtime (`Intl`)? Rechaza vacíos, no-cadenas y zonas desconocidas. */
export function isKnownTimeZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.trim() === '' || zone.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

/** Zona IANA del navegador (`Intl.DateTimeFormat().resolvedOptions().timeZone`), con respaldo `America/Bogota` si falta o no es válida (EDGE-020-004). */
export function browserTimeZone(read: () => string | undefined = () => Intl.DateTimeFormat().resolvedOptions().timeZone): BrowserTimeZone {
  let zone: string | undefined;
  try {
    zone = read();
  } catch {
    zone = undefined;
  }
  return isKnownTimeZone(zone) ? { zone, isFallback: false } : { zone: FALLBACK_TIME_ZONE, isFallback: true };
}

/** Desfase de la zona en minutos respecto de UTC en un instante (positivo al este). */
function offsetMinutes(zone: string, instantMs: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(instantMs);
  const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return Math.round((asUtc - Math.floor(instantMs / 1000) * 1000) / 60_000);
}

/** Instante UTC (ms) de una hora de pared `YYYY-MM-DD` + `HH:mm` en `zone`; en un hueco o repetición del horario de verano toma el desfase anterior a la transición. `null` si la entrada no es válida. */
export function wallTimeToInstant(date: string, time: string, zone: string): number | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (d === null || t === null || !isKnownTimeZone(zone)) return null;
  const naive = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  const month = Number(d[2]);
  const daysInMonth = [31, (Number(d[1]) % 4 === 0 && Number(d[1]) % 100 !== 0) || Number(d[1]) % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  if (daysInMonth === undefined || Number(d[3]) < 1 || Number(d[3]) > daysInMonth) return null;
  const first = naive - offsetMinutes(zone, naive) * 60_000;
  const second = naive - offsetMinutes(zone, first) * 60_000;
  return second;
}

/** Hora de pared `{ date, time }` de un instante en `zone`. */
export function instantToWallTime(instantMs: number, zone: string): { readonly date: string; readonly time: string } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(instantMs);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '00';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour') === '24' ? '00' : get('hour')}:${get('minute')}` };
}

/** La hora anotada en `fromZone` vista en `toZone` (misma persona, otra zona del navegador). Sin zona de origen o con una desconocida devuelve la hora tal cual. */
export function convertWallTime(date: string, time: string, fromZone: string | null | undefined, toZone: string): { readonly date: string; readonly time: string } {
  if (fromZone === null || fromZone === undefined || fromZone === toZone) return { date, time };
  const instant = wallTimeToInstant(date, time, fromZone);
  return instant === null || !isKnownTimeZone(toZone) ? { date, time } : instantToWallTime(instant, toZone);
}

/** «America/Bogota (UTC−5)» a partir del desfase en `at`; sin soporte de `shortOffset` queda el identificador solo. */
export function timeZoneLabel(zone: string, at: number = Date.UTC(2026, 0, 15)): string {
  if (!isKnownTimeZone(zone)) return zone;
  const minutes = offsetMinutes(zone, at);
  const sign = minutes < 0 ? '−' : '+';
  const abs = Math.abs(minutes);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return `${zone} (UTC${sign}${hh}${mm === 0 ? '' : `:${String(mm).padStart(2, '0')}`})`;
}

/** Ayuda del campo de hora del síntoma en la zona del navegador (sustituye al texto fijo de Bogotá). */
export function timeFieldHelp(zone: BrowserTimeZone): string {
  return `Hora en tu zona horaria (${zone.zone}${zone.isFallback ? ', por defecto' : ''}), en formato de 24 horas. Por ejemplo, 09:30.`;
}
