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
const STATUS = { enabled: true, consentRequired: false, noticeVersion: 'assistant-1', quota: { dailyLimit: 20, remaining: 17, resetsAt: '2026-12-08T05:00:00.000Z' }, globalCapReached: false, monthlyQuota: 200, monthlyRemaining: 148, limits: { maxQuestionChars: 500, maxOutputTokens: 512, maxTurns: 6 } };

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

  it('[T3535] status sin monthlyQuota/monthlyRemaining = fallo cerrado (0.5.0 los trae siempre)', async () => {
    const { monthlyQuota: _q, ...old } = STATUS;
    await expect(api(json(old)).a.status()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });
  it('status mal formado = fallo cerrado (UNEXPECTED), sin pintar datos del servidor', async () => {
    const { a } = api(json({ ...STATUS, quota: 'x' }));
    await expect(a.status()).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });

  it('ask: POST /api/pets/{petId}/assistant con cuerpo { question } (turns esta OBSOLETO y NO se envia, E1) y UN petId', async () => {
    const { a, spy } = api(json({ answer: 'Hola', refused: false, remainingQuota: 16 }));
    const out = await a.ask(PET, '¿Cómo va su peso?');
    expect(out).toEqual({ answer: 'Hola', refused: false, remainingQuota: 16 });
    const call = initOf(spy);
    expect(call).toMatchObject({ url: `/api/pets/${PET}/assistant`, method: 'POST', headers: { 'X-Argos-Request': '1', 'Content-Type': 'application/json' } });
    expect(JSON.parse(call.body!)).toEqual({ question: '¿Cómo va su peso?' });
    expect(call.url.match(/[0-9a-f]{8}-[0-9a-f-]{27}/g)).toHaveLength(1);
  });

  it('ask devuelve el turno guardado por el servidor (0.4.0) cuando viene', async () => {
    const turn = { id: '11111111-1111-4111-8111-111111111111', question: 'x', answer: 'Hola', refused: false, createdAt: '2026-12-09T10:00:00.000Z' };
    const { a } = api(json({ answer: 'Hola', refused: false, remainingQuota: 3, turn }));
    expect((await a.ask(PET, 'x')).turn).toEqual(turn);
    const bad = api(json({ answer: 'Hola', refused: false, remainingQuota: 3, turn: { id: 1 } }));
    await expect(bad.a.ask(PET, 'x')).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });

  it('history: GET /api/pets/{petId}/assistant/history (historial del SERVIDOR) y clearHistory: DELETE con X-Argos-Request', async () => {
    const turn = { id: '11111111-1111-4111-8111-111111111111', question: 'q', answer: 'r', refused: true, createdAt: '2026-12-09T10:00:00.000Z' };
    const h = api(json({ turns: [turn], maxTurns: 10, retentionDays: 30 }));
    expect(await h.a.history(PET)).toEqual({ turns: [turn], maxTurns: 10, retentionDays: 30 });
    expect(initOf(h.spy)).toMatchObject({ url: `/api/pets/${PET}/assistant/history`, method: 'GET', headers: { 'X-Argos-Request': '1' } });
    const c = api(new Response(null, { status: 204 }));
    await c.a.clearHistory(PET);
    expect(initOf(c.spy)).toMatchObject({ url: `/api/pets/${PET}/assistant/history`, method: 'DELETE', headers: { 'X-Argos-Request': '1' } });
    await expect(api(json({ turns: 'x', maxTurns: 1, retentionDays: 1 })).a.history(PET)).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED' });
  });

  it('errores: solo code y status (y scope en el 429 de cuota); nunca el detalle del servidor', async () => {
    const { a } = api(json({ code: 'ERR-AI-QUOTA-EXCEEDED', detail: 'texto del servidor con datos', scope: 'GLOBAL', resetsAt: '2026-12-08T05:00:00.000Z' }, 429));
    const err = await a.ask(PET, 'x').catch((e: unknown) => e);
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
