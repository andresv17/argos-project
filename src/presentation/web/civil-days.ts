/**
 * Aritmética civil pura compartida (sin `Date`, sin zona horaria): días desde 1970-01-01 (algoritmo de Hinnant) y su inverso. Extraída de `care-history.ts` (T2467, AD-17-44) para que el
 * calendario propio de `DateField` (`date-calendar.ts`) no duplique el cálculo.
 *
 * @implements REQ-PAR17-006
 */

/** Días civiles desde 1970-01-01 de la fecha `y-m-d` (mes 1..12). */
export const daysFromCivil = (y: number, m: number, d: number): number => {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
};

/** Inverso de `daysFromCivil`: `YYYY-MM-DD`. */
export const civilFromDays = (z0: number): string => {
  const z = z0 + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp + (mp < 10 ? 3 : -9);
  const y = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
