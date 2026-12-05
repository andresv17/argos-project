/**
 * Límites de la foto de perfil SIN recorte (feature 021, Bloque N, `[GH:#148]`, anexo `avatar-focus-annex.md` §3; REQ-PRF21-006, REQ-PRF21-008, EDGE-021-023): una sola fuente para la mascota y la cuenta.
 * `app-config.ts` los reexporta (INV-ARCH-006); la capa de aplicación los toma de aquí porque no importa de `infrastructure` (INV-ARCH-004).
 *
 * @implements REQ-PRF21-006, REQ-PRF21-008, EDGE-021-023
 */

/** 2 MiB, medidos sobre el cuerpo recibido (antes de decodificar) y sobre la salida saneada. */
export const AVATAR_FULL_MAX_BYTES = 2_097_152;
/** Lado mínimo (px) de ambos lados. */
export const AVATAR_FULL_MIN_SIDE = 64;
/** Lado máximo (px) de cada lado; sin exigir cuadrado ni proporción (DD-21-17). */
export const AVATAR_FULL_MAX_SIDE = 4096;
/** 8 MP (`ancho x alto`) en TODAS las cabeceras declaradas: defensa contra bombas de descompresión. */
export const AVATAR_FULL_MAX_PIXELS = 8_388_608;
/** Lado mayor (px) al que el CLIENTE reduce sin ampliar antes de subir (DD-21-16). */
export const AVATAR_EXPORT_MAX_SIDE = 2048;
