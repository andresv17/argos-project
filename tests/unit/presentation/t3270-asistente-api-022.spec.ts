/**
 * T3270 (022, Bloque E, #27): cliente HTTP del asistente (`assistant-api.ts`) contra el contrato `ai-assistant` 0.1.0. Un `petId` por petición, cuerpo cerrado `{ question, turns? }`, `X-Argos-Request`
 * en TODA petición, errores solo por `code` (+ `scope`), nada en `localStorage`/`sessionStorage` y la pregunta/respuesta no se guardan (INV-022-007, REQ-IAD22-007).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-013, INV-022-007, INV-AUTH-007
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { AssistantApiError, createAssistantApi } from '../../../src/presentation/web/assistant-api.ts';

const PET = '11111111-1111-4111-8111-111111111111';
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': status >= 400 ? 'application/problem+json' : 'application/json' } });
const STATUS = { enabled: true, consentRequired: false, noticeVersion: 'assistant-1', quota: { dailyLimit: 20, remaining: 17, resetsAt: '2026-12-08T05:00:00.000Z' }, globalCapReached: false, limits: { maxQuestionChars: 500, maxOutputTokens: 512, maxTurns: 6 } };

function api(response: Response | (() => Response)): { a: ReturnType<typeof createAssistantApi>; spy: ReturnType<typeof vi.fn> } {
  const spy = vi.fn(async () => (typeof response === 'function' ? response() : response));
  return { a: createAssistantApi(spy as unknown as typeof fetch), spy };
}
const initOf = (spy: ReturnType<typeof vi.fn>, n = 0): { url: string; method: string; headers: Record<string, string>; body?: string } => {
  const [url, init] = spy.mock.calls[n] as [string, RequestInit];
  return { url, method: String(init.method), headers: init.headers as Record<string, string>, ...(typeof init.body === 'string' ? { body: init.body } : {}) };
};

describe('T3270 cliente del asistente', () => {
  it('status: GET /api/assistant/status con X-Argos-Request y forma validada', async () => {
    const { a, spy } = api(json(STATUS));
    expect(await a.status()).toEqual(STATUS);
    expect(initOf(spy)).toMatchObject({ url: '/api/assistant/status', method: 'GET', headers: { 'X-Argos-Request': '1' } });
  });

  it('status mal formado = fallo cerrado (UNEXPECTED), sin pintar datos del servidor', async () => {
    const { a } = api(json({ ...STATUS, quota: 'x' }));
    await expect(a.status()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });

  it('ask: POST /api/pets/{petId}/assistant con cuerpo cerrado { question, turns } y UN petId', async () => {
    const { a, spy } = api(json({ answer: 'Hola', refused: false, remainingQuota: 16 }));
    const out = await a.ask(PET, '¿Cómo va su peso?', [{ question: 'p', answer: 'r' }]);
    expect(out).toEqual({ answer: 'Hola', refused: false, remainingQuota: 16 });
    const call = initOf(spy);
    expect(call).toMatchObject({ url: `/api/pets/${PET}/assistant`, method: 'POST', headers: { 'X-Argos-Request': '1', 'Content-Type': 'application/json' } });
    expect(JSON.parse(call.body!)).toEqual({ question: '¿Cómo va su peso?', turns: [{ question: 'p', answer: 'r' }] });
    expect(call.url.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g)).toHaveLength(1);
  });

  it('ask sin turnos previos no envía la propiedad turns', async () => {
    const { a, spy } = api(json({ answer: 'Hola', refused: true, remainingQuota: 20 }));
    await a.ask(PET, 'x', []);
    expect(JSON.parse(initOf(spy).body!)).toEqual({ question: 'x' });
  });

  it('consent: POST /api/assistant/consent con { noticeVersion }', async () => {
    const { a, spy } = api(json({ purpose: 'ASSISTANT', noticeVersion: 'assistant-1', granted: true, grantedAt: '2026-12-07T10:00:00.000Z' }));
    expect((await a.grantConsent('assistant-1')).granted).toBe(true);
    expect(initOf(spy)).toMatchObject({ url: '/api/assistant/consent', method: 'POST', body: '{"noticeVersion":"assistant-1"}' });
  });

  it('retiro (ai-assistant 0.2.0 DRAFT): POST /api/assistant/consent/withdraw con { noticeVersion } y la misma forma AssistantConsent', async () => {
    const { a, spy } = api(json({ purpose: 'ASSISTANT', noticeVersion: 'assistant-1', granted: false, grantedAt: null }));
    expect((await a.withdrawConsent('assistant-1')).granted).toBe(false);
    expect(initOf(spy)).toMatchObject({ url: '/api/assistant/consent/withdraw', method: 'POST', headers: { 'X-Argos-Request': '1' }, body: '{"noticeVersion":"assistant-1"}' });
  });

  it('errores: solo code y status (y scope en el 429 de cuota); nunca el detalle del servidor', async () => {
    const { a } = api(json({ code: 'ERR-AI-QUOTA-EXCEEDED', detail: 'texto del servidor con datos', scope: 'GLOBAL', resetsAt: '2026-12-08T05:00:00.000Z' }, 429));
    const err = await a.ask(PET, 'x', []).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AssistantApiError);
    expect(err).toMatchObject({ code: 'ERR-AI-QUOTA-EXCEEDED', status: 429, scope: 'GLOBAL' });
    expect(JSON.stringify(err)).not.toContain('texto del servidor');
  });

  it('fallo de red o cuerpo no JSON = ERR-INTERNAL-UNEXPECTED con el estado real', async () => {
    const net = createAssistantApi((async () => Promise.reject(new TypeError('red'))) as unknown as typeof fetch);
    await expect(net.status()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED', status: 0 });
    const { a } = api(new Response('<html>', { status: 502 }));
    await expect(a.status()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED', status: 502 });
  });

  it('[INV-022-007] el cliente no toca localStorage, sessionStorage, IndexedDB ni cookies', () => {
    const code = ['assistant-api.ts', 'assistant-view.ts', 'components/AssistantChat.tsx'].map((f) => readFileSync(`src/presentation/web/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')).join('\n');
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|caches\./);
  });
});
