/**
 * Clave de CIFRADO del correo de las invitaciones pendientes (feature 023, Bloque F; email-invitations 0.2.0 APPROVED, D23-27; veredicto /trinity 2026-12-12). Lee el entorno solo aqui (INV-ARCH-006).
 * - `ARGOS_INVITE_EMAIL_ENC_KEY`: 32 bytes exactos, en base64 (estandar o url) o en 64 caracteres hexadecimales. Secreto NUEVO e independiente: SIN `master`, NUNCA derivado de otra clave (con `master`, ver abajo: propósito derivado propio) y DISTINTO de todas las claves HMAC (invitaciones,
 *   auditoria, baja, supresion). Obligatoria con `EMAIL_DRIVER=resend` y con `NODE_ENV=production` (la app no arranca sin ella). Sin ella en desarrollo: `null` = la creacion de invitaciones falla cerrado y la lista no muestra nada.
 * - `ARGOS_INVITE_EMAIL_ENC_KEY_VERSION`: entero 1..9999 (defecto 1). Va en el AAD de cada fila.
 * - `ARGOS_INVITE_EMAIL_ENC_KEY_PREV` / `ARGOS_INVITE_EMAIL_ENC_KEY_PREV_VERSION`: version anterior para la rotacion perezosa (se descifra con ella y se re-cifra con la vigente). Opcionales; retirar tras ttl + margen.
 * - 024 (T4174, MEDIA-2 del acta /trinity): con clave maestra (`options.master`) la clave VIGENTE se DERIVA por HKDF con el proposito propio `invite-email-enc` (distinto de todos los propositos HMAC por construccion: la regla pasa de
 *   «secretos distintos de entorno» a «propositos distintos derivados»; el cifrado NUNCA comparte salida con un HMAC). La clave legada de entorno, si existe, pasa a ser la anterior (doble lectura por version: se descifra con ella
 *   y se re-cifra con la vigente) y en produccion puede faltar. La version del AAD es la etiqueta `(maestra, k)` (1001..9999). Sin `master` rige el comportamiento anterior.
 * Los mensajes de error nombran solo la variable, nunca su valor.
 *
 * @implements REQ-INV23-005, REQ-INV23-010, INV-023-003, REQ-INV23-030
 */
import { EMAIL_CIPHER_KEY_BYTES } from '../adapters/invite-email-cipher.ts';
import type { InviteEmailEncKey } from '../adapters/aes-gcm-invite-email-cipher.adapter.ts';
import { derivedKeyring, type MasterKeyConfig } from './master-key.ts';

export const INVITE_EMAIL_ENC_KEY_ENV = 'ARGOS_INVITE_EMAIL_ENC_KEY';
export const INVITE_EMAIL_ENC_KEY_VERSION_ENV = 'ARGOS_INVITE_EMAIL_ENC_KEY_VERSION';
export const INVITE_EMAIL_ENC_KEY_PREV_ENV = 'ARGOS_INVITE_EMAIL_ENC_KEY_PREV';
export const INVITE_EMAIL_ENC_KEY_PREV_VERSION_ENV = 'ARGOS_INVITE_EMAIL_ENC_KEY_PREV_VERSION';

export interface InviteEmailEncConfig {
  readonly current: InviteEmailEncKey;
  readonly previous: InviteEmailEncKey | null;
}

const versionOf = (name: string, raw: string | undefined): number => {
  const version = raw === undefined || raw === '' ? 1 : /^[1-9][0-9]{0,3}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(version)) throw new Error(`${name} inválida: entero de 1 a 9999.`);
  return version;
};

/** Decodifica 64 hex o base64/base64url a EXACTAMENTE 32 bytes; cualquier otra cosa es `null`. */
function decodeKey(raw: string): Buffer | null {
  const bytes = /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : /^[A-Za-z0-9+/_-]+={0,2}$/.test(raw) ? Buffer.from(raw, 'base64') : null;
  return bytes !== null && bytes.length === EMAIL_CIPHER_KEY_BYTES ? bytes : null;
}

/** La clave coincide (como texto o como bytes UTF-8) con alguno de los secretos HMAC prohibidos. */
const collides = (raw: string, bytes: Buffer, forbidden: readonly string[]): boolean => forbidden.some((secret) => secret !== '' && (secret === raw || Buffer.from(secret, 'utf8').equals(bytes)));

