/**
 * Límites de la feature 023 (constantes puras; sin lectura de entorno).
 *
 * @implements REQ-USR23-008
 */

/** Baja administrativa de una cuenta (T3578, `deactivateUser`): intentos por administrador autenticado e IP en la ventana; cuenta TAMBIÉN los fallidos y se evalúa antes de reverificar el step-up (patrón 015). */
export const ADMIN_USER_DEACTIVATE_LIMIT = { maxAttempts: 10, windowMinutes: 15 } as const;

/** Vigencia de la clave temporal emitida por un administrador (T3579, auth-registration 0.5.0): 24 h desde la emision; vencida, el login responde el 401 uniforme y la sesion restringida cae. Constante del servidor (el contrato no la declara como parametro). */
export const TEMPORARY_PASSWORD_TTL_HOURS = 24;
