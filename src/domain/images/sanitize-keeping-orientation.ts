/**
 * Saneador de imágenes que CONSERVA SOLO LA ORIENTACIÓN (020, T2901; ENM-004-AVA-SANEO, REQ-QRF20-002, INV-020-003, NFR-020-003). Función pura del dominio, sin dependencias.
 * Se lee la etiqueta Orientation (EXIF 0x0112, SHORT, valor 1..8; cualquier otro valor = ausente) y se descarta TODO el resto de metadatos reescribiendo el contenedor con la
 * lista blanca de `stripImageMetadata` (JPEG: SOI, DQT, DHT, SOF, DRI, SOS, EOI, APP14 Adobe; PNG: IHDR, PLTE, tRNS, IDAT, IEND; WebP: VP8/VP8L/VP8X/ALPH sin indicadores de metadatos) y se
 * añade un bloque de orientación mínimo creado DESDE CERO (JPEG: un APP1 de 36 bytes; PNG: un `eXIf` de 26 bytes tras IHDR). Los píxeles no se tocan ni se giran. WebP sale SIN orientación (Q-S3).
 * Si no se puede sanear (ilegible, animado, firma incoherente, fuera de límites) devuelve `ok: false`: el llamador NUNCA debe guardar ni servir el original. La salida es un punto fijo
 * (sanear dos veces da los mismos bytes) y se verifica internamente antes de devolverla: se re-sanea y se compara, y se reanaliza la salida con la lista blanca.
 * El recorrido tiene tope de iteraciones; nunca se registran ni devuelven valores EXIF distintos de la orientación (un entero 1..8).
 *
 * @implements REQ-QRF20-002, INV-020-003, NFR-020-003
 */

import { stripImageMetadata, type StrippableMime } from './image-metadata-stripper.ts';

export type OrientationSanitizeResult = { readonly ok: true; readonly mime: StrippableMime; readonly bytes: Uint8Array } | { readonly ok: false };

const MAX_ITERATIONS = 20_000;
const MAX_IFD_ENTRIES = 512;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ascii = (b: Uint8Array, at: number, n: number): string => String.fromCharCode(...b.subarray(at, at + n));
const be32 = (b: Uint8Array, at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b: Uint8Array): number {
  let crc = 0xffffffff;
  for (const x of b) crc = CRC_TABLE[(crc ^ x) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** TIFF mínimo de 26 bytes: `MM\0*`, IFD0 en 8 con UNA entrada (0x0112, SHORT, 1, valor) y sin siguiente IFD. Creado desde cero: no copia nada del original. */
function minimalTiff(orientation: number): Uint8Array {
  return Uint8Array.from([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, 0, 0, 0, 0]);
}

/** Lee la orientación 1..8 de un bloque TIFF; `null` si falta, no es SHORT o el bloque es incoherente. Acotado por los bytes del bloque. */
function tiffOrientation(t: Uint8Array): number | null {
  if (t.length < 14) return null;
  const little = t[0] === 0x49 && t[1] === 0x49;
  if (!little && !(t[0] === 0x4d && t[1] === 0x4d)) return null;
  const u16 = (at: number): number => (little ? t[at]! | (t[at + 1]! << 8) : (t[at]! << 8) | t[at + 1]!);
  const u32 = (at: number): number => (little ? (t[at]! | (t[at + 1]! << 8) | (t[at + 2]! << 16) | (t[at + 3]! << 24)) >>> 0 : be32(t, at));
  if (u16(2) !== 42) return null;
  const ifd = u32(4);
  if (ifd < 8 || ifd + 2 > t.length) return null;
  const count = u16(ifd);
  if (count === 0 || count > MAX_IFD_ENTRIES || ifd + 2 + count * 12 > t.length) return null;
  for (let i = 0; i < count; i += 1) {
    const e = ifd + 2 + i * 12;
    if (u16(e) !== 0x0112) continue;
    if (u16(e + 2) !== 3 || u32(e + 4) !== 1) return null;
    const value = u16(e + 8);
    return value >= 1 && value <= 8 ? value : null;
  }
  return null;
}

function jpegOrientation(b: Uint8Array): number | null {
  let at = 2;
  for (let i = 0; i < MAX_ITERATIONS && at + 4 <= b.length; i += 1) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1]!;
    if (marker === 0xff) { at += 1; continue; }
    if (marker === 0xda || marker === 0xd9) return null;
    const len = (b[at + 2]! << 8) | b[at + 3]!;
    if (len < 2 || at + 2 + len > b.length) return null;
    if (marker === 0xe1 && len >= 8 && ascii(b, at + 4, 6) === 'Exif\0\0') return tiffOrientation(b.subarray(at + 10, at + 2 + len));
    at += 2 + len;
  }
  return null;
}

