/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2343; `/keymaker`): la grafica de peso expone ejes rotulados «Peso (kg)» (Y) y «Fecha» (X), marcas legibles y alternativa textual
 * (REQ-PAR17-003, NFR-017-004; criterios G1, G3, G6, G7, G8 del acta /sati T2340 §2.3). Se mide el marcado real de `WeightChart` con 1, 2, 8 y 40 mediciones. Sin jsdom: `renderToStaticMarkup`.
 * Lo que solo se mide en navegador (G2 escala y fuente >= 12 px, G4 sin scroll horizontal, G5 contraste, axe) es de T2347 a 320/1024/1280.
 *
 * Contrato que fijan estas pruebas (sin imponer nombres internos de T2343): el `<svg role="img">` contiene `<text>` con los rotulos exactos, marcas numericas de Y y fechas de X como `<text>`,
 * `aria-label` con los dos ejes y la lectura, `aria-describedby` hacia el `figcaption`, sin `<title>` por punto; la tabla «Evolucion de peso» ya existente es la alternativa completa.
 *
 * @implements REQ-PAR17-003, NFR-017-004, SC-017-006
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PetDashboard } from '../../../src/presentation/web/components/PetDashboard.tsx';
import { WeightChart } from '../../../src/presentation/web/components/WeightChart.tsx';
import { clampChartWidth, weightChart, type WeightEntryView } from '../../../src/presentation/web/view-model.ts';
import { dashboard, weight } from './presentation-fixtures.ts';

const noop = (): void => undefined;
const isoDay = (i: number): string => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);

/** Serie en el orden de la API (la mas reciente primero): `n` mediciones diarias con pesos entre 30.00 y 32.10 kg. */
function series(n: number): WeightEntryView[] {
  const chronological = Array.from({ length: n }, (_, i) => ({ date: isoDay(i), kg: 30 + (i % 7) * 0.35 }));
  return chronological
    .map((p, i) => weight(`w${i}`, p.date, p.kg, i === 0 ? null : Math.round((p.kg - chronological[i - 1]!.kg) * 100) / 100))
    .reverse();
}
const kgs = (n: number): number[] => series(n).map((e) => e.record.weightKg);

const render = (n: number): string => renderToStaticMarkup(h(WeightChart, { entries: series(n) }));
const svgOf = (markup: string): string => /<svg\b[^>]*role="img"[^>]*>[\s\S]*?<\/svg>/.exec(markup)?.[0] ?? '';
const clean = (value: string): string => value.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, '').trim();
const textsOf = (svg: string): string[] => [...svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)].map((m) => clean(m[1]!));
const yTicks = (svg: string): number[] => textsOf(svg).filter((t) => /^\d+(,\d+)?$/.test(t)).map((t) => Number(t.replace(',', '.')));
const xTicks = (svg: string): string[] => textsOf(svg).filter((t) => /^\d{2}\/\d{2}\/(\d{2}|\d{4})$/.test(t));
const attr = (tag: string, name: string): string | undefined => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
const svgTag = (markup: string): string => /<svg\b[^>]*role="img"[^>]*>/.exec(markup)?.[0] ?? '';

