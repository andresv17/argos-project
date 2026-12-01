import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import * as panelMod from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { SceneLimitsPanel } from '../../../src/presentation/admin/SceneLimitsPanel.tsx';
import { ModelEditor } from '../../../src/presentation/admin/SceneParameterEditors.tsx';
import { LIMIT_KEYS, LIMIT_SCOPE, SEED_VALUES } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2455 correccion IMPL (Feature 017, Bloque I): (1) un bloque plegado no debe quedar visible ni enfocable: el panel lleva `hidden` y NO la clase `grid` (display:grid pisaba `hidden`);
 * el panel sigue montado (borradores). (2) el select del modelo no desborda: `min-w-0 max-w-full` y columna `minmax(0,1fr)`; etiqueta de opcion y valor intactos.
 * Ref.: `claude/sati-017-T2440-2026-12-01.md` §6 criterio 1.
 *
 * @implements REQ-ADM17-001, REQ-ADM17-002
 */
const item = (key: (typeof LIMIT_KEYS)[number]) => ({ key, value: SEED_VALUES[key], defaultValue: SEED_VALUES[key], unit: 'IMAGES', scope: LIMIT_SCOPE[key], description: `Descripcion de ${key}`, min: 1, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
const list = { items: LIMIT_KEYS.map(item), imagesFit: [], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };

describe('T2455 plegado oculto y select sin desborde', () => {
  it('[1] LimitBlock plegado: region con hidden y sin clase grid; abierto: sin hidden y con grid', () => {
    const LimitBlock = (panelMod as unknown as Record<string, unknown>)['LimitBlock'] as never;
    const block = { id: 'budget', title: 'T', description: 'D', keys: [] };
    const render = (open: boolean): string => renderToStaticMarkup(h(LimitBlock, { block, open, unsaved: false, summary: 's', onToggle: () => undefined, children: null } as never));
    const regionOf = (html: string): string => /<div[^>]*role="region"[^>]*>/.exec(html)?.[0] ?? '';
    const closed = regionOf(render(false));
    expect(closed).toContain('hidden=""');
    expect(closed).not.toMatch(/class="[^"]*\bgrid\b/);
    const opened = regionOf(render(true));
    expect(opened).not.toContain('hidden=""');
    expect(opened).toMatch(/class="[^"]*\bgrid\b/);
  });

  it('[2] panel inicial: cuatro regiones montadas y ocultas sin display grid', () => {
    const html = renderToStaticMarkup(h(SceneLimitsPanel, { list } as never));
    const regions = html.match(/<div[^>]*role="region"[^>]*>/g) ?? [];
    expect(regions.length).toBe(4);
    for (const r of regions) {
      expect(r).toContain('hidden=""');
      expect(r).not.toMatch(/class="[^"]*\bgrid\b/);
    }
  });

  it('[3] select del modelo de imagen: sin desborde, valor y etiqueta intactos', () => {
    const param = { key: 'scene.provider_model', constraints: { allowed: ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'] }, value: 'gemini-2.5-flash-image', etag: '"e"', selectable: ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'], lastEditedAt: null, lastEditedBy: null };
    const html = renderToStaticMarkup(h(ModelEditor, { param, viewerId: null, onChanged: () => undefined, onSessionLost: () => undefined } as never));
    const select = /<select[^>]*>/.exec(html)?.[0] ?? '';
    expect(select).toMatch(/\bmin-w-0\b/);
    expect(select).toMatch(/\bmax-w-full\b/);
    expect(html).toContain('minmax(0,1fr)');
    expect(html).toMatch(/<option value="gemini-2\.5-flash-image"[^>]*>gemini-2\.5-flash-image \(se retira el 15 de marzo de 2027\)/);
  });
});