function pngOrientation(b: Uint8Array): number | null {
  let at = 8;
  for (let i = 0; i < MAX_ITERATIONS && at + 12 <= b.length; i += 1) {
    const len = be32(b, at);
    if (len > 0x7fffffff || at + 12 + len > b.length) return null;
    const type = ascii(b, at + 4, 4);
    if (type === 'eXIf') {
      const data = b.subarray(at + 8, at + 8 + len);
      return tiffOrientation(data.length >= 6 && ascii(data, 0, 6) === 'Exif\0\0' ? data.subarray(6) : data);
    }
    if (type === 'IDAT' || type === 'IEND') return null;
    at += 12 + len;
  }
  return null;
}

/** JPEG: SOI + APP1 de 36 bytes + resto del contenedor ya saneado. */
function withJpegOrientation(stripped: Uint8Array, orientation: number): Uint8Array {
  const tiff = minimalTiff(orientation);
  const segment = Uint8Array.from([0xff, 0xe1, 0x00, 2 + 6 + tiff.length, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
  const out = new Uint8Array(stripped.length + segment.length);
  out.set(stripped.subarray(0, 2), 0);
  out.set(segment, 2);
  out.set(stripped.subarray(2), 2 + segment.length);
  return out;
}

/** PNG: `eXIf` mínimo inmediatamente después de IHDR (antes de IDAT, como exige la especificación). */
function withPngOrientation(stripped: Uint8Array, orientation: number): Uint8Array {
  const tiff = minimalTiff(orientation);
  const body = Uint8Array.from([0x65, 0x58, 0x49, 0x66, ...tiff]);
  const chunk = new Uint8Array(12 + tiff.length);
  new DataView(chunk.buffer).setUint32(0, tiff.length);
  chunk.set(body, 4);
  new DataView(chunk.buffer).setUint32(8 + tiff.length, crc32(body));
  const afterIhdr = 8 + 12 + be32(stripped, 8);
  const out = new Uint8Array(stripped.length + chunk.length);
  out.set(stripped.subarray(0, afterIhdr), 0);
  out.set(chunk, afterIhdr);
  out.set(stripped.subarray(afterIhdr), afterIhdr + chunk.length);
  return out;
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

function sanitizeOnce(mime: StrippableMime, bytes: Uint8Array): Uint8Array | null {
  const stripped = stripImageMetadata(mime, bytes);
  if (!stripped.ok) return null;
  const orientation = mime === 'image/jpeg' ? jpegOrientation(bytes) : mime === 'image/png' && PNG_SIGNATURE.every((x, i) => bytes[i] === x) ? pngOrientation(bytes) : null;
  if (orientation === null) return stripped.bytes;
  return mime === 'image/jpeg' ? withJpegOrientation(stripped.bytes, orientation) : withPngOrientation(stripped.bytes, orientation);
}

/**
 * Saneado que conserva solo la orientación. `ok: false` = no saneable (el original no debe guardarse ni servirse). Nunca lanza.
 * @implements REQ-QRF20-002, INV-020-003
 */
export function sanitizeKeepingOrientation(mime: StrippableMime, bytes: Uint8Array): OrientationSanitizeResult {
  try {
    const out = sanitizeOnce(mime, bytes);
    if (out === null) return { ok: false };
    // Verificación interna: punto fijo (sanear la salida da la misma salida) y píxeles intactos (la salida sin su orientación es exactamente la versión saneada de la entrada).
    const again = sanitizeOnce(mime, out);
    const plain = stripImageMetadata(mime, out);
    const original = stripImageMetadata(mime, bytes);
    if (again === null || !plain.ok || !original.ok || !sameBytes(again, out) || !sameBytes(plain.bytes, original.bytes)) return { ok: false };
    return { ok: true, mime, bytes: out };
  } catch {
    return { ok: false };
  }
}

/** Orientación (1..8) que declara la imagen, o `null`; útil para pruebas y para el registro de la migración (nunca otro valor EXIF). */
export function readOrientation(mime: StrippableMime, bytes: Uint8Array): number | null {
  try {
    return mime === 'image/jpeg' ? jpegOrientation(bytes) : mime === 'image/png' ? pngOrientation(bytes) : null;
  } catch {
    return null;
  }
}
