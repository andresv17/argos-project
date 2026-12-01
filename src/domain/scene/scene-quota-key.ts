/**
 * Clave de la cuota por correo (feature 017, T2421; AD-17-30, REQ-BUG17-014; dictamen `/rama` 2026-12-01). PURO: sin E/S ni criptografia (el HMAC lo calcula el adaptador con el secreto dedicado
 * `ARGOS_SCENE_QUOTA_HMAC_SECRET`). Define la ENTRADA canonica con prefijo de dominio (`mail:` / `user:`), que separa espacios de nombres, y el patron de la clave resultante.
 *
 * @implements REQ-BUG17-014, EDGE-017-020, EDGE-017-021
 */

/** Clave persistida: HMAC-SHA256 en hex MINUSCULAS de 64 caracteres (el mismo patron lo impone el CHECK de la base). */
export const SCENE_QUOTA_KEY_PATTERN = /^[0-9a-f]{64}$/;

/** Prefijos de dominio de la entrada del HMAC (un `user:` nunca puede ser un correo valido). */
export const SCENE_QUOTA_MAIL_PREFIX = 'mail:';
export const SCENE_QUOTA_USER_PREFIX = 'user:';

export interface SceneQuotaIdentity {
  readonly userId: string;
  /** Correo de la cuenta; nulo, vacio o solo espacios = cuenta sin correo. */
  readonly email: string | null | undefined;
}

/**
 * Entrada del HMAC: `mail:<correo normalizado>` (recorte y minusculas, igual que el correo de identidad; sin quitar puntos de Gmail) o, sin correo, `user:<userId>`. Un cambio de correo cambia la
 * clave: el consumo previo no se transfiere (EDGE-017-021).
 */
export function sceneQuotaKeyInput(identity: SceneQuotaIdentity): string {
  const email = identity.email === null || identity.email === undefined ? '' : identity.email.trim().toLowerCase();
  return email === '' ? `${SCENE_QUOTA_USER_PREFIX}${identity.userId}` : `${SCENE_QUOTA_MAIL_PREFIX}${email}`;
}

/** `true` si la entrada lleva uno de los dos prefijos de dominio y algo despues. */
export const hasSceneQuotaKeyDomain = (input: string): boolean =>
  (input.startsWith(SCENE_QUOTA_MAIL_PREFIX) && input.length > SCENE_QUOTA_MAIL_PREFIX.length) || (input.startsWith(SCENE_QUOTA_USER_PREFIX) && input.length > SCENE_QUOTA_USER_PREFIX.length);
