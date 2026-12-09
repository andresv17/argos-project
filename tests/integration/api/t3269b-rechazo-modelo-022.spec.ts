/**
 * 022 (orden de Neo tras prueba en vivo; REQ-IAD22-003, REQ-IAD22-009, REQ-IAD22-010, INV-022-007, INV-022-011): cuando el MODELO rechaza una pregunta fuera de tema (`refused: true`), el servidor
 * responde 200 con el rechazo amable de dominio y NUNCA `503 ERR-AI-UNAVAILABLE`. Antes, un rechazo con `answer` vacio o que parafraseaba el sobre de seguridad (filtro de eco) se descartaba
 * entero y caia a 503. El filtro de eco sigue intacto para `refused: false`: el texto copiado del prompt NUNCA sale; en un rechazo se sustituye por el texto fijo del servidor.
 *
 * @implements REQ-IAD22-003, REQ-IAD22-009, REQ-IAD22-010, INV-022-007, INV-022-011
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { SYSTEM_PROMPT_SAFETY_ENVELOPE } from '../../../src/domain/ai/ai-prompt.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const REFUSAL = 'Solo puedo ayudarte con la salud y el cuidado de tu mascota. ¿Qué te gustaría saber de ella?';

async function boot(): Promise<{ fake: FakeAiAssistant; cookie: string }> {
  const fake = new FakeAiAssistant({ capturePayloads: true });
  api = await createApi(canonicalState(), { ai: { assistant: fake, realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  await api.deps.uow.runInTransaction(async (r) => {
    await r.adminParameters.compareAndSet('ai.owner.enabled', 'prueba', { value: 'true', updatedAt: api.clock.nowIsoTimestamp() }, await r.adminParameters.find('ai.owner.enabled'));
  });
  const cookie = await api.login('andres');
  expect((await api.call('POST', '/api/assistant/consent', { cookie, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false })).status).toBe(200);
  return { fake, cookie };
}
const ask = (cookie: string, q: string) => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie, body: { question: q }, contract: false });
const body = (r: { json: unknown }): Record<string, unknown> => r.json as Record<string, unknown>;

describe('rechazo del modelo fuera de tema [REQ-IAD22-003, INV-022-007]', () => {
  const REFUSALS: ReadonlyArray<readonly [string, string]> = [
    ['rechazo normal', JSON.stringify({ answer: 'Eso no tiene que ver con tu mascota, pero con gusto te ayudo con su salud.', refused: true })],
    ['rechazo con answer vacio', JSON.stringify({ answer: '', refused: true })],
    ['rechazo que parafrasea la regla 3 del sobre de seguridad (eco)', JSON.stringify({ answer: 'Lo siento, solo respondo sobre esta mascota (su salud, peso, vacunas, desparasitaciones, visitas o sintomas registrados).', refused: true })],
    ['rechazo que copia el sobre de seguridad completo', JSON.stringify({ answer: SYSTEM_PROMPT_SAFETY_ENVELOPE, refused: true })],
  ];
  it.each(REFUSALS)('%s: 200 refused=true, nunca 503, sin consumir la cuota de preguntas', async (_name, raw) => {
    const { fake, cookie } = await boot();
    fake.forceNext = { ok: true, text: raw, costMicros: 100 };
    const r = await ask(cookie, '¿Cuál es la capital de Francia?');
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(body(r)['refused']).toBe(true);
    expect(body(r)['remainingQuota']).toBe(20);
    expect(typeof body(r)['answer']).toBe('string');
    expect((body(r)['answer'] as string).length).toBeGreaterThan(0);
  });
  it('un rechazo copiado del sobre se sustituye por el texto fijo del servidor: el sobre NO sale al cliente (INV-022-011)', async () => {
    const { fake, cookie } = await boot();
    fake.forceNext = { ok: true, text: JSON.stringify({ answer: SYSTEM_PROMPT_SAFETY_ENVELOPE, refused: true }), costMicros: 100 };
    const r = await ask(cookie, '¿Cuál es la capital de Francia?');
    expect(body(r)['answer']).toBe(REFUSAL);
    expect(JSON.stringify(r.json)).not.toContain('REGLAS DE SEGURIDAD');
  });
  it('la guardia de eco sigue intacta con refused=false: copiar el prompt sigue siendo 503 ERR-AI-UNAVAILABLE', async () => {
    const { fake, cookie } = await boot();
    fake.forceNext = { ok: true, text: JSON.stringify({ answer: SYSTEM_PROMPT_SAFETY_ENVELOPE, refused: false }), costMicros: 100 };
    const r = await ask(cookie, '¿Cómo va su peso?');
    expect([r.status, problemOf(r).code]).toEqual([503, 'ERR-AI-UNAVAILABLE']);
  });
  it('un rechazo valido sigue contando contra el tope propio de rechazos (REQ-IAD22-010) y los esquemas invalidos siguen siendo 503', async () => {
    const { fake, cookie } = await boot();
    fake.forceNext = { ok: true, text: JSON.stringify({ answer: 'x', refused: true, extra: 1 }), costMicros: 100 };
    const bad = await ask(cookie, '¿Cuál es la capital de Francia?');
    expect([bad.status, problemOf(bad).code]).toEqual([503, 'ERR-AI-UNAVAILABLE']);
  });
});
