/**
 * Claves de las listas de correo, la baja en un clic y el webhook del proveedor (feature 023, Bloque F, R4, T3761/T3763; REQ-INV23-023, REQ-INV23-024, INV-023-013). Lee el entorno solo aqui (INV-ARCH-006).
 * - `ARGOS_UNSUBSCRIBE_HMAC_SECRET` / `_VERSION`: firma del token de baja. `ARGOS_SUPPRESSION_HMAC_SECRET` / `_VERSION`: hash de las direcciones suprimidas. Cada una >= 32 ASCII visibles, DISTINTAS entre si, de la de invitaciones y de la de
 *   auditoria. Obligatorias con `EMAIL_DRIVER=resend` y con `NODE_ENV=production`; sin correo conectado rigen claves fijas de DESARROLLO. Versiones: entero 1..9999 (defecto 1); rotar = cambiar clave Y subir la version (los enlaces y
 *   supresiones previos dejan de coincidir: runbook).
 * - 024 (T4174, MEDIA-2 del acta /trinity): con clave maestra (`options.master`) la clave VIGENTE de baja y de supresion se DERIVA por HKDF con propositos distintos (`unsubscribe`, `suppression`); la independencia ya no se
 *   exige entre secretos de entorno sino entre propositos derivados (claves distintas por construccion). El secreto legado, si existe (o la constante de desarrollo fuera de produccion), pasa a ser `_PREV` para que los enlaces,
 *   los hashes de supresion y las direcciones ya suprimidas sigan valiendo (EDGE-024-018); en produccion el legado puede faltar. Sin `master` rige el comportamiento anterior.
 * - `EMAIL_WEBHOOK_SECRET`: secreto de firma del webhook de Resend (`whsec_...`). Ausente: el endpoint responde el 401 uniforme (falla cerrado), la app arranca.
 * Los mensajes de error nombran solo la variable, nunca su valor.
 *
 * @implements REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import { DEVELOPMENT_SUPPRESSION_HMAC_SECRET, DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET, type HmacKey } from '../../domain/email/unsubscribe-token.ts';
import { derivedKeyring, type MasterKeyConfig } from './master-key.ts';

export const UNSUBSCRIBE_HMAC_SECRET_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_SECRET';
export const UNSUBSCRIBE_HMAC_VERSION_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_VERSION';
export const SUPPRESSION_HMAC_SECRET_ENV = 'ARGOS_SUPPRESSION_HMAC_SECRET';
export const SUPPRESSION_HMAC_VERSION_ENV = 'ARGOS_SUPPRESSION_HMAC_VERSION';
/** Version anterior de cada clave (rotacion sin cortar enlaces ni olvidar supresiones; H-R4-A/B). Opcionales, solo por entorno; retirar tras la ventana de rotacion. */
export const UNSUBSCRIBE_HMAC_SECRET_PREV_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV';
export const UNSUBSCRIBE_HMAC_SECRET_PREV_VERSION_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_SECRET_PREV_VERSION';
export const SUPPRESSION_HMAC_SECRET_PREV_ENV = 'ARGOS_SUPPRESSION_HMAC_SECRET_PREV';
export const SUPPRESSION_HMAC_SECRET_PREV_VERSION_ENV = 'ARGOS_SUPPRESSION_HMAC_SECRET_PREV_VERSION';
export const EMAIL_WEBHOOK_SECRET_ENV = 'EMAIL_WEBHOOK_SECRET';
export const EMAIL_LIST_HMAC_SECRET_MIN_LENGTH = 32;

export interface EmailListsConfig {
  readonly unsubscribeKey: HmacKey;
  readonly suppressionKey: HmacKey;
  /** Version anterior de la clave de baja / de supresion (`_PREV`), o `null`. */
  readonly previousUnsubscribeKey: HmacKey | null;
  readonly previousSuppressionKey: HmacKey | null;
  /** Secreto `whsec_...` del webhook de Resend, o `null` (el endpoint responde 401). */
  readonly webhookSecret: string | null;
}

