/**
 * Clave HMAC dedicada del correo de invitaciones y de verificacion (feature 023, Bloque F, C-4; REQ-INV23-010, INV-023-003). Lee el entorno solo aqui (INV-ARCH-006).
 * - `ARGOS_INVITE_HMAC_SECRET`: >= 32 caracteres ASCII imprimibles sin espacios; DISTINTA de la de auditoria. Obligatoria con `EMAIL_DRIVER=resend` y con `NODE_ENV=production` (la app no arranca sin ella); sin correo conectado rige una clave fija de DESARROLLO.
 * - `ARGOS_INVITE_HMAC_VERSION`: entero 1..9999 (defecto 1). Rotar = cambiar clave Y subir la version: las filas firmadas con otra version no coinciden nunca y el mantenimiento las retira (el correo no se guarda, no se recalcula).
 * Los mensajes de error nombran solo la variable, nunca su valor.
 *
 * @implements REQ-INV23-010, INV-023-003, REQ-INV23-030
 */
export const INVITE_HMAC_SECRET_ENV = 'ARGOS_INVITE_HMAC_SECRET';
export const INVITE_HMAC_VERSION_ENV = 'ARGOS_INVITE_HMAC_VERSION';
export const INVITE_HMAC_SECRET_MIN_LENGTH = 32;
/** Solo desarrollo y pruebas: nunca rige con `EMAIL_DRIVER=resend`. */
export const DEVELOPMENT_INVITE_HMAC_SECRET = 'development-only-invite-hmac-secret-0001';

export interface InviteHmacConfig {
  readonly secret: string;
  readonly version: number;
}

export function loadInviteHmacConfig(options: { readonly emailConnected: boolean; readonly auditSecret: string }, env: Readonly<Record<string, string | undefined>> = process.env): InviteHmacConfig {
  const rawVersion = env[INVITE_HMAC_VERSION_ENV];
  const version = rawVersion === undefined || rawVersion === '' ? 1 : /^[1-9][0-9]{0,3}$/.test(rawVersion) ? Number(rawVersion) : Number.NaN;
  if (!Number.isInteger(version)) throw new Error(`${INVITE_HMAC_VERSION_ENV} inválida: entero de 1 a 9999.`);
  const secret = env[INVITE_HMAC_SECRET_ENV];
  if (secret === undefined || secret === '') {
    // Falla cerrado: obligatoria con Resend y SIEMPRE en produccion (NODE_ENV=production).
    if (options.emailConnected || env['NODE_ENV'] === 'production') throw new Error(`${INVITE_HMAC_SECRET_ENV} ausente: obligatoria con EMAIL_DRIVER=resend y en produccion.`);
    return { secret: DEVELOPMENT_INVITE_HMAC_SECRET, version };
  }
  if (secret.length < INVITE_HMAC_SECRET_MIN_LENGTH || !/^[\x21-\x7e]+$/.test(secret) || secret === options.auditSecret) {
    throw new Error(`${INVITE_HMAC_SECRET_ENV} inválida: mínimo 32 caracteres ASCII visibles, distinta de la clave de auditoría.`);
  }
  return { secret, version };
}
