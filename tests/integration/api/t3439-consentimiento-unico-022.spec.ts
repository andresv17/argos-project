/**
 * T3439 / T3451 / T3448 (022, Bloque I, enmienda E1): consentimiento UNICO de IA (`ai-consent` 0.1.0), alias deprecados, casilla del alta, retiro y borrado propio de sugerencias (`suggestions` 0.6.0). SQLite real, API real por
 * `inject`, drivers `fake`. Cubre: regla de efectividad por funcion (Asistente y Sugerencias solo con `ai-1`; Escenas con `ai-1` o escena de 006), GET/POST/withdraw (version desactualizada = 400, retiro idempotente con funciones
 * apagadas), alias (solo `ai-1` concede), casilla en `registerUser` (no marcarla no bloquea; version invalida = 422 sin cuenta), retiro = historial borrado + revocacion de SceneConsent + derivados anulados + bloqueo (INV-022-014),
 * usuario existente sin consentimiento (EDGE-022-020, SC-022-012) y `DELETE /api/suggestions/mine/{id}`.
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-020, REQ-IAD22-021, REQ-IAD22-022, REQ-IAD22-023, REQ-SUG22-017, REQ-SUG22-018, INV-022-014, INV-022-015, EDGE-022-020, EDGE-022-021, SC-022-012
 */
import { afterEach, describe, expect, it } from 'vitest';
import { splitAiConsentFields } from '../../../src/application/use-cases/ai-consent-use-cases.ts';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ANDRES, ARGOS, HOUSEHOLD, MARIA, USERS, canonicalState } from '../../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { sceneFixture } from '../../fixtures/scene-services-fixtures.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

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
const get = (cookie: string | null, url = '/api/ai-consent') => api.call('GET', url, { cookie, contract: false });
const post = (cookie: string | null, url: string, body: unknown, csrf = true) => api.call('POST', url, { cookie, body, csrf, contract: false });
const grant = (cookie: string, version = AI_NOTICE_VERSION) => post(cookie, '/api/ai-consent', { noticeVersion: version });
const withdraw = (cookie: string) => post(cookie, '/api/ai-consent/withdraw', { noticeVersion: AI_NOTICE_VERSION });
const ask = (cookie: string, question = 'hola, ¿cuánto pesa?') => api.call('POST', `/api/pets/${ARGOS.id}/assistant`, { cookie, body: { question }, contract: false });
const send = (cookie: string, text = 'quiero una nueva funcion') => post(cookie, '/api/suggestions', { text });
const code = (r: { json: unknown }): string | undefined => (r.json as { code?: string } | undefined)?.code;
const count = (sql: string): number => (api.db.prepare(sql).get() as { n: number }).n;

