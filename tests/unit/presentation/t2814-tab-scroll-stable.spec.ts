/** T2814 [REQ-CLI20-003][AD-20-18] cambiar de pestaña conserva el scroll y la altura mínima de la ficha. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { planTabScroll } from '../../../src/presentation/web/tab-scroll.ts';

describe('T2814 scroll estable al cambiar de pestaña', () => {
  it('[REQ-CLI20-003] panel más corto: min-height = altura previa y se restaura el scroll recortado', () => {
    expect(planTabScroll({ previousScrollY: 640, currentScrollY: 0, previousHeight: 1500, naturalHeight: 700 })).toEqual({ minHeight: 1500, restoreScrollY: 640 });
  });
  it('[REQ-CLI20-003] panel más alto o scroll intacto: no se toca nada', () => {
    expect(planTabScroll({ previousScrollY: 640, currentScrollY: 640, previousHeight: 700, naturalHeight: 1500 })).toEqual({ minHeight: null, restoreScrollY: null });
    expect(planTabScroll({ previousScrollY: 0, currentScrollY: 0, previousHeight: 0, naturalHeight: 900 })).toEqual({ minHeight: null, restoreScrollY: null });
  });
  it('[AD-20-18] PetDashboard aplica el plan al cambiar `activeTab` en cualquier pestaña (incluida QR) sobre el contenedor común', () => {
    const src = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8');
    expect(src).toContain('planTabScroll');
    expect(src).toMatch(/useBrowserLayoutEffect\([\s\S]*?\[activeTab\]\)/);
    expect(src).toContain('ref={cardRef}');
  });
});
