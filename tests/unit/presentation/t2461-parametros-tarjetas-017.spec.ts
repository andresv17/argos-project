/**
 * T2461 (017, Bloque J1, `[GH:#119]`) pruebas de la pantalla /admin → Parámetros en tres tarjetas hermanas (`AdminCard`, h3 propio), con «Parámetros de la plataforma» en acordeones (`AccordionBlock`
 * compartido) y el `h2` «Parámetros» con `id=parameters-heading`. Cobertura estática (render a HTML): estructura de encabezados, acordeones plegados, bloque con confirmación abierta sin plegar,
 * un solo `h3` en «Texto base de la escena», anclas con foco al `h3` y resúmenes con «Sin datos.». La interacción en navegador es el e2e `t1269-editor-parametros`.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-009, REQ-ADM17-010, REQ-ADM17-011; SC-017-028
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccordionBlock } from '../../../src/presentation/admin/AccordionBlock.tsx';
import { ADMIN_CARDS_GRID, AdminCard } from '../../../src/presentation/admin/AdminCard.tsx';
import { ParametersPanel } from '../../../src/presentation/admin/ParametersPanel.tsx';
import { SceneLimitsPanel } from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { BlocksEditor } from '../../../src/presentation/admin/SceneParameterEditors.tsx';
import { BLOCK_NAMES, PLATFORM_BLOCK_TITLE, platformBlockSummary, serializeBlocks, SUMMARY_NO_DATA } from '../../../src/presentation/admin/parameters-view.ts';
import { LIMIT_KEYS, LIMIT_SCOPE, SEED_VALUES } from '../../fixtures/scene-limits-a2-017.ts';

const item = (key: (typeof LIMIT_KEYS)[number]) => ({ key, value: SEED_VALUES[key], defaultValue: SEED_VALUES[key], unit: 'IMAGES', scope: LIMIT_SCOPE[key], description: `Descripcion de ${key}`, min: 1, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
const list = { items: LIMIT_KEYS.map(item), imagesFit: [{ model: 'gemini-2.5-flash-image', costMicroUsd: 45_000, fits: 111 }], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };
const blocksParam = { key: 'scene.prompt.blocks', valueType: 'JSON_BLOCKS', value: serializeBlocks(Object.fromEntries(BLOCK_NAMES.map((n) => [n, 'texto'])) as never), default: '{}', source: 'DATABASE', constraints: { maxBlockLength: 800 }, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"abcdefgh12345678"' };
const noop = (): void => undefined;

describe('T2461 (a) tres tarjetas hermanas con h3 propio y h2 «Parámetros» (REQ-ADM17-008, H-17-J4)', () => {
  it('[REQ-ADM17-008] el h2 es «Parámetros» y conserva id=parameters-heading; la tarjeta de plataforma lleva su h3', () => {
    const html = renderToStaticMarkup(h(ParametersPanel, { viewerId: null, onSessionLost: noop }));
    expect(html).toMatch(/<h2 id="parameters-heading"[^>]*>Parámetros<\/h2>/);
    expect(html).not.toMatch(/<h2[^>]*>Parámetros de la plataforma/);
    expect(html).toContain('Cargando'); // 023 (T3618): las seis tarjetas aparecen al terminar la carga (REQ-ADM23-009)
  });

  it('[REQ-ADM17-008] AdminCard: section con aria-labelledby al h3, borde y fondo propios, h3 enfocable por ancla (tabIndex -1)', () => {
    const html = renderToStaticMarkup(h(AdminCard, { titleId: 't1', title: 'Mi tarjeta', testId: 'tarjeta', purpose: 'Propósito' }, h('p', null, 'Hijo')));
    expect(html).toMatch(/^<section aria-labelledby="t1" data-testid="tarjeta" class="[^"]*rounded-2xl[^"]*border border-border-strong[^"]*bg-white[^"]*p-4[^"]*sm:p-6"/);
    expect(html).toMatch(/<h3 id="t1" tabindex="-1"/);
    expect(html).toContain('Propósito');
    expect(ADMIN_CARDS_GRID).toContain('gap-4 lg:gap-6');
  });

  it('[REQ-ADM17-008] «Límites de escenas» es una tarjeta (section raíz con h3 propio y contenedor propio), sin cambio interno', () => {
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list } as never));
    expect(html).toMatch(/^<section aria-labelledby="limits-heading" data-testid="scene-limits" class="[^"]*rounded-2xl[^"]*bg-white/);
    expect(html).toMatch(/<h3 id="limits-heading"/);
    expect((html.match(/<h3[ >]/g) ?? []).length).toBe(1);
    expect((html.match(/data-limit-key=/g) ?? []).length).toBe(11);
  });

  it('[REQ-ADM17-008] el contenedor de las tres tarjetas no es blanco: el panel raíz no pinta fondo ni borde', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
    const root = /<section aria-labelledby="parameters-heading" className="([^"]*)"/.exec(src)?.[1] ?? '';
    expect(root).not.toMatch(/bg-white|border|rounded/);
  });
});

describe('T2461 (b) acordeones de la tarjeta de plataforma (REQ-ADM17-009, EDGE-017-032)', () => {
  it('[REQ-ADM17-009] AccordionBlock plegado: aria-expanded=false, aria-controls válido, panel hidden y resumen visible', () => {
    const html = renderToStaticMarkup(h(AccordionBlock, { idBase: 'par-block-x', title: 'Fotos del álbum', summary: 'Máximo: 20 fotos por mascota.', open: false, onToggle: noop }, h('p', null, 'Hijo vivo')));
    const button = /<button[^>]*>/.exec(html)?.[0] ?? '';
    expect(button).toContain('aria-expanded="false"');
    expect(button).toContain('aria-controls="par-block-x-panel"');
    expect(html).toMatch(/<div id="par-block-x-panel"[^>]*hidden/);
    expect(html).toContain('Máximo: 20 fotos por mascota.');
    expect(html).toContain('Hijo vivo');
    expect(html).not.toContain('?sub=');
  });

  it('[REQ-ADM17-009] abierto: sin hidden y aria-expanded=true', () => {
    const html = renderToStaticMarkup(h(AccordionBlock, { idBase: 'b', title: 'T', summary: 'S', open: true, onToggle: noop }));
    expect(html).toContain('aria-expanded="true"');
    expect(html).not.toMatch(/<div id="b-panel"[^>]*hidden/);
  });

  it('[REQ-ADM17-010][EDGE-017-032] con una confirmación en línea abierta el bloque no se pliega (aria-disabled) y sin ella no hay aria-disabled', () => {
    const locked = renderToStaticMarkup(h(AccordionBlock, { idBase: 'b', title: 'T', summary: 'S', open: true, locked: true, onToggle: noop }));
    expect(/<button[^>]*>/.exec(locked)?.[0]).toContain('aria-disabled="true"');
    const free = renderToStaticMarkup(h(AccordionBlock, { idBase: 'b', title: 'T', summary: 'S', open: true, onToggle: noop }));
    expect(/<button[^>]*>/.exec(free)?.[0]).not.toContain('aria-disabled');
  });

  it('[REQ-ADM17-009] resúmenes con el valor vigente y «Sin datos.» si falta; otros: singular y plural', () => {
    const params = [{ key: 'album.max_photos_per_pet', value: '20' }, { key: 'scene.enabled', value: 'true' }, { key: 'scene.provider_model', value: 'gemini-3.1-flash-image' }, { key: 'care.absence_min_inactive_days', value: '90' }, { key: 'public.stats_threshold', value: '50' }];
    expect(platformBlockSummary('album', params)).toBe('Máximo: 20 fotos por mascota.');
    expect(platformBlockSummary('scene', params)).toBe('Escenas habilitadas · Modelo gemini-3.1-flash-image.');
    expect(platformBlockSummary('accounts', params)).toBe('Disputa por ausencia: 90 días · Cifras públicas desde 50 cuentas.');
    expect(platformBlockSummary('album', [])).toBe(SUMMARY_NO_DATA);
    expect(platformBlockSummary('scene', [])).toBe(SUMMARY_NO_DATA);
    expect(platformBlockSummary('accounts', [])).toBe(SUMMARY_NO_DATA);
    expect(platformBlockSummary('others', [], 1)).toBe('1 parámetro de solo consulta.');
    expect(platformBlockSummary('others', [], 3)).toBe('3 parámetros de solo consulta.');
    expect(Object.values(PLATFORM_BLOCK_TITLE)).toEqual(['Fotos del álbum', 'Escenas con inteligencia artificial', 'Cuentas, estadísticas y visitas', 'Otros parámetros']);
  });

  it('[REQ-ADM17-009] el panel cablea 3 acordeones (+ solo lectura), anclas «En esta pantalla» (D-J3) y ningún «Cambios sin guardar» (D-J4)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
    // 023 (T3618): sin acordeones por parámetro; solo el subbloque «Texto base de la escena» colapsa (Disclosure) y las filas son planas.
    for (const id of ['par-block-album', 'par-block-scene', 'par-block-accounts', 'par-block-others']) expect(src).not.toContain(`idBase="${id}"`);
    expect(src).toContain('idBase="scene-blocks"');
    expect(src).not.toContain('AccordionBlock');
    // 023 (T3618, REQ-ADM23-009): seis tarjetas contraíbles en pares; «Expandir todas» y «Contraer todas» sustituyen a las anclas «En esta pantalla».
    expect(src).toContain('Expandir todas');
    expect(src).toContain('Contraer todas');
    expect(src).not.toContain('aria-label="En esta pantalla"');
    for (const id of ['scene-card-heading', 'ai-heading', 'suggestions-heading', 'vet-heading', 'accounts-card-heading', 'general-card-heading']) expect(src).toContain(id);
    expect(src).not.toContain('LIM_UNSAVED');
    expect(src).not.toContain('unsavedText');
  });
});

describe('T2461 (c) «Texto base de la escena»: tarjeta propia con un solo h3 (REQ-ADM17-011, H-17-J5)', () => {
  it('[REQ-ADM17-011] el editor ya no pinta h3 (lo toma la tarjeta) y conserva data-testid y los seis textos', () => {
    const html = renderToStaticMarkup(h(BlocksEditor, { param: blocksParam as never, viewerId: null, scope: 'blocks', feedback: null, feedbackId: null, notify: noop, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));
    expect(html).not.toMatch(/<h3/);
    expect(html).toContain('data-testid="param-scene.prompt.blocks"');
    expect((html.match(/<textarea/g) ?? []).length).toBe(6);
  });

  it('[REQ-ADM17-011] el aviso ámbar queda dentro de la tarjeta de texto base', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
    // 023 (T3618): el texto base es un subbloque colapsable («Texto base de la escena») dentro de la tarjeta Escena; el aviso va dentro de él.
    const card = /<Disclosure idBase="scene-blocks"[\s\S]*?<\/Disclosure>/.exec(src)?.[0] ?? '';
    expect(card).toContain('blocks-personal-data-warning');
    expect(card).toContain('<BlocksEditor');
  });
});

describe('T2461 (e) cero regresión de límites y editores (REQ-ADM17-010)', () => {
  it('[REQ-ADM17-010] los 11 límites y sus formularios siguen en la tarjeta de límites; los títulos de los editores bajan a h5 dentro del acordeón (h3 > h4 > h5)', () => {
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list } as never));
    expect((html.match(/<form aria-label="Editar /g) ?? []).length).toBe(11);
    expect((html.match(/<h4[^>]*>\s*<button/g) ?? []).length).toBe(5);
  });
});

describe('T2472 la tarjeta del álbum no desborda a 320 px con texto al 200 %', () => {
  const source = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
  it('[REQ-PAR17-006][T2472] la fila del álbum es encogible (min-w-0, break-words por overflow-wrap) y el formulario es una columna minmax(0,1fr)', () => {
    const ui = readFileSync('src/presentation/admin/param-ui.tsx', 'utf8');
    const field = readFileSync('src/presentation/admin/PromoParameterEditors.tsx', 'utf8');
    expect(ui).toMatch(/export const ROW = '[^']*min-w-0[^']*\[overflow-wrap:anywhere\]/);
    expect(field).toContain('grid min-w-0 gap-3');
    expect(source).toContain('idPrefix="album-cap"');
    expect(source).toContain('[overflow-wrap:anywhere]');
  });
});
