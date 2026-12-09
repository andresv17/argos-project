/**
 * T3455 (022, Bloque I, orden de Neo): `ai-consent` 0.2.0 APPROVED; `GET`/`POST /api/ai-consent` y `POST /api/ai-consent/withdraw` devuelven `historyMaxTurns` (1..50, defecto 10) e `historyRetentionDays` (1..365, defecto 30)
 * leidos de `ai.owner.history_max_turns` y `ai.owner.history_retention_days`, SIEMPRE (tambien con funciones apagadas y tras el retiro), con `Cache-Control: no-store`. Cambiar el parametro se refleja en el siguiente GET.
 *
 * @implements REQ-IAD22-020, REQ-IAD22-022, REQ-IAD22-023, SC-022-012
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { HOUSEHOLD, MARIA, canonicalState } from '../../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { sceneFixture } from '../../fixtures/scene-services-fixtures.ts';
import { createApi, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const NOW = '2026-11-05T12:00:00.000Z';
const OP = '11111111-1111-4111-8111-111111111111';

interface Ctx {
  readonly fake: FakeAiAssistant;
  readonly andres: string;
  readonly maria: string;
  setParam(key: string, value: string): Promise<void>;
}

async function setup(options: { scene?: boolean } = {}): Promise<Ctx> {
  const fake = new FakeAiAssistant({ capturePayloads: true });
  const state = canonicalState();
  (state.memberships.find((m) => m.userId === MARIA && m.householdId === HOUSEHOLD.id)! as { role: string }).role = 'ADMIN';
  api = await createApi(state, {
    ai: { assistant: fake, realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 },
    ...(options.scene === true ? { scene: sceneFixture({ realDriver: true }).services, media: { storage: new ControlledStorage(() => new Date(NOW)), limits: DEFAULT_LIMITS } } : {}),
  });
  const setParam = async (key: string, value: string): Promise<void> => {
    await api.deps.uow.runInTransaction(async (r) => {
      const current = await r.adminParameters.find(key);
      await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
    });
  };
  await setParam('ai.owner.enabled', 'true');
  await setParam('suggestions.enabled', 'true');
  await api.deps.uow.runInTransaction((r) => r.suggestionOperators.insert({ id: OP, name: 'Equipo', message: 'Gracias.', photoObjectId: null, position: 1, active: true, createdAt: NOW }));
  return { fake, andres: await api.login('andres'), maria: await api.login('maria.v'), setParam };
}
const get = (cookie: string | null) => api.call('GET', '/api/ai-consent', { cookie, contract: false });
const post = (cookie: string, url: string) => api.call('POST', url, { cookie, body: { noticeVersion: AI_NOTICE_VERSION }, csrf: true, contract: false });
type Limits = { historyMaxTurns?: number; historyRetentionDays?: number };

describe('T3455 N y D vigentes en ai-consent 0.2.0', () => {
  it('GET con funciones apagadas y sin consentimiento: defectos 10 y 30, enteros dentro de rango, no-store', async () => {
    const s = await setup();
    await s.setParam('ai.owner.enabled', 'false');
    const r = await get(s.andres);
    const j = r.json as Limits;
    expect([r.status, j.historyMaxTurns, j.historyRetentionDays]).toEqual([200, 10, 30]);
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('POST concede y POST withdraw devuelven los dos campos (tambien tras el retiro, con las funciones apagadas)', async () => {
    const s = await setup();
    const g = await post(s.andres, '/api/ai-consent');
    expect([g.status, (g.json as Limits).historyMaxTurns, (g.json as Limits).historyRetentionDays]).toEqual([200, 10, 30]);
    expect(g.headers['cache-control']).toBe('no-store');
    await s.setParam('ai.owner.enabled', 'false');
    const w = await post(s.andres, '/api/ai-consent/withdraw');
    expect([w.status, (w.json as Limits).historyMaxTurns, (w.json as Limits).historyRetentionDays]).toEqual([200, 10, 30]);
    expect(w.headers['cache-control']).toBe('no-store');
  });
  it('cambiar N y D en /admin (parametros) se refleja en el siguiente GET, POST y withdraw; limites 1..50 y 1..365', async () => {
    const s = await setup();
    await s.setParam('ai.owner.history_max_turns', '7');
    await s.setParam('ai.owner.history_retention_days', '45');
    for (const r of [await get(s.andres), await post(s.andres, '/api/ai-consent'), await post(s.andres, '/api/ai-consent/withdraw')]) {
      const j = r.json as Required<Limits>;
      expect([j.historyMaxTurns, j.historyRetentionDays]).toEqual([7, 45]);
      expect(j.historyMaxTurns).toBeGreaterThanOrEqual(1);
      expect(j.historyMaxTurns).toBeLessThanOrEqual(50);
      expect(j.historyRetentionDays).toBeGreaterThanOrEqual(1);
      expect(j.historyRetentionDays).toBeLessThanOrEqual(365);
    }
    await s.setParam('ai.owner.history_max_turns', '50');
    await s.setParam('ai.owner.history_retention_days', '365');
    expect(((await get(await api.login('maria.v'))).json as Limits)).toMatchObject({ historyMaxTurns: 50, historyRetentionDays: 365 });
  });
});
