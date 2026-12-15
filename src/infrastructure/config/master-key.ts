/**
 * Clave maestra y derivacion HKDF-SHA256 de los secretos propios del servicio (024, Bloque O, T4173; DEUDA-024-CONSOLIDAR-SECRETS-GCP; REQ-SEC24-001, REQ-SEC24-002, INV-024-006; acta /trinity T4171 C1..C8).
 * Lee el entorno solo aqui (INV-ARCH-006). Reglas fijadas:
 * - `ARGOS_MASTER_KEY` (secreto `argos-master-key`): 32 bytes aleatorios en base64url sin relleno (43 caracteres). Cualquier otra longitud o formato se rechaza (C2). `ARGOS_MASTER_KEY_VERSION`: entero 1..9 (defecto 1);
 *   `ARGOS_MASTER_KEY_PREV` / `_PREV_VERSION`: maestra anterior para la rotacion (opcionales). La version de la maestra NO va en `info` (C3).
 * - `deriveSecret(master, purpose, k)`: `HKDF-SHA256(ikm = maestra, salt = HKDF_SALT, info = "argos|v1|<proposito>|k<N>", L = 32)` con `node:crypto.hkdfSync`, sin dependencias. El proposito es de ENUM CERRADO (9, incluye
 *   `registration-ticket`; C1) y `k` un entero 1..999 (C3); la maestra nunca se usa directamente como clave HMAC ni de cifrado. El salt es unico para todo el servicio y esta documentado aqui (C5).
 * - Etiqueta `(maestra, k)` de cada dato nuevo: `taggedVersion(masterVersion, k) = masterVersion * 1000 + k` (1001..9999), compatible con las columnas y AAD de version 1..9999 (C4). Las versiones de claves legadas
 *   (1..999) no chocan con una etiqueta.
 * - Falla cerrada (C7): con `NODE_ENV=production` o con correo conectado (`EMAIL_DRIVER=resend`) sin maestra valida la aplicacion NO arranca y NO cae a secretos legados. En desarrollo y pruebas rige una maestra CONSTANTE
 *   (`DEVELOPMENT_MASTER_KEY`), rechazada con `NODE_ENV=production` y sin relacion con ninguna clave de produccion.
 * - Ventana de migracion (MEDIA-1 del veredicto /oracle; orden de Neo, Nivel 2): mientras `MIGRATION_WINDOW_OPEN` sea `true`, en produccion se EXIGEN tambien las variables legadas (`LEGACY_SECRET_ENVS`: auditoria y ticket de registro,
 *   baja, supresion, invitaciones, telefono y cifrado del correo) junto a `ARGOS_MASTER_KEY`: son las claves `_PREV` de la doble verificacion, y sin ellas se perderian supresiones, invitaciones y hashes ya emitidos. La ventana esta
 *   CERRADA (`MIGRATION_WINDOW_OPEN = false`, orden de Neo 2026-12-15, sin usuarios reales): los 9 propositos, incluidos `audit`, `share-ip` y `scene-quota`, derivan de la maestra y produccion arranca solo con `ARGOS_MASTER_KEY`.
 * Los mensajes de error nombran solo la variable, nunca su valor.
 *
 * @implements REQ-SEC24-001, REQ-SEC24-002, INV-024-006, EDGE-024-018, EDGE-024-037, REQ-SEC24-003, SC-024-013
 */
import { hkdfSync } from 'node:crypto';
import { redactSecrets } from '../http/cloud-logging.ts';

/** Enum CERRADO de propositos (C1): los 8 secretos derivables de Terraform mas el ticket de registro. */
export const SECRET_PURPOSES = ['audit', 'share-ip', 'phone', 'scene-quota', 'invite', 'invite-email-enc', 'unsubscribe', 'suppression', 'registration-ticket'] as const;
export type SecretPurpose = (typeof SECRET_PURPOSES)[number];

/** Salt unico y fijo del servicio (C5): la separacion entre propositos la da `info`, no el salt. */
export const HKDF_SALT = 'argos|hkdf-salt|v1';
export const MASTER_KEY_BYTES = 32;
export const PURPOSE_VERSION_MAX = 999;
export const MASTER_VERSION_MAX = 9;

export const MASTER_KEY_ENV = 'ARGOS_MASTER_KEY';
export const MASTER_KEY_VERSION_ENV = 'ARGOS_MASTER_KEY_VERSION';
export const MASTER_KEY_PREV_ENV = 'ARGOS_MASTER_KEY_PREV';
export const MASTER_KEY_PREV_VERSION_ENV = 'ARGOS_MASTER_KEY_PREV_VERSION';

