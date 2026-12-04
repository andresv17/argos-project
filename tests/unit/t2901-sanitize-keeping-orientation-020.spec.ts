import { describe, expect, it } from 'vitest';
import { readOrientation, sanitizeKeepingOrientation } from '../../src/domain/images/sanitize-keeping-orientation.ts';
import { sanitizeUserAvatar } from '../../src/domain/images/user-avatar-image.ts';
import { ILLEGIBLE_JPEG, PIXELS_JPEG, PIXELS_PNG, SECRETS, bytesOf, contains, indexOfSub, jpegWithExif, pngWithExif, webpWithExif } from '../fixtures/orientation-images-020.ts';

/**
 * T2901 (020; ENM-004-AVA-SANEO, REQ-QRF20-002, INV-020-003, NFR-020-003): `sanitizeKeepingOrientation` conserva SOLO la orientación EXIF (0x0112, 1..8), sin tocar píxeles; JPEG (APP1 mínimo), PNG (eXIf),
 * WebP sin orientación (Q-S3). Ilegible, animado o formato no permitido = error (nunca el original). Salida de punto fijo.
 * @implements REQ-QRF20-002, INV-020-003, NFR-020-003
 */
const run = (mime: 'image/jpeg' | 'image/png' | 'image/webp', bytes: Uint8Array) => sanitizeKeepingOrientation(mime, bytes);

