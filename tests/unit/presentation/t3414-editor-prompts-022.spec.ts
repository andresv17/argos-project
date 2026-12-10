/**
 * T3414 (022, Bloque H; admin 1.12.0): editor de prompts de /admin → Parámetros. Cobertura estatica: area de texto con el valor vigente, contador n/2000, texto por defecto visible, «Restaurar texto por
 * defecto», aviso fijo, validacion espejo (20..2000 sin < > ni controles) y montaje en las tarjetas «Asistente IA» y «Asistente para veterinarios» (no en «Otros parámetros»). El texto se pinta escapado.
 *
 * @implements REQ-IAD22-015, REQ-VET22-006, INV-022-011
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AiParametersCard } from '../../../src/presentation/admin/AiParametersPanel.tsx';
import { PromptEditorView } from '../../../src/presentation/admin/PromptParameterEditor.tsx';
import { VetParametersCard } from '../../../src/presentation/admin/VetParametersPanel.tsx';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';
import { PROMPT_KEYS, PROMPT_WARNING, isPromptKey, validatePromptDraft } from '../../../src/presentation/admin/prompt-parameters-view.ts';

const noop = (): void => undefined;
const prompt = (key: string, value: string, def: string): ParameterView =>
  ({ key, valueType: 'STRING', value, default: def, source: value === def ? 'DEFAULT' : 'DATABASE', constraints: { min: 20, max: 2000 }, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"abcdefgh12345678"' }) as ParameterView;
const view = (over: Partial<Parameters<typeof PromptEditorView>[0]> = {}): string =>
  renderToStaticMarkup(h(PromptEditorView, { param: prompt('ai.owner.system_prompt', 'Valor vigente del bloque editable.', 'Defecto <b>visible</b> del codigo'), draft: 'Valor vigente del bloque editable.', busy: false, fieldError: null, message: null, onDraft: noop, onSubmit: noop, onRestore: noop, ...over }));

describe('T3414 editor de prompts', () => {
  it('area de texto con valor vigente, contador n/2000, aviso fijo, texto por defecto visible (escapado) y «Restaurar texto por defecto»', () => {
    const html = view();
    expect(html).toContain('<textarea');
    expect(html).toContain('Valor vigente del bloque editable.');
    expect(html).toContain('34/2000');
    expect(html).toContain(PROMPT_WARNING);
    expect(html).toContain('Restaurar texto por defecto');
    expect(html).toContain('Texto por defecto');
    expect(html).toContain('Defecto &lt;b&gt;visible&lt;/b&gt; del codigo');
    expect(html).not.toContain('<b>visible</b>');
    expect(html).toContain('Texto base de asistente de usuario'); // 023 (T3618): rótulo literal del prototipo
    expect(html).toContain('Guardar texto');
    expect(view({ param: prompt('ai.vet.system_prompt', 'x'.repeat(30), 'y'.repeat(30)) })).toContain('Texto base de asistente de veterinario');
  });
  it('error de campo accesible y estado ocupado', () => {
    const html = view({ fieldError: 'Escribe entre 20 y 2000 caracteres.', busy: true });
    expect(html).toContain('Escribe entre 20 y 2000 caracteres.');
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('Guardando…');
  });
  it('validacion espejo del servidor', () => {
    expect(validatePromptDraft('x'.repeat(19), { min: 20, max: 2000 }).ok).toBe(false);
    expect(validatePromptDraft('x'.repeat(2001), { min: 20, max: 2000 }).ok).toBe(false);
    expect(validatePromptDraft('con <etiqueta> aqui adentro', {}).ok).toBe(false);
    expect(validatePromptDraft('con tab\tadentro del texto aqui', {}).ok).toBe(false);
    expect(validatePromptDraft('Linea uno del bloque editable.\nLinea dos.', {}).ok).toBe(true);
    expect(PROMPT_KEYS.every(isPromptKey)).toBe(true);
    expect(isPromptKey('ai.vet.enabled')).toBe(false);
  });
  it('las tarjetas «Asistente IA» y «Asistente para veterinarios» montan su editor (solo el suyo)', () => {
    const owner = prompt('ai.owner.system_prompt', 'Texto del dueño valido y claro.', 'defecto del dueño aqui!!');
    const vet = prompt('ai.vet.system_prompt', 'Texto del veterinario valido y claro.', 'defecto del vet aqui!!!!');
    const ai = renderToStaticMarkup(h(AiParametersCard, { params: [owner, vet], viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));
    expect(ai).toContain('param-ai.owner.system_prompt');
    expect(ai).not.toContain('param-ai.vet.system_prompt');
    const v = renderToStaticMarkup(h(VetParametersCard, { params: [owner, vet], viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));
    expect(v).toContain('param-ai.vet.system_prompt');
    expect(v).not.toContain('param-ai.owner.system_prompt');
  });
  it('«Otros parámetros» no lista las claves de prompt', () => {
    expect(readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8')).toContain('!isPromptKey(p.key)');
  });
});
