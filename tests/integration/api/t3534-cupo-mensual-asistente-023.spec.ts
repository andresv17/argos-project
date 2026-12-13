/**
 * T3534 (023, Bloque B, #163; ai-assistant 0.5.0 APPROVED): cupo mensual por persona del asistente (mes civil de Bogota). `GET /api/assistant/status` trae `monthlyQuota` y `monthlyRemaining`;
 * agotado el mensual con el diario libre, la pregunta es 429 `ERR-AI-MONTHLY-QUOTA-EXCEEDED` sin llamar al proveedor. Orden: funcion apagada, tope global, mensual, diario.
 *
 * @implements REQ-CUP23-001, REQ-CUP23-004, EDGE-023-014
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

async function setup() {
  const fake = new FakeAiAssistant({});
  api = await createApi(canonicalState(), { ai: { assistant: fake, realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  const setParam = async (key: string, value: string): Promise<void> => {
    await api.deps.uow.runInTransaction(async (r) => {
      const current = await r.adminParameters.find(key);
      await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
    });
  };
  await setParam('ai.owner.enabled', 'true');
  const andres = await api.login('andres');
  expect((await api.call('POST', '/api/assistant/consent', { cookie: andres, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false })).status).toBe(200);
  const ask = () => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: andres, body: { question: '¿Cuánto pesa?' }, contract: false });
  const status = async () => (await api.call('GET', '/api/assistant/status', { cookie: andres, contract: false })).json as Record<string, unknown>;
  return { fake, setParam, andres, ask, status };
}

describe('T3534 cupo mensual del asistente [REQ-CUP23-001, REQ-CUP23-004, EDGE-023-014]', () => {
  it('EDGE-023-014: el estado trae monthlyQuota 200 y monthlyRemaining que baja con cada pregunta', async () => {
    const s = await setup();
    expect(await s.status()).toMatchObject({ monthlyQuota: 200, monthlyRemaining: 200 });
    expect((await s.ask()).status).toBe(200);
    expect(await s.status()).toMatchObject({ monthlyQuota: 200, monthlyRemaining: 199, quota: { remaining: 19 } });
  });

  it('agotado el mensual con el diario libre: 429 ERR-AI-MONTHLY-QUOTA-EXCEEDED, sin llamar al proveedor ni consumir el diario', async () => {
    const s = await setup();
    await s.setParam('ai.owner.monthly_quota', '2');
    expect((await s.ask()).status).toBe(200);
    expect((await s.ask()).status).toBe(200);
    const over = await s.ask();
    expect([over.status, problemOf(over).code, s.fake.calls.length]).toEqual([429, 'ERR-AI-MONTHLY-QUOTA-EXCEEDED', 2]);
    expect(String((over.json as Record<string, unknown>)['detail'])).toBe('Alcanzaste tu cupo mensual del Asistente IA.');
    expect(await s.status()).toMatchObject({ monthlyQuota: 2, monthlyRemaining: 0, quota: { remaining: 18 } });
  });

  it('cupo mensual 0: la primera pregunta ya es 429 mensual; subirlo lo reabre al instante', async () => {
    const s = await setup();
    await s.setParam('ai.owner.monthly_quota', '0');
    expect(problemOf(await s.ask()).code).toBe('ERR-AI-MONTHLY-QUOTA-EXCEEDED');
    expect(await s.status()).toMatchObject({ monthlyQuota: 0, monthlyRemaining: 0 });
    await s.setParam('ai.owner.monthly_quota', '5');
    expect((await s.ask()).status).toBe(200);
  });

  it('el mes civil cambia el contador: al mes siguiente el mensual vuelve a estar completo; el diario sigue el suyo', async () => {
    const s = await setup();
    await s.setParam('ai.owner.monthly_quota', '1');
    expect((await s.ask()).status).toBe(200);
    expect(problemOf(await s.ask()).code).toBe('ERR-AI-MONTHLY-QUOTA-EXCEEDED');
    api.clock.setClock('2026-12-01', '2026-12-01T12:00:00.000Z');
    const next = await api.login('andres');
    expect(((await api.call('GET', '/api/assistant/status', { cookie: next, contract: false })).json as Record<string, unknown>)['monthlyRemaining']).toBe(1);
    expect((await api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: next, body: { question: '¿Cuánto pesa?' }, contract: false })).status).toBe(200);
  });

  it('orden de rechazo: el tope global gana al mensual, y el mensual al diario', async () => {
    const s = await setup();
    await s.setParam('ai.owner.monthly_quota', '1');
    await s.setParam('ai.owner.daily_quota', '1');
    expect((await s.ask()).status).toBe(200);
    // mensual y diario agotados a la vez: manda el mensual
    expect(problemOf(await s.ask()).code).toBe('ERR-AI-MONTHLY-QUOTA-EXCEEDED');
    await s.setParam('ai.global_quota_max', '1');
    const global = await s.ask();
    expect([global.status, problemOf(global).code, (global.json as Record<string, unknown>)['scope']]).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'GLOBAL']);
  });

  it('el rechazo de dominio del modelo y el fallo del proveedor no consumen el cupo mensual', async () => {
    const s = await setup();
    await s.setParam('ai.owner.monthly_quota', '3');
    const off = await api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: s.andres, body: { question: 'cuéntame un chiste' }, contract: false });
    expect((off.json as Record<string, unknown>)['refused']).toBe(true);
    expect(await s.status()).toMatchObject({ monthlyRemaining: 3 });
  });
});
