/**
 * Fixtures sintéticas de imágenes con EXIF para las pruebas de saneo que conserva la orientación (020, T2901..T2905). Sin dependencias: JPEG, PNG y WebP mínimos pero estructuralmente válidos
 * para la lista blanca del saneador; los bytes de píxeles son marcadores reconocibles (PIXELS_*) para comprobar que no cambian. Los valores sensibles (GPS, serie, modelo, fecha) son cadenas únicas
 * que las pruebas buscan en la salida para asegurar su ausencia.
 */

export const SECRET_MAKE = 'ZZMARCAZZ';
export const SECRET_MODEL = 'ZZMODELOZZ';
export const SECRET_SERIAL = 'ZZSERIE123ZZ';
export const SECRET_DATE = '2026:01:02 03:04:05';
export const SECRETS: readonly string[] = [SECRET_MAKE, SECRET_MODEL, SECRET_SERIAL, SECRET_DATE, 'GPS', 'ZZXMPZZ', 'ZZCOMENTARIOZZ'];

const ascii = (text: string): number[] => [...text].map((ch) => ch.charCodeAt(0));
const u16be = (n: number): number[] => [(n >> 8) & 255, n & 255];
const u32be = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u32le = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
export const bytesOf = (...parts: number[][]): Uint8Array => Uint8Array.from(parts.flat());

/** Pixeles marcados (dentro del escaneo JPEG / IDAT) para comprobar que no cambian. */
export const PIXELS_JPEG = [0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc];
export const PIXELS_PNG = [0x78, 0x9c, 0x63, 0x60, 0x18, 0x05, 0xa3, 0x60, 0x14, 0x0c, 0x00, 0x00, 0x00, 0x04, 0x00, 0x01];

/** TIFF big-endian con Make, Model, DateTime, Orientation, ExifIFD (serie) y GPS IFD con valores reconocibles. `orientation: null` = sin etiqueta de orientación. */
export function exifTiff(orientation: number | null, order: 'MM' | 'II' = 'MM'): number[] {
  const be = order === 'MM';
  const u16 = (n: number): number[] => (be ? u16be(n) : [n & 255, (n >> 8) & 255]);
  const u32 = (n: number): number[] => (be ? u32be(n) : u32le(n));
  const entry = (tag: number, type: number, count: number, value: number[]): number[] => [...u16(tag), ...u16(type), ...u32(count), ...value];
  const text = (s: string): number[] => [...ascii(s), 0];
  const make = text(SECRET_MAKE);
  const model = text(SECRET_MODEL);
  const date = text(SECRET_DATE);
  const serial = text(SECRET_SERIAL);
  const gpsRef = text('GPS');
  const entriesIfd0 = 5 + (orientation === null ? 0 : 1);
  const ifd0Size = 2 + entriesIfd0 * 12 + 4;
  const dataStart = 8 + ifd0Size;
  const makeAt = dataStart;
  const modelAt = makeAt + make.length;
  const dateAt = modelAt + model.length;
  const exifIfdAt = dateAt + date.length;
  const exifIfdSize = 2 + 12 + 4;
  const serialAt = exifIfdAt + exifIfdSize;
  const gpsIfdAt = serialAt + serial.length;
  const ifd0 = [
    ...u16(entriesIfd0),
    ...entry(0x010f, 2, make.length, u32(makeAt)),
    ...entry(0x0110, 2, model.length, u32(modelAt)),
    ...(orientation === null ? [] : entry(0x0112, 3, 1, [...u16(orientation), 0, 0])),
    ...entry(0x0132, 2, date.length, u32(dateAt)),
    ...entry(0x8769, 4, 1, u32(exifIfdAt)),
    ...entry(0x8825, 4, 1, u32(gpsIfdAt)),
    ...u32(0),
  ];
  const exifIfd = [...u16(1), ...entry(0xa431, 2, serial.length, u32(serialAt)), ...u32(0)];
  const gpsIfd = [...u16(1), ...entry(0x0001, 2, 4, [...gpsRef]), ...u32(0)];
  return [...(be ? [0x4d, 0x4d, 0, 0x2a] : [0x49, 0x49, 0x2a, 0]), ...u32(8), ...ifd0, ...make, ...model, ...date, ...exifIfd, ...serial, ...gpsIfd];
}

const jpegSeg = (marker: number, payload: number[]): number[] => [0xff, marker, ...u16be(payload.length + 2), ...payload];