describe('T2901 JPEG', () => {
  it('con GPS, modelo, serie, fecha, XMP y comentario conserva SOLO la orientación 6: ninguna cadena sensible queda y el APP1 mide 36 bytes', () => {
    const input = jpegWithExif({ orientation: 6 });
    for (const secret of SECRETS) expect(contains(input, secret), `fixture ${secret}`).toBe(true);
    const out = run('image/jpeg', input);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    for (const secret of SECRETS) expect(contains(out.bytes, secret), secret).toBe(false);
    expect(readOrientation('image/jpeg', out.bytes)).toBe(6);
    expect([...out.bytes.subarray(0, 6)]).toEqual([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x22]);
    expect(contains(out.bytes.subarray(6, 12), 'Exif')).toBe(true);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('orientación %i se conserva (big-endian)', (value) => {
    const out = run('image/jpeg', jpegWithExif({ orientation: value }));
    expect(out.ok && readOrientation('image/jpeg', out.bytes)).toBe(value);
  });

  it('orientación en EXIF little-endian se conserva igual (el bloque nuevo se reescribe desde cero)', () => {
    const out = run('image/jpeg', jpegWithExif({ orientation: 8, order: 'II' }));
    expect(out.ok && readOrientation('image/jpeg', out.bytes)).toBe(8);
    expect(out.ok && out.bytes[12]).toBe(0x4d);
  });

  it('sin EXIF, sin etiqueta de orientación o con valor fuera de 1..8: sale sin APP1 (solo se descarta)', () => {
    for (const input of [jpegWithExif({ withExif: false }), jpegWithExif({ orientation: null }), jpegWithExif({ orientation: 0 }), jpegWithExif({ orientation: 9 })]) {
      const out = run('image/jpeg', input);
      expect(out.ok).toBe(true);
      if (!out.ok) continue;
      expect(readOrientation('image/jpeg', out.bytes)).toBeNull();
      expect(contains(out.bytes, 'Exif')).toBe(false);
      expect([...out.bytes.subarray(0, 4)]).toEqual([0xff, 0xd8, 0xff, 0xdb]);
    }
  });

  it('los píxeles (datos del escaneo) quedan idénticos y se descarta la cola posterior a EOI', () => {
    const out = run('image/jpeg', jpegWithExif({ orientation: 3, trailing: [1, 2, 3, 4, 5] }));
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const at = indexOfSub(out.bytes, PIXELS_JPEG);
    expect(at).toBeGreaterThan(0);
    expect([...out.bytes.subarray(at, at + PIXELS_JPEG.length + 2)]).toEqual([...PIXELS_JPEG, 0xff, 0xd9]);
    expect(out.bytes.length).toBe(at + PIXELS_JPEG.length + 2);
  });

  it('punto fijo: sanear la salida da exactamente los mismos bytes', () => {
    const once = run('image/jpeg', jpegWithExif({ orientation: 6 }));
    expect(once.ok).toBe(true);
    if (!once.ok) return;
    const twice = run('image/jpeg', once.bytes);
    expect(twice.ok && [...twice.bytes]).toEqual([...once.bytes]);
  });

  it('ilegible, truncado o con tipo incoherente: error, nunca el original', () => {
    expect(run('image/jpeg', ILLEGIBLE_JPEG)).toEqual({ ok: false });
    expect(run('image/jpeg', jpegWithExif().subarray(0, 40))).toEqual({ ok: false });
    expect(run('image/jpeg', new Uint8Array(0))).toEqual({ ok: false });
    expect(run('image/png', jpegWithExif())).toEqual({ ok: false });
    expect(run('image/gif' as never, jpegWithExif())).toEqual({ ok: false });
  });

  it('un EXIF corrupto (IFD fuera de rango) no impide sanear: se descarta sin orientación', () => {
    const input = jpegWithExif({ orientation: 6 });
    const broken = Uint8Array.from(input);
    // desplaza el desplazamiento del IFD0 (bytes 16..19 del TIFF: APP0 mide 18 + 4, APP1 empieza en 22; TIFF en 22+10).
    const tiffAt = indexOfSub(broken, [0x4d, 0x4d, 0x00, 0x2a]);
    broken.set([0x7f, 0xff, 0xff, 0xff], tiffAt + 4);
    const out = run('image/jpeg', broken);
    expect(out.ok && readOrientation('image/jpeg', out.bytes)).toBeNull();
    expect(out.ok && contains(out.bytes, SECRETS[0]!)).toBe(false);
  });
});

describe('T2901 PNG', () => {
  it('conserva solo la orientación en un eXIf mínimo tras IHDR; descarta tEXt, iTXt, tIME, pHYs y el resto; los píxeles (IDAT) no cambian', () => {
    const input = pngWithExif({ orientation: 6 });
    for (const secret of SECRETS) expect(contains(input, secret), `fixture ${secret}`).toBe(true);
    const out = run('image/png', input);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    for (const secret of SECRETS) expect(contains(out.bytes, secret), secret).toBe(false);
    for (const chunk of ['tEXt', 'iTXt', 'tIME', 'pHYs']) expect(contains(out.bytes, chunk), chunk).toBe(false);
    expect(readOrientation('image/png', out.bytes)).toBe(6);
    expect(contains(out.bytes.subarray(33, 41), 'eXIf')).toBe(true);
    expect(indexOfSub(out.bytes, PIXELS_PNG)).toBeGreaterThan(0);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('orientación %i se conserva', (value) => {
    const out = run('image/png', pngWithExif({ orientation: value }));
    expect(out.ok && readOrientation('image/png', out.bytes)).toBe(value);
  });

  it('sin eXIf sale sin eXIf; punto fijo; animado = error', () => {
    const plain = run('image/png', pngWithExif({ orientation: null }));
    expect(plain.ok && contains(plain.bytes, 'eXIf')).toBe(false);
    const once = run('image/png', pngWithExif({ orientation: 5 }));
    expect(once.ok).toBe(true);
    if (once.ok) expect([...(run('image/png', once.bytes) as { bytes: Uint8Array }).bytes]).toEqual([...once.bytes]);
    expect(run('image/png', pngWithExif({ animated: true }))).toEqual({ ok: false });
  });

  it('CRC alterado o PNG truncado = error', () => {
    const input = Uint8Array.from(pngWithExif());
    const at = input.length - 20;
    input[at] = (input[at] ?? 0) ^ 0xff;
    expect(run('image/png', input)).toEqual({ ok: false });
    expect(run('image/png', pngWithExif().subarray(0, 30))).toEqual({ ok: false });
  });
});

describe('T2901 WebP (Q-S3: sin orientación)', () => {
  it('descarta EXIF y XMP y sale sin orientación; punto fijo; animado = error', () => {
    const out = run('image/webp', webpWithExif());
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    for (const secret of SECRETS) expect(contains(out.bytes, secret), secret).toBe(false);
    expect(contains(out.bytes, 'EXIF')).toBe(false);
    expect(readOrientation('image/webp', out.bytes)).toBeNull();
    expect([...(run('image/webp', out.bytes) as { bytes: Uint8Array }).bytes]).toEqual([...out.bytes]);
    expect(run('image/webp', webpWithExif(true))).toEqual({ ok: false });
  });
});

describe('T2901 foto de perfil (011) adopta el saneador', () => {
  it('sanitizeUserAvatar conserva la orientación y quita el resto', () => {
    const base = jpegWithExif({ orientation: 6 });
    const verdict = sanitizeUserAvatar(bytesOf([...base]));
    // el fixture es 8x8: por debajo del mínimo de 64 px; se comprueba el rechazo y la ruta con un SOF de 64x64.
    expect(verdict.ok).toBe(false);
    const big = Uint8Array.from(base);
    const sof = indexOfSub(big, [0xff, 0xc0]);
    big.set([0, 64, 0, 64], sof + 5);
    const ok = sanitizeUserAvatar(big);
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    expect(readOrientation('image/jpeg', ok.bytes)).toBe(6);
    for (const secret of SECRETS) expect(contains(ok.bytes, secret), secret).toBe(false);
  });
});
