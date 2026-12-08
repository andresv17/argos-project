/**
 * T3312/T3313 (022, Bloque F, #34): panel «Sugerencias» de /admin y tarjeta «Sugerencias» de Parametros. Cobertura estatica (renderToStaticMarkup): estado inicial cargando, detalle con textos
 * originales como TEXTO (XSS: `<script>` e `<img onerror>` se escapan), sin autor ni correo, validadores del cliente (espejo del servidor), parsers del cliente de red y tarjeta de parametros.
 *
 * @implements REQ-SUG22-006, REQ-SUG22-012, REQ-SUG22-013, REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GroupDetailView, SuggestionsPanel } from '../../../src/presentation/admin/SuggestionsPanel.tsx';
import { SuggestionsParametersCard } from '../../../src/presentation/admin/SuggestionsParametersPanel.tsx';
import { parseGroupDetail, parseGroupPage, queryOf, type GroupDetail, type GroupSummary } from '../../../src/presentation/admin/suggestions-api.ts';
import { SUGGESTIONS_KEYS, isSuggestionsKey, validateSuggestionsField } from '../../../src/presentation/admin/suggestions-parameters-view.ts';
import { ageFilter, demandText, displayTitle, validatePublicTitleDraft } from '../../../src/presentation/admin/suggestions-view.ts';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';

const noop = (): void => undefined;
const summary = (over: Partial<GroupSummary> = {}): GroupSummary => ({ id: 'g1', status: 'Pending Review', priority: null, category: 'Otro', title: 'Titulo generado', publicTitle: null, demand: 2, suggestionCount: 3, classificationStatus: 'UNCLASSIFIED', mergedInto: null, createdAt: '2026-11-05T12:00:00.000Z', updatedAt: '2026-11-05T12:00:00.000Z', ...over });
const detail = (over: Partial<GroupDetail> = {}): GroupDetail => ({ ...summary(), items: [{ id: 's1', text: '<script>alert(1)</script>', createdAt: '2026-11-05T12:00:00.000Z' }, { id: 's2', text: '<img src=x onerror=alert(1)>', createdAt: '2026-11-05T12:00:01.000Z' }], ...over });

describe('T3313 panel de gestion', () => {
  it('estado inicial: encabezado, filtros etiquetados y mensaje «Cargando sugerencias…» en region live', () => {
    const html = renderToStaticMarkup(h(SuggestionsPanel, { onSessionLost: noop }));
    expect(html).toContain('data-testid="suggestions-panel"');
    expect(html).toMatch(/<h2 id="suggestions-heading"[^>]*>Sugerencias<\/h2>/);
    for (const label of ['Estado', 'Categoría', 'Prioridad', 'Clasificación', 'Antigüedad']) expect(html).toContain(`>${label}</label>`);
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('Cargando sugerencias…');
  });
  it('[REQ-SUG22-013] el detalle pinta los textos como TEXTO escapado (sin etiquetas vivas) y sin autor ni correo', () => {
    const html = renderToStaticMarkup(h(GroupDetailView, { detail: detail(), others: [summary({ id: 'g2', title: 'Otro grupo' })], onChanged: noop, onSessionLost: noop }));
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toMatch(/<script|<img/);
    expect(html).not.toMatch(/@|autor|correo|userId/i);
    expect(html).toContain('Textos originales (2)');
    expect(html).toContain('Mover este texto a');
    expect(html).toContain('Fusionar con otro grupo');
  });
  it('un grupo ya fusionado no ofrece fusionar y explica como desfusionarlo; el estado «Duplicada» no es editable a mano', () => {
    const html = renderToStaticMarkup(h(GroupDetailView, { detail: detail({ status: 'Duplicate / Grouped', mergedInto: 'g2' }), others: [summary({ id: 'g2' })], onChanged: noop, onSessionLost: noop }));
    expect(html).not.toContain('Fusionar con otro grupo');
    expect(html).toContain('Este grupo está fusionado en otro');
    const editable = renderToStaticMarkup(h(GroupDetailView, { detail: detail(), others: [], onChanged: noop, onSessionLost: noop }));
    expect(editable).not.toContain('Duplicada (fusionada)');
  });
  it('no hay boton «Reclasificar» (H-03: clasificacion manual)', () => {
    const html = renderToStaticMarkup(h(GroupDetailView, { detail: detail(), others: [], onChanged: noop, onSessionLost: noop }));
    expect(html).not.toMatch(/Reclasificar/i);
  });
  it('helpers puros: titulo, demanda, antigüedad y titulo publico', () => {
    expect(displayTitle(summary({ publicTitle: 'Publico' }))).toBe('Publico');
    expect(displayTitle(summary())).toBe('Titulo generado');
    expect(displayTitle(summary({ title: null }))).toBe('Sin título');
    expect(demandText(summary({ demand: 1, suggestionCount: 1 }))).toBe('1 persona · 1 texto');
    expect(demandText(summary())).toBe('2 personas · 3 textos');
    expect([ageFilter('all'), ageFilter('new7'), ageFilter('old30'), ageFilter('old90')]).toEqual([{}, { newerThanDays: 7 }, { olderThanDays: 30 }, { olderThanDays: 90 }]);
    expect(validatePublicTitleDraft('  ')).toEqual({ ok: true, value: null });
    expect(validatePublicTitleDraft(' Modo oscuro ')).toEqual({ ok: true, value: 'Modo oscuro' });
    expect(validatePublicTitleDraft('x'.repeat(121)).ok).toBe(false);
    expect(validatePublicTitleDraft('a\u0000b').ok).toBe(false);
  });
});

describe('T3313 cliente de red', () => {
  it('parsea la pagina y el detalle; rechaza formas ajenas', () => {
    expect(parseGroupPage({ items: [summary()], nextCursor: null })?.items).toHaveLength(1);
    expect(parseGroupPage({ items: [{ ...summary(), status: 'Nope' }], nextCursor: null })).toBeNull();
    expect(parseGroupPage({ items: [], nextCursor: 5 })).toBeNull();
    expect(parseGroupDetail(detail())?.items).toHaveLength(2);
    expect(parseGroupDetail({ ...detail(), items: [{ id: 's', text: 'x'.repeat(1001), createdAt: '2026-11-05T12:00:00.000Z' }] })).toBeNull();
    expect(parseGroupDetail({ ...summary() })).toBeNull();
  });
  it('conserva solo los campos del contrato (no arrastra autor ni correo)', () => {
    const page = parseGroupPage({ items: [{ ...summary(), userId: 'u1', email: 'a@b.c' }], nextCursor: null });
    expect(JSON.stringify(page)).not.toMatch(/userId|email|a@b/);
  });
  it('la consulta lleva solo los filtros definidos y el cursor', () => {
    expect(queryOf({}, null)).toBe('');
    expect(queryOf({ status: 'Planned', olderThanDays: 30 }, 'abc')).toBe('?status=Planned&olderThanDays=30&cursor=abc');
  });
  it('el cliente solo habla con /api/admin/suggestions y las mutantes llevan X-Argos-Request', () => {
    const source = readFileSync('src/presentation/admin/suggestions-api.ts', 'utf8');
    expect([...source.matchAll(/'(\/api\/[^']*)'/g)].map((m) => m[1])).toEqual(['/api/admin/suggestions']);
    expect(source).toContain("'X-Argos-Request': '1'");
    expect(source).not.toMatch(/dangerouslySetInnerHTML|localStorage|sessionStorage/);
  });
});

const base = (key: string, valueType: ParameterView['valueType'], value: string, def: string, constraints: ParameterView['constraints'] = {}): ParameterView =>
  ({ key, valueType, value, default: def, source: value === def ? 'DEFAULT' : 'DATABASE', constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"abcdefgh12345678"' }) as ParameterView;
const PARAMS: readonly ParameterView[] = [
  base('suggestions.enabled', 'BOOLEAN', 'false', 'false', { allowed: ['true', 'false'] }),
  base('suggestions.daily_limit', 'INTEGER', '2', '2', { min: 1, max: 20 }),
  base('suggestions.pending_cap', 'INTEGER', '5', '5', { min: 1, max: 50 }),
  base('suggestions.header_text', 'STRING', '', ''),
  base('ai.embedding_model', 'STRING', '', ''),
];
const card = (params: readonly ParameterView[] = PARAMS): string => renderToStaticMarkup(h(SuggestionsParametersCard, { params, viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));

describe('T3312 tarjeta «Sugerencias» de Parametros', () => {
  it('[INV-022-005] interruptor apagado por defecto con texto claro y boton «Habilitar las sugerencias»; un solo h3', () => {
    const html = card();
    expect(html).toMatch(/<h3 id="suggestions-heading"[^>]*>Sugerencias<\/h3>/);
    expect((html.match(/<h3[ >]/g) ?? []).length).toBe(1);
    expect(html).toContain('Sugerencias deshabilitadas');
    expect(html).toContain('Habilitar las sugerencias');
  });
  it('encendido: texto y boton «Deshabilitar las sugerencias»', () => {
    const html = card([base('suggestions.enabled', 'BOOLEAN', 'true', 'false', { allowed: ['true', 'false'] }), ...PARAMS.slice(1)]);
    expect(html).toContain('Sugerencias habilitadas');
    expect(html).toContain('Deshabilitar las sugerencias');
  });
  it('dos campos de cupos (diario y pendientes) en la tarjeta; el texto de cabecera ya no se edita en Parámetros (vive en la sección Sugerencias)', () => {
    const html = card();
    for (const id of ['param-suggestions.daily_limit', 'param-suggestions.pending_cap']) expect(html).toContain(`data-testid="${id}"`);
    expect(html).not.toContain('param-suggestions.header_text');
    expect(html).toContain('Sugerencias por persona al día');
  });
  it('validadores espejo del servidor: enteros dentro del rango canonico y cabecera <= 600 sin control', () => {
    expect(SUGGESTIONS_KEYS).toHaveLength(4);
    expect(isSuggestionsKey('suggestions.header_text')).toBe(true);
    expect(isSuggestionsKey('ai.model')).toBe(false);
    const c = { min: 1, max: 20 };
    for (const ok of ['1', '2', '20']) expect(validateSuggestionsField('suggestions.daily_limit', ok, c).ok, ok).toBe(true);
    for (const bad of ['0', '21', '', '05', '+5', '5.0', ' 5', 'abc']) expect(validateSuggestionsField('suggestions.daily_limit', bad, c).ok, bad).toBe(false);
    expect(validateSuggestionsField('suggestions.header_text', '', {}).ok).toBe(true);
    expect(validateSuggestionsField('suggestions.header_text', 'a'.repeat(600), {}).ok).toBe(true);
    expect(validateSuggestionsField('suggestions.header_text', 'a'.repeat(601), {}).ok).toBe(false);
    expect(validateSuggestionsField('suggestions.header_text', 'a\u0007b', {}).ok).toBe(false);
  });
});

describe('«Modelo de embeddings» vive en el bloque Modelo de Sugerencias (orden de Neo)', () => {
  it('campo con su etiqueta y ayuda exactas, clave ai.embedding_model, selector con las 2 opciones NO VERIFICADO y el defecto preseleccionado', () => {
    const html = card();
    expect(html).toContain('data-testid="param-ai.embedding_model"');
    expect(html).toContain('Modelo de embeddings');
    expect(html).toContain('Lo usan las sugerencias para agruparlas. Sin fijar, no se agrupan con inteligencia artificial.');
    expect(html).toMatch(/<select[^>]*id="ai-ai-embedding-model-input"/);
    expect(html).toContain('text-embedding-005 — NO VERIFICADO');
    expect(html).toContain('Opciones pendientes de verificación en Vertex AI (us-central1).');
    expect(html).toMatch(/<option value="text-multilingual-embedding-002" selected="">/);
    expect(html).toContain('Modelo');
  });
});

