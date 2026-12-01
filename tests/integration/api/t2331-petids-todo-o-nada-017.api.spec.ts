import { afterEach, describe, expect, it } from 'vitest';
import { ANDRES, LUCIA } from '../../fixtures/application-harness.ts';
import { makeCoOwners } from '../../fixtures/co-ownership-012.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';
import { ARGOS_ID, KIRA_ID, LUNA_ID, NEW_PET } from './api-fixtures.ts';

/**
 * T2331 (Feature 017, Bloque C, GH #120; PRUEBAS ROJAS hasta T2333; `/keymaker`): `petIds` al crear (`POST /households`) y al editar (`PUT /households/{id}/pet-assignments`) un Tipi,
 * TODO O NADA (`INV-MPT17-001`, `AD-17-04`, `REQ-MPT17-003`). Contrato: `specs/017-pulido-post-pruebas-reales/contracts/openapi/households-pets.openapi.yaml` 0.1.0 DRAFT.
 * API real (Fastify `inject`) sobre SQLite en memoria con las cuentas canonicas. Las llamadas llevan `contract: false`: el arnes de conformidad solo conoce el OpenAPI de 001..004
 * y no el delta 017 (mismo criterio que t2312/co-ownership).
 *
 * Cuentas: andres es titular de Argos/Kira (y de otras); maria.v es miembro ACTIVE de Casa Vallejo y titular de Luna (Andres ve Luna: 403, no 404);
 * lucia.r no tiene Tipi ni mascotas ajenas visibles (Andres NO ve su mascota: 404); carlos_88 esta INVITED.
 * Fallo inyectado a mitad: disparadores SQLite (`RAISE(ABORT)`) sobre la SEGUNDA fila escrita de `pet_assignments` o de auditoria ASSIGN, validos aunque la implementacion escriba por lote o una a una.
 * Los casos 422 (duplicado, no UUID, > 20, tipo invalido) entran en verde HOY por la clave desconocida `petIds` (esquema `additionalProperties: false`): son guardas de regresion que deben
 * seguir en verde tras T2333, donde el 422 pasa a ser por validacion propia y debe llegar ANTES de leer repositorios (los 21 ids inexistentes dan 422 y no 404).
 *
 * @implements REQ-MPT17-003, INV-MPT17-001, AD-17-04, INV-BUG17-002, SC-017-005
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const SCHEMA = { status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' };
const NOT_FOUND = { status: 404, code: 'ERR-PET-NOT-FOUND' };
const FORBIDDEN = { status: 403, code: 'ERR-ACC-FORBIDDEN' };
const GHOST = '99999999-9999-4999-8999-999999999999';

const andresId = ANDRES;
const create = (cookie: string, body: unknown): Promise<ApiResponse> => api.call('POST', '/api/households', { cookie, body, ...NC });
const put = (cookie: string, householdId: string, body: unknown): Promise<ApiResponse> => api.call('PUT', `/api/households/${householdId}/pet-assignments`, { cookie, body, ...NC });
const hid = (r: ApiResponse): string => (r.json as { household: { id: string } }).household.id;
const count = (table: string): number => (api.db.prepare(`SELECT count(*) AS n FROM ${table}`).get() as { n: number }).n;
/** Conteos de TODO lo que una creacion/asignacion puede escribir (INV-MPT17-001: hogar, membresia, asignacion, auditoria, notificacion, invitacion). */
const snapshot = (): Record<string, number> => ({
  households: count('households'),
  members: count('household_members'),
  assignments: count('pet_assignments'),
  audit: count('audit_log'),
  notifications: count('notifications'),
  invitations: count('household_invitations'),
});
const assignmentsOf = (householdId: string): Array<{ pet_id: string; assigned_by_user_id: string | null }> =>
  api.db.prepare('SELECT pet_id, assigned_by_user_id FROM pet_assignments WHERE household_id = ? ORDER BY pet_id').all(householdId) as never;
const assignAuditRows = (): number => (api.db.prepare("SELECT count(*) AS n FROM audit_log WHERE mutation_type = 'ASSIGN'").get() as { n: number }).n;
const uuid = (i: number): string => `aaaaaaaa-0000-4000-8000-${String(i).padStart(12, '0')}`;

