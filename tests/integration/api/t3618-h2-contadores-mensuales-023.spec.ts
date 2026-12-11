/**
 * T3618 (023, admin-parameters 1.15.2 (c4)(c5)(c6)(e), H-2): cada clave frena algo.
 * - `ai.global_monthly_quota_max`: tope mensual de la plataforma compartido por todas las personas (error GLOBAL con resetsAt = dia 1 del mes siguiente); el dia 1 reabre.
 * - `suggestions.user_monthly_limit` / `suggestions.global_monthly_quota_max`: el envio N+1 del mes es 429 `ERR-SUG-DAILY-LIMIT` aunque el diario este libre.
 * - Reinicio personal del Asistente y de Sugerencias: borra los contadores nuevos (`win:` desde el inicio de la ventana, `sm:`) y no toca los globales.
 *
 * @implements REQ-ADM23-011, REQ-CUP23-001, REQ-ADM23-010
 */
import { afterEach, describe, expect, it } from 'vitest';
import { resetAssistantCounters, resetSuggestionCounters } from '../../../src/application/use-cases/admin-users-use-cases.ts';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ARGOS, canonicalState, USERS } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const body = (r: { json: unknown }): Record<string, unknown> => r.json as Record<string, unknown>;
const setParam = async (key: string, value: string): Promise<void> => {
  await api.deps.uow.runInTransaction(async (r) => {
    const current = await r.adminParameters.find(key);
    await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
  });
};
const on = async (day: string, user = 'andres'): Promise<string> => {
  api.clock.setClock(day, `${day}T15:00:00.000Z`);
  return api.login(user);
};

describe('T3618 H-2 ai.global_monthly_quota_max (c4)', () => {
  it('N=2 entre dos personas: la 3a consulta del mes es 429 GLOBAL con resetsAt = dia 1 siguiente aunque el diario este libre; el dia 1 reabre', async () => {
    api = await createApi(canonicalState(), { ai: { assistant: new FakeAiAssistant({ capturePayloads: true }), realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
    await setParam('ai.owner.enabled', 'true');
    await setParam('ai.global_monthly_quota_max', '2');
    const ask = (c: string) => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: c, body: { question: '¿peso?' }, contract: false });
    const andres = await on('2026-11-03');
    expect((await api.call('POST', '/api/assistant/consent', { cookie: andres, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false })).status).toBe(200);
    expect((await ask(andres)).status).toBe(200);
    const day5 = await on('2026-11-05');
    expect((await ask(day5)).status).toBe(200);
    const day9 = await on('2026-11-09');
    const over = await ask(day9);
    expect([over.status, problemOf(over).code, body(over)['scope']]).toEqual([429, 'ERR-AI-QUOTA-EXCEEDED', 'GLOBAL']);
    expect(body(over)['resetsAt']).toBe('2026-12-01T05:00:00.000Z');
    const dec = await on('2026-12-01');
    expect((await ask(dec)).status).toBe(200);
  });
});

describe('T3618 H-2 suggestions.user_monthly_limit y global_monthly_quota_max (c5)(c6)', () => {
  async function setup(): Promise<void> {
    api = await createApi(canonicalState());
    await setParam('suggestions.enabled', 'true');
    await api.deps.uow.runInTransaction(async (r) => {
      for (const u of USERS) await r.aiConsents.grant(u.id, 'AI', 'ai-1', '2026-11-01T00:00:00.000Z');
    });
  }
  const post = (cookie: string, text: string) => api.call('POST', '/api/suggestions', { cookie, body: { text }, csrf: true, contract: false });

  it('limite personal mensual 2 con diario libre: el 3er envio del mes (otro dia) es 429 ERR-SUG-DAILY-LIMIT con resetsAt del mes siguiente; el mes siguiente parte de cero', async () => {
    await setup();
    await setParam('suggestions.user_monthly_limit', '2');
    await setParam('suggestions.daily_limit', '5');
    expect((await post(await on('2026-11-03'), 'uno')).status).toBe(201);
    expect((await post(await on('2026-11-04'), 'dos')).status).toBe(201);
    const over = await post(await on('2026-11-05'), 'tres');
    expect([over.status, problemOf(over).code]).toEqual([429, 'ERR-SUG-DAILY-LIMIT']);
    expect(String(body(over)['resetsAt'])).toMatch(/^2026-12-01T/);
    expect((await post(await on('2026-12-01'), 'cuatro')).status).toBe(201);
  });

  it('tope global mensual 2 entre dos personas: el 3er envio del mes es 429 ERR-SUG-DAILY-LIMIT', async () => {
    await setup();
    await setParam('suggestions.global_monthly_quota_max', '2');
    expect((await post(await on('2026-11-03', 'andres'), 'uno')).status).toBe(201);
    expect((await post(await on('2026-11-03', 'carlos_88'), 'dos')).status).toBe(201);
    const over = await post(await on('2026-11-04', 'lucia.r'), 'tres');
    expect([over.status, problemOf(over).code]).toEqual([429, 'ERR-SUG-DAILY-LIMIT']);
  });
});

describe('T3618 H-2 reinicio personal (e)', () => {
  it('Asistente: borra win:+usuario de una semana que empezo el mes anterior y la diaria; no toca los globales. Sugerencias: borra sm:+usuario', async () => {
    api = await createApi(canonicalState());
    await setParam('ai.global_quota_period', 'WEEK');
    api.clock.setClock('2026-12-02', '2026-12-02T15:00:00.000Z'); // miercoles; la semana empezo el lunes 2026-11-30
    const put = api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES (?, ?, ?, 'CALL', 3, 0)");
    const uid = USERS[0]!.id;
    put.run('OWNER', `win:${uid}`, '2026-11-30');
    put.run('OWNER', uid, '2026-12-02');
    put.run('OWNER', `sm:${uid}`, '2026-12-01');
    put.run('GLOBAL', 'm:ai', '2026-12-01');
    put.run('GLOBAL', 'm:sug', '2026-12-01');
    const n = (subject: string): number => (api.db.prepare('SELECT COALESCE(SUM(count), 0) AS n FROM ai_usage WHERE subject_key = ?').get(subject) as { n: number }).n;
    await api.deps.uow.runInTransaction(async (r) => {
      await resetAssistantCounters(r, uid, '2026-12-02');
      await resetSuggestionCounters(r, uid, '2026-12-02');
    });
    expect([n(`win:${uid}`), n(uid), n(`sm:${uid}`), n('m:ai'), n('m:sug')]).toEqual([0, 0, 0, 3, 3]);
  });
});