/** Solo desarrollo y pruebas (32 bytes constantes en base64url): rechazada con `NODE_ENV=production`. */
export const DEVELOPMENT_MASTER_KEY = Buffer.from('argos-development-only-master-key', 'utf8').subarray(0, MASTER_KEY_BYTES).toString('base64url');

export interface MasterKey {
  readonly key: Buffer;
  readonly version: number;
}
export interface MasterKeyConfig {
  readonly current: MasterKey;
  readonly previous: MasterKey | null;
  /** `development` = maestra constante (nunca en produccion). */
  readonly source: 'environment' | 'development';
}

/** Ventana de migracion CERRADA (orden de Neo, 2026-12-15: sin usuarios reales, 9/9 propositos derivan de la maestra). Abierta, el servidor exigiria los secretos legados ademas de la maestra (se cierra solo por cambio de codigo aprobado por Neo). */
export const MIGRATION_WINDOW_OPEN = false;

/** Variables legadas que cubren la doble verificacion (el ticket de registro legado usa la clave de auditoria). */
export const LEGACY_SECRET_ENVS = [
  'ARGOS_AUDIT_HMAC_SECRET',
  'ARGOS_UNSUBSCRIBE_HMAC_SECRET',
  'ARGOS_SUPPRESSION_HMAC_SECRET',
  'ARGOS_INVITE_HMAC_SECRET',
  'PHONE_HMAC_KEY',
  'ARGOS_INVITE_EMAIL_ENC_KEY',
] as const;

/** Nombres de las variables legadas ausentes o vacias exigidas por la ventana de migracion en produccion (vacio fuera de produccion o con la ventana cerrada). Nunca devuelve valores. */
export function missingLegacySecrets(env: Readonly<Record<string, string | undefined>> = process.env, windowOpen: boolean = MIGRATION_WINDOW_OPEN): readonly string[] {
  if (!windowOpen || env['NODE_ENV'] !== 'production') return [];
  return LEGACY_SECRET_ENVS.filter((name) => env[name] === undefined || env[name] === '');
}

/** Falla cerrada de arranque: en produccion, con la ventana abierta, sin todas las legadas junto a la maestra el servidor no arranca; el motivo (solo nombres) se registra con `report`. */
export function assertLegacySecretsPresent(env: Readonly<Record<string, string | undefined>> = process.env, report: (message: string) => void = (m) => console.error(redactSecrets(m, env['DATABASE_URL'])), windowOpen: boolean = MIGRATION_WINDOW_OPEN): void {
  const missing = missingLegacySecrets(env, windowOpen);
  if (missing.length === 0) return;
  const reason = `Ventana de migracion HKDF abierta: con ${MASTER_KEY_ENV} en produccion tambien se exigen las variables legadas (${missing.join(', ')} ausentes); sin ellas se perderian supresiones, invitaciones y hashes. La aplicacion no arranca.`;
  report(`[secrets] ${reason}`);
  throw new Error(reason);
}

const isPurpose = (value: unknown): value is SecretPurpose => typeof value === 'string' && (SECRET_PURPOSES as readonly string[]).includes(value);

/** `info` de HKDF desde el enum cerrado; rechaza proposito fuera del enum y `k` fuera de 1..999. */
export function infoOf(purpose: SecretPurpose, purposeVersion: number): Buffer {
  if (!isPurpose(purpose)) throw new Error('Proposito de derivacion fuera del enum cerrado.');
  if (!Number.isInteger(purposeVersion) || purposeVersion < 1 || purposeVersion > PURPOSE_VERSION_MAX) throw new Error(`Version de proposito invalida: entero de 1 a ${PURPOSE_VERSION_MAX}.`);
  return Buffer.from(`argos|v1|${purpose}|k${purposeVersion}`, 'utf8');
}

/** `HKDF-SHA256(ikm = maestra, salt = HKDF_SALT, info = argos|v1|<proposito>|k<N>, L = 32)`. */
export function deriveSecret(masterKey: Uint8Array, purpose: SecretPurpose, purposeVersion: number): Buffer {
  if (masterKey.length !== MASTER_KEY_BYTES) throw new Error('La clave maestra debe tener 32 bytes.');
  return Buffer.from(hkdfSync('sha256', masterKey, Buffer.from(HKDF_SALT, 'utf8'), infoOf(purpose, purposeVersion), 32));
}

/** Clave derivada en hexadecimal (64 caracteres): sirve a los consumidores que esperan un secreto de texto. */
export const deriveSecretHex = (masterKey: Uint8Array, purpose: SecretPurpose, purposeVersion: number): string => deriveSecret(masterKey, purpose, purposeVersion).toString('hex');