/** Mundo base: andres titular de Argos/Kira, maria.v titular de Luna (visible para andres), lucia.r titular de una mascota que andres NO ve. */
async function world() {
  api = await createApi();
  const andres = await api.login('andres');
  const maria = await api.login('maria.v');
  const lucia = await api.login('lucia.r');
  const carlos = await api.login('carlos_88');
  const foreign = (await api.call('POST', '/api/pets', { cookie: lucia, body: { ...NEW_PET, name: 'Fantasma' }, ...NC })).json as { id: string };
  return { andres, maria, lucia, carlos, hidden: foreign.id };
}

describe('T2331 (3a) crear Tipi con petIds: titular y co-propietaria ACTIVE (REQ-MPT17-003)', () => {
  it('[REQ-MPT17-003] el titular crea el Tipi con 2 mascotas propias: 201, las dos asignadas, el creador ACTIVE y assignedByUserId, una fila ASSIGN por mascota', async () => {
    const w = await world();
    const auditBefore = assignAuditRows();
    const created = await create(w.andres, { name: 'Casa nueva', petIds: [ARGOS_ID, KIRA_ID] });
    expect(created.status).toBe(201);
    const id = hid(created);
    const members = api.db.prepare('SELECT user_id, status, role, is_household_owner FROM household_members WHERE household_id = ?').all(id);
    expect(members).toEqual([{ user_id: andresId, status: 'ACTIVE', role: 'ADMIN', is_household_owner: 1 }]);
    expect(assignmentsOf(id)).toEqual([
      { pet_id: ARGOS_ID, assigned_by_user_id: andresId },
      { pet_id: KIRA_ID, assigned_by_user_id: andresId },
    ]);
    expect(assignAuditRows() - auditBefore).toBe(2);
    const listed = ((await api.call('GET', `/api/households/${id}/pets`, { cookie: w.andres, ...NC })).json as { pets: Array<{ profile: { id: string } }> }).pets.map((p) => p.profile.id).sort();
    expect(listed).toEqual([ARGOS_ID, KIRA_ID]);
  });

  it('[REQ-MPT17-003][AD-17-04] la co-propietaria ACTIVE (lucia.r en Argos) tambien puede asignar esa mascota al crear su Tipi; queda como assignedByUserId', async () => {
    await world();
    await makeCoOwners({ deps: api.deps, run: (work) => api.deps.uow.runInTransaction(work), setNow: (iso) => api.clock.setClock(iso.slice(0, 10), iso) }, [LUCIA], ARGOS_ID, ANDRES);
    const lucia = await api.login('lucia.r');
    const created = await create(lucia, { name: 'Tipi de Lucia', petIds: [ARGOS_ID] });
    expect(created.status).toBe(201);
    expect(assignmentsOf(hid(created))).toEqual([{ pet_id: ARGOS_ID, assigned_by_user_id: LUCIA }]);
  });

  it('[REQ-MPT17-003] sin petIds el comportamiento es el de 004: 201 sin asignaciones ni filas ASSIGN (control)', async () => {
    const w = await world();
    const before = snapshot();
    const created = await create(w.andres, { name: 'Casa vacia' });
    expect(created.status).toBe(201);
    expect(assignmentsOf(hid(created))).toEqual([]);
    expect(snapshot()['assignments']).toBe(before['assignments']);
    expect(snapshot().households).toBe((before['households'] ?? -1) + 1);
  });
});

