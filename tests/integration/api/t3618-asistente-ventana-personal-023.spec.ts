/**
 * T3618 (023, admin-parameters 1.15.2 (a), H-1): `ai.owner.period_quota_max` se mide por la ventana de `ai.global_quota_period` (DAY | WEEK | MONTH); cambiar el periodo reinicia el conteo;
 * `ai.owner.monthly_quota` sigue aparte (la fila diaria sigue sumando); los rechazos se miden en la misma ventana; el cambio de la clave rige sin reiniciar el servidor.
 *
 * @implements REQ-ADM23-011, REQ-CUP23-001
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ARGOS, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const body = (r: { json: unknown }): Record<string, unknown> => r.json as Record<string, unknown>;

async function boot(params: Record<string, string>, day: string) {
  const fake = new FakeAiAssistant({ capturePayloads: true });
  api = await createApi(canonicalState(), { ai: { assistant: fake, realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  const setParam = async (key: string, value: string): Promise<void> => {
    await api.deps.uow.runInTransaction(async (r) => {
      const current = await r.adminParameters.find(key);
      await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
    });
  };
  await setParam('ai.owner.enabled', 'true');
  for (const [k, v] of Object.entries(params)) await setParam(k, v);
  api.clock.setClock(day, `${day}T15:00:00.000Z`);
  const cookie = await api.login('andres');
  expect((await api.call('POST', '/api/assistant/consent', { cookie, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false })).status).toBe(200);
  const on = async (d: string) => {
    api.clock.setClock(d, `${d}T15:00:00.000Z`);
    return api.login('andres');
  };
  const ask = (c: string, q = '¿peso?') => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: c, body: { question: q }, contract: false });
  const status = async (c: string) => body(await api.call('GET', '/api/assistant/status', { cookie: c, contract: false }))['quota'] as { dailyLimit: number; remaining: number; resetsAt: string };
  return { fake, setParam, on, ask, status, cookie };
}
const blocked = (r: Awaited<ReturnType<Api['call']>>) => [r.status, problemOf(r).code, body(r)['scope']] as const;

describe('T3618 H-1 ventana personal del Asistente', () => {
  it('DAY: valor-1, valor y valor+1 (N=3): pasan 3, la 4a es 429 USER con resetsAt = manana 00:00; al dia siguiente parte de cero', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '3', 'ai.global_quota_period': 'DAY' }, '2026-11-03');
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(2);
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(0);
    const over = await t.ask(t.cookie);
    expect(blocked(over)).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    expect(body(over)['resetsAt']).toBe('2026-11-04T05:00:00.000Z');
    const next = await t.on('2026-11-04');
    expect(body(await t.ask(next))['remainingQuota']).toBe(2);
  });

  it('WEEK: bloqueado el lunes sigue bloqueado martes y domingo; resetsAt = lunes siguiente; el lunes siguiente reabre', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '2', 'ai.global_quota_period': 'WEEK' }, '2026-11-02');
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(0);
    const over = await t.ask(t.cookie);
    expect(blocked(over)).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    expect(body(over)['resetsAt']).toBe('2026-11-09T05:00:00.000Z');
    const tue = await t.on('2026-11-03');
    expect(await t.status(tue)).toMatchObject({ remaining: 0, resetsAt: '2026-11-09T05:00:00.000Z' });
    expect(blocked(await t.ask(tue))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    const sun = await t.on('2026-11-08');
    expect(blocked(await t.ask(sun))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    const mon = await t.on('2026-11-09');
    expect(body(await t.ask(mon))['remainingQuota']).toBe(1);
  });

  it('WEEK: el domingo es de la semana que empezo el lunes anterior (cuenta junto con el lunes)', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '2', 'ai.global_quota_period': 'WEEK' }, '2026-11-02');
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
    const sun = await t.on('2026-11-08');
    expect(body(await t.ask(sun))['remainingQuota']).toBe(0);
    expect(blocked(await t.ask(sun))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
  });

  it('MONTH: dia 1 y ultimo dia comparten ventana; resetsAt = dia 1 del mes siguiente; el dia 1 siguiente reabre', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '2', 'ai.global_quota_period': 'MONTH' }, '2026-11-01');
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
    const last = await t.on('2026-11-30');
    expect(body(await t.ask(last))['remainingQuota']).toBe(0);
    const over = await t.ask(last);
    expect(blocked(over)).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    expect(body(over)['resetsAt']).toBe('2026-12-01T05:00:00.000Z');
    const dec = await t.on('2026-12-01');
    expect(body(await t.ask(dec))['remainingQuota']).toBe(1);
  });

  it('cambiar DAY -> WEEK reinicia el conteo (clave de ventana distinta) y el cambio rige sin reiniciar el servidor', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '2', 'ai.global_quota_period': 'DAY' }, '2026-11-03');
    await t.ask(t.cookie);
    await t.ask(t.cookie);
    expect(blocked(await t.ask(t.cookie))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    await t.setParam('ai.global_quota_period', 'WEEK');
    expect(await t.status(t.cookie)).toMatchObject({ remaining: 2 });
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
    await t.setParam('ai.owner.period_quota_max', '5');
    expect(await t.status(t.cookie)).toMatchObject({ dailyLimit: 5, remaining: 4 });
  });

  it('el cupo mensual (ai.owner.monthly_quota) sigue aparte: con WEEK y periodo amplio, la fila diaria sigue sumando y el 4o del mes es 429 ERR-AI-MONTHLY-QUOTA-EXCEEDED', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '100', 'ai.global_quota_period': 'WEEK', 'ai.owner.monthly_quota': '3' }, '2026-11-02');
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(99);
    expect(body(await t.ask(await t.on('2026-11-03')))['remainingQuota']).toBe(98);
    expect(body(await t.ask(await t.on('2026-11-04')))['remainingQuota']).toBe(97);
    const over = await t.ask(await t.on('2026-11-05'));
    expect([over.status, problemOf(over).code]).toEqual([429, 'ERR-AI-MONTHLY-QUOTA-EXCEEDED']);
  });

  it('los rechazos se miden en la misma ventana: WEEK con cupo 1 admite 3 rechazos; el 4o es 429 y sigue 429 el martes', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '1', 'ai.global_quota_period': 'WEEK' }, '2026-11-02');
    for (let i = 0; i < 3; i += 1) expect(body(await t.ask(t.cookie, 'cuéntame un chiste'))['refused']).toBe(true);
    expect(blocked(await t.ask(t.cookie, 'cuéntame un chiste'))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
    expect(blocked(await t.ask(await t.on('2026-11-03'), 'cuéntame un chiste'))).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'USER']);
  });

  it('un fallo del proveedor devuelve la unidad en la ventana y en la fila diaria (WEEK)', async () => {
    const t = await boot({ 'ai.owner.period_quota_max': '2', 'ai.global_quota_period': 'WEEK', 'ai.owner.monthly_quota': '1' }, '2026-11-02');
    const failed = await t.ask(t.cookie, 'FALLO-PROVEEDOR');
    expect(failed.status).toBe(503);
    expect(body(await t.ask(t.cookie))['remainingQuota']).toBe(1);
  });
});