describe('T3439 GET/POST/withdraw /api/ai-consent [REQ-IAD22-020, REQ-IAD22-022]', () => {
  it('estado de partida: granted=false, grantedAt=null, effective todo false, version ai-1, purpose AI; no-store', async () => {
    const s = await setup();
    const r = await get(s.andres);
    expect([r.status, r.json]).toEqual([200, { purpose: 'AI', noticeVersion: 'ai-1', granted: false, grantedAt: null, effective: { SCENES: false, ASSISTANT: false, SUGGESTIONS: false }, historyMaxTurns: 10, historyRetentionDays: 30 }]);
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('POST concede (idempotente: conserva el primer instante) y cubre las tres funciones; version desactualizada = 400 ERR-AI-NOTICE-OUTDATED; forma invalida = 422; sin CSRF = 403; sin sesion = 401', async () => {
    const s = await setup();
    const first = await grant(s.andres);
    expect([first.status, first.json]).toMatchObject([200, { granted: true, grantedAt: NOW, effective: { SCENES: true, ASSISTANT: true, SUGGESTIONS: true } }]);
    api.clock.setClock('2026-11-05', '2026-11-05T13:00:00.000Z');
    expect(((await grant(await api.login('andres'))).json as { grantedAt: string }).grantedAt).toBe(NOW);
    const maria = await api.login('maria.v'); // el reloj avanzo: sesion nueva
    const old = await grant(maria, 'assistant-2');
    expect([old.status, code(old)]).toEqual([400, 'ERR-AI-NOTICE-OUTDATED']);
    expect(((await get(maria)).json as { granted: boolean }).granted).toBe(false);
    for (const body of [{}, { noticeVersion: 5 }, { noticeVersion: '' }, { noticeVersion: 'ai-1', x: 1 }, []]) expect((await post(maria, '/api/ai-consent', body)).status, JSON.stringify(body)).toBe(422);
    expect((await post(maria, '/api/ai-consent', { noticeVersion: 'ai-1' }, false)).status).toBe(403);
    expect((await post(null, '/api/ai-consent', { noticeVersion: 'ai-1' })).status).toBe(401);
    expect((await get(null)).status).toBe(401);
  });
  it('GET no da 404 con las funciones apagadas (es estado de cuenta) y el retiro es 200 idempotente tambien apagado', async () => {
    const s = await setup();
    await grant(s.andres);
    await s.setParam('ai.owner.enabled', 'false');
    await s.setParam('suggestions.enabled', 'false');
    expect((await get(s.andres)).status).toBe(200);
    const out = await withdraw(s.andres);
    expect([out.status, (out.json as { granted: boolean }).granted]).toEqual([200, false]);
    expect((await withdraw(s.andres)).status).toBe(200);
    expect((await post(s.andres, '/api/ai-consent/withdraw', { noticeVersion: 'otra-version' })).status).toBe(200); // sin 400 por version
  });
});

describe('T3439 efectividad por funcion y usuarios existentes [EDGE-022-020, EDGE-022-021, SC-022-012]', () => {
  it('usuario existente SIN consentimiento: Asistente 403 ERR-AI-CONSENT-REQUIRED y Sugerencias 403 ERR-SUG-AI-CONSENT-REQUIRED (nada se guarda); status.consentRequired=true', async () => {
    const s = await setup();
    const a = await ask(s.andres);
    expect([a.status, problemOf(a).code]).toEqual([403, 'ERR-AI-CONSENT-REQUIRED']);
    const g = await send(s.andres);
    expect([g.status, code(g)]).toEqual([403, 'ERR-SUG-AI-CONSENT-REQUIRED']);
    expect(count('SELECT COUNT(*) AS n FROM suggestions')).toBe(0);
    expect(((await get(s.andres, '/api/assistant/status')).json as { consentRequired: boolean }).consentRequired).toBe(true);
    await grant(s.andres);
    expect((await ask(s.andres)).status).toBe(200);
    expect((await send(s.andres)).status).toBe(201);
  });
  it('[D22-19] los consentimientos ANTIGUOS por proposito no se reutilizan: filas ASSISTANT/SUGGESTIONS no habilitan nada', async () => {
    const s = await setup();
    await api.deps.uow.runInTransaction(async (r) => {
      await r.aiConsents.grant(ANDRES, 'ASSISTANT', 'assistant-2', NOW);
      await r.aiConsents.grant(ANDRES, 'SUGGESTIONS', 'suggestions-2', NOW);
    });
    expect((await ask(s.andres)).status).toBe(403);
    expect((await send(s.andres)).status).toBe(403);
    expect(((await get(s.andres)).json as { granted: boolean }).granted).toBe(false);
  });
  it('[EDGE-022-020] Escenas acepta ai-1 O el consentimiento de escena de 006: con 006 vigente y sin ai-1, SCENES=true y las otras dos false', async () => {
    const s = await setup({ scene: true });
    expect((await post(s.andres, '/api/scene-consent', { noticeVersion: '1', providerId: 'vertex-gemini-image', scopes: ['HOUSEHOLD_PHOTO', 'PET_PHOTOS'] })).status).toBe(204);
    expect((await get(s.andres)).json).toMatchObject({ granted: false, effective: { SCENES: true, ASSISTANT: false, SUGGESTIONS: false } });
    const other = await get(s.maria);
    expect(other.json).toMatchObject({ effective: { SCENES: false } });
    await grant(s.maria);
    const view = await api.call('GET', `/api/households/${HOUSEHOLD.id}/scene`, { cookie: s.maria, contract: false });
    expect((view.json as { consent: { required: boolean } }).consent.required).toBe(false); // ai-1 basta para Escenas
  });
});

describe('T3439 alias DEPRECADOS de los endpoints por pantalla [opcion A]', () => {
  it('Asistente: solo ai-1 concede (otra version = 400 ERR-AI-NOTICE-OUTDATED); concede el unico; el retiro por pantalla retira el unico completo', async () => {
    const s = await setup();
    const old = await post(s.andres, '/api/assistant/consent', { noticeVersion: 'assistant-2' });
    expect([old.status, problemOf(old).code]).toEqual([400, 'ERR-AI-NOTICE-OUTDATED']);
    expect((await post(s.andres, '/api/assistant/consent', { noticeVersion: 'ai-1' })).json).toMatchObject({ purpose: 'ASSISTANT', noticeVersion: 'ai-1', granted: true });
    expect(((await get(s.andres)).json as { effective: object }).effective).toEqual({ SCENES: true, ASSISTANT: true, SUGGESTIONS: true });
    await post(s.andres, '/api/assistant/consent/withdraw', { noticeVersion: 'ai-1' });
    expect(((await get(s.andres)).json as { granted: boolean }).granted).toBe(false);
  });
  it('Sugerencias: solo ai-1 concede (otra = 400 ERR-SUG-NOTICE-OUTDATED); el retiro por pantalla retira el unico completo', async () => {
    const s = await setup();
    const old = await post(s.andres, '/api/suggestions/consent', { noticeVersion: 'suggestions-2' });
    expect([old.status, code(old)]).toEqual([400, 'ERR-SUG-NOTICE-OUTDATED']);
    expect((await post(s.andres, '/api/suggestions/consent', { noticeVersion: 'ai-1' })).json).toMatchObject({ purpose: 'SUGGESTIONS', granted: true });
    expect(((await get(s.andres)).json as { granted: boolean }).granted).toBe(true);
    await post(s.andres, '/api/suggestions/consent/withdraw', { noticeVersion: 'ai-1' });
    expect(((await get(s.andres)).json as { granted: boolean }).granted).toBe(false);
  });
});

describe('T3439 casilla del alta [REQ-IAD22-021, EDGE-022-021]', () => {
  const password = 'Clave-Segura-2026!x';
  const reg = (extra: Record<string, unknown>, name = 'sofia') => post(null, '/api/auth/register', { birthDate: '1990-05-20', email: `${name}@ejemplo.test`, adultDeclaration: true, termsAccepted: true, username: name, password, confirmPassword: password, displayName: 'Sofia', ...extra });
  const rowsOf = (name: string): number => count(`SELECT COUNT(*) AS n FROM ai_consents WHERE purpose = 'AI' AND notice_version = 'ai-1' AND user_id = (SELECT id FROM users WHERE lower(username) = '${name}')`);
  it('marcada con la version vigente: la cuenta nace y la fila AI/ai-1 se escribe en la misma transaccion', async () => {
    await setup();
    const r = await reg({ aiConsentAccepted: true, aiNoticeVersion: 'ai-1' });
    expect(r.status).toBe(201);
    expect(rowsOf('sofia')).toBe(1);
  });
  it('no marcarla NO bloquea el registro: 201 y sin fila', async () => {
    await setup();
    expect((await reg({})).status).toBe(201);
    expect((await reg({ aiConsentAccepted: false }, 'sofia2')).status).toBe(201);
    expect([rowsOf('sofia'), rowsOf('sofia2')]).toEqual([0, 0]);
  });
  it('version invalida, ausente o tipos incorrectos = 422 ERR-SCHEMA-VALIDATION-FAILED SIN crear la cuenta', async () => {
    await setup();
    for (const extra of [{ aiConsentAccepted: true }, { aiConsentAccepted: true, aiNoticeVersion: 'assistant-2' }, { aiConsentAccepted: 'si', aiNoticeVersion: 'ai-1' }, { aiConsentAccepted: true, aiNoticeVersion: 7 }]) {
      const r = await reg(extra);
      expect([r.status, code(r)], JSON.stringify(extra)).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    }
    expect(count("SELECT COUNT(*) AS n FROM users WHERE lower(username) = 'sofia'")).toBe(0);
  });
  it('el orden de validacion de 021 no cambia: sin terminos sigue siendo 422 aunque la casilla de IA este bien', async () => {
    await setup();
    const r = await post(null, '/api/auth/register', { birthDate: '1990-05-20', email: 'u2@ejemplo.test', adultDeclaration: true, username: 'sofia', password, confirmPassword: password, displayName: 'Sofia', aiConsentAccepted: true, aiNoticeVersion: 'ai-1' });
    expect(r.status).toBe(422);
    expect(count("SELECT COUNT(*) AS n FROM users WHERE lower(username) = 'sofia'")).toBe(0);
  });
  it('splitAiConsentFields (compartido con chooseGoogleUsername): separa los campos y valida igual', () => {
    expect(splitAiConsentFields({ username: 'x', aiConsentAccepted: true, aiNoticeVersion: 'ai-1' })).toEqual({ rest: { username: 'x' }, aiConsentAccepted: true, aiFieldsPresent: true });
    expect(splitAiConsentFields({ username: 'x' })).toEqual({ rest: { username: 'x' }, aiConsentAccepted: false, aiFieldsPresent: false });
    expect(() => splitAiConsentFields({ aiConsentAccepted: true, aiNoticeVersion: 'otra' })).toThrow('ERR-SCHEMA-VALIDATION-FAILED');
  });
});

describe('T3439/T3451 retiro: efectos completos [REQ-IAD22-023, INV-022-014, C5.1, C7.1]', () => {
  const group = (id: string, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({ id, status: 'Pending Review', priority: null, category: 'Otro', title: 'TITULO GENERADO', publicTitle: 'Titulo publico curado', mergedInto: null, embedding: [0.1, 0.2], classificationStatus: 'DONE', createdAt: NOW, updatedAt: NOW, ...over });
  it('borra el historial, revoca SceneConsent de 006, anula embedding y titulo generado (conserva texto y public_title) y bloquea las tres funciones; auditoria sin texto', async () => {
    const s = await setup({ scene: true });
    await grant(s.andres);
    await post(s.andres, '/api/scene-consent', { noticeVersion: '1', providerId: 'vertex-gemini-image', scopes: ['HOUSEHOLD_PHOTO', 'PET_PHOTOS'] });
    expect((await ask(s.andres, 'una consulta con TEXTO-DE-PRUEBA')).status).toBe(200);
    await api.deps.uow.runInTransaction(async (r) => {
      await r.suggestionGroups.insert(group('g1'));
      await r.suggestions.insert({ id: 's-andres', userId: ANDRES, groupId: 'g1', body: 'texto de andres', createdAt: NOW });
      await r.suggestions.insert({ id: 's-maria', userId: MARIA, groupId: 'g1', body: 'texto de maria', createdAt: NOW });
    });
    expect(count('SELECT COUNT(*) AS n FROM ai_assistant_turns')).toBe(1);
    const out = await withdraw(s.andres);
    expect([out.status, out.json]).toMatchObject([200, { granted: false, grantedAt: null, effective: { SCENES: false, ASSISTANT: false, SUGGESTIONS: false } }]);
    expect(count('SELECT COUNT(*) AS n FROM ai_assistant_turns')).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM scene_consents WHERE revoked_at IS NULL")).toBe(0);
    expect(count("SELECT COUNT(*) AS n FROM scene_consents")).toBeGreaterThan(0);
    const g = await api.deps.uow.runInTransaction((r) => r.suggestionGroups.findMany(['g1']));
    expect(g[0]).toMatchObject({ embedding: null, title: null, publicTitle: 'Titulo publico curado' });
    expect(count("SELECT COUNT(*) AS n FROM suggestions WHERE id IN ('s-andres', 's-maria')")).toBe(2);
    expect((await ask(s.andres)).status).toBe(403);
    expect((await send(s.andres)).status).toBe(403);
    expect(((await get(s.andres)).json as { effective: object }).effective).toEqual({ SCENES: false, ASSISTANT: false, SUGGESTIONS: false });
    expect(JSON.stringify(api.db.prepare('SELECT * FROM audit_log').all())).not.toContain('TEXTO-DE-PRUEBA');
    expect(count('SELECT COUNT(*) AS n FROM audit_log')).toBeGreaterThan(0);
  });
});

describe('T3448 borrado propio de sugerencias [REQ-SUG22-018, REQ-SUG22-012]', () => {
  const group = (id: string, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({ id, status: 'Pending Review', priority: null, category: 'Otro', title: 'TITULO', publicTitle: 'Publico', mergedInto: null, embedding: [0.3], classificationStatus: 'DONE', createdAt: NOW, updatedAt: NOW, ...over });
  const del = (cookie: string | null, id: string, csrf = true) => api.call('DELETE', `/api/suggestions/mine/${id}`, { cookie, csrf, contract: false });
  async function seed(): Promise<void> {
    await api.deps.uow.runInTransaction(async (r) => {
      await r.suggestionGroups.insert(group('solo'));
      await r.suggestions.insert({ id: 'a1', userId: ANDRES, groupId: 'solo', body: 'unica de andres', createdAt: NOW });
      await r.suggestionGroups.insert(group('compartido'));
      await r.suggestions.insert({ id: 'a2', userId: ANDRES, groupId: 'compartido', body: 'de andres', createdAt: NOW });
      await r.suggestions.insert({ id: 'm1', userId: MARIA, groupId: 'compartido', body: 'de maria', createdAt: NOW });
    });
  }
  it('204; el grupo sin autores se borra completo; con otros autores se anulan embedding y titulo y se conserva el texto ajeno y public_title', async () => {
    const s = await setup();
    await seed();
    expect((await del(s.andres, 'a1')).status).toBe(204);
    expect(count("SELECT COUNT(*) AS n FROM suggestion_groups WHERE id = 'solo'")).toBe(0);
    expect((await del(s.andres, 'a2')).status).toBe(204);
    const g = await api.deps.uow.runInTransaction((r) => r.suggestionGroups.findMany(['compartido']));
    expect(g[0]).toMatchObject({ embedding: null, title: null, publicTitle: 'Publico' });
    expect(count("SELECT COUNT(*) AS n FROM suggestions WHERE id = 'm1'")).toBe(1);
  });
  it('404 uniforme si no existe o no es propia (misma respuesta); sin sesion 401; sin CSRF 403; responde 204 sin consentimiento de IA y con la funcion apagada', async () => {
    const s = await setup();
    await seed();
    const foreign = await del(s.andres, 'm1');
    const missing = await del(s.andres, 'no-existe');
    expect([foreign.status, foreign.text, missing.status, missing.text]).toEqual([404, 'Not Found', 404, 'Not Found']);
    expect(count("SELECT COUNT(*) AS n FROM suggestions WHERE id = 'm1'")).toBe(1);
    expect((await del(null, 'a1')).status).toBe(401);
    expect((await del(s.andres, 'a1', false)).status).toBe(403);
    await s.setParam('suggestions.enabled', 'false');
    expect(USERS.length).toBeGreaterThan(0);
    expect((await get(s.andres)).json).toMatchObject({ granted: false }); // sin consentimiento de IA
    expect((await del(s.andres, 'a1')).status).toBe(204);
  });
  it('auditoria: solo evento y HMAC, nunca el texto', async () => {
    const s = await setup();
    await seed();
    await del(s.andres, 'a1');
    expect(JSON.stringify(api.db.prepare('SELECT * FROM audit_log').all())).not.toContain('unica de andres');
  });
});
