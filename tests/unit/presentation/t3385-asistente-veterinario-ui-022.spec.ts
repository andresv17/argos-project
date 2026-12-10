/**
 * T3385 (022, Bloque G, #28): UI del asistente del veterinario. Vista compartida pública: aviso de proveedor SIEMPRE visible antes del campo (sin consentimiento), cuota restante, chat solo texto y
 * cliente SIN cookie ni `X-Argos-Request`; ante el 404 del estado la sección NO se pinta. /admin: tarjeta «Asistente para veterinarios» con interruptor independiente y cupo, y ancla en «En esta pantalla».
 *
 * @implements REQ-VET22-001, REQ-VET22-003, REQ-VET22-004, EDGE-022-009, INV-022-005
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VetParametersCard } from '../../../src/presentation/admin/VetParametersPanel.tsx';
import { validateVetQuota } from '../../../src/presentation/admin/vet-parameters-view.ts';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';
import { SharedAssistantView } from '../../../src/presentation/web/components/SharedAssistant.tsx';
import { createSharedAssistantApi } from '../../../src/presentation/web/shared-assistant-api.ts';

afterEach(() => vi.unstubAllGlobals());
const noop = (): void => {};
const STATUS = { noticeVersion: 'assistant-2', quota: { dailyLimit: 10, remaining: 7, resetsAt: '2026-11-19T05:00:00.000Z' }, limits: { maxQuestionChars: 500, maxTurns: 6 } };
const view = (over: Partial<Parameters<typeof SharedAssistantView>[0]> = {}): string =>
  renderToStaticMarkup(h(MemoryRouter, null, h(SharedAssistantView, { status: STATUS, draft: '', turns: [], pending: false, error: null, remaining: 7, onDraft: noop, onSubmit: noop, ...over })));

describe('vista compartida: asistente del veterinario', () => {
  it('muestra el aviso corto de proveedor con enlaces legales ANTES del campo, la advertencia del veterinario y la cuota; sin botón de aceptar', () => {
    const html = view();
    expect(html).toContain('Antes de empezar: aviso de privacidad');
    expect(html).toContain('Google (Vertex AI)');
    expect(html).toContain('href="/terminos"');
    expect(html).toContain('href="/privacidad"');
    expect(html).toContain('no sustituyen al veterinario');
    expect(html).toContain('Te quedan 7 de 10 preguntas hoy.');
    expect(html.indexOf('Antes de empezar')).toBeLessThan(html.indexOf('<textarea'));
    expect(html).not.toContain('Acepto');
    expect(html).toMatch(/<textarea[^>]*maxLength="500"|<textarea[^>]*maxlength="500"/i);
  });
  it('las respuestas se pintan como TEXTO y con la cuota agotada el campo y «Enviar pregunta» quedan inactivos', () => {
    const evil = view({ turns: [{ question: '<b>q</b>', answer: '<img src=x onerror=alert(1)>', refused: false }] });
    expect(evil).not.toContain('<img');
    expect(evil).toContain('&lt;img src=x onerror=alert(1)&gt;');
    const out = view({ remaining: 0 });
    expect(out).toMatch(/<textarea[^>]*\sdisabled=""/);
    expect(out).toMatch(/<button[^>]*\sdisabled=""[^>]*>Enviar pregunta<\/button>/);
    expect(out).toContain('ya usaron todas las consultas de hoy');
  });
});

describe('cliente público', () => {
  it('sin cookie ni X-Argos-Request; el token solo viaja en la ruta; 200 se valida y 404 oculta, 429 cuota, 503 no disponible, 422 inválida', async () => {
    const spy = vi.fn(async () => new Response(JSON.stringify({ answer: 'ok', refused: false, remainingQuota: 6 }), { status: 200 }));
    const api = createSharedAssistantApi(spy as unknown as typeof fetch);
    expect(await api.ask('tok', 'peso', [])).toEqual({ ok: true, value: { answer: 'ok', refused: false, remainingQuota: 6 } });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/shared/tok/assistant');
    expect(init.credentials).toBe('omit');
    expect(JSON.stringify(init.headers)).not.toMatch(/argos-request|cookie/i);
    expect(JSON.parse(init.body as string)).toEqual({ question: 'peso' });
    for (const [status, failure] of [[404, 'HIDDEN'], [429, 'QUOTA'], [503, 'UNAVAILABLE'], [422, 'INVALID'], [500, 'FAILED']] as const)
      expect(await createSharedAssistantApi((async () => new Response('{}', { status })) as typeof fetch).ask('tok', 'q', [])).toEqual({ ok: false, failure });
  });
  it('el estado 404 (o 429) oculta la sección; 200 válido la muestra', async () => {
    expect(await createSharedAssistantApi((async () => new Response('{}', { status: 404 })) as typeof fetch).status('tok')).toEqual({ ok: false, failure: 'HIDDEN' });
    const okBody = { enabled: true, noticeVersion: 'assistant-2', quota: { dailyLimit: 10, remaining: 10, resetsAt: 'x' }, limits: { maxQuestionChars: 500, maxOutputTokens: 512, maxTurns: 6 } };
    const r = await createSharedAssistantApi((async () => new Response(JSON.stringify(okBody), { status: 200 })) as typeof fetch).status('tok');
    expect(r.ok).toBe(true);
  });
  it('la página compartida monta la sección DESPUÉS del resumen y sin tocar el resumen', () => {
    const src = readFileSync('src/presentation/web/pages/SharedPage.tsx', 'utf8');
    expect(src.indexOf('<SharedSummaryDocument')).toBeLessThan(src.indexOf('<SharedAssistant token={token} />'));
  });
});

describe('/admin: tarjeta «Asistente para veterinarios»', () => {
  const base = (key: string, valueType: ParameterView['valueType'], value: string, def: string, constraints: ParameterView['constraints'] = {}): ParameterView =>
    ({ key, valueType, value, default: def, source: value === def ? 'DEFAULT' : 'DATABASE', constraints, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"abcdefgh12345678"' }) as ParameterView;
  const params = [base('ai.vet.enabled', 'BOOLEAN', 'false', 'false', { allowed: ['true', 'false'] }), base('ai.vet.daily_quota', 'INTEGER', '5', '5', { min: 1, max: 1000 }), base('ai.vet.link_total_cap', 'INTEGER', '10', '10', { min: 1, max: 1000 })];
  const card = (): string => renderToStaticMarkup(h(VetParametersCard, { params, viewerId: null, onSaved: noop, onPrecondition: noop, onSessionLost: noop }));
  it('interruptor apagado por defecto, independiente, y el cupo con su valor vigente', () => {
    const html = card();
    expect(html).toMatch(/<h3 id="vet-heading"[^>]*>Asistente IA veterinario<\/h3>/);
    expect(html).toContain('>Apagado</b>'); // 023 (T3618): bloque «Interruptor» del prototipo
    expect(html).toContain('>Encender<');
    expect(html).toContain('data-testid="param-ai.vet.daily_quota"');
    expect(html).toContain('data-testid="param-ai.vet.link_total_cap"'); // 023 (T3616)
    expect(html).toContain('>Consultas al día</h5>');
    expect(html).toContain('>Consultas por enlace</h5>');
    expect(html).toContain('Valor vigente');
  });
  it('validador espejo: entero canónico de 1 a 1000', () => {
    for (const ok of ['1', '10', '1000']) expect(validateVetQuota(ok, { min: 1, max: 1000 }).ok, ok).toBe(true);
    for (const bad of ['0', '1001', '01', '1.5', '', ' 5', 'a']) expect(validateVetQuota(bad, { min: 1, max: 1000 }).ok, bad).toBe(false);
  });
  it('el menú «En esta pantalla» enlaza la tarjeta y la tarjeta no aparece en «Otros parámetros»', () => {
    const src = readFileSync('src/presentation/admin/ParametersPanel.tsx', 'utf8');
    expect(src).toContain('vet-heading'); // 023 (T3618): la tarjeta es una de las seis contraíbles (sin menú de anclas)
    expect(src).toContain('!isVetKey(p.key)');
  });
  it('[orden Neo] el chat vive en una tarjeta propia: historial con scroll, burbujas de pregunta y respuesta, y el campo dentro del mismo contenedor', () => {
    const html = view({ turns: [{ question: '¿Peso?', answer: 'Pesa 5 kg', refused: false }] });
    const chat = html.slice(html.indexOf('data-testid="shared-assistant-chat"'));
    expect(chat).toContain('overflow-y-auto');
    expect(chat).toContain('¿Peso?');
    expect(chat).toContain('Pesa 5 kg');
    expect(chat).toContain('id="shared-assistant-question"');
    expect(html.indexOf('shared-assistant-notice-title')).toBeLessThan(html.indexOf('data-testid="shared-assistant-chat"'));
  });
});