const versionOf = (name: string, raw: string | undefined): number => {
  const version = raw === undefined || raw === '' ? 1 : /^[1-9][0-9]{0,3}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(version)) throw new Error(`${name} inválida: entero de 1 a 9999.`);
  return version;
};

export function loadEmailListsConfig(options: { readonly emailConnected: boolean; readonly auditSecret: string; readonly inviteSecret: string; readonly master?: MasterKeyConfig }, env: Readonly<Record<string, string | undefined>> = process.env): EmailListsConfig {
  const strict = options.emailConnected || env['NODE_ENV'] === 'production';
  if (options.master !== undefined) return loadDerived(options.master, strict, options.auditSecret, options.inviteSecret, env);
  const read = (secretEnv: string, versionEnv: string, fallback: string, forbidden: readonly string[]): HmacKey => {
    const version = versionOf(versionEnv, env[versionEnv]);
    const secret = env[secretEnv];
    if (secret === undefined || secret === '') {
      if (strict) throw new Error(`${secretEnv} ausente: obligatoria con EMAIL_DRIVER=resend y en produccion.`); // falla cerrado
      return { secret: fallback, version };
    }
    if (secret.length < EMAIL_LIST_HMAC_SECRET_MIN_LENGTH || !/^[\x21-\x7e]+$/.test(secret) || forbidden.includes(secret)) {
      throw new Error(`${secretEnv} inválida: mínimo 32 caracteres ASCII visibles, distinta de las demás claves HMAC.`);
    }
    return { secret, version };
  };
  const unsubscribeKey = read(UNSUBSCRIBE_HMAC_SECRET_ENV, UNSUBSCRIBE_HMAC_VERSION_ENV, DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET, [options.auditSecret, options.inviteSecret, env[SUPPRESSION_HMAC_SECRET_ENV] ?? '\u0000']);
  const suppressionKey = read(SUPPRESSION_HMAC_SECRET_ENV, SUPPRESSION_HMAC_VERSION_ENV, DEVELOPMENT_SUPPRESSION_HMAC_SECRET, [options.auditSecret, options.inviteSecret, unsubscribeKey.secret]);
  const readPrevious = (secretEnv: string, versionEnv: string, current: HmacKey, forbidden: readonly string[]): HmacKey | null => {
    const secret = env[secretEnv];
    if (secret === undefined || secret === '') return null;
    const rawVersion = env[versionEnv];
    if (rawVersion === undefined || rawVersion === '') throw new Error(`${versionEnv} ausente: obligatoria con ${secretEnv}.`);
    const version = versionOf(versionEnv, rawVersion);
    if (version === current.version) throw new Error(`${versionEnv} inválida: distinta de la versión vigente.`);
    if (secret.length < EMAIL_LIST_HMAC_SECRET_MIN_LENGTH || !/^[\x21-\x7e]+$/.test(secret) || secret === current.secret || forbidden.includes(secret)) {
      throw new Error(`${secretEnv} inválida: mínimo 32 caracteres ASCII visibles, distinta de la vigente y de las demás claves HMAC.`);
    }
    return { secret, version };
  };
  const previousUnsubscribeKey = readPrevious(UNSUBSCRIBE_HMAC_SECRET_PREV_ENV, UNSUBSCRIBE_HMAC_SECRET_PREV_VERSION_ENV, unsubscribeKey, [options.auditSecret, options.inviteSecret, suppressionKey.secret]);
  const previousSuppressionKey = readPrevious(SUPPRESSION_HMAC_SECRET_PREV_ENV, SUPPRESSION_HMAC_SECRET_PREV_VERSION_ENV, suppressionKey, [options.auditSecret, options.inviteSecret, unsubscribeKey.secret, previousUnsubscribeKey?.secret ?? '\u0000']);
  const webhook = env[EMAIL_WEBHOOK_SECRET_ENV];
  if (webhook !== undefined && webhook !== '' && (webhook.length > 512 || !/^[\x21-\x7e]+$/.test(webhook))) throw new Error(`${EMAIL_WEBHOOK_SECRET_ENV} inválida.`);
  return { unsubscribeKey, suppressionKey, previousUnsubscribeKey, previousSuppressionKey, webhookSecret: webhook === undefined || webhook === '' ? null : webhook };
}

