/**
 * Clave seudonima de la cuota por correo (feature 017, T2421; AD-17-30, REQ-BUG17-014): HMAC-SHA256 con el secreto DEDICADO `ARGOS_SCENE_QUOTA_HMAC_SECRET` (nunca el de auditoria). El puerto no
 * guarda ni expone el secreto (INV-ARCH-006) y la entrada lleva siempre el prefijo de dominio `mail:` / `user:`. El correo se calcula en memoria y se descarta: nunca se persiste ni se registra.
 *
 * @implements REQ-BUG17-014, INV-ARCH-005, INV-ARCH-006
 */
export interface SceneQuotaKeyPort {
  /** HMAC-SHA256(secreto, entrada) en hex minusculas de 64 caracteres. Lanza (sin eco de la entrada ni del secreto) si la entrada no lleva prefijo de dominio. */
  derive(input: string): string;
}
