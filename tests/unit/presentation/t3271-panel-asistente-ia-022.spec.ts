/**
 * T3271 (022, Bloque E, #27): panel «Asistente IA» en /admin → Parámetros. Cobertura estática (renderToStaticMarkup): una tarjeta hermana con h3 propio, interruptor con su estado y texto,
 * las 8 claves restantes con campo etiquetado (tarifas editables, tope en DOLARES ENTEROS), «Sin fijar» para modelo/embedding/tope vacios, validaciones previas al envio, 422 del interruptor
 * con driver real (mensaje claro) y que `ParametersPanel` no vuelve a listar estas claves en «Otros parámetros».
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AiParametersCard } from '../../../src/presentation/admin/AiParametersPanel.tsx';
import { AI_EMBEDDING_DEFAULT, AI_EMBEDDING_OPTIONS, AI_KEYS, AI_MODEL_DEFAULT, AI_MODEL_OPTIONS, AI_TOGGLE_BLOCKED, aiDisplayValue, aiSummary, validateAiField } from '../../../src/presentation/admin/ai-parameters-view.ts';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';

const noop = (): void => undefined;
const base = (key: string, valueType: ParameterView['valueType'], value: string, def: string, constraints: ParameterView['constraints'] = {}): ParameterView =>
  ({ key, valueType, value, default: def, source: value === def ? 'DEFAULT' : 'DATABASE', constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"abcdefgh12345678"' }) as ParameterView;
const PARAMS: readonly ParameterView[] = [
  base('ai.owner.enabled', 'BOOLEAN', 'false', 'false', { allowed: ['true', 'false'] }),
  base('ai.owner.daily_quota', 'INTEGER', '20', '20', { min: 1, max: 1000 }),
  base('ai.global_quota_max', 'INTEGER', '150', '150', { min: 1, max: 100000 }),
  base('ai.global_quota_period', 'STRING', 'DAY', 'DAY', { allowed: ['DAY', 'WEEK', 'MONTH'] }), // admin 1.15.0 (023, T3615)
  base('ai.model', 'STRING', '', ''),
  base('ai.embedding_model', 'STRING', '', ''),
  base('ai.monthly_usd_cap', 'INTEGER', '', '', { min: 1, max: 100000 }),
  base('ai.usd_alert_threshold', 'INTEGER', '80', '80', { min: 1, max: 100 }),
  base('ai.cost_input_micro_usd_per_mtok', 'INTEGER', '0', '0', { min: 0, max: 1_000_000_000 }),
  base('ai.cost_output_micro_usd_per_mtok', 'INTEGER', '0', '0', { min: 0, max: 1_000_000_000 }),
  base('ai.owner.history_max_turns', 'INTEGER', '10', '10', { min: 1, max: 50 }), // admin 1.13.0 (E1)
  base('ai.owner.history_retention_days', 'INTEGER', '30', '30', { min: 1, max: 365 }),
  base('ai.owner.monthly_quota', 'INTEGER', '200', '200', { min: 0, max: 100000 }), // admin 1.14.0 (023, T3536)
];
const render = (params: readonly ParameterView[] = PARAMS): string => renderToStaticMarkup(h(AiParametersCard, { params, viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));

describe('T3271 tarjeta «Asistente IA»', () => {
  it('[REQ-ADM17-008] es una tarjeta hermana con h3 propio «Asistente IA usuario» y un solo h3', () => {
    const html = render();
    expect(html).toMatch(/<h3 id="ai-heading"[^>]*>Asistente IA usuario<\/h3>/);
    expect((html.match(/<h3[ >]/g) ?? []).length).toBe(1);
  });

  it('[INV-022-005] interruptor: apagado por defecto con texto claro y boton «Habilitar el asistente»', () => {
    const html = render();
    expect(html).toContain('Asistente deshabilitado');
    expect(html).toContain('Habilitar el asistente');
    expect(render(PARAMS.map((p) => (p.key === 'ai.owner.enabled' ? { ...p, value: 'true', source: 'DATABASE' as const } : p)))).toContain('Deshabilitar el asistente');
  });

  it('[REQ-IAD22-004][REQ-IAD22-008] 8 campos etiquetados (cupos, tope global, modelo, embeddings, tope USD, umbral, 2 tarifas) con data-testid por clave', () => {
    const html = render();
    for (const key of AI_KEYS.filter((k) => k !== 'ai.owner.enabled' && k !== 'ai.embedding_model')) expect(html, key).toContain(`data-testid="param-${key}"`);
    expect((html.match(/<input[^>]*type="text"/g) ?? []).length + (html.match(/<select /g) ?? []).length).toBe(11); // el modelo y el período son selectores; embeddings pasó a Sugerencias; +2 claves de historial (admin 1.13.0); +cupo mensual (admin 1.14.0); +período del tope global (admin 1.15.0)
    expect((html.match(/<label /g) ?? []).length).toBe(11);
  });

  it('[T3536, REQ-CUP23-001/002] orden homogeneo con Escena y con el rechazo del backend: Interruptor, Plataforma, Por persona al mes, Por persona al día; rotulos del prototipo T3531', () => {
    const html = render();
    const at = (text: string): number => html.indexOf(text);
    expect([at('Plataforma'), at('Por persona: al mes'), at('Por persona: al día')].every((n) => n > 0)).toBe(true);
    expect(at('Plataforma')).toBeLessThan(at('Por persona: al mes'));
    expect(at('Por persona: al mes')).toBeLessThan(at('Por persona: al día'));
    expect(html).toContain('Consultas globales por período'); // 023 (T3615): reemplaza al tope por día en toda la plataforma
    expect(html).toContain('Período de la cuota');
    expect(html).not.toContain('Consultas por día en toda la plataforma');
    expect(html).toContain('Preguntas por persona al mes');
    expect(html).toContain('Preguntas por persona al día');
    expect(html).toContain('data-testid="param-ai.owner.monthly_quota"');
  });

  it('[E1, admin 1.13.0] el grupo «Historial» muestra las dos claves con el aviso de que bajar el valor borra historial', () => {
    const html = render();
    expect(html).toContain('data-testid="param-ai.owner.history_max_turns"');
    expect(html).toContain('data-testid="param-ai.owner.history_retention_days"');
    expect(html).toContain('Bajar un valor borra historial de las personas.');
  });

  it('[decision 5] el tope mensual se pide en dolares enteros y «Sin fijar» aparece para modelo, embeddings y tope vacios', () => {
    const html = render();
    expect(html).toMatch(/dólares/i);
    expect((html.match(/Sin fijar/g) ?? []).length).toBeGreaterThanOrEqual(3);
    expect(aiDisplayValue(PARAMS.find((p) => p.key === 'ai.model')!)).toBe('Sin fijar');
    expect(aiDisplayValue(PARAMS.find((p) => p.key === 'ai.owner.daily_quota')!)).toBe('20');
  });

  it('[decision 2] las tarifas son editables y se explican como estimacion', () => {
    const html = render();
    expect(html).toContain('data-testid="param-ai.cost_input_micro_usd_per_mtok"');
    expect(html).toMatch(/estimaci[óo]n/i);
  });

  it('el resumen refleja estado, cupos y tope', () => {
    expect(aiSummary(PARAMS)).toContain('deshabilitado');
    expect(aiSummary(PARAMS)).toContain('20');
    expect(aiSummary([])).toBe('Sin datos.');
  });
});

describe('T3271 validaciones previas al envio', () => {
  it('enteros: canonicos y dentro del rango del servidor', () => {
    const c = { min: 1, max: 1000 };
    expect(validateAiField('ai.owner.daily_quota', '20', c)).toEqual({ ok: true, value: '20' });
    for (const bad of ['0', '1001', '', '05', '2.5', ' 3', 'abc']) expect(validateAiField('ai.owner.daily_quota', bad, c).ok, bad).toBe(false);
  });

  it('[decision 5] tope USD: solo enteros (2.5 y $5 se rechazan con mensaje en dolares enteros)', () => {
    const r = validateAiField('ai.monthly_usd_cap', '2.5', { min: 1, max: 100000 });
    expect(r.ok).toBe(false);
    expect(JSON.stringify(r)).toMatch(/enteros/);
    expect(validateAiField('ai.monthly_usd_cap', '25', { min: 1, max: 100000 })).toEqual({ ok: true, value: '25' });
  });

  it('[D22-10] modelo: patron de codigo gemini-*, sin «..»; embeddings: patron propio', () => {
    expect(validateAiField('ai.model', 'gemini-3.1-flash-lite', {}).ok).toBe(true);
    for (const bad of ['', 'gemini-..x', 'https://x', 'GEMINI-1', 'models/gemini-1']) expect(validateAiField('ai.model', bad, {}).ok, bad).toBe(false);
    expect(validateAiField('ai.embedding_model', 'text-embedding-005', {}).ok).toBe(true);
    expect(validateAiField('ai.embedding_model', 'X', {}).ok).toBe(false);
  });

  it('[decision 4] el mensaje del 422 del interruptor pide fijar modelo y tope USD, sin jerga ni valores', () => {
    expect(AI_TOGGLE_BLOCKED).toMatch(/modelo/);
    expect(AI_TOGGLE_BLOCKED).toMatch(/tope/);
  });
});

describe('T3271 integracion en ParametersPanel', () => {
  const src = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
  it('monta AiParametersCard y excluye las claves ai.* de «Otros parámetros»', () => {
    expect(src).toContain('AiParametersCard');
    expect(src).toMatch(/AI_KEYS|isAiKey/);
  });
});

describe('selector de modelos (orden de Neo 2026-12-09: 2 opciones verificadas en global)', () => {
  it('las dos opciones (gemini-3.1-flash-lite y gemini-3.5-flash-lite, sin gemini-3.5-flash ni los 2.5 retirados) pasa la validación espejo, es el defecto y los embeddings son text-multilingual-embedding-002 y gemini-embedding-001', () => {
    expect(AI_MODEL_OPTIONS).toEqual(['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite']);
    expect(AI_MODEL_OPTIONS).not.toContain('gemini-3.5-flash');
    expect(AI_MODEL_OPTIONS.some((o) => o.includes('2.5'))).toBe(false);
    expect(AI_MODEL_DEFAULT).toBe('gemini-3.1-flash-lite');
    for (const o of AI_MODEL_OPTIONS) expect(validateAiField('ai.model', o, {}).ok, o).toBe(true);
    expect(AI_EMBEDDING_OPTIONS).toEqual(['text-multilingual-embedding-002', 'gemini-embedding-001']);
    expect(AI_EMBEDDING_DEFAULT).toBe('text-multilingual-embedding-002');
    for (const o of AI_EMBEDDING_OPTIONS) {
      expect(validateAiField('ai.embedding_model', o, {}).ok, o).toBe(true);
      expect(validateAiField('ai.model', o, {}).ok, o).toBe(o.startsWith('gemini-')); // la regla gemini- solo aplica a ai.model
    }
  });
  it('/admin pinta un <select> con las dos opciones SIN la etiqueta NO VERIFICADO, sin ayuda de pendientes y el defecto preseleccionado sin valor guardado', () => {
    const html = render();
    expect(html).toMatch(/<select[^>]*id="ai-ai-model-input"/);
    for (const o of AI_MODEL_OPTIONS) expect(html).toContain(`>${o}</option>`);
    expect(html).not.toContain('NO VERIFICADO');
    expect(html).not.toContain('us-central1');
    expect(html).not.toContain('gemini-3.5-flash</option>');
    expect(html).toMatch(/<option value="gemini-3\.1-flash-lite" selected="">/);
    expect(html).not.toContain('param-ai.embedding_model');
  });
});

describe('bloques plegados por defecto (como «Generación de escenas»)', () => {
  it('los 7 bloques de la tarjeta (Plataforma, Por persona al mes y al día, Historial, Modelo, Gasto y su interruptor) inician con aria-expanded="false" y el panel oculto', () => {
    const html = render();
    expect((html.match(/aria-expanded="false"/g) ?? []).length).toBe(7);
    expect(html).not.toContain('aria-expanded="true"');
  });
});

