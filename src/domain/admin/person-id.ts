/**
 * `person_id` de administrador (Feature 015, Bloque F, T2075, GH #91; REQ-ADM15-002, REQ-ADM15-004, INV-ADM15-006; `M-1`/`M-4` `/trinity`, `RD-03`/`RD-05` `/rama`).
 * Dominio PURO: formato `^[A-Za-z0-9_-]{8,64}$`; forma canónica en MINÚSCULAS (el valor se conserva como se escribió, pero la unicidad y toda comparación usan la canónica);
 * máscara `abc…xyz` (3 + 3 caracteres, <= 25 % visible) SOLO si la longitud es >= 24, si no ningún fragmento; generación con CSPRNG de 18 bytes (24 caracteres base64url, 144 bits);
 * y «parte del conflicto» del raíz (solicitante, target y todos los titulares vigentes, por `users.id` y por `person_id` canónico, FALLA CERRADA).
 *
 * @implements REQ-ADM15-002, REQ-ADM15-004, INV-ADM15-006, TRI-F-15, TRI-F-17, TRI-F-25, RD-03, RD-05, M-3, M-4
 */

import type { OneTimeTokenEntropyPort } from '../auth/one-time-token.ts';

const PERSON_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

/** Longitud mínima para mostrar la máscara: por debajo de 24 caracteres ningún fragmento es seguro (TRI-F-25). */
export const PERSON_ID_MASK_MIN_LENGTH = 24;
/** Bytes de entropía de «Generar» (18 bytes = 144 bits >= 128 bits; 24 caracteres base64url sin relleno). */
export const PERSON_ID_GENERATED_BYTES = 18;
const ELLIPSIS = '…';
const VISIBLE_EACH_SIDE = 3;

/** `true` si el valor es una cadena con el formato cerrado (8 a 64 caracteres del alfabeto base64url). */
export function isValidPersonId(value: unknown): value is string {
  return typeof value === 'string' && PERSON_ID_PATTERN.test(value);
}

/** Forma canónica (minúsculas): clave de unicidad y de toda comparación; el alfabeto ya es ASCII, `toLowerCase` es seguro. */
export function canonicalPersonId(value: string): string {
  return value.toLowerCase();
}

/** Máscara `abc…xyz` solo si la longitud es >= 24 (<= 25 % visible); si no, `null` (ningún fragmento). */
export function maskPersonId(value: string): string | null {
  if (value.length < PERSON_ID_MASK_MIN_LENGTH) return null;
  return `${value.slice(0, VISIBLE_EACH_SIDE)}${ELLIPSIS}${value.slice(-VISIBLE_EACH_SIDE)}`;
}

/** Valor nuevo de «Generar»: 18 bytes de la fuente de entropía INYECTADA (puerto de dominio; en producción `CryptoOneTimeTokenEntropyAdapter`, CSPRNG) en base64url. Sin valor por defecto: el dominio no toca `node:crypto`. */
export function generatePersonId(entropy: OneTimeTokenEntropyPort): string {
  return Buffer.from(entropy.nextEntropyBytes(PERSON_ID_GENERATED_BYTES)).toString('base64url');
}

/** Parte del conflicto de una disputa: cuenta de usuario y su `person_id` (si la cuenta lo tiene mapeado). */
export interface ConflictParty {
  readonly userId: string;
  readonly personId: string | null;
}

/**
 * El raíz es parte del conflicto si su `users.id` coincide con el de CUALQUIER parte (solicitante, target y todos los titulares vigentes) o si su `person_id` canónico coincide con el de alguna.
 * FALLA CERRADA (M-3, TRI-F-15): si el mapeo administrador-usuario no puede determinarse (`rootUserId` nulo), la vía queda bloqueada.
 */
export function isRootPartyToConflict(input: { readonly rootUserId: string | null; readonly rootPersonId: string | null; readonly parties: readonly ConflictParty[] }): boolean {
  if (input.rootUserId === null) return true;
  const rootPerson = input.rootPersonId === null ? null : canonicalPersonId(input.rootPersonId);
  return input.parties.some((party) => party.userId === input.rootUserId || (rootPerson !== null && party.personId !== null && canonicalPersonId(party.personId) === rootPerson));
}