export function loadInviteEmailEncConfig(
  options: { readonly emailConnected: boolean; readonly forbiddenSecrets: readonly string[]; readonly master?: MasterKeyConfig },
  env: Readonly<Record<string, string | undefined>> = process.env,
): InviteEmailEncConfig | null {
  if (options.master !== undefined) return loadDerived(options.master, env);
  const raw = env[INVITE_EMAIL_ENC_KEY_ENV];
  const version = versionOf(INVITE_EMAIL_ENC_KEY_VERSION_ENV, env[INVITE_EMAIL_ENC_KEY_VERSION_ENV]);
  if (raw === undefined || raw === '') {
    if (options.emailConnected || env['NODE_ENV'] === 'production') throw new Error(`${INVITE_EMAIL_ENC_KEY_ENV} ausente: obligatoria con EMAIL_DRIVER=resend y en produccion.`); // falla cerrado
    return null;
  }
  const bytes = decodeKey(raw);
  if (bytes === null || collides(raw, bytes, options.forbiddenSecrets)) throw new Error(`${INVITE_EMAIL_ENC_KEY_ENV} inválida: 32 bytes exactos (base64 o 64 hex), distinta de las claves HMAC.`);
  const current: InviteEmailEncKey = { key: new Uint8Array(bytes), version };
  const rawPrevious = env[INVITE_EMAIL_ENC_KEY_PREV_ENV];
  if (rawPrevious === undefined || rawPrevious === '') return { current, previous: null };
  const rawPreviousVersion = env[INVITE_EMAIL_ENC_KEY_PREV_VERSION_ENV];
  if (rawPreviousVersion === undefined || rawPreviousVersion === '') throw new Error(`${INVITE_EMAIL_ENC_KEY_PREV_VERSION_ENV} ausente: obligatoria con ${INVITE_EMAIL_ENC_KEY_PREV_ENV}.`);
  const previousVersion = versionOf(INVITE_EMAIL_ENC_KEY_PREV_VERSION_ENV, rawPreviousVersion);
  const previousBytes = decodeKey(rawPrevious);
  if (previousVersion === version) throw new Error(`${INVITE_EMAIL_ENC_KEY_PREV_VERSION_ENV} inválida: distinta de la versión vigente.`);
  if (previousBytes === null || previousBytes.equals(bytes) || collides(rawPrevious, previousBytes, options.forbiddenSecrets)) {
    throw new Error(`${INVITE_EMAIL_ENC_KEY_PREV_ENV} inválida: 32 bytes exactos (base64 o 64 hex), distinta de la vigente y de las claves HMAC.`);
  }
  return { current, previous: { key: new Uint8Array(previousBytes), version: previousVersion } };
}

/** 024 (T4174): vigente derivada; anterior = clave legada (si hay; su version debe ser < 1000 para no chocar con la etiqueta) o la derivada de la maestra anterior. Sin ninguna, `previous` es `null`. */
function loadDerived(master: MasterKeyConfig, env: Readonly<Record<string, string | undefined>>): InviteEmailEncConfig {
  const ring = derivedKeyring(master, 'invite-email-enc');
  const current: InviteEmailEncKey = { key: new Uint8Array(ring.current.bytes), version: ring.current.version };
  const rawLegacy = env[INVITE_EMAIL_ENC_KEY_ENV];
  if (rawLegacy !== undefined && rawLegacy !== '') {
    const legacyBytes = decodeKey(rawLegacy);
    if (legacyBytes === null) throw new Error(`${INVITE_EMAIL_ENC_KEY_ENV} inválida: 32 bytes exactos (base64 o 64 hex).`);
    const legacyVersion = versionOf(INVITE_EMAIL_ENC_KEY_VERSION_ENV, env[INVITE_EMAIL_ENC_KEY_VERSION_ENV]);
    if (legacyVersion === current.version) throw new Error(`${INVITE_EMAIL_ENC_KEY_VERSION_ENV} inválida: distinta de la versión derivada vigente.`);
    return { current, previous: { key: new Uint8Array(legacyBytes), version: legacyVersion } };
  }
  return { current, previous: ring.previous === null ? null : { key: new Uint8Array(ring.previous.bytes), version: ring.previous.version } };
}
