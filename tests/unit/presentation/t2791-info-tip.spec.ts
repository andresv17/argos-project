/** 020 T2791 (REQ-LOC20-001, AD-20-12): InfoTip accesible y reutilizable; lógica pura de cierre y colocación dentro del viewport de 320 px. */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { InfoTip } from '../../../src/presentation/web/components/InfoTip.tsx';
import { infoTipIds, infoTipKeyCloses, infoTipOutsideCloses, placeInfoTip } from '../../../src/presentation/web/info-tip.ts';

describe('t2791 InfoTip', () => {
  it('[REQ-LOC20-001] cerrado: botón con nombre accesible, aria-expanded=false, sin panel ni aria-describedby', () => {
    const html = renderToStaticMarkup(h(InfoTip, { id: 'tip-a', label: 'disputas', children: 'Texto' }));
    expect(html).toContain('<button');
    expect(html).toContain('aria-label="Ayuda: disputas"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('type="button"');
    expect(html).not.toContain('role="note"');
    expect(html).not.toContain('aria-describedby');
    // F1 (Neo): icono pequeño (16 px) sin saltar de línea; 021 (REQ-DEU21-002): el botón mide 44 px con su propia caja y un margen negativo conserva la huella de 24 px (antes pseudo-elemento de 48 px, que no cuenta en la caja medida).
    expect(html).toContain('h-11 w-11');
    expect(html).toContain('-m-2.5');
    expect(html).not.toContain('min-h-12');
    expect(html).toContain('width="16"');
    expect(readFileSync('src/presentation/web/pages/SolicitudesPage.tsx', 'utf8')).not.toMatch(/flex flex-wrap items-center gap-1">\s*<h2/);
  });
  it('ids enlazados', () => {
    expect(infoTipIds('x')).toEqual({ button: 'x-button', panel: 'x-panel' });
  });
  it('Esc cierra solo si está abierto; clic fuera cierra, dentro del botón o del panel no', () => {
    expect([infoTipKeyCloses('Escape', true), infoTipKeyCloses('Escape', false), infoTipKeyCloses('Enter', true)]).toEqual([true, false, false]);
    expect(infoTipOutsideCloses({ open: true, insideButton: false, insidePanel: false })).toBe(true);
    expect(infoTipOutsideCloses({ open: true, insideButton: true, insidePanel: false })).toBe(false);
    expect(infoTipOutsideCloses({ open: true, insideButton: false, insidePanel: true })).toBe(false);
    expect(infoTipOutsideCloses({ open: false, insideButton: false, insidePanel: false })).toBe(false);
  });
  it('a 320 px el panel mide 288 y nunca sale del viewport, cerca de cualquier borde', () => {
    const viewport = { width: 320, height: 640 };
    for (const left of [0, 20, 150, 280, 300]) {
      const p = placeInfoTip({ left, right: left + 48, top: 100, bottom: 148 }, viewport, 120);
      expect(p.width).toBe(288);
      expect(p.left).toBeGreaterThanOrEqual(16);
      expect(p.left + p.width).toBeLessThanOrEqual(viewport.width - 16);
    }
  });
  it('viewport más estrecho que 288 + márgenes: el ancho se ajusta; sin espacio abajo, el panel va encima', () => {
    expect(placeInfoTip({ left: 0, right: 48, top: 10, bottom: 58 }, { width: 280, height: 640 }, 80).width).toBe(248);
    const below = placeInfoTip({ left: 40, right: 88, top: 100, bottom: 148 }, { width: 1024, height: 700 }, 120);
    expect(below.top).toBe(156);
    const above = placeInfoTip({ left: 40, right: 88, top: 600, bottom: 648 }, { width: 1024, height: 700 }, 120);
    expect(above.top).toBe(600 - 8 - 120);
  });
  it('sin dependencias, sin temporizadores y sin escuchar focus/visibilitychange', () => {
    const src = readFileSync('src/presentation/web/components/InfoTip.tsx', 'utf8') + readFileSync('src/presentation/web/info-tip.ts', 'utf8');
    expect(src).not.toMatch(/setTimeout|setInterval|['"](focus|visibilitychange|online|pageshow)['"]/);
    expect(src.match(/^import .* from '([^']+)'/gm)?.every((l) => /from '(react|\.\.?\/[^']+)'/.test(l))).toBe(true);
    expect(src).toContain("document.addEventListener('keydown'");
    expect(src).toContain("document.addEventListener('pointerdown'");
  });
});
