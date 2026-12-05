/**
 * T3093 (021, Bloque N, [GH:#148]) dominio de la foto de perfil SIN recorte: `sanitizeAvatarImage` unico para mascota y cuenta con los limites nuevos (2 MiB; lado 64..4096; 8 MP en TODAS las
 * cabeceras PNG/JPEG/WebP; sin exigir cuadrado) y validador del foco (enteros 0..100, ambos o ninguno).
 *
 * @implements REQ-PRF21-006, REQ-PRF21-007, REQ-PRF21-008, EDGE-021-022, EDGE-021-023
 */
import { describe, expect, it } from 'vitest';
import { sanitizeAvatarImage } from '../../src/domain/images/avatar-image.ts';
import { AVATAR_FULL_MAX_BYTES, AVATAR_FULL_MAX_PIXELS, focusFromColumns, parseAvatarFocusBody, parseAvatarFocusQuery } from '../../src/domain/media/index.ts';
import { jpegOf, jpegTwoSof, metadataLeft, paddedJpeg, pngOf, webpCanvasFrame, webpOf } from '../fixtures/user-avatar-011.ts';

const reason = (b: Uint8Array): string => {
  const v = sanitizeAvatarImage(b);
  return v.ok ? 'OK' : v.reason;
};

describe('T3093 sanitizeAvatarImage: limites de la imagen completa', () => {
  it('[REQ-PRF21-006] el tope es 2 MiB: 2 097 153 bytes es TOO_LARGE antes de mirar la firma; 4x el de 011', () => {
    expect(AVATAR_FULL_MAX_BYTES).toBe(2_097_152);
    expect(reason(new Uint8Array(AVATAR_FULL_MAX_BYTES + 1))).toBe('TOO_LARGE');
    expect(reason(paddedJpeg(1200, 800, 600 * 1024))).toBe('OK'); // > 512 KiB: ya cabe
  });

  it.each([
    ['vacio', new Uint8Array(0)],
    ['PDF', Uint8Array.from([...new TextEncoder().encode('%PDF-1.4 contenido')])],
    ['firma desconocida', Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])],
  ])('[REQ-PRF21-006] %s es TYPE (415)', (_n, bytes) => {
    expect(reason(bytes)).toBe('TYPE');
  });

  it('[REQ-PRF21-008][DD-21-17] acepta imagenes NO cuadradas (apaisada, vertical y muy alargada) en los tres formatos y devuelve solo la version saneada', () => {
    for (const [w, h] of [[1600, 900], [900, 1600], [4096, 64], [64, 4096 - 2048]] as const) {
      for (const make of [jpegOf, pngOf, webpOf]) {
        const v = sanitizeAvatarImage(make(w, h));
        expect(v.ok, `${make.name} ${w}x${h}`).toBe(true);
        if (v.ok) expect(metadataLeft(v.bytes)).toEqual([]);
      }
    }
  });

  it('[REQ-PRF21-008] lado menor de 64 o mayor de 4096 es INVALID (422); 64 y 4096 son el borde valido', () => {
    expect(reason(jpegOf(63, 500))).toBe('INVALID');
    expect(reason(pngOf(500, 63))).toBe('INVALID');
    expect(reason(webpOf(4097, 100))).toBe('INVALID');
    expect(reason(jpegOf(100, 4097))).toBe('INVALID');
    expect(reason(jpegOf(4096, 2048))).toBe('OK');
    expect(reason(pngOf(64, 64))).toBe('OK');
  });

  it('[EDGE-021-023] mas de 8 MP es INVALID aunque cada lado este en 64..4096 (4096x2048 pasa, 4096x4096 no)', () => {
    expect(AVATAR_FULL_MAX_PIXELS).toBe(8_388_608);
    expect(reason(pngOf(4096, 2048))).toBe('OK');
    expect(reason(pngOf(4096, 2049))).toBe('INVALID');
    expect(reason(jpegOf(4096, 4096))).toBe('INVALID');
    expect(reason(webpOf(4096, 4096))).toBe('INVALID');
  });

  it('[EDGE-021-023] el limite de pixeles y de lado se aplica a TODAS las cabeceras: un segundo SOF de JPEG o un marco VP8L mayor que el lienzo VP8X', () => {
    expect(reason(jpegTwoSof(500, 4096))).toBe('INVALID'); // segundo SOF con 4096x4096 = 16 MP
    expect(reason(jpegTwoSof(500, 500))).toBe('OK');
    expect(reason(webpCanvasFrame(500, 4096))).toBe('INVALID');
  });

  it('[EDGE-021-023] corrupta (cabecera truncada) es INVALID y nunca lanza', () => {
    expect(reason(pngOf(500, 500).slice(0, 20))).toBe('INVALID');
    expect(reason(Uint8Array.from([0xff, 0xd8, 0xff, 0xdb, 0x00]))).toBe('INVALID');
  });
});

describe('T3093 validador del foco (REQ-PRF21-007, EDGE-021-022)', () => {
  it('cuerpo JSON: dos enteros 0..100, objeto cerrado; cualquier otra forma es null', () => {
    expect(parseAvatarFocusBody({ x: 0, y: 100 })).toEqual({ x: 0, y: 100 });
    expect(parseAvatarFocusBody({ x: 30, y: 70 })).toEqual({ x: 30, y: 70 });
    for (const bad of [null, [], 'x', { x: 30 }, { x: 30, y: 70, z: 1 }, { x: -1, y: 5 }, { x: 5, y: 101 }, { x: 1.5, y: 5 }, { x: '5', y: 5 }, { x: Number.NaN, y: 5 }, { x: Infinity, y: 5 }]) {
      expect(parseAvatarFocusBody(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it('query: ambos ausentes = sin foco; ambos validos = foco; uno solo, decimales, signos, vacios o fuera de rango son invalidos', () => {
    expect(parseAvatarFocusQuery(undefined, undefined)).toEqual({ ok: true, focus: null });
    expect(parseAvatarFocusQuery('30', '70')).toEqual({ ok: true, focus: { x: 30, y: 70 } });
    expect(parseAvatarFocusQuery('0', '100')).toEqual({ ok: true, focus: { x: 0, y: 100 } });
    for (const [x, y] of [['30', undefined], [undefined, '70'], ['30.5', '70'], ['-1', '5'], ['101', '5'], ['', '5'], ['abc', '5'], ['5', '1e1'], [['5', '6'], '5'], ['0005', '5']] as const) {
      expect(parseAvatarFocusQuery(x, y).ok, `${String(x)},${String(y)}`).toBe(false);
    }
  });

  it('focusFromColumns: NULL/NULL es sin foco', () => {
    expect(focusFromColumns(null, null)).toBeNull();
    expect(focusFromColumns(10, 90)).toEqual({ x: 10, y: 90 });
  });
});
