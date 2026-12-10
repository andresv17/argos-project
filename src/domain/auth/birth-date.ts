/**
 * Fecha de nacimiento OPCIONAL de la cuenta (Feature 023, Bloque A, [GH:#169]; contrato `auth-registration` 0.3.0, E2 D23-23; REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004, D23-04).
 * - E2 (D23-23): el alta ya NO la pide; el titular la ingresa, cambia o borra de forma opcional en «Mi cuenta» (`PUT /account/birth-date`) y solo entonces se valida >= 18. Es para estadísticas futuras: se
 *   persiste en la cuenta viva; nunca en logs, auditoría, API pública ni `/admin` (INV-023-001): el módulo no escribe nada ni refleja el valor en los errores.
 * - La edad se calcula sobre el día civil del reloj inyectado (`ClockPort.todayIsoDate()`, huso `America/Bogota` por configuración): función pura, sin `Date.now` ni entorno.
 * - 29 de febrero: se acepta si el año es bisiesto; en año no bisiesto el cumpleaños cuenta desde el 1 de marzo (la persona cumple 18 el 1 de marzo, no el 28 de febrero: criterio conservador).
 * - Fecha futura, calendario inexistente, formato distinto de `YYYY-MM-DD` o edad mayor de 120 años: el mismo 422 `ERR-SCHEMA-VALIDATION-FAILED` (campo `birthDate`), sin distinguir el motivo.
 *
 * @implements REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004, ERR-SCHEMA-VALIDATION-FAILED
 */

import { DomainError } from '../../generated/index.ts';

/** Mayoría de edad exigida al registrarse (REQ-AUT23-003). */
export const MIN_REGISTRATION_AGE_YEARS = 18;
/** Tope de plausibilidad (EDGE-023-004): una fecha de más de 120 años es inválida. */
export const MAX_BIRTH_AGE_YEARS = 120;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

interface CivilDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

/** `YYYY-MM-DD` de calendario real (mes 1..12, día dentro del mes, 29 de febrero solo en bisiesto) o `null`. */
export function parseCivilDate(value: unknown): CivilDate | null {
  if (typeof value !== 'string') return null;
  const match = ISO_DATE.exec(value);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/**
 * Años cumplidos de `birthDate` en el día civil `today` (ambos `YYYY-MM-DD`). `null` si alguna fecha es inválida o si el nacimiento es posterior a `today`.
 * Compara (mes, día): un 29 de febrero en año no bisiesto aún no cumplió el 28 de febrero y sí el 1 de marzo.
 */
export function ageInYears(birthDate: string, today: string): number | null {
  const birth = parseCivilDate(birthDate);
  const now = parseCivilDate(today);
  if (birth === null || now === null) return null;
  const monthDay = (d: CivilDate): number => d.month * 100 + d.day;
  const years = now.year - birth.year - (monthDay(now) < monthDay(birth) ? 1 : 0);
  return years < 0 ? null : years;
}

/** Cierto si la fecha es válida, no futura, de a lo sumo 120 años y de al menos 18 en `today`. */
export function isAdultBirthDate(birthDate: unknown, today: string): boolean {
  if (typeof birthDate !== 'string') return false;
  const age = ageInYears(birthDate, today);
  return age !== null && age >= MIN_REGISTRATION_AGE_YEARS && age <= MAX_BIRTH_AGE_YEARS;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** 422 uniforme: no refleja el valor ni distingue ausente, futura, menor o inexistente. */
export function birthDateRejected(): DomainError {
  return new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'birthDate: se requiere una fecha de nacimiento válida de una persona mayor de edad.', 'birthDate');
}

/**
 * 0.3.0 (E2, D23-23): el alta (registro local y elección de usuario con Google) NO pide ni acepta fecha de nacimiento; la mayoría de edad se declara con `adultDeclaration=true`. Un cuerpo que trae
 * `birthDate` se rechaza con el mismo 422 uniforme (sin reflejar el valor). Se invoca DESPUÉS de 18+ y Términos (orden de 021 intacto) y ANTES de consultar existencia alguna.
 * @implements REQ-AUT23-003, REQ-AUT23-014, INV-023-001
 */
export function rejectBirthDateAtSignup(input: unknown): void {
  if (isPlainObject(input) && 'birthDate' in input) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'birthDate: el alta no admite fecha de nacimiento; se ingresa de forma opcional en Mi cuenta.', 'birthDate');
}

/**
 * `PUT /account/birth-date` (0.3.0): el cuerpo es exactamente `{ birthDate }`; `null` la borra y una cadena se valida (>= 18 y <= 120 años, día civil de `today`). Devuelve la fecha o `null`.
 * Cualquier otro caso (campo ausente o extra, tipo ajeno, menor, futura, calendario inexistente) es el mismo 422 uniforme, sin reflejar el valor.
 * @implements REQ-AUT23-014, INV-023-001, EDGE-023-004
 */
export function parseBirthDateChange(input: unknown, today: string): string | null {
  if (!isPlainObject(input) || Object.keys(input).length !== 1 || !('birthDate' in input)) throw birthDateRejected();
  const value = input['birthDate'];
  if (value === null) return null;
  if (!isAdultBirthDate(value, today)) throw birthDateRejected();
  return value as string;
}
