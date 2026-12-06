/**
 * Validación y saneado de la foto de perfil COMPLETA, única para la mascota y la cuenta (feature 021, Bloque N, `[GH:#148]`, anexo `avatar-focus-annex.md` §3; REQ-PRF21-006, REQ-PRF21-008,
 * EDGE-021-022, EDGE-021-023, DD-21-16, DD-21-17). Función pura, sin dependencias: tamaño (antes de decodificar) -> firma por magic bytes -> dimensiones de cabecera -> saneado por LISTA BLANCA
 * (`sanitizeKeepingOrientation`; sin reencodificar píxeles) -> dimensiones y bytes sobre la SALIDA saneada y sobre TODAS las cabeceras declaradas. Ya no exige cuadrado: cada lado 64..4096 y
 * `ancho x alto` <= 8 MP. Se devuelve SOLO la versión saneada.
 *
 * @implements REQ-PRF21-006, REQ-PRF21-008, EDGE-021-022, EDGE-021-023, INV-ARC-001, INV-ARC-002
 */

import { AVATAR_FULL_MAX_BYTES, AVATAR_FULL_MAX_PIXELS, AVATAR_FULL_MAX_SIDE, AVATAR_FULL_MIN_SIDE } from '../media/avatar-full-limits.ts';
import { detectMediaType } from '../media/media-signatures.ts';
import { readImageDimensions, type StrippableMime } from './image-metadata-stripper.ts';
import { sanitizeKeepingOrientation } from './sanitize-keeping-orientation.ts';
import { declaredDimensions, type ImageDimension } from './user-avatar-image.ts';

export type AvatarImageVerdict =
  | { readonly ok: true; readonly mime: StrippableMime; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: 'TOO_LARGE' | 'TYPE' | 'INVALID' | 'UNSANEABLE' };

/** Todas las cabeceras dentro de 64..4096 por lado y <= 8 MP. */
function allWithinLimits(dimensions: readonly ImageDimension[]): boolean {
  return dimensions.every(
    (d) =>
      d.width >= AVATAR_FULL_MIN_SIDE &&
      d.height >= AVATAR_FULL_MIN_SIDE &&
      d.width <= AVATAR_FULL_MAX_SIDE &&
      d.height <= AVATAR_FULL_MAX_SIDE &&
      d.width * d.height <= AVATAR_FULL_MAX_PIXELS,
  );
}

/**
 * `TOO_LARGE` = 413 (> 2 MiB), `TYPE` = 415 (vacío, firma desconocida o PDF), `INVALID` = 422 (cabecera corrupta, lado fuera de 64..4096, > 8 MP o salida fuera de límite), `UNSANEABLE` (la lista blanca no puede
 * sanear: animada, firma incoherente): 415 en la mascota (ENM-004-AVA-SANEO de 020, sin cambio) y 422 `ERR-PRF11-AVATAR-INVALID-IMAGE` en la cuenta (011, sin cambio). Nunca lanza.
 * @implements REQ-PRF21-006, REQ-PRF21-008, EDGE-021-023
 */
export function sanitizeAvatarImage(bytes: Uint8Array): AvatarImageVerdict {
  try {
    if (bytes.length > AVATAR_FULL_MAX_BYTES) return { ok: false, reason: 'TOO_LARGE' };
    const detection = detectMediaType(bytes);
    if (!detection.ok || detection.mime === 'application/pdf') return { ok: false, reason: 'TYPE' };
    const mime: StrippableMime = detection.mime;
    const declared = readImageDimensions(mime, bytes);
    if (declared === null || !allWithinLimits([declared])) return { ok: false, reason: 'INVALID' };
    const stripped = sanitizeKeepingOrientation(mime, bytes);
    if (!stripped.ok) return { ok: false, reason: 'UNSANEABLE' }; // animada, firma incoherente o ilegible tras la cabecera
    if (stripped.bytes.length > AVATAR_FULL_MAX_BYTES) return { ok: false, reason: 'INVALID' };
    const headers = declaredDimensions(mime, stripped.bytes);
    if (headers === null || !allWithinLimits(headers)) return { ok: false, reason: 'INVALID' };
    return { ok: true, mime, bytes: stripped.bytes };
  } catch {
    return { ok: false, reason: 'INVALID' };
  }
}
