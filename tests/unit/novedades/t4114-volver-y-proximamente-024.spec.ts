/**
 * T4114 (Feature 024, Bloque K, [GH:#189]; REQ-NOV24-001, REQ-NOV24-002, REQ-NOV24-003): el boton inferior dice «Volver a Novedades» (detalle y `not-found`), `1.4.0` publica su seccion «Proximamente»
 * en lenguaje claro y sin compromisos de fecha, y la regla permanente de «Proximamente» esta en el checklist de Novedades.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { NovedadEntry } from '../../../src/domain/novedades/novedades.ts';
import { NOVEDADES } from '../../../src/domain/novedades/novedades-content.ts';
import { NovedadesView, NOVEDADES_TEXT, resolveNovedadesRoute } from '../../../src/presentation/web/pages/NovedadesPage.tsx';

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
const view = (entries: readonly NovedadEntry[], slug: string | undefined): string =>
  renderToStaticMarkup(h(MemoryRouter, null, h(NovedadesView, { entries, route: resolveNovedadesRoute(entries, slug) })));
const textsOf = (entry: NovedadEntry): string[] => entry.sections.flatMap((s) => [s.heading, ...s.items]);

describe('T4114 «Volver a Novedades» (REQ-NOV24-001)', () => {
  it('REQ-NOV24-001: el texto del boton es «Volver a Novedades»', () => {
    expect(NOVEDADES_TEXT.all).toBe('Volver a Novedades');
  });
  it('REQ-NOV24-001: el detalle de una version lo muestra apuntando a /novedades y no queda el texto anterior', () => {
    const html = view(NOVEDADES, 'v1-4-0');
    expect(html).toContain('Volver a Novedades');
    expect(html).toContain('href="/novedades"');
    expect(html).not.toContain('Ver todas las novedades');
  });
  it('REQ-NOV24-001: el estado not-found usa el mismo texto', () => {
    const html = view(NOVEDADES, 'v9-9-9');
    expect(html).toContain('Volver a Novedades');
    expect(html).not.toContain('Ver todas las novedades');
  });
});

describe('T4114 seccion «Proximamente» (REQ-NOV24-002)', () => {
  const entry = NOVEDADES.find((e) => e.version === '1.4.0')!;
  const next = entry.sections.find((s) => s.heading === 'Próximamente');
  it('REQ-NOV24-002: 1.4.0 trae «Proximamente» con items y se pinta en el detalle', () => {
    expect(next).toBeDefined();
    expect(next!.items.length).toBeGreaterThanOrEqual(1);
    const html = view(NOVEDADES, 'v1-4-0');
    expect(html).toContain('Próximamente');
    expect(html).toContain(next!.items[0]!);
  });
  it('REQ-NOV24-002: sin codigos internos (CC-, H-, INV-, REQ-, T####) ni compromisos de fecha', () => {
    for (const text of textsOf(entry)) {
      expect(text, text).not.toMatch(/\b(CC|H|INV|REQ|EDGE|TECHDEBT)-[A-Z0-9]+|\bT\d{4}\b|\bGH:#/);
    }
    for (const item of next!.items) {
      expect(item, item).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b|\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b|\b(mañana|esta semana|el próximo mes|pronto el)\b/i);
      expect(item, item).toMatch(/^Cuando esté (disponible|activo)/);
    }
  });
});

describe('T4114 regla permanente en el checklist de Novedades (REQ-NOV24-003)', () => {
  it('REQ-NOV24-003: el checklist pide preguntar a Neo antes de cerrar si no hay dato de la siguiente feature', () => {
    const md = read('claude/checklist-novedades.md');
    expect(md).toMatch(/Próximamente/);
    expect(md).toMatch(/preguntar a Neo|se pregunta a Neo/);
    expect(md).toMatch(/antes de cerrar/);
  });
});
