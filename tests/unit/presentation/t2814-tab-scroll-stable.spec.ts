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
    // 024 (orden de Neo, supersede la conservación de scroll): al cambiar de pestaña la página sube al inicio; ya no se reserva altura.
    expect(src).toMatch(/if \(!changed\) return;[\s\S]*?window\.scrollTo\(0, 0\);[\s\S]*?\[activeTab\]\)/);
    expect(src).not.toContain('planTabScroll');
    expect(src).toMatch(/useBrowserLayoutEffect\([\s\S]*?\[activeTab\]\)/);
    expect(src).toContain('ref={panelRef}');
  });
  it('[AD-20-18] la barra de pestañas no cambia de tamaño: la altura mínima va solo en el panel, nunca en la tarjeta de la rejilla, y la reserva es solo la diferencia que falta para cubrir scrollY + alto de ventana (no la altura de la pestaña más alta)', () => {
    const src = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8');
    expect(src).not.toContain('cardRef');
    expect(src).not.toContain('document.documentElement.style'); // solo `panelRef.style.paddingBottom`, jamás la tarjeta ni la barra
    const tablistAt = src.indexOf('role="tablist" aria-label="Secciones de la ficha"');
    const panelAt = src.indexOf('ref={panelRef}');
    const panelsEnd = src.indexOf('</article>', panelAt);
    expect(src).not.toContain('wanted - doc.scrollHeight');
    expect(src).not.toContain('panelHeight');
    expect(src).toContain('panel.style.paddingBottom');
    expect(src).not.toContain('panel.style.minHeight');
    expect(src).toContain("overflowAnchor: 'none'");
    expect(tablistAt).toBeGreaterThan(-1);
    expect(panelAt).toBeGreaterThan(tablistAt); // el panel envuelve solo lo que va después de la barra
    expect(src.slice(panelAt, panelsEnd)).not.toContain('role="tablist" aria-label="Secciones de la ficha"');
  });
});

describe('T2822 rutinas: el campo «Horas» no fija la hora de Bogotá', () => {
  it('[REQ-CAR12-002] etiqueta «Horas (separadas por coma, ej. 08:00, 20:00)» sin Bogotá', () => {
    const src = readFileSync('src/presentation/web/components/CarePanel.tsx', 'utf8');
    expect(src).toContain('label="Horas (separadas por coma, ej. 08:00, 20:00)"');
    expect(src).not.toContain('Horas (hora de Bogotá');
  });
});

describe('T2822 Propietarios: el foco del título no desplaza la página', () => {
  it('[REQ-CLI20-003] los focus() sobre el título/confirmaciones de CoOwners usan preventScroll: true', () => {
    const src = readFileSync('src/presentation/web/components/CoOwners.tsx', 'utf8');
    expect(src).toContain('confirmRef.current : headingRef.current)?.focus({ preventScroll: true })');
    expect(src).toContain('confirmDeleteRef.current : headingRef.current)?.focus({ preventScroll: true })');
    expect(src).not.toMatch(/headingRef\.current\)\?\.focus\(\)/);
  });
});

describe('T2814 hueco título→primera tarjeta', () => {
  it('[REQ-CLI20-003] las regiones live vacías de Propietarios no ocupan fila (empty:sr-only), sin hueco extra bajo el título', () => {
    const src = readFileSync('src/presentation/web/components/CoOwners.tsx', 'utf8');
    expect(src).toContain('<div role="alert" className="empty:sr-only">');
    expect(src).toContain('<div role="status" aria-live="polite" className="empty:sr-only">');
  });
});
