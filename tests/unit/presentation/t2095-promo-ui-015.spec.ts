import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PromoFieldView } from '../../../src/presentation/admin/PromoParameterEditors.tsx';
import { QrGeneratorView, VisitsList } from '../../../src/presentation/admin/PromoPanel.tsx';
import { bogotaDay, canonicalSources, isSafeQrSvg, mergeVisits, qrFileName, qrSources, svgDataUri, validateThreshold, visitRanges } from '../../../src/presentation/admin/promo-view.ts';
import { PublicStatsBlock } from '../../../src/presentation/web/components/PublicStatsBlock.tsx';
import { parsePublicStats } from '../../../src/presentation/web/use-public-stats.ts';

/**
 * T2095 (Feature 015, Bloque G, GH #111; `/keymaker`): UI de métricas públicas, «Visitas y QR» y editores de umbral y fuentes. Sin jsdom: lógica pura y `renderToStaticMarkup`.
 *
 * @implements REQ-PUB15-002, REQ-PUB15-004, INV-PUB15-001, INV-PUB15-002
 * Cubre SC-015-047, SC-015-051
 */
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 3"><path d="M0 0h1v1h-1z"/></svg>';
const src = (p: string): string => readFileSync(p, 'utf8');

describe('T2095 cifras públicas (REQ-PUB15-002)', () => {
  it('[EDGE-015-040] [SC-015-047] una cifra null (bajo el umbral) oculta el bloque entero; forma inválida también', () => {
    expect(parsePublicStats({ owners: null, pets: null })).toBeNull();
    expect(parsePublicStats({ owners: 120, pets: null })).toBeNull();
    expect(parsePublicStats({ owners: 120, pets: 300 })).toEqual({ owners: 120, pets: 300 });
    expect(parsePublicStats({ owners: 1.5, pets: 3 })).toBeNull();
  });
  it('[SC-015-047] copy es-CO sin tarjetas ni iconos', () => {
    const html = renderToStaticMarkup(h(PublicStatsBlock, { stats: { owners: 1200, pets: 3400 } }));
    expect(html.replace(/<[^>]+>/g, '')).toBe('1.200 dueños confían en nosotrosLlevamos 3.400 mascotas registradas');
    expect(html).not.toMatch(/<svg|<img/);
  });
  it('solo /login pide las cifras (no AuthPages de registro ni App)', () => {
    expect(src('src/presentation/web/pages/AuthPages.tsx').match(/usePublicStats\(\)/g)).toHaveLength(1);
    expect(src('src/presentation/web/use-public-stats.ts')).toMatch(/credentials: 'omit'/);
  });
});

describe('T2095 visitas por fuente (REQ-PUB15-004)', () => {
  it('rangos por día civil de Bogotá: hoy, 7 días y 400 días', () => {
    const now = Date.UTC(2026, 10, 30, 3, 0, 0); // 29-nov 22:00 en Bogotá
    expect(bogotaDay(now)).toBe('2026-11-29');
    const r = visitRanges(now);
    expect([r.today.from, r.today.to, r.week.from, r.retention.to]).toEqual(['2026-11-29', '2026-11-29', '2026-11-23', '2026-11-29']);
    expect(r.retention.from).toBe(bogotaDay(now - 399 * 86_400_000));
  });
  it('une las tres lecturas, ordena por 400 días y deja OTRAS al final; conserva fuentes con 0', () => {
    const rows = mergeVisits([{ src: 'a', total: 1 }], [{ src: 'a', total: 2 }, { src: 'b', total: 0 }, { src: 'OTRAS', total: 9 }], [{ src: 'b', total: 0 }, { src: 'a', total: 5 }, { src: 'OTRAS', total: 99 }]);
    expect(rows.map((x) => [x.src, x.today, x.week, x.retention])).toEqual([['a', 1, 2, 5], ['b', 0, 0, 0], ['OTRAS', 0, 9, 99]]);
  });
  it('columna «400 días» (no «Total») en una sola estructura de lista', () => {
    const html = renderToStaticMarkup(h(VisitsList, { rows: [{ src: 'instagram', today: 1, week: 2, retention: 1200 }] }));
    expect(html).toContain('400 días');
    expect(html).not.toContain('Total');
    expect(html).toContain('1.200');
    expect(html.match(/<ul/g)).toHaveLength(1);
  });
});

