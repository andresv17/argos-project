import { afterEach, describe, expect, it } from 'vitest';
import { revokeCareLinksOfDeceasedPet, revokeCareLinksOfNonOwners } from '../../../src/application/use-cases/care-link-support.ts';
import { hashCareLinkToken } from '../../../src/application/use-cases/care-link-support.ts';
import { ARGOS, MARIA } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2056 (Feature 015, Bloque E, GH #90; `/keymaker`): flujo HTTP del enlace temporal de cuidador sobre la API real y SQLite (SQLite en memoria, reloj fijo): crear/listar/revocar del titular, abrir/marcar/deshacer
 * públicos, autoría genérica, opt-in de medicación, límite por token, topes y los dos ganchos de revocación automática (salida del creador y fallecimiento). Complementa la seguridad HTTP de T2053.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-007, REQ-ENL15-008, INV-ENL15-003, INV-ENL15-007, INV-ENL15-009, MAG-E-01, MAG-E-03, EDGE-015-019, EDGE-015-045, EDGE-015-049
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // jueves 10:00 de Bogotá
const PET = ARGOS.id;
const MEAL = { kind: 'MEAL', title: 'Desayuno', instructions: 'Una taza', doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: null, ongoing: true };
const MED = { kind: 'MEDICATION', title: 'Vitamina', instructions: 'Con comida', doseAmount: 1, doseUnit: 'TABLET', timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: null, ongoing: true };

async function setup(): Promise<string> {
  api = await createApi();
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return api.login('andres');
}
const post = (url: string, body: unknown, ip?: string): Promise<ApiResponse> => api.call('POST', url, { body, ...(ip === undefined ? {} : { ip }), ...NC });
const open = (token: string): Promise<ApiResponse> => post('/api/care-links/open', { token });
const log = (token: string, routineId: string, time = '10:00'): Promise<ApiResponse> => post('/api/care-links/log', { token, routineId, date: '2026-11-26', time });
const revert = (token: string, entryId: string, extra: Record<string, unknown> = {}): Promise<ApiResponse> => post('/api/care-links/log/revert', { token, entryId, ...extra });
async function routine(cookie: string, body: unknown): Promise<string> {
  const r = await api.call('POST', `/api/pets/${PET}/care/routines`, { cookie, body, ...NC });
  expect(r.status).toBe(201);
  return (r.json as { id: string }).id;
}
async function link(cookie: string, label: string): Promise<{ token: string; id: string }> {
  const r = await api.call('POST', `/api/pets/${PET}/care-links`, { cookie, body: { label, ttlHours: 72 }, ...NC });
  expect(r.status).toBe(201);
  const body = r.json as { token: string; link: { id: string } };
  return { token: body.token, id: body.link.id };
}

describe('flujo del titular y del cuidador anónimo (REQ-ENL15-001..005, EDGE-015-045, EDGE-015-049)', () => {
  it('[REQ-ENL15-003] [REQ-ENL15-002] [REQ-ENL15-001] [EDGE-015-045] [EDGE-015-017] abre, marca (201 y 200 idempotente), 409 genérico a otro enlace, deshace solo lo propio, revoca y deja traza sin etiqueta', async () => {
    const owner = await setup();
    const routineId = await routine(owner, MEAL);
    const one = await link(owner, 'María — fin de semana');
    const two = await link(owner, 'Pedro');

    const view = await open(one.token);
    expect(view.status).toBe(200);
    expect(view.json).toMatchObject({ petName: 'Argos', label: 'María — fin de semana', routines: [{ routineId, title: 'Desayuno', kind: 'MEAL' }], today: [{ routineId, time: '10:00', status: 'PENDING', loggedBy: null, entryId: null, canRevert: false }] });
    expect(view.text).not.toMatch(/microchip|species|breed/i);

    const first = await log(one.token, routineId);
    expect([first.status, first.json]).toMatchObject([201, { loggedBy: 'María — fin de semana' }]);
    const entryId = (first.json as { entryId: string }).entryId;
    const again = await log(one.token, routineId);
    expect([again.status, (again.json as { entryId: string }).entryId]).toEqual([200, entryId]);

    const conflict = await log(two.token, routineId);
    expect([conflict.status, problemOf(conflict).code]).toEqual([409, 'ERR-CAR12-ALREADY-LOGGED']);
    expect(conflict.json).toMatchObject({ existing: { performedByDisplayName: 'Otra persona del hogar', status: 'DONE' } });
    expect(conflict.text).not.toContain('María');
    const seenByTwo = await open(two.token);
    expect(seenByTwo.json).toMatchObject({ today: [{ loggedBy: 'Otra persona del hogar', entryId: null, canRevert: false }] });
    expect((await open(one.token)).json).toMatchObject({ today: [{ loggedBy: 'María — fin de semana', entryId, canRevert: true }] });

    const foreign = await revert(two.token, entryId);
    expect([foreign.status, problemOf(foreign).code]).toEqual([404, 'ERR-ENL15-LINK-NOT-FOUND']);
    expect((await revert(one.token, entryId)).status).toBe(204);
    expect((await revert(one.token, entryId)).status).toBe(204);
    expect((await open(one.token)).json).toMatchObject({ today: [{ status: 'PENDING', loggedBy: null }] });

    const listed = await api.call('GET', `/api/pets/${PET}/care-links`, { cookie: owner, ...NC });
    expect((listed.json as Array<{ state: string }>).map((l) => l.state)).toEqual(['ACTIVE', 'ACTIVE']);
    expect((await api.call('DELETE', `/api/pets/${PET}/care-links/${one.id}`, { cookie: owner, ...NC })).status).toBe(204);
    expect((await api.call('DELETE', `/api/pets/${PET}/care-links/${one.id}`, { cookie: owner, ...NC })).status).toBe(204);
    expect(problemOf(await open(one.token)).code).toBe('ERR-ENL15-LINK-NOT-FOUND');
    expect((await open(two.token)).status).toBe(200);
    const audit = api.db.prepare('SELECT event, link_id AS linkId FROM care_link_audit ORDER BY event, link_id').all() as Array<{ event: string; linkId: string }>;
    expect(audit.map((a) => a.event)).toEqual(['CREATED', 'CREATED', 'REVOKED']);
    expect(JSON.stringify(audit)).not.toContain('María');
    const stored = JSON.stringify(api.db.prepare('SELECT * FROM care_links').all());
    expect(stored).not.toContain(one.token);
    expect(stored).toContain(hashCareLinkToken(one.token));
  });

  it('tope de 3 enlaces activos (409), vigencia fuera de lista y campos extra (422), sin sesión 401 y sin acceso a la mascota 404', async () => {
    const owner = await setup();
    for (let i = 0; i < 3; i += 1) await link(owner, `Cuidador ${i}`);
    const full = await api.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Otro', ttlHours: 24 }, ...NC });
    expect([full.status, problemOf(full).code]).toEqual([409, 'ERR-ENL15-LINK-LIMIT']);
    for (const body of [{ label: 'x', ttlHours: 5 }, { label: 'x', ttlHours: 24, extra: 1 }, { label: '', ttlHours: 24 }, null]) {
      expect(problemOf(await api.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body, ...NC })).code, JSON.stringify(body)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    }
    expect((await api.call('GET', `/api/pets/${PET}/care-links`, { cookie: null, ...NC })).status).toBe(401);
    const stranger = await api.login('lucia.r');
    const denied = await api.call('GET', `/api/pets/${PET}/care-links`, { cookie: stranger, ...NC });
    expect([denied.status, problemOf(denied).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
  });
});

describe('límite por token (REQ-ENL15-007)', () => {
  it('[REQ-ENL15-007] 429 con Retry-After solo en escrituras con token válido: la solicitud 61 por hora, aunque cambie la IP', async () => {
    const owner = await setup();
    const { token } = await link(owner, 'Prueba');
    const statuses: number[] = [];
    let last: ApiResponse | null = null;
    for (let i = 0; i < 61; i += 1) {
      last = await post('/api/care-links/log', { token, routineId: '99999999-9999-4999-8999-999999999999', date: '2026-11-26', time: '10:00' }, `10.0.${Math.floor(i / 200)}.${i % 200}`);
      statuses.push(last.status);
    }
    expect(statuses.slice(0, 60).every((s) => s === 422)).toBe(true);
    expect(statuses[60]).toBe(429);
    expect(problemOf(last!).code).toBe('ERR-RATE-LIMITED');
    expect(Number(last!.headers['retry-after'])).toBeGreaterThan(0);
    expect(last!.headers['cache-control']).toBe('no-store');
    // Un token inexistente no consume cupo de nadie: siempre el 404 uniforme.
    expect((await post('/api/care-links/log', { token: 'x'.repeat(43), routineId: 'a', date: 'b', time: 'c' }, '10.9.9.9')).status).toBe(404);
  });
});

describe('medicación por enlace (MAG-E-01, MAG-E-03)', () => {
  it('sin opt-in no se ofrece; con opt-in se puede marcar; deshacer pide confirmación; deshabilitar da 409 ROUTINE-STALE', async () => {
    const owner = await setup();
    const medId = await routine(owner, MED);
    const { token } = await link(owner, 'Prueba');
    expect((await open(token)).json).toMatchObject({ routines: [], today: [] });
    const blocked = await log(token, medId);
    expect([blocked.status, problemOf(blocked).code]).toEqual([409, 'ERR-CAR12-ROUTINE-STALE']);

    const optins = await api.call('GET', `/api/pets/${PET}/care-links/routine-optins`, { cookie: owner, ...NC });
    expect(optins.json).toEqual([{ routineId: medId, enabled: false, enabledAt: null, eligible: false, ineligibleReason: 'NOT_OPTED_IN' }]);
    const set = await api.call('PUT', `/api/pets/${PET}/care-links/routine-optins/${medId}`, { cookie: owner, body: { enabled: true }, ...NC });
    expect([set.status, set.json]).toEqual([200, { routineId: medId, enabled: true, enabledAt: NOW, eligible: true, ineligibleReason: null }]);
    expect(Object.keys(set.json as object).sort()).toEqual(['eligible', 'enabled', 'enabledAt', 'ineligibleReason', 'routineId']);
    expect((await api.call('GET', `/api/pets/${PET}/care-links/routine-optins`, { cookie: owner, ...NC })).json).toEqual([{ routineId: medId, enabled: true, enabledAt: NOW, eligible: true, ineligibleReason: null }]);
    expect((await open(token)).json).toMatchObject({ routines: [{ routineId: medId }], today: [{ routineId: medId }] });

    const done = await log(token, medId);
    expect(done.status).toBe(201);
    const entryId = (done.json as { entryId: string }).entryId;
    const unconfirmed = await revert(token, entryId);
    expect([unconfirmed.status, problemOf(unconfirmed).code]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    expect((await revert(token, entryId, { confirmNotGiven: true })).status).toBe(204);

    expect((await api.call('PUT', `/api/pets/${PET}/care-links/routine-optins/${medId}`, { cookie: owner, body: { enabled: false }, ...NC })).json).toEqual({ routineId: medId, enabled: false, enabledAt: null, eligible: false, ineligibleReason: 'NOT_OPTED_IN' });
    expect(problemOf(await log(token, medId)).code).toBe('ERR-CAR12-ROUTINE-STALE');
    const mealId = await routine(owner, MEAL);
    expect(problemOf(await api.call('PUT', `/api/pets/${PET}/care-links/routine-optins/${mealId}`, { cookie: owner, body: { enabled: true }, ...NC })).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect((await api.call('PUT', `/api/pets/${PET}/care-links/routine-optins/${'8'.repeat(8)}-8888-4888-8888-888888888888`, { cookie: owner, body: { enabled: true }, ...NC })).status).toBe(404);
  });
});

describe('elegibilidad real del opt-in (D3 = A)', () => {
  it('una rutina que empieza más adelante muestra FUTURE_EFFECTIVE (no NOT_OPTED_IN) y no se puede activar (422)', async () => {
    const owner = await setup();
    const futureId = await routine(owner, { ...MED, title: 'Futura', startDate: '2026-12-05' });
    const optins = await api.call('GET', `/api/pets/${PET}/care-links/routine-optins`, { cookie: owner, ...NC });
    expect(optins.json).toEqual([{ routineId: futureId, enabled: false, enabledAt: null, eligible: false, ineligibleReason: 'FUTURE_EFFECTIVE' }]);
    const put = await api.call('PUT', `/api/pets/${PET}/care-links/routine-optins/${futureId}`, { cookie: owner, body: { enabled: true }, ...NC });
    expect([put.status, problemOf(put).code]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    expect(((await api.call('GET', `/api/pets/${PET}/care-links/routine-optins`, { cookie: owner, ...NC })).json as Array<{ enabled: boolean }>)[0]!.enabled).toBe(false);
  });
});

describe('revocación automática (INV-ENL15-007, EDGE-015-019)', () => {
  it('[INV-ENL15-007] la salida del creador revoca solo los suyos y el fallecimiento (PATCH) revoca todos, con traza REVOKED sin autor', async () => {
    const owner = await setup();
    const mine = await link(owner, 'Del titular');
    const now = NOW;
    // Un enlace de quien ya no es titular (creado por María, que no es propietaria de Argos).
    await api.deps.uow.runInTransaction(async (r) => {
      await r.careLinks.insert({ id: '77777777-7777-4777-8777-777777777777', petId: PET, tokenHash: hashCareLinkToken('maria-token'), label: 'De María', createdByUserId: MARIA, createdAt: now, expiresAt: '2026-11-29T15:00:00.000Z', revokedAt: null, revokedByUserId: null, revokeReason: null, version: 1 });
      await revokeCareLinksOfNonOwners(r, PET, now);
    });
    const rows = (await api.deps.uow.runInTransaction((r) => r.careLinks.listByPet(PET))).map((l) => [l.label, l.revokeReason, l.revokedByUserId]);
    expect(rows).toEqual([['Del titular', null, null], ['De María', 'CREATOR_LEFT', null]]);
    expect((await open(mine.token)).status).toBe(200);

    const patch = await api.call('PATCH', `/api/pets/${PET}`, { cookie: owner, body: { lifeStatus: 'DECEASED', deceasedAt: '2026-11-25' }, ...NC });
    expect(patch.status, patch.text).toBe(200);
    expect(problemOf(await open(mine.token)).code).toBe('ERR-ENL15-LINK-NOT-FOUND');
    const reasons = api.db.prepare("SELECT revoke_reason AS reason, actor_user_id AS actor FROM care_link_audit WHERE event = 'REVOKED' ORDER BY revoke_reason").all();
    expect(reasons).toEqual([{ reason: 'CREATOR_LEFT', actor: null }, { reason: 'PET_DECEASED', actor: null }]);
    // Idempotente: repetir el hook no cambia nada.
    await api.deps.uow.runInTransaction((r) => revokeCareLinksOfDeceasedPet(r, PET, now));
  });
});

describe('S-1 de T2059: el 404 de token y /open no toman el candado global', () => {
  it('open y los 404 de token no entran a runInTransaction; un token valido en log y revert si', async () => {
    const entered: string[] = [];
    api = await createApi(undefined, {
      wrapUow: (uow) => ({
        runInTransaction: (work, options) => {
          entered.push('tx');
          return uow.runInTransaction(work, options);
        },
        runReadOnly: (work) => uow.runReadOnly!(work),
      }),
    });
    api.clock.setClock(NOW.slice(0, 10), NOW);
    const cookie = await api.login('andres');
    const id = await routine(cookie, MEAL);
    const { token } = await link(cookie, 'Ana');
    const bogus = 'x'.repeat(43);
    entered.length = 0;
    expect((await open(token)).status).toBe(200);
    expect(entered).toEqual([]);
    const notFound = await open(bogus);
    const l404 = await log(bogus, id);
    const r404 = await revert(bogus, '00000000-0000-4000-8000-000000000001');
    expect([notFound.status, l404.status, r404.status]).toEqual([404, 404, 404]);
    expect(l404.text).toBe(notFound.text);
    expect(r404.text).toBe(notFound.text);
    expect(entered).toEqual([]);
    const ok = await log(token, id);
    expect(ok.status).toBe(201);
    expect(entered).toEqual(['tx']);
    const entryId = (ok.json as { entryId: string }).entryId;
    expect((await revert(token, entryId)).status).toBe(204);
    expect(entered).toEqual(['tx', 'tx']);
  });
});
