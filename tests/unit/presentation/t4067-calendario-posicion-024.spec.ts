/**
 * T4067 (Feature 024, Bloque H, GH #195): la grilla del calendario cabe en su tarjeta a 320, 1024 y 1280 px (y en anchos intermedios) y la tarjeta se mantiene dentro del contenedor.
 *
 * @implements REQ-UXS24-004
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { calendarFits, clampShiftPx, gridNeededPx, panelWidthPx } from '../../../src/presentation/web/calendar-layout.ts';

const SOURCE = readFileSync('src/presentation/web/components/CalendarDialog.tsx', 'utf8');

describe('T4067 calendario sin recorte (REQ-UXS24-004)', () => {
  it.each([320, 360, 375, 414, 639, 640, 768, 1024, 1280, 1920])('[REQ-UXS24-004] la grilla cabe en la tarjeta a %i px', (viewport) => {
    expect(calendarFits(viewport)).toBe(true);
  });

  it('[REQ-UXS24-004] a 1024 y 1280 px la tarjeta mide 376 px y la grilla necesita 360 px (antes 336 contra 360)', () => {
    expect(panelWidthPx(1024)).toBe(376);
    expect(gridNeededPx(1280)).toBe(360);
    expect(panelWidthPx(1280)).toBeGreaterThanOrEqual(gridNeededPx(1280));
  });

  it('[REQ-UXS24-004] a 320 px la hoja es de ancho completo y la grilla ocupa 316', () => {
    expect(panelWidthPx(320)).toBe(320);
    expect(gridNeededPx(320)).toBe(316);
  });

  it('[REQ-UXS24-004] el ancho de la tarjeta en el componente coincide con el del cálculo (sm:w-[23.5rem] = 376 px)', () => {
    expect(SOURCE).toContain('sm:w-[23.5rem]');
    expect(SOURCE).toContain('sm:max-w-full');
    expect(376).toBe(23.5 * 16);
  });

  it('[REQ-UXS24-004] clampShiftPx: sin desplazamiento si cabe; a la derecha o izquierda se acota al contenedor', () => {
    expect(clampShiftPx(100, 376, 0, 1024)).toBe(0);
    expect(clampShiftPx(800, 376, 0, 1024)).toBe(-152);
    expect(clampShiftPx(-20, 376, 0, 1024)).toBe(20);
    expect(clampShiftPx(10, 400, 0, 320)).toBe(-10);
  });
});
