/**
 * Cambio obligatorio de la clave temporal (Feature 023, T3579; contrato auth-registration 0.5.0, `changeTemporaryPassword`; prototipo aprobado por Neo `cambio-clave-temporal.html`).
 * - El login devuelve 200 con `passwordChangeRequired: true` y una sesión restringida: solo se puede cambiar la clave (SIN pedir la actual) o cerrar sesión.
 * - Reglas de fortaleza: las mismas del registro (`password-strength.ts`); el servidor sigue siendo la autoridad (422) y rechaza una clave igual a la temporal.
 * - La clave escrita nunca se guarda, se registra ni se repite en mensajes. La caducidad de 24 h es la constante `TEMPORARY_PASSWORD_TTL_HOURS` del servidor; aquí solo se nombra en el texto.
 *
 * @implements REQ-USR23-009, REQ-USR23-010, INV-023-001
 */
import { ApiProblem, createAccountApi, unwrap, type AccountApi } from './api.ts';
import { passwordStrength } from './password-strength.ts';

export const TEMPORARY_PASSWORD_ROUTE = '/cambiar-clave-temporal';

/** Textos aprobados por Neo en el prototipo. */
export const TEMP_PW_TEXT = {
  title: 'Debes cambiar tu clave temporal',
  doneTitle: 'Clave actualizada',
  intro: 'Tu administrador te dio una clave temporal. Antes de seguir, crea una clave nueva que solo tú conozcas.',
  expiryNote: 'La clave temporal vence a las 24 horas de haberla recibido. Mientras no la cambies, solo podrás cambiar la clave o cerrar sesión.',
  noCurrent: 'No se te pedirá la clave temporal otra vez: ya iniciaste sesión con ella.',
  weak: 'Esta clave es débil. Usa 10 o más caracteres con mayúscula, número y símbolo.',
  same: 'La nueva clave no puede ser igual a la temporal. Elige una distinta.',
  expired: 'La clave temporal venció. Pide una nueva a tu administrador.',
  failed: 'No pudimos cambiar tu clave. Revisa tu conexión e inténtalo de nuevo.',
  mismatch: 'Las dos claves no coinciden.',
  success: 'Listo, tu clave quedó cambiada. Ya puedes usar Tipi con normalidad.',
} as const;

export type TempPasswordOutcome = 'OK' | 'WEAK' | 'SAME' | 'EXPIRED' | 'FAILED';

/**
 * Traduce el resultado del servidor. 422 `ERR-AUTH-WEAK-PASSWORD` cubre clave débil e igual a la temporal con el mismo código: si el cliente ya la ve FUERTE, el motivo es la temporal.
 * 401/403 = la sesión restringida ya no existe (vencida, o la cuenta ya no está restringida): se pide volver a iniciar sesión. Red, 5xx y 429 = error reintentable.
 */
export function outcomeOfProblem(problem: ApiProblem['problem'], typed: string): TempPasswordOutcome {
  if (problem.status === 401 || problem.status === 403) return 'EXPIRED';
  if (problem.status === 422) return passwordStrength(typed).level === 'STRONG' ? 'SAME' : 'WEAK';
  return 'FAILED';
}

/** `POST /account/password/temporary` con el cliente tipado v45 (204 sin cuerpo). Nunca envía la clave actual. */
export async function submitTemporaryPassword(api: AccountApi, newPassword: string): Promise<TempPasswordOutcome> {
  try {
    await unwrap(api.POST('/account/password/temporary', { params: { header: { 'X-Argos-Request': '1' } }, body: { newPassword } }));
    return 'OK';
  } catch (error) {
    if (error instanceof ApiProblem) return outcomeOfProblem(error.problem, newPassword);
    return 'FAILED';
  }
}

export const defaultTemporaryPasswordApi = (): AccountApi => createAccountApi();
