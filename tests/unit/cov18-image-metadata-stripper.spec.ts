import { describe, expect, it } from 'vitest';
import { readImageDimensions, stripImageMetadata, validateGeneratedImage } from '../../src/domain/images/image-metadata-stripper.ts';

/**
 * Cobertura de ramas de image-metadata-stripper (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): contenedores mal formados rechazados y bien formados reescritos.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
const table = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const x of bytes) c = table[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const cat = (...parts: Array<Uint8Array | number[]>): Uint8Array => Uint8Array.from(parts.flatMap((p) => [...p]));
const ascii = (text: string): number[] => [...text].map((ch) => ch.charCodeAt(0));
const u32be = (n: number): number[] => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u32le = (n: number): number[] => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];

const SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const pngChunk = (type: string, data: number[]): number[] => {
  const body = cat(ascii(type), data);
  return [...u32be(data.length), ...body, ...u32be(crc(body))];
};
const IHDR = pngChunk('IHDR', [...u32be(1), ...u32be(1), 8, 0, 0, 0, 0]);
const IDAT = pngChunk('IDAT', [0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]);
const IEND = pngChunk('IEND', []);

const jpegSeg = (marker: number, payload: number[]): number[] => [0xff, marker, ...[(payload.length + 2) >> 8, (payload.length + 2) & 255], ...payload];
const SOF = jpegSeg(0xc0, [8, 0, 1, 0, 1, 1, 1, 0x11, 0]);
const SOS = jpegSeg(0xda, [1, 1, 0, 0, 0x3f, 0]);

const riffChunk = (type: string, data: number[]): number[] => [...ascii(type), ...u32le(data.length), ...data, ...(data.length & 1 ? [0] : [])];
const riff = (...chunks: number[][]): Uint8Array => {
  const body = chunks.flat();
  return cat(ascii('RIFF'), u32le(4 + body.length), ascii('WEBP'), body);
};
const VP8L = riffChunk('VP8L', [0x2f, 0, 0, 0, 0, 0]);

describe('JPEG: dimensiones y reescritura', () => {
  it('las dimensiones saltan bytes de relleno 0xFF y dan null si el SOF está truncado o el marcador no es de imagen', () => {
    expect(readImageDimensions('image/jpeg', cat([0xff, 0xd8, 0xff], SOF))).toEqual({ width: 1, height: 1 });
    expect(readImageDimensions('image/jpeg', cat([0xff, 0xd8], SOF.slice(0, 8)))).toBeNull();
    expect(readImageDimensions('image/jpeg', cat([0xff, 0xd8], SOS))).toBeNull();
    expect(readImageDimensions('image/jpeg', cat([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]))).toBeNull();
  });
  it('un archivo válido con relleno y ráfagas 0xFF en el escaneo se conserva sin los segmentos no permitidos', () => {
    const scan = [0x12, 0xff, 0xff, 0xd9];
    const input = cat([0xff, 0xd8], jpegSeg(0xe1, ascii('Exif\0\0datos')), [0xff], SOF, SOS, scan);
    const out = stripImageMetadata('image/jpeg', input);
    expect(out.ok).toBe(true);
    if (out.ok) {
      expect([...out.bytes.subarray(0, 4)]).toEqual([0xff, 0xd8, 0xff, 0xc0]);
      expect(Buffer.from(out.bytes).includes(Buffer.from('Exif'))).toBe(false);
    }
  });
  it('rechaza marcadores reservados, estructura truncada y mime desconocido', () => {
    expect(stripImageMetadata('image/jpeg', cat([0xff, 0xd8], [0xff, 0x01, 0, 0])).ok).toBe(false);
    expect(stripImageMetadata('image/jpeg', cat([0xff, 0xd8], SOF)).ok).toBe(false);
    expect(stripImageMetadata('image/jpeg', cat([0xff, 0xd8], [0x00, 0x00, 0x00, 0x00])).ok).toBe(false);
    expect(stripImageMetadata('image/gif' as never, cat(SIG)).ok).toBe(false);
    expect(stripImageMetadata('image/png', null as never).ok).toBe(false);
  });
});

describe('WebP: reescritura y salida del proveedor', () => {
  it('acepta un solo cuadro y rechaza animación, ausencia de imagen, cabecera parcial y lienzo fuera de límites', () => {
    expect(stripImageMetadata('image/webp', riff(VP8L)).ok).toBe(true);
    expect(stripImageMetadata('image/webp', riff(riffChunk('ANIM', [0, 0, 0, 0, 0, 0]), VP8L)).ok).toBe(false);
    expect(stripImageMetadata('image/webp', riff(riffChunk('EXIF', [1, 2]))).ok).toBe(false);
    expect(stripImageMetadata('image/webp', cat(riff(VP8L), [1, 2, 3, 4]).map((x, i) => (i === 4 ? x + 4 : x))).ok).toBe(false);
    const huge = riffChunk('VP8X', [0, 0, 0, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    expect(stripImageMetadata('image/webp', riff(huge, VP8L)).ok).toBe(false);
  });
  it('la salida valida exige el tipo declarado, el tamaño RIFF coherente y una sola imagen', () => {
    const ok = validateGeneratedImage('image/webp', riff(VP8L), 10_000);
    expect(ok).toMatchObject({ ok: true, mime: 'image/webp' });
    expect(validateGeneratedImage('image/png', riff(VP8L), 10_000)).toEqual({ ok: false, code: 'ERR-SCENE-INVALID-IMAGE' });
    const lying = riff(VP8L);
    lying.set(u32le(lying.length + 100), 4);
    expect(validateGeneratedImage('image/webp', lying, 10_000).ok).toBe(false);
    const tooSmall = riff(VP8L);
    tooSmall.set(u32le(8), 4);
    expect(validateGeneratedImage('image/webp', tooSmall, 10_000).ok).toBe(false);
    expect(validateGeneratedImage('image/webp', cat(riff(VP8L).slice(0, 4), u32le(4 + VP8L.length + 4), riff(VP8L).slice(8), [1, 2, 3, 4]), 10_000).ok).toBe(false);
    expect(validateGeneratedImage('image/webp', riff(riffChunk('ANMF', [0, 0, 0, 0, 0, 0]), VP8L), 10_000).ok).toBe(false);
    expect(validateGeneratedImage('image/webp', riff(riffChunk('XMP ', [1, 2, 3, 4])), 10_000).ok).toBe(false);
  });
  it('un PNG de salida sin datos de imagen y una entrada nula se rechazan', () => {
    expect(validateGeneratedImage('image/png', cat(SIG, IHDR, IEND), 10_000).ok).toBe(false);
    expect(validateGeneratedImage('image/png', cat(SIG, IHDR, IDAT, IEND), 10_000).ok).toBe(true);
    expect(validateGeneratedImage('image/png', null as never, 10_000)).toEqual({ ok: false, code: 'ERR-SCENE-INVALID-IMAGE' });
  });
});