/**
 * 024 (T4174): claves derivadas por HKDF. La vigente es la derivada (version etiquetada `(maestra, k)`); la `_PREV` es el secreto legado de entorno (o, fuera de produccion, la constante de desarrollo anterior) para que lo
 * firmado o hasheado antes siga valiendo. Las claves legadas se validan igual que antes (formato y distincion entre ellas: siguen siendo secretos de entorno mientras existan).
 */
function loadDerived(master: MasterKeyConfig, strict: boolean, auditSecret: string, inviteSecret: string, env: Readonly<Record<string, string | undefined>>): EmailListsConfig {
  const legacy = (secretEnv: string, versionEnv: string, fallback: string, forbidden: readonly string[]): HmacKey | null => {
    const version = versionOf(versionEnv, env[versionEnv]);
    const secret = env[secretEnv];
    if (secret === undefined || secret === '') return strict ? null : { secret: fallback, version };
    if (secret.length < EMAIL_LIST_HMAC_SECRET_MIN_LENGTH || !/^[\x21-\x7e]+$/.test(secret) || forbidden.includes(secret)) throw new Error(`${secretEnv} inválida: mínimo 32 caracteres ASCII visibles, distinta de las demás claves HMAC.`);
    return { secret, version };
  };
  const legacyUnsubscribe = legacy(UNSUBSCRIBE_HMAC_SECRET_ENV, UNSUBSCRIBE_HMAC_VERSION_ENV, DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET, [auditSecret, inviteSecret, env[SUPPRESSION_HMAC_SECRET_ENV] ?? '\u0000']);
  const legacySuppression = legacy(SUPPRESSION_HMAC_SECRET_ENV, SUPPRESSION_HMAC_VERSION_ENV, DEVELOPMENT_SUPPRESSION_HMAC_SECRET, [auditSecret, inviteSecret, legacyUnsubscribe?.secret ?? '\u0000']);
  const keyOf = (purpose: 'unsubscribe' | 'suppression'): HmacKey => {
    const ring = derivedKeyring(master, purpose);
    return { secret: ring.current.hex, version: ring.current.version };
  };
  const previousOf = (purpose: 'unsubscribe' | 'suppression', old: HmacKey | null): HmacKey | null => {
    if (old !== null) return old;
    const ring = derivedKeyring(master, purpose);
    return ring.previous === null ? null : { secret: ring.previous.hex, version: ring.previous.version };
  };
  const webhook = env[EMAIL_WEBHOOK_SECRET_ENV];
  if (webhook !== undefined && webhook !== '' && (webhook.length > 512 || !/^[\x21-\x7e]+$/.test(webhook))) throw new Error(`${EMAIL_WEBHOOK_SECRET_ENV} inválida.`);
  const unsubscribeKey = keyOf('unsubscribe');
  const suppressionKey = keyOf('suppression');
  const previousUnsubscribeKey = previousOf('unsubscribe', legacyUnsubscribe);
  const previousSuppressionKey = previousOf('suppression', legacySuppression);
  // Una version legada igual a la etiquetada vigente haria ambiguo el anillo (la misma version con dos claves).
  if (previousUnsubscribeKey !== null && previousUnsubscribeKey.version === unsubscribeKey.version) throw new Error(`${UNSUBSCRIBE_HMAC_VERSION_ENV} inválida: distinta de la versión derivada vigente.`);
  if (previousSuppressionKey !== null && previousSuppressionKey.version === suppressionKey.version) throw new Error(`${SUPPRESSION_HMAC_VERSION_ENV} inválida: distinta de la versión derivada vigente.`);
  return {
    unsubscribeKey,
    suppressionKey,
    previousUnsubscribeKey,
    previousSuppressionKey,
    webhookSecret: webhook === undefined || webhook === '' ? null : webhook,
  };
}