describe('T2331 (3b) todo o nada: petId ajeno, no visible, duplicado, mal formado o fuera de tope = cero escrituras (INV-MPT17-001)', () => {
  it('[INV-MPT17-001][ERR-ACC-FORBIDDEN] una mascota que el solicitante VE sin ser titular (Luna, de maria.v) da 403 y NO se escribe nada, aunque Argos fuera valida', async () => {
    const w = await world();
    const before = snapshot();
    const response = await create(w.andres, { name: 'Casa fallida', petIds: [ARGOS_ID, LUNA_ID] });
    expect(problemOf(response)).toEqual(FORBIDDEN);
    expect(snapshot()).toEqual(before);
    expect(assignmentsOf(ARGOS_ID)).toEqual([]);
  });

  it('[INV-MPT17-001][ERR-PET-NOT-FOUND] una mascota que el solicitante NO ve (de lucia.r) da 404 y NO se escribe nada', async () => {
    const w = await world();
    const before = snapshot();
    const response = await create(w.andres, { name: 'Casa fallida', petIds: [KIRA_ID, w.hidden] });
    expect(problemOf(response)).toEqual(NOT_FOUND);
    expect(snapshot()).toEqual(before);
  });

  it('[INV-MPT17-001] 404 uniforme: una mascota ajena no visible y un UUID inexistente son indistinguibles (mismo status, code, title y detail; sin nombre ni id en el cuerpo)', async () => {
    const w = await world();
    const hiddenResp = await create(w.andres, { name: 'Casa fallida', petIds: [w.hidden] });
    const ghostResp = await create(w.andres, { name: 'Casa fallida', petIds: [GHOST] });
    const shape = (r: ApiResponse) => {
      const p = r.json as { status?: number; code?: string; title?: string; detail?: string };
      return [r.status, p.code, p.title, p.detail];
    };
    expect(shape(hiddenResp)).toEqual(shape(ghostResp));
    expect(problemOf(hiddenResp)).toEqual(NOT_FOUND);
    expect(hiddenResp.text).not.toContain(w.hidden);
    expect(hiddenResp.text).not.toContain('Fantasma');
  });

  it('[INV-MPT17-001][ERR-SCHEMA-VALIDATION-FAILED] duplicado, no UUID, tipo invalido y mas de 20 ids: 422 y cero escrituras (los 21 ids inexistentes dan 422, no 404: se valida antes de leer repositorios)', async () => {
    const w = await world();
    const before = snapshot();
    const bodies: unknown[] = [
      { name: 'Casa fallida', petIds: [ARGOS_ID, ARGOS_ID] },
      { name: 'Casa fallida', petIds: [ARGOS_ID, 'no-es-uuid'] },
      { name: 'Casa fallida', petIds: 'no-es-lista' },
      { name: 'Casa fallida', petIds: [null] },
      { name: 'Casa fallida', petIds: Array.from({ length: 21 }, (_, i) => uuid(i + 1)) },
    ];
    const results: unknown[] = [];
    for (const body of bodies) results.push(problemOf(await create(w.andres, body)));
    expect(results).toEqual(bodies.map(() => SCHEMA));
    expect(snapshot()).toEqual(before);
  });

  it('[AD-17-04] 20 ids es el tope de PETICION, no de mascotas por Tipi: 20 ids validos de la peticion NO dan 422 (el servidor los evalua y responde 404 por inexistentes, sin escribir)', async () => {
    const w = await world();
    const before = snapshot();
    const response = await create(w.andres, { name: 'Casa fallida', petIds: Array.from({ length: 20 }, (_, i) => uuid(i + 1)) });
    expect(problemOf(response)).toEqual(NOT_FOUND);
    expect(snapshot()).toEqual(before);
  });

  it('[INV-MPT17-001] fallo inyectado a MITAD (la segunda fila de pet_assignments aborta): ni hogar, ni membresia, ni asignacion, ni auditoria, ni notificacion; la respuesta es 5xx', async () => {
    const w = await world();
    const before = snapshot();
    api.db.exec(
      "CREATE TRIGGER t2331_boom_assign BEFORE INSERT ON pet_assignments WHEN (SELECT count(*) FROM pet_assignments WHERE household_id = NEW.household_id) >= 1 BEGIN SELECT RAISE(ABORT, 't2331 fallo inyectado'); END",
    );
    const response = await create(w.andres, { name: 'Casa a medias', petIds: [ARGOS_ID, KIRA_ID] });
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(snapshot()).toEqual(before);
    const mine = (await api.call('GET', '/api/households', { cookie: w.andres, ...NC })).json as Array<{ household: { name: string } }>;
    expect(mine.map((h) => h.household.name)).not.toContain('Casa a medias');
    // Control: sin disparador la misma peticion funciona (el fallo era el inyectado, no el cuerpo).
    api.db.exec('DROP TRIGGER t2331_boom_assign');
    expect((await create(w.andres, { name: 'Casa a medias', petIds: [ARGOS_ID, KIRA_ID] })).status).toBe(201);
  });

  it('[INV-MPT17-001] fallo inyectado en la AUDITORIA de la segunda asignacion: el hogar y la primera asignacion tambien se revierten', async () => {
    const w = await world();
    const before = snapshot();
    api.db.exec(
      "CREATE TRIGGER t2331_boom_audit BEFORE INSERT ON audit_log WHEN NEW.mutation_type = 'ASSIGN' AND (SELECT count(*) FROM audit_log WHERE mutation_type = 'ASSIGN') >= 1 BEGIN SELECT RAISE(ABORT, 't2331 auditoria inyectada'); END",
    );
    const response = await create(w.andres, { name: 'Casa auditoria', petIds: [ARGOS_ID, KIRA_ID] });
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(snapshot()).toEqual(before);
  });
});

