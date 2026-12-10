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
