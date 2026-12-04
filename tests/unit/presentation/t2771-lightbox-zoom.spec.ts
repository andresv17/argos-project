/** 020 T2771 (REQ-MED20-001, EDGE-020-003, AD-20-09): lógica pura del zoom del lightbox. */
import { describe, expect, it } from 'vitest';
import { canDrag, clampScale, lightboxKeyAction, panBy, pinchScale, toggleZoom, wheelDirection, zoomStep, zoomTo, zoomTransform, ZOOM_IDENTITY } from '../../../src/presentation/web/image-lightbox.ts';

const B = { width: 400, height: 300 };

describe('t2771 zoom del lightbox', () => {
  it('[REQ-MED20-001] la escala se limita a 1×..4× y los no finitos vuelven a 1×', () => {
    expect([clampScale(0.2), clampScale(2.5), clampScale(9), clampScale(Number.NaN)]).toEqual([1, 2.5, 4, 1]);
  });
  it('+ / - avanzan de 0,5× y se detienen en 1× y 4×', () => {
    let v = ZOOM_IDENTITY;
    for (let i = 0; i < 10; i += 1) v = zoomStep(v, 1, B);
    expect(v.scale).toBe(4);
    for (let i = 0; i < 10; i += 1) v = zoomStep(v, -1, B);
    expect(v).toEqual(ZOOM_IDENTITY);
  });
  it('doble clic/toque alterna 1× <-> 2×', () => {
    const two = toggleZoom(ZOOM_IDENTITY, B);
    expect(two.scale).toBe(2);
    expect(toggleZoom(two, B)).toEqual(ZOOM_IDENTITY);
    expect(toggleZoom({ scale: 3.5, x: 10, y: 4 }, B)).toEqual(ZOOM_IDENTITY);
  });
  it('a 1× no hay arrastre (EDGE-020-003) y con zoom el arrastre se recorta a los bordes', () => {
    expect(canDrag(ZOOM_IDENTITY)).toBe(false);
    expect(panBy(ZOOM_IDENTITY, 50, 50, B)).toEqual(ZOOM_IDENTITY);
    const z = zoomTo(ZOOM_IDENTITY, 2, B);
    expect(canDrag(z)).toBe(true);
    expect(panBy(z, 9999, -9999, B)).toEqual({ scale: 2, x: 200, y: -150 });
    expect(panBy(z, 30, 20, B)).toEqual({ scale: 2, x: 30, y: 20 });
  });
  it('al alejar el desplazamiento se recorta al nuevo límite y al llegar a 1× se reinicia', () => {
    const far = panBy(zoomTo(ZOOM_IDENTITY, 4, B), 9999, 9999, B);
    expect(far).toEqual({ scale: 4, x: 600, y: 450 });
    expect(zoomStep(far, -1, B)).toEqual({ scale: 3.5, x: 500, y: 375 });
    expect(zoomTo(far, 1, B)).toEqual(ZOOM_IDENTITY);
  });
  it('pinch: razón de distancias, limitada', () => {
    expect(pinchScale(1, 100, 200)).toBe(2);
    expect(pinchScale(2, 100, 1000)).toBe(4);
    expect(pinchScale(2, 100, 10)).toBe(1);
    expect(pinchScale(2, 0, 50)).toBe(2);
  });
  it('rueda: arriba acerca, abajo aleja', () => {
    expect([wheelDirection(-120), wheelDirection(120), wheelDirection(0)]).toEqual([1, -1, 0]);
  });
  it('atajos + - 0 y flechas solo con vecino', () => {
    const none = { hasPrev: false, hasNext: false };
    expect(['+', '=', '-', '0', 'x'].map((k) => lightboxKeyAction(k, none))).toEqual(['ZOOM_IN', 'ZOOM_IN', 'ZOOM_OUT', 'ZOOM_RESET', null]);
    expect(lightboxKeyAction('ArrowLeft', none)).toBeNull();
    expect(lightboxKeyAction('ArrowRight', { hasPrev: true, hasNext: true })).toBe('NEXT');
    expect(lightboxKeyAction('ArrowLeft', { hasPrev: true, hasNext: false })).toBe('PREV');
  });
  it('transform: ninguno a 1×', () => {
    expect(zoomTransform(ZOOM_IDENTITY)).toBe('none');
    expect(zoomTransform({ scale: 2, x: 10.4, y: -3.6 })).toBe('translate(10px, -4px) scale(2)');
  });
});
