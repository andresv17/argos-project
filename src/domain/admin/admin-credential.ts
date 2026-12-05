/**
 * Acceso de administrador con usuario y contraseña (feature 021, Bloque O, `[GH:#139]`; anexo `admin-credentials-annex.md` APPROVED; REQ-ADM21-010..014, INV-021-009, INV-021-010).
 * Dominio PURO: forma del usuario, normalización, contraseña temporal por CSPRNG (la entropía llega inyectada, nunca `node:crypto`) y estados. NO declara hash, política de contraseña,
 * bloqueo ni límite por IP: los importa quien lo usa de `password-policy.ts`, `auth-policies.ts` y `app-config.ts` (INV-021-010, DD-21-21).
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, INV-021-010, EDGE-021-027
 */

import { isPasswordCompliant, PASSWORD_SYMBOLS } from '../auth/password-policy.ts';
import type { OneTimeTokenEntropyPort } from '../auth/one-time-token.ts';

/** Límites del usuario de administrador (CHECK de `admin_credentials.username`, anexo §2). */
export const ADMIN_USERNAME_MIN_LENGTH = 3;
export const ADMIN_USERNAME_MAX_LENGTH = 64;
const ADMIN_USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export type AdminCredentialStatus = 'ACTIVE' | 'DISABLED';

/** Recorte y minúsculas: la única normalización del usuario de administrador (clave de unicidad y de intentos). */
export const normalizeAdminUsername = (username: string): string => username.trim().toLowerCase();

/** `true` si el usuario (sin recortar) tiene 3..64 caracteres del alfabeto `[A-Za-z0-9._-]`; el espacio se rechaza como en el portal de usuarios. */
export const isValidAdminUsername = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= ADMIN_USERNAME_MIN_LENGTH && value.length <= ADMIN_USERNAME_MAX_LENGTH && ADMIN_USERNAME_PATTERN.test(value);

/** Estado de la fila tal como lo guarda la base; un valor desconocido es `null` (falla cerrada: sin acceso). */
export const parseAdminCredentialStatus = (value: unknown): AdminCredentialStatus | null => (value === 'ACTIVE' || value === 'DISABLED' ? value : null);

const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';
const ALPHABET = `${UPPER}${LOWER}${DIGITS}`;
/** Longitud de la contraseña temporal (dentro de la política 10..128). */
export const TEMPORARY_PASSWORD_LENGTH = 16;
const MAX_ATTEMPTS = 8;

/** Elige sin sesgo de módulo: descarta los bytes que caen en el resto de la división. */
function pick(entropy: OneTimeTokenEntropyPort, set: string, pool: { bytes: Uint8Array; index: number }): string {
  const limit = 256 - (256 % set.length);
  for (;;) {
    if (pool.index >= pool.bytes.length) {
      pool.bytes = entropy.nextEntropyBytes(64);
      pool.index = 0;
    }
    const byte = pool.bytes[pool.index++]!;
    if (byte < limit) return set[byte % set.length]!;
  }
}

/**
 * Contraseña temporal por CSPRNG que cumple la política vigente (mayúscula, número, símbolo, no común): una de cada clase obligatoria y el resto del alfabeto, mezcladas con Fisher-Yates.
 * Sin caracteres ambiguos (0/O, 1/l/I). Se muestra UNA vez a quien crea la cuenta y nunca se persiste (INV-021-009).
 */
export function generateTemporaryPassword(entropy: OneTimeTokenEntropyPort): string {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const pool = { bytes: entropy.nextEntropyBytes(64), index: 0 };
    const characters = [pick(entropy, UPPER, pool), pick(entropy, DIGITS, pool), pick(entropy, PASSWORD_SYMBOLS, pool)];
    while (characters.length < TEMPORARY_PASSWORD_LENGTH) characters.push(pick(entropy, ALPHABET, pool));
    for (let i = characters.length - 1; i > 0; i -= 1) {
      const limit = 256 - (256 % (i + 1));
      let byte = 255;
      do {
        if (pool.index >= pool.bytes.length) {
          pool.bytes = entropy.nextEntropyBytes(64);
          pool.index = 0;
        }
        byte = pool.bytes[pool.index++]!;
      } while (byte >= limit);
      const j = byte % (i + 1);
      [characters[i], characters[j]] = [characters[j]!, characters[i]!];
    }
    const candidate = characters.join('');
    if (isPasswordCompliant(candidate)) return candidate;
  }
  throw new Error('No se pudo generar una contraseña temporal conforme a la política.');
}
