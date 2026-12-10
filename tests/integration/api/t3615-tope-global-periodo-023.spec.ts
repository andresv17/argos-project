/**
 * T3615 (023, Bloque D, #165; admin-parameters 1.15.0 APPROVED; D23-25 b, REQ-ADM23-011): el tope global del asistente del usuario es POR PERIODO (`ai.global_quota_max` + `ai.global_quota_period`: DAY, WEEK, MONTH;
 * defecto 150 y DAY) y reemplaza al diario. La ventana vive en `ai_usage` (scope GLOBAL, day = primer dia de la ventana); cambiar el periodo cambia la clave y el contador parte de cero.
 *
 * @implements REQ-ADM23-011
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { nextPeriodStartDay } from '../../../src/domain/ai/ai-days.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

async function setup() {
  api = await createApi(canonicalState(), { ai: { assistant: new FakeAiAssistant({}), realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  const setParam = async (key: string, value: string): Promise<void> => {
    await api.deps.uow.runInTransaction(async (r) => {
      const current = await r.adminParameters.find(key);
      await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
    });
  };
  await setParam('ai.owner.enabled', 'true');
  await setParam('ai.owner.daily_quota', '1000');
  await setParam('ai.owner.monthly_quota', '100000');
  const login = async () => {
    const cookie = await api.login('andres');
    await api.call('POST', '/api/assistant/consent', { cookie, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false });
    return cookie;
  };
  let cookie = await login();
  const ask = () => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie, body: { question: '¿Cuánto pesa?' }, contract: false });
  const status = async () => (await api.call('GET', '/api/assistant/status', { cookie, contract: false })).json as Record<string, unknown>;
  const moveTo = async (day: string): Promise<void> => {
    api.clock.setClock(day, `${day}T15:00:00.000Z`);
    cookie = await login();
  };
  return { setParam, ask, status, moveTo };
}

describe('T3615 tope global por periodo del asistente [REQ-ADM23-011]', () => {
  it('defecto: 150 consultas y periodo DAY; el estado no cambia de forma', async () => {
    const s = await setup();
    expect(await s.status()).toMatchObject({ globalCapReached: false, enabled: true });
    const params = await api.deps.uow.runInTransaction(async (r) => [await r.adminParameters.find('ai.global_quota_max'), await r.adminParameters.find('ai.global_daily_cap')]);
    expect(params).toEqual([null, null]);
  });

  it('WEEK: agotado el tope, sigue agotado el resto de la semana y se renueva el lunes; el 429 GLOBAL informa el reinicio de la ventana', async () => {
    const s = await setup();
    await s.setParam('ai.global_quota_period', 'WEEK');
    await s.setParam('ai.global_quota_max', '2');
    expect([(await s.ask()).status, (await s.ask()).status]).toEqual([200, 200]);
    const over = await s.ask();
    expect([over.status, problemOf(over).code]).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED']);
    expect(await s.status()).toMatchObject({ globalCapReached: true });
    const today = api.clock.todayIsoDate();
    const nextWindow = nextPeriodStartDay('WEEK', today);
    expect((over.json as { resetsAt?: string }).resetsAt).toBe(`${nextWindow}T05:00:00.000Z`);
    // un dia antes de la renovacion sigue agotado (misma semana); el lunes se renueva
    await s.moveTo(new Date(Date.parse(`${nextWindow}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10));
    expect((await s.ask()).status).toBe(429);
    await s.moveTo(nextWindow);
    expect((await s.ask()).status).toBe(200);
  });

  it('MONTH: el mismo tope dura todo el mes civil; cambiar el periodo a DAY parte de cero', async () => {
    const s = await setup();
    await s.setParam('ai.global_quota_period', 'MONTH');
    await s.setParam('ai.global_quota_max', '1');
    expect((await s.ask()).status).toBe(200);
    expect((await s.ask()).status).toBe(429);
    await s.setParam('ai.global_quota_period', 'DAY');
    expect((await s.ask()).status).toBe(200);
    expect((await s.ask()).status).toBe(429);
  });

  it('un valor ilegible del periodo o del tope rige con el defecto (DAY, 150)', async () => {
    const s = await setup();
    await s.setParam('ai.global_quota_period', 'YEAR');
    await s.setParam('ai.global_quota_max', '0');
    expect((await s.ask()).status).toBe(200);
    expect(await s.status()).toMatchObject({ globalCapReached: false });
  });
});