/** Etiqueta `(version de maestra, version de proposito)` en un solo entero 1001..9999 (C4). */
export function taggedVersion(masterVersion: number, purposeVersion: number): number {
  if (!Number.isInteger(masterVersion) || masterVersion < 1 || masterVersion > MASTER_VERSION_MAX) throw new Error(`Version de maestra invalida: entero de 1 a ${MASTER_VERSION_MAX}.`);
  if (!Number.isInteger(purposeVersion) || purposeVersion < 1 || purposeVersion > PURPOSE_VERSION_MAX) throw new Error(`Version de proposito invalida: entero de 1 a ${PURPOSE_VERSION_MAX}.`);
  return masterVersion * 1000 + purposeVersion;
}

/** Decodifica base64url sin relleno de EXACTAMENTE 32 bytes (formato unico; el texto imprimible o el base64 estandar no valen); si no, `null`. */
export function decodeMasterKey(raw: string): Buffer | null {
  if (!/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
  const bytes = Buffer.from(raw, 'base64url');
  return bytes.length === MASTER_KEY_BYTES && bytes.toString('base64url') === raw ? bytes : null;
}

const versionOf = (name: string, raw: string | undefined): number => {
  const version = raw === undefined || raw === '' ? 1 : /^[1-9]$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(version)) throw new Error(`${name} inválida: entero de 1 a ${MASTER_VERSION_MAX}.`);
  return version;
};

/** Carga la maestra con falla cerrada en produccion y con correo conectado; sin retorno a secretos legados. */
export function loadMasterKeyConfig(options: { readonly emailConnected: boolean }, env: Readonly<Record<string, string | undefined>> = process.env): MasterKeyConfig {
  const production = env['NODE_ENV'] === 'production';
  const strict = production || options.emailConnected;
  const raw = env[MASTER_KEY_ENV];
  const version = versionOf(MASTER_KEY_VERSION_ENV, env[MASTER_KEY_VERSION_ENV]);
  if (raw === undefined || raw === '') {
    if (strict) throw new Error(`${MASTER_KEY_ENV} ausente: obligatoria con EMAIL_DRIVER=resend y en produccion (sin ella la aplicacion no arranca y no usa secretos legados).`);
    return { current: { key: decodeMasterKey(DEVELOPMENT_MASTER_KEY) ?? Buffer.alloc(0), version }, previous: null, source: 'development' };
  }
  const key = decodeMasterKey(raw);
  if (key === null || (strict && raw === DEVELOPMENT_MASTER_KEY)) throw new Error(`${MASTER_KEY_ENV} inválida: 32 bytes aleatorios en base64url sin relleno (43 caracteres), distinta de la de desarrollo.`);
  const rawPrevious = env[MASTER_KEY_PREV_ENV];
  if (rawPrevious === undefined || rawPrevious === '') return { current: { key, version }, previous: null, source: 'environment' };
  const previousVersion = versionOf(MASTER_KEY_PREV_VERSION_ENV, env[MASTER_KEY_PREV_VERSION_ENV]);
  const previousKey = decodeMasterKey(rawPrevious);
  if (env[MASTER_KEY_PREV_VERSION_ENV] === undefined || env[MASTER_KEY_PREV_VERSION_ENV] === '') throw new Error(`${MASTER_KEY_PREV_VERSION_ENV} ausente: obligatoria con ${MASTER_KEY_PREV_ENV}.`);
  if (previousVersion === version) throw new Error(`${MASTER_KEY_PREV_VERSION_ENV} inválida: distinta de la versión vigente.`);
  if (previousKey === null || previousKey.equals(key) || (strict && rawPrevious === DEVELOPMENT_MASTER_KEY)) throw new Error(`${MASTER_KEY_PREV_ENV} inválida: 32 bytes en base64url, distinta de la vigente y de la de desarrollo.`);
  return { current: { key, version }, previous: { key: previousKey, version: previousVersion }, source: 'environment' };
}

/** Clave vigente de un proposito con su etiqueta; con maestra anterior, tambien la anterior (rotacion de la maestra). */
export function derivedKeyring(master: MasterKeyConfig, purpose: SecretPurpose, purposeVersion = 1): { readonly current: { readonly hex: string; readonly bytes: Buffer; readonly version: number }; readonly previous: { readonly hex: string; readonly bytes: Buffer; readonly version: number } | null } {
  const at = (m: MasterKey): { hex: string; bytes: Buffer; version: number } => {
    const bytes = deriveSecret(m.key, purpose, purposeVersion);
    return { hex: bytes.toString('hex'), bytes, version: taggedVersion(m.version, purposeVersion) };
  };
  return { current: at(master.current), previous: master.previous === null ? null : at(master.previous) };
}