describe('T2331 (3c) editar: PUT /households/{id}/pet-assignments en lote, todo o nada, idempotente (REQ-MPT17-003)', () => {
  it('[REQ-MPT17-003] el titular asigna 2 mascotas a un Tipi suyo: 200 con las dos asignaciones; repetir es idempotente (200, sin filas ASSIGN nuevas)', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa editable' }));
    const first = await put(w.andres, id, { petIds: [ARGOS_ID, KIRA_ID] });
    expect(first.status).toBe(200);
    expect((first.json as Array<{ petId: string; householdId: string }>).map((a) => a.petId).sort()).toEqual([ARGOS_ID, KIRA_ID]);
    expect(assignmentsOf(id)).toEqual([
      { pet_id: ARGOS_ID, assigned_by_user_id: andresId },
      { pet_id: KIRA_ID, assigned_by_user_id: andresId },
    ]);
    const auditAfterFirst = assignAuditRows();
    const second = await put(w.andres, id, { petIds: [ARGOS_ID, KIRA_ID] });
    expect(second.status).toBe(200);
    expect(assignAuditRows()).toBe(auditAfterFirst);
    expect(assignmentsOf(id)).toHaveLength(2);
  });

  it('[REQ-MPT17-003][AD-17-04] la co-propietaria ACTIVE asigna su mascota co-poseida a su propio Tipi por el lote; assignedByUserId es ella', async () => {
    await world();
    await makeCoOwners({ deps: api.deps, run: (work) => api.deps.uow.runInTransaction(work), setNow: (iso) => api.clock.setClock(iso.slice(0, 10), iso) }, [LUCIA], ARGOS_ID, ANDRES);
    const lucia = await api.login('lucia.r');
    const id = hid(await create(lucia, { name: 'Tipi editable' }));
    expect((await put(lucia, id, { petIds: [ARGOS_ID] })).status).toBe(200);
    expect(assignmentsOf(id)).toEqual([{ pet_id: ARGOS_ID, assigned_by_user_id: LUCIA }]);
  });

  it('[INV-MPT17-001] un petId ajeno (403), no visible (404) o inexistente (404) en el lote: cero escrituras, tambien las de las mascotas validas', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa editable' }));
    const before = snapshot();
    const results = [
      problemOf(await put(w.andres, id, { petIds: [ARGOS_ID, LUNA_ID] })),
      problemOf(await put(w.andres, id, { petIds: [KIRA_ID, w.hidden] })),
      problemOf(await put(w.andres, id, { petIds: [ARGOS_ID, GHOST] })),
    ];
    expect(results).toEqual([FORBIDDEN, NOT_FOUND, NOT_FOUND]);
    expect(snapshot()).toEqual(before);
    expect(assignmentsOf(id)).toEqual([]);
  });

  it('[INV-MPT17-001][ERR-SCHEMA-VALIDATION-FAILED] lote vacio, duplicado, no UUID o con mas de 20 ids: 422 y cero escrituras', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa editable' }));
    const before = snapshot();
    const bodies: unknown[] = [
      { petIds: [] },
      { petIds: [ARGOS_ID, ARGOS_ID] },
      { petIds: ['no-es-uuid'] },
      { petIds: Array.from({ length: 21 }, (_, i) => uuid(i + 1)) },
      {},
      { petIds: [ARGOS_ID], extra: 1 },
    ];
    const results: unknown[] = [];
    for (const body of bodies) results.push(problemOf(await put(w.andres, id, body)));
    expect(results).toEqual(bodies.map(() => SCHEMA));
    expect(snapshot()).toEqual(before);
  });

  it('[INV-MPT17-001] fallo inyectado a mitad del lote: la primera asignacion tambien se revierte y el Tipi queda como estaba', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa editable' }));
    const before = snapshot();
    api.db.exec(
      "CREATE TRIGGER t2331_boom_put BEFORE INSERT ON pet_assignments WHEN (SELECT count(*) FROM pet_assignments WHERE household_id = NEW.household_id) >= 1 BEGIN SELECT RAISE(ABORT, 't2331 fallo inyectado'); END",
    );
    const response = await put(w.andres, id, { petIds: [ARGOS_ID, KIRA_ID] });
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(snapshot()).toEqual(before);
    expect(assignmentsOf(id)).toEqual([]);
  });

  it('[REQ-MPT17-003][ERR-HOUSE-NOT-FOUND] quien no ve el Tipi (lucia.r, ajena) recibe 404 uniforme y no se escribe nada, aunque sus mascotas sean suyas', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa privada' }));
    const before = snapshot();
    const response = await put(w.lucia, id, { petIds: [w.hidden] });
    expect(problemOf(response)).toEqual({ status: 404, code: 'ERR-HOUSE-NOT-FOUND' });
    expect(snapshot()).toEqual(before);
    const ghost = await put(w.lucia, '99999999-9999-4999-8999-999999999998', { petIds: [w.hidden] });
    expect([ghost.status, (ghost.json as { code?: string }).code]).toEqual([response.status, (response.json as { code?: string }).code]);
  });

  it('[REQ-MPT17-003] sin sesion 401 y sin cabecera CSRF 403 ERR-AUTH-CSRF-REJECTED, antes de leer nada', async () => {
    const w = await world();
    const id = hid(await create(w.andres, { name: 'Casa editable' }));
    const before = snapshot();
    const anonymous = await api.call('PUT', `/api/households/${id}/pet-assignments`, { cookie: null, body: { petIds: [ARGOS_ID] }, ...NC });
    const noCsrf = await api.call('PUT', `/api/households/${id}/pet-assignments`, { cookie: w.andres, body: { petIds: [ARGOS_ID] }, csrf: false, ...NC });
    expect([anonymous.status, problemOf(noCsrf)]).toEqual([401, { status: 403, code: 'ERR-AUTH-CSRF-REJECTED' }]);
    expect(snapshot()).toEqual(before);
  });
});

