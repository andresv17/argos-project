/**
 * Límites de la feature 023 (constantes puras; sin lectura de entorno).
 *
 * @implements REQ-USR23-008
 */

/** Baja administrativa de una cuenta (T3578, `deactivateUser`): intentos por administrador autenticado e IP en la ventana; cuenta TAMBIÉN los fallidos y se evalúa antes de reverificar el step-up (patrón 015). */
export const ADMIN_USER_DEACTIVATE_LIMIT = { maxAttempts: 10, windowMinutes: 15 } as const;
