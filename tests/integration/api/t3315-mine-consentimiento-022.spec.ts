/**
 * T3315 (022, Bloque F, #34), superficie de servidor que consume la UI del portal: `GET /api/suggestions/mine`, `GET`/`POST /api/suggestions/consent` y `POST /api/suggestions/consent/withdraw`
 * del contrato `suggestions` 0.1.0/0.2.0 (derivadas (b), (c), (g)). Orden: 401 sesion -> 403 CSRF (mutantes) -> 404 uniforme con la funcion apagada (el retiro NUNCA) -> 422 forma -> 400 version.
 * Lo propio del usuario: texto, fecha y estado del grupo EFECTIVO; nunca titulo, categoria, prioridad, grupo ni datos de otros.
 *
 * @implements REQ-SUG22-001, REQ-SUG22-005, REQ-SUG22-009, REQ-SUG22-010, INV-022-003, INV-022-005, INV-022-009
 */
import { afterEach, describe, expect, it } from 'vitest';
import { canonicalState, USERS } from '../../fixtures/application-harness.ts';
import { createApi, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const NOW = '2026-11-05T12:00:00.000Z';
const OP = '11111111-1111-4111-8111-111111111111';
const setParam = async (key: string, value: string): Promise<void> => {
  await api.deps.uow.runInTransaction(async (r) => {
    const current = await r.adminParameters.find(key);
    await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
  });
};
async function setup(enabled = true, consent = true): Promise<{ andres: string; maria: string }> {
  api = await createApi(canonicalState());
  if (enabled) await setParam('suggestions.enabled', 'true');
  await api.deps.uow.runInTransaction((r) => r.suggestionOperators.insert({ id: OP, name: 'Equipo', message: 'Gracias.', photoObjectId: null, position: 1, active: true, createdAt: NOW }));
  // E1 (D22-18): enviar exige el consentimiento unico de IA; salvo las pruebas del propio consentimiento, el estado de partida es concedido.
  if (consent) {
    await api.deps.uow.runInTransaction(async (r) => {
      for (const u of USERS) await r.aiConsents.grant(u.id, 'AI', 'ai-1', NOW);
    });
  }
  return { andres: await api.login('andres'), maria: await api.login('maria.v') };
}
const tick = (ms: number): void => api.clock.setClock(api.clock.todayIsoDate(), new Date(Date.parse(api.clock.nowIsoTimestamp()) + ms).toISOString());
const get = (path: string, cookie: string | null) => api.call('GET', path, { cookie, contract: false });
const post = (path: string, cookie: string | null, body: unknown, csrf = true) => api.call('POST', path, { cookie, body, csrf, contract: false });
const code = (r: { json: unknown }): string | undefined => (r.json as { code?: string } | undefined)?.code;

describe('GET /api/suggestions/mine [REQ-SUG22-001, REQ-SUG22-009]', () => {
  it('lista SOLO las propias, mas recientes primero, con el estado del grupo efectivo; sin titulo, categoria, prioridad, grupo ni autor', async () => {
    const s = await setup();
    expect((await post('/api/suggestions', s.andres, { text: 'primera' })).status).toBe(201);
    tick(60_000);
    expect((await post('/api/suggestions', s.maria, { text: 'de maria' })).status).toBe(201);
    const r = await get('/api/suggestions/mine', s.andres);
    expect(r.status).toBe(200);
    const page = r.json as { items: Record<string, unknown>[]; nextCursor: string | null };
    expect(page.items).toHaveLength(1);
    expect(Object.keys(page.items[0]!).sort()).toEqual(['createdAt', 'id', 'status', 'text']);
    expect(page.items[0]).toMatchObject({ text: 'primera', status: 'Pending Review' });
    expect(page.nextCursor).toBeNull();
    expect(r.text).not.toMatch(/maria|groupId|category|priority|title|userId/i);
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('el estado sigue al grupo EFECTIVO (fusion): si el grupo se fusiona en otro, se ve el estado del destino', async () => {
    const s = await setup();
    await post('/api/suggestions', s.andres, { text: 'una' });
    await post('/api/suggestions', s.maria, { text: 'otra' });
    await api.deps.uow.runInTransaction(async (r) => {
      const groups = await r.suggestionGroups.listByStatuses(['Pending Review']);
      expect(groups).toHaveLength(2);
      const [a, b] = groups as [typeof groups[number], typeof groups[number]];
      await r.suggestionGroups.update({ ...b, status: 'Planned', updatedAt: NOW });
      await r.suggestionGroups.update({ ...a, status: 'Duplicate / Grouped', mergedInto: b.id, updatedAt: NOW });
    });
    const [mine, theirs] = [await get('/api/suggestions/mine', s.andres), await get('/api/suggestions/mine', s.maria)];
    const statuses = [...(mine.json as { items: { status: string }[] }).items, ...(theirs.json as { items: { status: string }[] }).items].map((i) => i.status);
    expect(statuses).toEqual(['Planned', 'Planned']);
  });
  it('pagina por cursor con limit (1..100); fuera de rango o cursor invalido = 422', async () => {
    const s = await setup();
    await setParam('suggestions.daily_limit', '20');
    await setParam('suggestions.pending_cap', '50');
    for (const n of [1, 2, 3]) {
      await post('/api/suggestions', s.andres, { text: `texto ${n}` });
      tick(1_000);
    }
    const p1 = (await get('/api/suggestions/mine?limit=2', s.andres)).json as { items: { text: string }[]; nextCursor: string | null };
    expect(p1.items.map((i) => i.text)).toEqual(['texto 3', 'texto 2']);
    expect(typeof p1.nextCursor).toBe('string');
    const p2 = (await get(`/api/suggestions/mine?limit=2&cursor=${p1.nextCursor}`, s.andres)).json as { items: { text: string }[]; nextCursor: string | null };
    expect(p2.items.map((i) => i.text)).toEqual(['texto 1']);
    expect(p2.nextCursor).toBeNull();
    for (const q of ['?limit=0', '?limit=101', '?limit=x', '?cursor=%25%25']) expect((await get(`/api/suggestions/mine${q}`, s.andres)).status, q).toBe(422);
  });
  it('sin sesion 401 (antes del apagado); apagado 404 uniforme', async () => {
    const s = await setup(false);
    expect((await get('/api/suggestions/mine', null)).status).toBe(401);
    const off = await get('/api/suggestions/mine', s.andres);
    expect([off.status, off.text]).toEqual([404, 'Not Found']);
  });
});

describe('consentimiento SUGGESTIONS [REQ-SUG22-005, INV-022-005, INV-022-009]', () => {
  it('GET: sin consentimiento granted=false/grantedAt=null con la version vigente; POST concede (idempotente, conserva el primer instante); no mezcla con ASSISTANT', async () => {
    const s = await setup(true, false);
    const first = await get('/api/suggestions/consent', s.andres);
    expect([first.status, first.json]).toEqual([200, { purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: false, grantedAt: null }]);
    const granted = await post('/api/suggestions/consent', s.andres, { noticeVersion: 'ai-1' });
    expect(granted.status).toBe(200);
    expect(granted.json).toMatchObject({ purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: true });
    const at = (granted.json as { grantedAt: string }).grantedAt;
    tick(60_000);
    expect(((await post('/api/suggestions/consent', s.andres, { noticeVersion: 'ai-1' })).json as { grantedAt: string }).grantedAt).toBe(at);
    expect(((await get('/api/suggestions/consent', s.andres)).json as { granted: boolean }).granted).toBe(true);
    expect(((await get('/api/suggestions/consent', s.maria)).json as { granted: boolean }).granted).toBe(false);
    expect(await api.deps.uow.runInTransaction((r) => r.aiConsents.find((api.db.prepare("SELECT id FROM users WHERE username = 'andres'").get() as { id: string }).id, 'ASSISTANT', 'assistant-1'))).toBeNull();
  });
  it('POST con otra version = 400 ERR-SUG-NOTICE-OUTDATED (no concede); forma invalida = 422; sin CSRF = 403 antes del 404 de apagado; sin sesion 401', async () => {
    const s = await setup(true, false);
    const old = await post('/api/suggestions/consent', s.andres, { noticeVersion: 'suggestions-0' });
    expect([old.status, code(old)]).toEqual([400, 'ERR-SUG-NOTICE-OUTDATED']);
    expect(((await get('/api/suggestions/consent', s.andres)).json as { granted: boolean }).granted).toBe(false);
    for (const body of [{}, { noticeVersion: 5 }, { noticeVersion: '' }, { noticeVersion: 'ai-1', x: 1 }, []]) expect((await post('/api/suggestions/consent', s.andres, body)).status, JSON.stringify(body)).toBe(422);
    expect((await post('/api/suggestions/consent', s.andres, { noticeVersion: 'ai-1' }, false)).status).toBe(403);
    expect((await post('/api/suggestions/consent', null, { noticeVersion: 'ai-1' })).status).toBe(401);
  });
  it('apagado: GET y POST consent = 404 uniforme (text/plain Not Found)', async () => {
    const s = await setup(false);
    for (const r of [await get('/api/suggestions/consent', s.andres), await post('/api/suggestions/consent', s.andres, { noticeVersion: 'ai-1' })]) expect([r.status, r.text]).toEqual([404, 'Not Found']);
  });
  it('retiro: 200 idempotente con la forma de siempre, aunque no hubiera consentimiento y TAMBIEN con la funcion apagada; nunca 400 por version; solo borra SUGGESTIONS', async () => {
    const s = await setup(true, false);
    await post('/api/suggestions/consent', s.andres, { noticeVersion: 'ai-1' });
    const out = await post('/api/suggestions/consent/withdraw', s.andres, { noticeVersion: 'otra-version' });
    expect([out.status, out.json]).toEqual([200, { purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: false, grantedAt: null }]);
    expect(((await get('/api/suggestions/consent', s.andres)).json as { granted: boolean }).granted).toBe(false);
    expect((await post('/api/suggestions/consent/withdraw', s.andres, { noticeVersion: 'ai-1' })).status).toBe(200);
    await setParam('suggestions.enabled', 'false');
    const off = await post('/api/suggestions/consent/withdraw', s.maria, { noticeVersion: 'ai-1' });
    expect([off.status, (off.json as { granted: boolean }).granted]).toEqual([200, false]);
    expect((await post('/api/suggestions/consent/withdraw', s.maria, {})).status).toBe(422);
    expect((await post('/api/suggestions/consent/withdraw', s.maria, { noticeVersion: 'x' }, false)).status).toBe(403);
    expect((await post('/api/suggestions/consent/withdraw', null, { noticeVersion: 'x' })).status).toBe(401);
  });
});