describe('T2331 (3d) asignar no da mas acceso del que el rol permite (INV-BUG17-002)', () => {
  it('[INV-BUG17-002] un READER del Tipi nuevo ve la mascota asignada SIN alertas; el titular las sigue viendo (control)', async () => {
    const w = await world();
    api.clock.setClock('2026-11-05', '2026-11-05T12:00:00.000Z');
    const alert = await api.call('POST', `/api/pets/${ARGOS_ID}/records/vaccinations`, {
      cookie: w.andres,
      body: { vaccineName: 'Rabia', appliedAt: '2026-10-01', nextBoosterAt: '2026-11-01' },
      ...NC,
    });
    expect(alert.status).toBe(201);
    const created = await create(w.andres, { name: 'Tipi con lector', petIds: [ARGOS_ID] });
    expect(created.status).toBe(201);
    const id = hid(created);
    expect((await api.call('POST', `/api/households/${id}/invitations`, { cookie: w.andres, body: { username: 'lucia.r', roleOnJoin: 'READER' }, ...NC })).status).toBe(202);
    expect((await api.call('POST', `/api/invitations/${id}/accept`, { cookie: w.lucia, ...NC })).status).toBe(200);
    type Card = { profile: { id: string }; alertsSummary: { totalActiveAlerts: number; overdueCount: number }; globalAlertStatus: string | null };
    const read = async (cookie: string): Promise<Card> => {
      const listed = (await api.call('GET', `/api/households/${id}/pets`, { cookie, ...NC })).json as { pets: Card[] };
      return listed.pets.find((p) => p.profile.id === ARGOS_ID)!;
    };
    const reader = await read(w.lucia);
    const owner = await read(w.andres);
    expect(owner.alertsSummary.totalActiveAlerts).toBeGreaterThan(0);
    expect([reader.alertsSummary.totalActiveAlerts, reader.alertsSummary.overdueCount, reader.globalAlertStatus]).toEqual([0, 0, null]);
  });
});
