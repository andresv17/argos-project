/**
 * T2991/T2992 (021, Bloque F; REQ-DEU21-001, REQ-DEU21-002): deudas BAJA de 020. Sin jsdom ni navegador (inspeccion de marcado y de fuente, como t2791/t1033):
 * (1) `wcag.spec.ts` abre la ficha dentro de la Manada SOLO tras el clic en «Mis Manadas» (la pestaña de la Manada no existe antes);
 * (2) los segmentos Dia/Mes/Año del `DateField` y el boton de `InfoTip` miden al menos 44 px (caja propia, no solo pseudo-elemento) sin cambiar el aspecto (icono de 16 px, segmentos centrados).
 *
 * @implements REQ-DEU21-001, REQ-DEU21-002
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DateField } from '../../../src/presentation/web/components/DateField.tsx';
import { InfoTip } from '../../../src/presentation/web/components/InfoTip.tsx';

const noop = (): void => undefined;
const TAILWIND_MIN_PX: Readonly<Record<string, number>> = { '10': 40, '11': 44, '12': 48 };
const sizeOf = (tag: string, axis: 'w' | 'h'): number => {
  const classes = (/class="([^"]*)"/.exec(tag)?.[1] ?? '').split(/\s+/);
  const match = classes.map((c) => new RegExp(`^${axis}-(\\d+)$`).exec(c)?.[1]).find((n) => n !== undefined);
  return match === undefined ? 0 : (TAILWIND_MIN_PX[match] ?? 0);
};

describe('T2991 wcag.spec.ts: clic previo en «Mis Manadas»', () => {
  it('[REQ-DEU21-001] en la prueba «contexto de hogar» el clic en la pestaña «Mis Manadas» precede al de la pestaña de la Manada', () => {
    const source = readFileSync('tests/e2e/accessibility/wcag.spec.ts', 'utf8');
    const start = source.indexOf('contexto de hogar: tarjetas con dueño y color');
    const body = source.slice(start, source.indexOf('  });', start));
    const misTipis = body.indexOf("getByRole('tab', { name: 'Mis Manadas' }).click()");
    const houseTab = body.indexOf("getByRole('tab', { name: HOUSE }).click()");
    expect(misTipis).toBeGreaterThan(-1);
    expect(houseTab).toBeGreaterThan(misTipis);
  });
});

describe('T2992 area tactil de 44 px', () => {
  it('[REQ-DEU21-002] los segmentos Dia y Mes del DateField miden >= 44 px de ancho (Año ya 48) y 48 de alto, sin encogerse bajo ese minimo', () => {
    const markup = renderToStaticMarkup(h(DateField, { id: 'f', label: 'Fecha', name: 'f', value: '', onChange: noop, errors: {} }));
    const inputs = markup.match(/<input\b[^>]*>/g) ?? [];
    expect(inputs).toHaveLength(3);
    for (const tag of inputs) {
      expect(sizeOf(tag, 'w')).toBeGreaterThanOrEqual(44);
      expect(tag).toMatch(/min-w-1[12]/); // `min-w-0 shrink` dejaba que el segmento bajara de 44 px en pantallas estrechas
      expect(tag).not.toMatch(/\bshrink\b(?!-0)/);
      expect(tag).toContain('min-h-12');
    }
  });

  it('[REQ-DEU21-002] el boton de InfoTip mide 44 px con su propia caja (h-11 w-11), compensada con margen negativo para no mover el texto; el icono sigue en 16 px', () => {
    const html = renderToStaticMarkup(h(InfoTip, { id: 'tip', label: 'disputas', children: 'Texto' }));
    const tag = /<button\b[^>]*>/.exec(html)?.[0] ?? '';
    expect(sizeOf(tag, 'w')).toBeGreaterThanOrEqual(44);
    expect(sizeOf(tag, 'h')).toBeGreaterThanOrEqual(44);
    expect(tag).toContain('-m-2.5');
    expect(html).toContain('width="16"');
  });
});
