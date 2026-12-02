import { describe, expect, it } from 'vitest';
import { sanitizeUserAvatar, userAvatarMimeOf } from '../../src/domain/images/user-avatar-image.ts';

/**
 * Cobertura de ramas de user-avatar-image (Feature 018, Bloque C, T2581; REQ-COV18-001, REQ-COV18-003): foto de perfil válida por formato, no cuadrada y corrupta.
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
const pngChunk = (type: string, data: number[]): number[] => {
  const body = cat(ascii(type), data);
  return [...u32be(data.length), ...body, ...u32be(crc(body))];
};
const png = (w: number, h: number): Uint8Array =>
  cat([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], pngChunk('IHDR', [...u32be(w), ...u32be(h), 8, 0, 0, 0, 0]), pngChunk('IDAT', [0x78, 0x9c, 0x63, 0, 0, 0, 2, 0, 1]), pngChunk('IEND', []));
const seg = (marker: number, payload: number[]): number[] => [0xff, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255, ...payload];
const jpeg = (w: number, h: number): Uint8Array =>
  cat([0xff, 0xd8], seg(0xdb, new Array(65).fill(1)), seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0]), seg(0xda, [1, 1, 0, 0, 0x3f, 0]), [0x12, 0xff, 0x00, 0xff, 0xd0, 0x34], [0xff, 0xd9]);
const chunk = (type: string, data: number[]): number[] => [...ascii(type), ...u32le(data.length), ...data, ...(data.length & 1 ? [0] : [])];
const riff = (...chunks: number[][]): Uint8Array => {
  const body = chunks.flat();
  return cat(ascii('RIFF'), u32le(4 + body.length), ascii('WEBP'), body);
};
const vp8l = (w: number, h: number): number[] => chunk('VP8L', [0x2f, ...u32le((w - 1) | ((h - 1) << 14)), 0]);
const vp8x = (w: number, h: number): number[] => chunk('VP8X', [0, 0, 0, 0, (w - 1) & 255, ((w - 1) >> 8) & 255, 0, (h - 1) & 255, ((h - 1) >> 8) & 255, 0]);

describe('foto de perfil por formato', () => {
  it('acepta un PNG, un JPEG con datos de escaneo y un WebP cuadrados dentro del rango y conserva su tipo', () => {
    expect(sanitizeUserAvatar(png(64, 64))).toMatchObject({ ok: true, mime: 'image/png' });
    expect(sanitizeUserAvatar(jpeg(64, 64))).toMatchObject({ ok: true, mime: 'image/jpeg' });
    expect(sanitizeUserAvatar(riff(vp8l(64, 64)))).toMatchObject({ ok: true, mime: 'image/webp' });
    expect(sanitizeUserAvatar(riff(vp8x(64, 64), vp8l(64, 64)))).toMatchObject({ ok: true, mime: 'image/webp' });
  });
  it('rechaza lo no cuadrado, fuera de rango, corrupto o sin firma con el motivo correspondiente', () => {
    expect(sanitizeUserAvatar(png(64, 80))).toEqual({ ok: false, reason: 'INVALID' });
    expect(sanitizeUserAvatar(png(32, 32))).toEqual({ ok: false, reason: 'INVALID' });
    expect(sanitizeUserAvatar(jpeg(64, 80))).toEqual({ ok: false, reason: 'INVALID' });
    expect(sanitizeUserAvatar(riff(vp8x(64, 64), vp8l(80, 80)))).toEqual({ ok: false, reason: 'INVALID' });
    expect(sanitizeUserAvatar(riff(vp8l(64, 80)))).toEqual({ ok: false, reason: 'INVALID' });
    expect(sanitizeUserAvatar(Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]))).toEqual({ ok: false, reason: 'TYPE' });
    expect(sanitizeUserAvatar(new Uint8Array(0))).toEqual({ ok: false, reason: 'TYPE' });
    expect(sanitizeUserAvatar(null as never)).toEqual({ ok: false, reason: 'INVALID' });
  });
  it('el tipo se decide por la firma y no por nada declarado', () => {
    expect(userAvatarMimeOf(png(64, 64))).toBe('image/png');
    expect(userAvatarMimeOf(jpeg(64, 64))).toBe('image/jpeg');
    expect(userAvatarMimeOf(Uint8Array.from([1, 2, 3]))).toBeNull();
    expect(userAvatarMimeOf(Uint8Array.from(ascii('%PDF-1.7\n')))).toBeNull();
  });
});
