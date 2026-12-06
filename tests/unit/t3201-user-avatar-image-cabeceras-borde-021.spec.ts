/**
 * 021 (cobertura de ramas reales): `declaredDimensions` ante cabeceras truncadas, marcadores corruptos y contenedores sin marco de dimensiones. Devuelve `null` (nunca lanza ni inventa medidas) y,
 * cuando hay cabecera válida, las medidas exactas declaradas.
 * @implements REQ-PRF11-001, SC-011-062
 */
import { describe, expect, it } from 'vitest';
import { declaredDimensions } from '../../src/domain/images/user-avatar-image.ts';

const bytes = (...values: number[]): Uint8Array => Uint8Array.from(values);
const ascii = (text: string): number[] => Array.from(text).map((c) => c.charCodeAt(0));
/** RIFF....WEBP + cuerpo: solo importa el recorrido de marcos desde el byte 12. */
const webp = (...chunks: number[][]): Uint8Array => Uint8Array.from([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WEBP'), ...chunks.flat()]);

describe('declaredDimensions: JPEG', () => {
  it('SOF0 válido 128x128: devuelve exactamente la medida declarada', () => {
    expect(declaredDimensions('image/jpeg', bytes(0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x80, 0x00, 0x80, 0x01, 0x01, 0x11, 0x00))).toEqual([{ width: 128, height: 128 }]);
  });
  it('un byte que no es 0xFF donde debe empezar un marcador: null', () => {
    expect(declaredDimensions('image/jpeg', bytes(0xff, 0xd8, 0x00, 0x00, 0x00, 0x00))).toBeNull();
  });
  it('fin de imagen (EOI) antes de cualquier SOF: null', () => {
    expect(declaredDimensions('image/jpeg', bytes(0xff, 0xd8, 0xff, 0xd9, 0x00, 0x00))).toBeNull();
  });
  it('longitud de segmento menor que 2 (corrupta): null', () => {
    expect(declaredDimensions('image/jpeg', bytes(0xff, 0xd8, 0xff, 0xe0, 0x00, 0x01, 0x00, 0x00))).toBeNull();
  });
  it('SOF truncado (faltan bytes de dimensiones): null', () => {
    expect(declaredDimensions('image/jpeg', bytes(0xff, 0xd8, 0xff, 0xc0, 0x00, 0x08))).toBeNull();
  });
});

describe('declaredDimensions: WebP y PNG', () => {
  it('contenedor WebP con solo marcos desconocidos (sin VP8/VP8L/VP8X): null', () => {
    expect(declaredDimensions('image/webp', webp([...ascii('ABCD'), 0, 0, 0, 0]))).toBeNull();
  });
  it('marco VP8X: lienzo = valor + 1 en cada eje (3 bytes little-endian)', () => {
    const vp8x = [...ascii('VP8X'), 10, 0, 0, 0, 0, 0, 0, 0, 0x7f, 0, 0, 0x7f, 0, 0];
    expect(declaredDimensions('image/webp', webp(vp8x))).toEqual([{ width: 128, height: 128 }]);
  });
  it('PNG ilegible (sin firma/IHDR): null', () => {
    expect(declaredDimensions('image/png', bytes(1, 2, 3, 4))).toBeNull();
  });
});