describe.each([1, 2, 8, 40])('T2341 grafica de peso con %i medicion(es): ejes rotulados y marcas (REQ-PAR17-003)', (n) => {
  const markup = render(n);
  const svg = svgOf(markup);

  it('[REQ-PAR17-003][G1] el svg contiene como texto (no solo en aria-label) el rotulo «Peso (kg)» del eje Y y el rotulo «Fecha» del eje X, una vez cada uno', () => {
    expect(svg, 'hay un <svg role="img">').not.toBe('');
    const texts = textsOf(svg);
    expect(texts.filter((t) => t === 'Peso (kg)')).toHaveLength(1);
    expect(texts.filter((t) => t === 'Fecha')).toHaveLength(1);
  });

  it('[REQ-PAR17-003][G3] el eje Y tiene entre 3 y 5 marcas numericas (coma decimal es-CO, sin unidad) y el eje X entre 2 y 8 marcas de fecha dd/MM (una sola con un unico punto)', () => {
    const y = yTicks(svg);
    expect(y.length).toBeGreaterThanOrEqual(3);
    expect(y.length).toBeLessThanOrEqual(5);
    const x = xTicks(svg);
    if (n === 1) expect(x).toHaveLength(1);
    else {
      expect(x.length).toBeGreaterThanOrEqual(2);
      expect(x.length).toBeLessThanOrEqual(8);
      expect(x.length).toBeLessThanOrEqual(n);
    }
  });

  it('[REQ-PAR17-003][G3] las marcas de X son cronologicas: la primera es la fecha mas antigua y la ultima la mas reciente (se omiten intermedias, no se rotan ni se truncan)', () => {
    const x = xTicks(svg);
    expect(x.length, 'debe haber marcas de X para indexar').toBeGreaterThan(0);
    if (n === 1) {
      expect(x[0]!.startsWith('01/01/')).toBe(true);
      return;
    }
    expect(x[0]!.startsWith('01/01/')).toBe(true);
    const last = new Date(Date.UTC(2026, 0, n)).toISOString().slice(0, 10).split('-').reverse(); // dd, MM, yyyy
    expect(x[x.length - 1]!.startsWith(`${last[0]}/${last[1]}/`)).toBe(true);
  });

  it('[REQ-PAR17-003][G8] las marcas de Y tienen paso regular y limpio y cubren el minimo y el maximo reales (ningun valor recortado)', () => {
    const y = yTicks(svg);
    expect(y.length).toBeGreaterThanOrEqual(3);
    const sorted = [...y].sort((a, b) => a - b);
    const steps = sorted.slice(1).map((v, i) => Math.round((v - sorted[i]!) * 1000) / 1000);
    expect(new Set(steps).size, 'paso uniforme').toBe(1);
    expect([0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]).toContain(steps[0]);
    const values = kgs(n);
    expect(sorted[0]!).toBeLessThanOrEqual(Math.min(...values));
    expect(sorted[sorted.length - 1]!).toBeGreaterThanOrEqual(Math.max(...values));
  });

  it('[REQ-PAR17-003][G8] todos los puntos caen dentro del viewBox y del dominio dibujado', () => {
    const [, , width, height] = (attr(svgTag(markup), 'viewBox') ?? '0 0 0 0').split(' ').map(Number) as [number, number, number, number];
    const circles = [...svg.matchAll(/<circle\b[^>]*>/g)].map((m) => m[0]);
    expect(circles).toHaveLength(n);
    for (const circle of circles) {
      const [cx, cy] = [Number(attr(circle, 'cx')), Number(attr(circle, 'cy'))];
      expect(cx).toBeGreaterThanOrEqual(0);
      expect(cx).toBeLessThanOrEqual(width);
      expect(cy).toBeGreaterThanOrEqual(0);
      expect(cy).toBeLessThanOrEqual(height);
    }
  });

  it('[REQ-PAR17-003][G6] el svg es role="img" con nombre accesible que nombra los dos ejes y la lectura (singular con una medicion), y aria-describedby apunta al pie existente', () => {
    const tag = svgTag(markup);
    const label = attr(tag, 'aria-label') ?? '';
    expect(label).toContain('eje vertical «Peso (kg)»');
    expect(label).toContain('eje horizontal «Fecha»');
    expect(label).toMatch(/[Mm]ínimo/);
    expect(label).toMatch(/[Mm]áximo/);
    expect(label).toContain(n === 1 ? '1 medición' : `${n} mediciones`);
    const describedBy = attr(tag, 'aria-describedby');
    expect(typeof describedBy, 'aria-describedby').toBe('string');
    const caption = new RegExp(`<figcaption[^>]*\\bid="${describedBy}"[^>]*>([\\s\\S]*?)</figcaption>`).exec(markup)?.[1];
    expect(typeof caption, 'el pie existe con ese id').toBe('string');
    expect(clean(caption!)).toContain('Los valores exactos están en la tabla «Evolución de peso».');
    expect(clean(caption!)).toMatch(/Mínimo .* kg · Máximo .* kg/);
  });

  it('[REQ-PAR17-003][G6] los textos del dibujo no se leen dos veces: viven bajo aria-hidden y no quedan <title> por punto como via de lectura', () => {
    expect(svg).not.toContain('<title');
    const firstText = svg.indexOf('<text');
    expect(firstText).toBeGreaterThan(-1);
    expect(svg.slice(0, firstText)).toContain('aria-hidden="true"');
  });
});

describe('T2341 grafica de peso: alternativa textual y determinismo (REQ-PAR17-003, G6, G7)', () => {
  it('[REQ-PAR17-003][G6] con mediciones, la ficha ofrece la tabla «Evolución de peso» como alternativa completa (Fecha, Peso, Variacion) — entrada legitima en verde', () => {
    const markup = renderToStaticMarkup(
      h(PetDashboard, { dashboard: dashboard('OWNER'), activeTab: 'weights', onTabChange: noop, onAddRecord: async () => undefined, onEdit: noop, onDelete: noop, mediaSlot: null, albumSlot: null, shareSlot: null, ownersSlot: null, careSlot: null } as never),
    );
    expect(markup).toContain('<caption class="sr-only">Evolución de peso</caption>');
    expect(markup).toContain('>Fecha</th>');
    expect(markup).toContain('>Peso</th>');
  });

  it('[REQ-PAR17-003][G6] sin mediciones no hay ejes: se conserva el estado vacio (sin svg) — entrada legitima en verde', () => {
    const markup = renderToStaticMarkup(h(WeightChart, { entries: [] }));
    expect(markup).toContain('Sin mediciones de peso.');
    expect(markup).not.toContain('<svg');
  });

  it('[REQ-PAR17-003][G7] el mismo input da el mismo SVG: dos renderizados identicos y el mismo trazado `d` del path — entrada legitima en verde', () => {
    expect(render(8)).toBe(render(8));
    const a = weightChart(series(8), 600, 220, 32);
    expect(weightChart(series(8), 600, 220, 32)).toEqual(a);
    expect(a.path).toMatch(/^M[\d. ]+( L[\d. ]+)+$/);
  });

  it('[REQ-PAR17-003][G7] la geometria acepta el ancho medido del contenedor: weightChart(entries, 320, 240) conserva el ancho pedido y es determinista', () => {
    const first = weightChart(series(8), 320, 240);
    expect(first.width).toBe(320);
    expect(first.height).toBe(240);
    expect(weightChart(series(8), 320, 240)).toEqual(first);
    expect(first.points.every((p) => p.x >= 0 && p.x <= 320 && p.y >= 0 && p.y <= 240)).toBe(true);
  });
});

describe('T2341 grafica de peso: rango del ancho [240, 720] (REQ-PAR17-003, sati T2346 H2)', () => {
  it('[REQ-PAR17-003] clampChartWidth acota a [240, 720]: 100->240, 240->240, 254->254, 5000->720', () => {
    expect(clampChartWidth(100)).toBe(240);
    expect(clampChartWidth(240)).toBe(240);
    expect(clampChartWidth(254)).toBe(254);
    expect(clampChartWidth(5000)).toBe(720);
  });
});