export interface JpegOptions {
  readonly orientation?: number | null;
  readonly order?: 'MM' | 'II';
  readonly withExif?: boolean;
  readonly trailing?: number[];
}
/** JPEG 64x64 con APP0 (miniatura/JFIF), APP1 EXIF con GPS y datos, APP1 XMP, comentario, DQT, SOF0, DHT, SOS con píxeles marcados y EOI. */
export function jpegWithExif(options: JpegOptions = {}): Uint8Array {
  const { orientation = 6, order = 'MM', withExif = true, trailing = [] } = options;
  return bytesOf(
    [0xff, 0xd8],
    jpegSeg(0xe0, [...ascii('JFIF'), 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]),
    withExif ? jpegSeg(0xe1, [...ascii('Exif'), 0, 0, ...exifTiff(orientation, order)]) : [],
    jpegSeg(0xe1, [...ascii('http://ns.adobe.com/xap/1.0/'), 0, ...ascii('ZZXMPZZ')]),
    jpegSeg(0xfe, ascii('ZZCOMENTARIOZZ')),
    jpegSeg(0xdb, [0, ...Array.from({ length: 64 }, () => 8)]),
    jpegSeg(0xc0, [8, 0, 64, 0, 64, 1, 1, 0x11, 0]),
    jpegSeg(0xc4, [0, ...Array.from({ length: 16 }, (_, i) => (i === 0 ? 1 : 0)), 0]),
    jpegSeg(0xda, [1, 1, 0, 0, 0x3f, 0]),
    PIXELS_JPEG,
    [0xff, 0xd9],
    trailing,
  );
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (b: number[]): number => {
  let c = 0xffffffff;
  for (const x of b) c = CRC_TABLE[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
export const pngChunk = (type: string, data: number[]): number[] => {
  const body = [...ascii(type), ...data];
  return [...u32be(data.length), ...body, ...u32be(crc(body))];
};
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export interface PngOptions {
  readonly orientation?: number | null;
  readonly animated?: boolean;
}
/** PNG 64x64 con eXIf (GPS y datos), tEXt, iTXt XMP, tIME, pHYs, IDAT marcado e IEND. */
export function pngWithExif(options: PngOptions = {}): Uint8Array {
  const { orientation = 6, animated = false } = options;
  return bytesOf(
    PNG_SIG,
    pngChunk('IHDR', [...u32be(64), ...u32be(64), 8, 2, 0, 0, 0]),
    animated ? pngChunk('acTL', [...u32be(2), ...u32be(0)]) : [],
    orientation === null ? [] : pngChunk('eXIf', exifTiff(orientation)),
    pngChunk('tEXt', [...ascii('Comment'), 0, ...ascii('ZZCOMENTARIOZZ')]),
    pngChunk('iTXt', [...ascii('XML:com.adobe.xmp'), 0, 0, 0, 0, 0, ...ascii('ZZXMPZZ')]),
    pngChunk('tIME', [7, 234, 1, 2, 3, 4, 5]),
    pngChunk('pHYs', [...u32be(2835), ...u32be(2835), 1]),
    pngChunk('IDAT', PIXELS_PNG),
    pngChunk('IEND', []),
  );
}

const riffChunk = (type: string, data: number[]): number[] => [...ascii(type), ...u32le(data.length), ...data, ...(data.length & 1 ? [0] : [])];
/** WebP VP8L (sin pérdida) con VP8X y chunks EXIF y XMP con valores reconocibles. */
export function webpWithExif(animated = false): Uint8Array {
  const vp8x = riffChunk('VP8X', [(animated ? 0x02 : 0) | 0x08 | 0x04, 0, 0, 0, 63, 0, 0, 63, 0, 0]);
  const body = [
    ...vp8x,
    ...(animated ? riffChunk('ANIM', [0, 0, 0, 0, 0, 0]) : []),
    ...riffChunk('VP8L', [0x2f, 0x3f, 0xc0, 0x0f, 0x00, 0x10, 0x20, 0x30]),
    ...riffChunk('EXIF', [...ascii('Exif'), 0, 0, ...exifTiff(6)]),
    ...riffChunk('XMP ', ascii('ZZXMPZZ')),
  ];
  return bytesOf(ascii('RIFF'), u32le(4 + body.length), ascii('WEBP'), body);
}

export const ILLEGIBLE_JPEG = bytesOf([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x20, ...ascii('Exif'), 0, 0, 1, 2, 3]);
export const contains = (haystack: Uint8Array, needle: string): boolean => Buffer.from(haystack).includes(Buffer.from(needle, 'latin1'));
export const indexOfSub = (haystack: Uint8Array, needle: number[]): number => Buffer.from(haystack).indexOf(Buffer.from(needle));
