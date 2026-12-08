/**
 * T3270 (022, Bloque E, #27): `POST /api/assistant/consent/withdraw` (contrato `ai-assistant` 0.2.0 APPROVED, opcion B de Neo 2026-12-07) con driver `fake`, SQLite real y la API real por `inject`.
 * Idempotente; responde 200 aunque la funcion este apagada en /admin (derecho de privacidad); exige sesion de usuario (401) y X-Argos-Request (403); cuerpo exacto {noticeVersion} (422);
 * sin 400 por version. Tras el retiro la pregunta vuelve a exigir consentimiento y volver a aceptar crea un grantedAt nuevo.
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, INV-022-005, INV-022-009
 */
import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ANDRES, ARGOS, MARIA, canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, username, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

async function setup(enabled = true): Promise<{ andres: string }> {
  api = await createApi(canonicalState(), { ai: { assistant: new FakeAiAssistant({ capturePayloads: true }), realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  if (enabled) {
    await api.deps.uow.runInTransaction(async (r) => {
      await r.adminParameters.compareAndSet('ai.owner.enabled', 'prueba', { value: 'true', updatedAt: api.clock.nowIsoTimestamp() }, await r.adminParameters.find('ai.owner.enabled'));
    });
  }
  return { andres: await api.login('andres') };
}
const W = '/api/assistant/consent/withdraw';
const OFF = { purpose: 'ASSISTANT', noticeVersion: AI_NOTICE_VERSION, granted: false, grantedAt: null };
const grant = (cookie: string): ReturnType<Api['call']> => api.call('POST', '/api/assistant/consent', { cookie, body: { noticeVersion: AI_NOTICE_VERSION }, contract: false });
const withdraw = (cookie: string, body: unknown = { noticeVersion: AI_NOTICE_VERSION }): ReturnType<Api['call']> => api.call('POST', W, { cookie, body, contract: false });

describe('T3270 retiro del consentimiento [REQ-IAD22-006, REQ-IAD22-012, INV-022-009]', () => {
  it('retira: 200 {granted:false, grantedAt:null}; GET y status lo reflejan; preguntar vuelve a ser 403 ERR-AI-CONSENT-REQUIRED', async () => {
    const s = await setup();
    expect((await grant(s.andres)).status).toBe(200);
    const r = await withdraw(s.andres);
    expect([r.status, r.json]).toEqual([200, OFF]);
    expect(r.headers['cache-control']).toBe('no-store');
    expect((await api.call('GET', '/api/assistant/consent', { cookie: s.andres, contract: false })).json).toEqual(OFF);
    expect(((await api.call('GET', '/api/assistant/status', { cookie: s.andres, contract: false })).json as Record<string, unknown>)['consentRequired']).toBe(true);
    const ask = await api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie: s.andres, body: { question: 'hola' }, contract: false });
    expect([ask.status, problemOf(ask).code]).toEqual([403, 'ERR-AI-CONSENT-REQUIRED']);
  });
  it('idempotente: sin consentimiento previo y repetido responde 200 con la misma forma; aceptar de nuevo crea un grantedAt nuevo', async () => {
    const s = await setup();
    expect((await withdraw(s.andres)).json).toEqual(OFF);
    await grant(s.andres);
    await withdraw(s.andres);
    expect((await withdraw(s.andres)).json).toEqual(OFF);
    api.clock.setClock('2026-11-05', '2026-11-05T12:10:00.000Z');
    expect(((await grant(s.andres)).json as Record<string, unknown>)['grantedAt']).toBe('2026-11-05T12:10:00.000Z');
  });
  it('[opcion B] con la funcion apagada en /admin responde 200 igual (sin 404 ERR-AI-DISABLED) y borra el consentimiento previo', async () => {
    const s = await setup();
    await grant(s.andres);
    await api.deps.uow.runInTransaction(async (r) => {
      await r.adminParameters.compareAndSet('ai.owner.enabled', 'prueba', { value: 'false', updatedAt: api.clock.nowIsoTimestamp() }, await r.adminParameters.find('ai.owner.enabled'));
    });
    const r = await withdraw(s.andres);
    expect([r.status, r.json]).toEqual([200, OFF]);
    expect((await api.call('GET', '/api/assistant/consent', { cookie: s.andres, contract: false })).status).toBe(404);
    await api.deps.uow.runInTransaction(async (r2) => {
      expect(await r2.aiConsents.find(ANDRES, 'ASSISTANT', AI_NOTICE_VERSION)).toBeNull();
    });
  });
  it('apagada de fabrica (nunca encendida) tambien responde 200', async () => {
    const s = await setup(false);
    expect([(await withdraw(s.andres)).status]).toEqual([200]);
  });
  it('sin 400 por version: cualquier noticeVersion valida retira y responde con la version VIGENTE', async () => {
    const s = await setup();
    await grant(s.andres);
    const r = await withdraw(s.andres, { noticeVersion: 'vieja' });
    expect([r.status, r.json]).toEqual([200, OFF]);
    expect(((await api.call('GET', '/api/assistant/consent', { cookie: s.andres, contract: false })).json as Record<string, unknown>)['granted']).toBe(false);
  });
  it('es por usuario: el retiro de Andres no toca el consentimiento de Maria', async () => {
    const s = await setup();
    const maria = await api.login(username(MARIA));
    await grant(s.andres);
    await grant(maria);
    await withdraw(s.andres);
    expect(((await api.call('GET', '/api/assistant/consent', { cookie: maria, contract: false })).json as Record<string, unknown>)['granted']).toBe(true);
  });
  it('401 sin sesion; 403 ERR-AUTH-CSRF-REJECTED sin X-Argos-Request; 422 con cuerpo de forma incorrecta', async () => {
    const s = await setup();
    expect((await api.call('POST', W, { body: { noticeVersion: AI_NOTICE_VERSION }, contract: false })).status).toBe(401);
    const noCsrf = await api.call('POST', W, { cookie: s.andres, body: { noticeVersion: AI_NOTICE_VERSION }, csrf: false, contract: false });
    expect([noCsrf.status, problemOf(noCsrf).code]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    for (const bad of [{}, { noticeVersion: '' }, { noticeVersion: 3 }, { noticeVersion: 'x'.repeat(65) }, { noticeVersion: AI_NOTICE_VERSION, extra: 1 }]) {
      const r = await withdraw(s.andres, bad);
      expect([r.status, problemOf(r).code], JSON.stringify(bad)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
  });
});