describe('T2095 QR promocional (REQ-PUB15-004)', () => {
  const base = { sources: ['instagram', 'folleto'], canEditParameters: true, source: 'instagram', busy: false, error: null, status: '', onSource: () => undefined, onGenerate: () => undefined, onDownloadSvg: () => undefined, onDownloadPng: () => undefined, onPrint: () => undefined };
  it('selector con la lista blanca (incluidas fuentes con 0) y sin cubeta OTRAS', () => {
    const html = renderToStaticMarkup(h(QrGeneratorView, { ...base, result: null }));
    expect(html).toContain('<select');
    expect(html).toContain('>folleto<');
    expect(html).not.toMatch(/OTRAS|otras/);
    expect(qrSources(null, [{ src: 'a', today: 0, week: 0, retention: 0 }, { src: 'OTRAS', today: 0, week: 0, retention: 0 }])).toEqual(['a']);
  });
  it('resultado: vista previa y URL visibles, SVG/PNG/impresión; la imagen usa data: URI, nunca blob:', () => {
    const dataUri = svgDataUri(SVG) as string;
    const html = renderToStaticMarkup(h(QrGeneratorView, { ...base, result: { src: 'instagram', qr: { url: 'https://tipi.example/?src=instagram', qrSvg: SVG }, dataUri } }));
    expect(html).toContain('src="data:image/svg+xml');
    expect(html).toContain('https://tipi.example/?src=instagram');
    for (const label of ['Descargar SVG', 'Descargar PNG', 'Imprimir hoja']) expect(html).toContain(label);
    expect(html).not.toContain('blob:');
    expect(qrFileName('instagram', 'png')).toBe('tipi-qr-instagram.png');
  });
  it('SVG inseguro no se ofrece; el módulo no usa Blob ni blob:; la hoja impresa lleva la leyenda', () => {
    expect(isSafeQrSvg('<svg><script>x</script></svg>')).toBe(false);
    expect(svgDataUri('<svg onload="x()"></svg>')).toBeNull();
    const code = src('src/presentation/admin/promo-view.ts') + src('src/presentation/admin/PromoPanel.tsx');
    expect(code.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/new Blob|createObjectURL|localStorage|sessionStorage/);
    expect(code).toContain('Escanéame para conocer Tipi');
    expect(src('src/presentation/admin/styles.css')).toContain('body.printing-promo');
  });
  it('sin fuentes: mensaje según el rol', () => {
    expect(renderToStaticMarkup(h(QrGeneratorView, { ...base, sources: [], result: null }))).toContain('Agrega una en Parámetros');
    expect(renderToStaticMarkup(h(QrGeneratorView, { ...base, sources: [], canEditParameters: false, result: null }))).toContain('Pide a un administrador');
  });
});

describe('T2095 editores de umbral y fuentes (Q15-12, Q15-13)', () => {
  it('umbral entero 10..10000 canónico', () => {
    expect([validateThreshold('50', 10, 10000), validateThreshold('9', 10, 10000), validateThreshold('010', 10, 10000), validateThreshold('10001', 10, 10000)].map((x) => x === null)).toEqual([true, false, false, false]);
  });
  it('fuentes: normaliza, rechaza duplicadas, reservada «otras», más de 20 y formato', () => {
    expect(canonicalSources(' Instagram, folleto ')).toBe('instagram,folleto');
    expect(canonicalSources('a,a')).toBeNull();
    expect(canonicalSources('a,otras')).toBeNull();
    expect(canonicalSources('a b')).toBeNull();
    expect(canonicalSources(Array.from({ length: 21 }, (_, i) => `s${i}`).join(','))).toBeNull();
    expect(canonicalSources('')).toBeNull();
  });
  it('vista del editor con el error asociado, «Nuevo valor» y sin ayuda bajo la fila (T3618)', () => {
    const html = renderToStaticMarkup(h(PromoFieldView, { testId: 't', idPrefix: 'x', heading: 'H', label: 'L', help: 'Ayuda', draft: 'a', busy: false, fieldError: 'Error', message: null, onDraft: () => undefined, onSubmit: () => undefined, inputRef: { current: null } }));
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="x-error"');
    expect(html).toContain('Nuevo valor');
    expect(html).not.toContain('Ayuda');
  });
});
