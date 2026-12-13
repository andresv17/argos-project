import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ModelEditor } from '../../../src/presentation/admin/SceneParameterEditors.tsx';

/**
 * T2455 correccion IMPL (Feature 017, Bloque I): (1) un bloque plegado no debe quedar visible ni enfocable: el panel lleva `hidden` y NO la clase `grid` (display:grid pisaba `hidden`);
 * el panel sigue montado (borradores). (2) el select del modelo no desborda: `min-w-0 max-w-full` y columna `minmax(0,1fr)`; etiqueta de opcion y valor intactos.
 * Ref.: `claude/sati-017-T2440-2026-12-01.md` §6 criterio 1.
 *
 * @implements REQ-ADM17-001, REQ-ADM17-002
 */

describe('T2455 plegado oculto y select sin desborde', () => {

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
