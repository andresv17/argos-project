/**
 * Claves de las listas de correo, la baja en un clic y el webhook del proveedor (feature 023, Bloque F, R4, T3761/T3763; REQ-INV23-023, REQ-INV23-024, INV-023-013). Lee el entorno solo aqui (INV-ARCH-006).
 * - `ARGOS_UNSUBSCRIBE_HMAC_SECRET` / `_VERSION`: firma del token de baja. `ARGOS_SUPPRESSION_HMAC_SECRET` / `_VERSION`: hash de las direcciones suprimidas. Cada una >= 32 ASCII visibles, DISTINTAS entre si, de la de invitaciones y de la de
 *   auditoria. Obligatorias con `EMAIL_DRIVER=resend` y con `NODE_ENV=production`; sin correo conectado rigen claves fijas de DESARROLLO. Versiones: entero 1..9999 (defecto 1); rotar = cambiar clave Y subir la version (los enlaces y
 *   supresiones previos dejan de coincidir: runbook).
 * - `EMAIL_WEBHOOK_SECRET`: secreto de firma del webhook de Resend (`whsec_...`). Ausente: el endpoint responde el 401 uniforme (falla cerrado), la app arranca.
 * Los mensajes de error nombran solo la variable, nunca su valor.
 *
 * @implements REQ-INV23-023, REQ-INV23-024, INV-023-013
 */
import { DEVELOPMENT_SUPPRESSION_HMAC_SECRET, DEVELOPMENT_UNSUBSCRIBE_HMAC_SECRET, type HmacKey } from '../../domain/email/unsubscribe-token.ts';

export const UNSUBSCRIBE_HMAC_SECRET_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_SECRET';
export const UNSUBSCRIBE_HMAC_VERSION_ENV = 'ARGOS_UNSUBSCRIBE_HMAC_VERSION';
export const SUPPRESSION_HMAC_SECRET_ENV = 'ARGOS_SUPPRESSION_HMAC_SECRET';
export const SUPPRESSION_HMAC_VERSION_ENV = 'ARGOS_SUPPRESSION_HMAC_VERSION';
export const EMAIL_WEBHOOK_SECRET_ENV = 'EMAIL_WEBHOOK_SECRET';
export const EMAIL_LIST_HMAC_SECRET_MIN_LENGTH = 32;

export interface EmailListsConfig {
  readonly unsubscribeKey: HmacKey;
  readonly suppressionKey: HmacKey;
  /** Secreto `whsec_...` del webhook de Resend, o `null` (el endpoint responde 401). */
  readonly webhookSecret: string | null;
}

const versionOf = (name: string, raw: string | undefined): number => {
  const version = raw === undefined || raw === '' ? 1 : /^[1-9][0-9]{0,3}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(version)) throw new Error(`${name} inválida: entero de 1 a 9999.`);
  return version;
};

export function loadEmailListsConfig(options: { readonly emailConnected: boolean; readonly auditSecret: string; readonly inviteSecret: string }, env: Readonly<Record<string, string | undefined>> = process.env): EmailListsConfig {
  const strict = options.emailConnected || env['NODE_ENV'] === 'production';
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
  const webhook = env[EMAIL_WEBHOOK_SECRET_ENV];
  if (webhook !== undefined && webhook !== '' && (webhook.length > 512 || !/^[\x21-\x7e]+$/.test(webhook))) throw new Error(`${EMAIL_WEBHOOK_SECRET_ENV} inválida.`);
  return { unsubscribeKey, suppressionKey, webhookSecret: webhook === undefined || webhook === '' ? null : webhook };
}
