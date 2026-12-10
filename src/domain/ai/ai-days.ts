/**
 * Aritmetica de dias civiles `YYYY-MM-DD` del asistente (022): dia siguiente, corte de retencion y mes. Dominio puro y sin `Date` (INV-ARCH-001): algoritmo de dias civiles (proleptico gregoriano).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007
 */
const daysFromCivil = (y0: number, m: number, d: number): number => {
  const y = m <= 2 ? y0 - 1 : y0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
};
const civilFromDays = (z0: number): { y: number; m: number; d: number } => {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return { y: yoe + era * 400 + (m <= 2 ? 1 : 0), m, d };
};
const pad = (n: number, w: number): string => String(n).padStart(w, '0');

/** Mes civil `YYYY-MM` de un dia civil `YYYY-MM-DD` (el dia ya viene en hora de Bogota). */
export const monthOf = (day: string): string => day.slice(0, 7);

/** Instante ISO UTC (`YYYY-MM-DDTHH:MM:SS.mmmZ`) desplazado `deltaDays` dias exactos (UTC no tiene horario de verano): conserva la hora del dia. Sin `Date` (INV-ARCH-001). */
export function shiftIsoTimestampDays(isoTimestamp: string, deltaDays: number): string {
  const t = isoTimestamp.indexOf('T');
  return `${shiftIsoDate(isoTimestamp.slice(0, t), deltaDays)}${isoTimestamp.slice(t)}`;
}

/** `isoDate` desplazado `delta` dias (puede ser negativo). Entrada `YYYY-MM-DD` valida. */
export function shiftIsoDate(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  const c = civilFromDays(daysFromCivil(y, m, d) + delta);
  return `${pad(c.y, 4)}-${pad(c.m, 2)}-${pad(c.d, 2)}`;
}

/** Dia de la semana ISO (0 = lunes) de un dia civil `YYYY-MM-DD`. */
const mondayIndex = (isoDate: string): number => {
  const [y, m, d] = isoDate.split('-').map(Number) as [number, number, number];
  return (((daysFromCivil(y, m, d) + 3) % 7) + 7) % 7;
};

/**
 * Primer dia civil de la ventana de un periodo (023, T3615, D23-25 b): `DAY` = el propio dia, `WEEK` = el lunes ISO, `MONTH` = el dia 1. Es el `day` de la fila GLOBAL de `ai_usage` (sin tabla nueva):
 * cambiar el periodo cambia la clave y el contador efectivo parte de cero. Dominio puro.
 */
export function periodStartDay(period: 'DAY' | 'WEEK' | 'MONTH', today: string): string {
  if (period === 'DAY') return today;
  if (period === 'WEEK') return shiftIsoDate(today, -mondayIndex(today));
  return `${today.slice(0, 7)}-01`;
}

/** Primer dia civil de la ventana SIGUIENTE (instante de reinicio a las 00:00 locales de ese dia). */
export function nextPeriodStartDay(period: 'DAY' | 'WEEK' | 'MONTH', today: string): string {
  if (period === 'DAY') return shiftIsoDate(today, 1);
  if (period === 'WEEK') return shiftIsoDate(today, 7 - mondayIndex(today));
  const [y, m] = today.split('-').map(Number) as [number, number];
  return m === 12 ? `${pad(y + 1, 4)}-01-01` : `${pad(y, 4)}-${pad(m + 1, 2)}-01`;
}
