/**
 * Fecha de nacimiento OPCIONAL de «Mi cuenta» y correo del alta, lado cliente (Feature 023, Bloque A, [GH:#169], T3518 y T3815; E2, D23-23).
 * - El registro ya NO pide la fecha: es opcional en «Mi cuenta», solo para estadisticas, y no se muestra a nadie. El valor no se guarda en ningun almacenamiento del navegador.
 * - Funciones puras: el dia civil (`America/Bogota`, igual que el servidor) llega como parametro; la regla de 29 de febrero replica la del servidor (cumple el 1 de marzo en anio no bisiesto).
 *
 * @implements REQ-AUT23-001, REQ-AUT23-003, REQ-AUT23-014, NFR-023-004
 */

import { civilFromDays, daysFromCivil } from './civil-days.ts';

/** Textos exactos del prototipo T3511 (aprobado). */
export const BIRTH_DATE_LABEL = 'Fecha de nacimiento';
export const BIRTH_DATE_OPTIONAL_LABEL = 'Fecha de nacimiento (opcional)';
export const BIRTH_DATE_HINT = 'Es opcional y la usamos solo para estadísticas. No se muestra a nadie. Debes tener 18 años o más.';
export const BIRTH_DATE_REQUIRED_MESSAGE = 'Escribe tu fecha de nacimiento.';
export const BIRTH_DATE_FUTURE_MESSAGE = 'La fecha de nacimiento no puede ser futura.';
export const BIRTH_DATE_UNDERAGE_MESSAGE = 'Debes tener 18 años cumplidos para registrar tu fecha de nacimiento.';
export const BIRTH_DATE_SAVED_MESSAGE = 'Fecha de nacimiento guardada.';
export const BIRTH_DATE_ERASED_MESSAGE = 'Fecha de nacimiento borrada.';
export const BIRTH_DATE_FAILED_MESSAGE = 'No se pudo guardar la fecha de nacimiento. Revisa la fecha e intenta de nuevo.';
export const EMAIL_LABEL = 'Correo';
export const EMAIL_HINT = 'Cualquier dominio sirve.';
export const EMAIL_REQUIRED_MESSAGE = 'Escribe tu correo.';
export const EMAIL_FORMAT_MESSAGE = 'Revisa el correo: debe tener el formato nombre@dominio.com.';
/** Piso del selector nativo (el servidor rechaza ademas mas de 120 anios). */
export const BIRTH_DATE_MIN = '1900-01-01';

const MIN_AGE_YEARS = 18;
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const INSTANT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})/;
/** `America/Bogota` es UTC-5 todo el anio (sin horario de verano): antes de las 05:00 UTC el dia civil local aun es el anterior. */
const BOGOTA_UTC_OFFSET_HOURS = 5;

/**
 * Dia civil de hoy en `America/Bogota` (`YYYY-MM-DD`), el mismo huso del reloj del servidor, a partir de un instante ISO UTC (`browserEntropy.nowIso()`, unico reloj de la interfaz).
 * Aritmetica civil pura: la presentacion no usa `Date` (REQ-UI-002). Un instante ilegible devuelve `''` (sin tope: el servidor valida igual).
 */
export function todayCivil(nowIso: string): string {
  const m = INSTANT.exec(nowIso);
  if (m === null) return '';
  const days = daysFromCivil(Number(m[1]), Number(m[2]), Number(m[3])) - (Number(m[4]) < BOGOTA_UTC_OFFSET_HOURS ? 1 : 0);
  return civilFromDays(days);
}

/** Correo con forma `nombre@dominio.ext`; la validacion definitiva (RFC, 254) es del servidor. */
export function isEmailShaped(value: string): boolean {
  return EMAIL_SHAPE.test(value);
}

/** Error del campo de correo del alta, o `undefined`. `value` ya viene recortado; vacio = obligatorio. */
export function registrationEmailError(value: string | undefined): string | undefined {
  if (value === undefined || value === '') return EMAIL_REQUIRED_MESSAGE;
  return isEmailShaped(value) ? undefined : EMAIL_FORMAT_MESSAGE;
}

const isLeap = (y: number): boolean => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const dim = (y: number, m: number): number => (m === 2 ? (isLeap(y) ? 29 : 28) : m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31);

function parse(value: string): { readonly y: number; readonly m: number; readonly d: number } | null {
  const match = ISO.exec(value);
  if (match === null) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  return y < 1 || m < 1 || m > 12 || d < 1 || d > dim(y, m) ? null : { y, m, d };
}

/**
 * Error de la fecha de nacimiento OPCIONAL de «Mi cuenta» (solo al ingresarla): vacia, futura o menor de 18 (mensajes distintos; ninguno revela la regla de huso civil). Una fecha mayor de 120 anios o con formato
 * invalido no se juzga aqui: el servidor responde 422 en el campo `birthDate`.
 */
export function birthDateError(value: string | undefined, today: string): string | undefined {
  if (value === undefined || value === '') return BIRTH_DATE_REQUIRED_MESSAGE;
  const birth = parse(value);
  const now = parse(today);
  if (birth === null || now === null) return undefined;
  if (value > today) return BIRTH_DATE_FUTURE_MESSAGE;
  const md = (x: { readonly m: number; readonly d: number }): number => x.m * 100 + x.d;
  const years = now.y - birth.y - (md(now) < md(birth) ? 1 : 0);
  return years < MIN_AGE_YEARS ? BIRTH_DATE_UNDERAGE_MESSAGE : undefined;
}
