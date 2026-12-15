import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, bootGov, auditDump, problem, setNow, type AdminSession, type Gov } from '../../fixtures/admin-governance-015.ts';
import { PASSWORDS } from '../../fixtures/application-harness.ts';

/**
 * T3929 / T3930 / T3931 / T3933 / T3936 (Feature 024, Bloque B, [GH:#179]; contrato admin-users 0.2.0 APPROVED por Neo, T3921): historial de reinicios de cuota (misma transaccion, paginado por cursor),
 * anonimizacion del historial en la baja (`target_ref` NULL, `purge_after` = `reset_at` + 36 meses), `lastActiveAt` (escritura condicional, solo SUPER_ADMIN y OPERATOR) y aislamiento de la columna.
 * REQ-USR24-001, REQ-USR24-003, REQ-USR24-004, REQ-USR24-005, REQ-USR24-007, REQ-USR24-008, REQ-USR24-009, EDGE-024-003, EDGE-024-004, EDGE-024-005, EDGE-024-022, EDGE-024-023, EDGE-024-025, EDGE-024-027, INV-024-002, INV-024-004.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const idOf = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const lastActive = (h: Gov, username: string): string | null => (h.api.db.prepare('SELECT last_active_at AS v FROM users WHERE username = ?').get(username) as { v: string | null }).v;
/** El arnes inicia sesion de las cuentas base a las 12:00 (ya escribe la actividad): las pruebas de la regla parten de `NULL`. */
const clearActivity = (h: Gov): void => {
  h.api.db.prepare('UPDATE users SET last_active_at = NULL').run();
};
/** Fija el reloj, inicia sesion de nuevo (las sesiones vencen por inactividad al saltar el reloj) y hace UNA peticion autenticada del portal. */
async function visitAt(h: Gov, iso: string): Promise<void> {
  setNow(h, iso);
  const login = await h.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false });
  expect(login.status).toBe(200);
  expect((await portal(h, ([] as string[]).concat(login.headers['set-cookie'] as string | string[])[0]!.split(';')[0]!)).status).toBe(200);
}
const registration = (username: string, email: string) => ({ username, displayName: username, password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email, adultDeclaration: true, termsAccepted: true });
const portal = (h: Gov, cookie: string) => h.api.call('GET', '/api/pets', { cookie, contract: false });
const resetQuota = (h: Gov, who: AdminSession, userRef: string, feature = 'ASSISTANT') => h.call(who, 'POST', `/api/admin/users/${userRef}/quota/reset`, { feature, confirm: true });
const history = (h: Gov, who: { cookie: string }, userRef: string, query = '') => h.call(who, 'GET', `/api/admin/users/${userRef}/quota-resets${query}`);
interface ResetItem {
  id: string;
  feature: string;
  resetAt: string;
  valueBefore: number;
  valueAfter: number;
  actorRef: string;
  actorName: string | null;
}
async function approved(h: Gov, username: string): Promise<string> {
  expect((await h.api.call('POST', '/api/auth/register', { body: registration(username, `${username}@outlook.com`), contract: false })).status).toBe(201);
  const id = idOf(h, username);
  expect((await h.call(h.root, 'POST', `/api/admin/registrations/${id}/approve`)).status).toBe(200);
  return id;
}

describe('T3929/T3930 historial de reinicios de cuota [REQ-USR24-003, REQ-USR24-004, EDGE-024-003]', () => {
  it('cada reinicio exitoso escribe una fila (valores antes y despues, actor opaco) y la lista la devuelve sin correo, usuario ni texto libre [REQ-USR24-003, REQ-USR24-004]', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count) VALUES ('OWNER', ?, '2026-11-05', 'CALL', 3)").run(maria);
    expect((await resetQuota(g, g.root, maria)).status).toBe(200);
    const res = await history(g, g.root, maria);
    expect([res.status, res.headers['cache-control']]).toEqual([200, 'no-store']);
    const body = res.json as { items: ResetItem[]; nextCursor: string | null };
    expect(body.nextCursor).toBeNull();
    expect(body.items).toEqual([{ id: expect.any(String), feature: 'ASSISTANT', resetAt: '2026-11-05T12:00:00.000Z', valueBefore: 3, valueAfter: 0, actorRef: g.root.adminId, actorName: null }]);
    expect(Object.keys(body.items[0]!).sort()).toEqual(['actorName', 'actorRef', 'feature', 'id', 'resetAt', 'valueAfter', 'valueBefore']);
    expect(res.text).not.toMatch(/maria|email|@|username/i);
    const stored = g.api.db.prepare('SELECT target_ref AS t, actor_ref AS a, purge_after AS p FROM admin_quota_reset_log').all();
    expect(stored).toEqual([{ t: maria, a: g.root.adminId, p: '2029-11-05T12:00:00.000Z' }]);
  });

  it('[HUM 024] el historial devuelve el nombre visible del administrador que reinicio (perfil), sin correo', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare("INSERT INTO admin_profiles (admin_id, display_name, language, notify_pending_registrations, notify_open_disputes, avatar_version, version, created_at, updated_at) VALUES (?, 'Ana Admin', 'es', 0, 0, 0, 1, '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z')").run(g.root.adminId);
    expect((await resetQuota(g, g.root, maria)).status).toBe(200);
    const items = ((await history(g, g.root, maria)).json as { items: ResetItem[] }).items;
    expect(items[0]).toMatchObject({ actorRef: g.root.adminId, actorName: 'Ana Admin' });
  });

  it('un reinicio sin efecto previo registra 0 -> 0; un reinicio rechazado (feature invalida o sin confirm) no escribe fila', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    expect((await resetQuota(g, g.root, maria, 'SUGGESTIONS')).status).toBe(200);
    expect(((await history(g, g.root, maria)).json as { items: ResetItem[] }).items.map((i) => [i.feature, i.valueBefore, i.valueAfter])).toEqual([['SUGGESTIONS', 0, 0]]);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/quota/reset`, { feature: 'ASSISTANT', confirm: false })).status).toBe(422);
    expect((await resetQuota(g, g.root, maria, 'OTRA')).status).toBe(422);
    expect(g.api.db.prepare('SELECT count(*) FROM admin_quota_reset_log').pluck().get()).toBe(1);
  });

  it('EDGE-024-003: si falla el registro del historial, falla el reinicio (misma transaccion) y no queda efecto ni auditoria', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count) VALUES ('OWNER', ?, '2026-11-05', 'CALL', 2)").run(maria);
    g.api.db.exec('DROP TABLE admin_quota_reset_log');
    expect((await resetQuota(g, g.root, maria)).status).toBe(500);
    expect(g.api.db.prepare("SELECT count FROM ai_usage WHERE subject_key = ? AND scope = 'OWNER'").pluck().get(maria)).toBe(2);
    expect(g.api.db.prepare("SELECT count(*) FROM admin_audit_entries WHERE action LIKE '%QUOTA%'").pluck().get()).toBe(0);
  });

  it('REQ-USR24-001, EDGE-024-022: paginacion por cursor (limit 1..50), el mas reciente primero, y un cursor o limit anomalo es 422 (nunca el inicio de la lista)', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    for (const [i, feature] of ['SUGGESTIONS', 'ASSISTANT', 'SUGGESTIONS'].entries()) {
      setNow(g, `2026-11-05T12:0${1 + i}:00.000Z`);
      expect((await resetQuota(g, g.root, maria, feature)).status).toBe(200);
    }
    const first = (await history(g, g.root, maria, '?limit=2')).json as { items: ResetItem[]; nextCursor: string };
    expect(first.items.map((i) => i.resetAt)).toEqual(['2026-11-05T12:03:00.000Z', '2026-11-05T12:02:00.000Z']);
    expect(typeof first.nextCursor).toBe('string');
    const second = (await history(g, g.root, maria, `?limit=2&cursor=${first.nextCursor}`)).json as { items: ResetItem[]; nextCursor: string | null };
    expect(second.items.map((i) => i.resetAt)).toEqual(['2026-11-05T12:01:00.000Z']);
    expect(second.nextCursor).toBeNull();
    for (const bad of ['?limit=0', '?limit=51', '?limit=abc', '?cursor=%25%25', '?cursor=YWJj', `?cursor=${Buffer.from('no-fecha|x').toString('base64url')}`]) {
      expect(problem(await history(g, g.root, maria, bad)), bad).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    }
  });

  it('roles: OPERATOR lee; SUPPORT recibe 403; sin sesion de administrador 404 uniforme; referencia desconocida 404 ERR-USR23-NOT-FOUND', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    const operator = await addAdmin(g, 'OPERATOR', 'op');
    const support = await addAdmin(g, 'SUPPORT', 'sp');
    expect((await history(g, operator, maria)).status).toBe(200);
    expect(problem(await history(g, support, maria)).status).toBe(403);
    expect((await history(g, { cookie: '' }, maria)).status).toBe(404);
    for (const bad of ['a0000000-0000-4000-8000-0000000000ff', 'no-es-una-referencia']) expect(problem(await history(g, g.root, bad)), bad).toEqual({ status: 404, code: 'ERR-USR23-NOT-FOUND' });
    expect(problem(await resetQuota(g, operator, maria)).status).toBe(403); // el reinicio sigue siendo solo SUPER_ADMIN
  });
});

describe('T3931 baja administrativa: historial anonimizado y sin senales nuevas [REQ-USR24-003, REQ-USR24-005, REQ-USR24-009, EDGE-024-004, EDGE-024-025, EDGE-024-027, INV-024-004]', () => {
  const deactivate = async (h: Gov, id: string, username: string) => {
    const grant = await h.call(h.root, 'POST', '/api/admin/governance/step-up', { action: 'deactivate_user', targetId: id });
    return h.call(h.root, 'POST', `/api/admin/users/${id}/deactivate`, { stepUpGrantId: (grant.json as { grantId: string }).grantId, confirm: true, confirmUsername: username, reason: 'OWNER_REQUEST' });
  };

  it('en la misma transaccion de la baja target_ref queda NULL; se conservan funcion, instante, valores y actor; ninguna fila contiene users.id ni dato personal; purge_after sigue siendo reset_at + 36 meses [INV-024-004]', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.cuotas');
    g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count) VALUES ('OWNER', ?, '2026-11-05', 'CALL', 4)").run(id);
    expect((await resetQuota(g, g.root, id)).status).toBe(200);
    expect((await resetQuota(g, g.root, id, 'SUGGESTIONS')).status).toBe(200);
    expect(g.api.db.prepare('SELECT count(*) FROM admin_quota_reset_log WHERE target_ref = ?').pluck().get(id)).toBe(2);
    expect((await deactivate(g, id, 'baja.cuotas')).status).toBe(200);
    const rows = g.api.db.prepare('SELECT * FROM admin_quota_reset_log ORDER BY feature').all() as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => [r['target_ref'], r['feature'], r['value_before'], r['value_after'], r['actor_ref'], r['reset_at'], r['purge_after']])).toEqual([
      [null, 'ASSISTANT', 4, 0, g.root.adminId, '2026-11-05T12:00:00.000Z', '2029-11-05T12:00:00.000Z'],
      [null, 'SUGGESTIONS', 0, 0, g.root.adminId, '2026-11-05T12:00:00.000Z', '2029-11-05T12:00:00.000Z'],
    ]);
    expect(JSON.stringify(rows)).not.toContain(id);
    expect(JSON.stringify(rows)).not.toContain('baja.cuotas');
    // El historial de la cuenta dada de baja (referencia de la traza) es la lista vacia, nunca un 404 distinto ni filas ajenas.
    const traceRef = (g.api.db.prepare("SELECT id FROM user_existence_trace WHERE username_key = 'baja.cuotas'").get() as { id: string }).id;
    expect((await history(g, g.root, traceRef)).json).toEqual({ items: [], nextCursor: null });
    expect(problem(await history(g, g.root, id)), 'users.id ya no existe').toEqual({ status: 404, code: 'ERR-USR23-NOT-FOUND' });
    expect(auditDump(g)).not.toContain(id);
  });

  it('REQ-USR24-005 (D24-03 = A, D24-04 = A): el login de la cuenta dada de baja responde el 401 uniforme y el mismo correo vuelve a registrarse sin bloqueo', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.correo');
    expect((await deactivate(g, id, 'baja.correo')).status).toBe(200);
    const login = await g.api.call('POST', '/api/auth/login', { body: { identifier: 'baja.correo', password: 'Clave2026x!' }, contract: false });
    const unknown = await g.api.call('POST', '/api/auth/login', { body: { identifier: 'nunca.existio', password: 'Clave2026x!' }, contract: false });
    expect(problem(login)).toEqual({ status: 401, code: 'ERR-AUTH-INVALID-CREDENTIALS' });
    expect(login.json).toEqual(unknown.json);
    const again = await g.api.call('POST', '/api/auth/register', { body: registration('otro.nombre', 'baja.correo@outlook.com'), contract: false });
    expect(again.status).toBe(201);
  });

  const HOUSEHOLD = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';
  const PET_MARIA = '11111111-1111-4111-8111-111111111201';
  /** Agrega un miembro ACTIVE al hogar compartido (fila copiada de la de maria, con rol y antiguedad propios). */
  const addMember = (h: Gov, userId: string, role: 'ADMIN' | 'CAREGIVER', joinedAt: string): void => {
    const data = JSON.stringify({ membershipId: `cccccccc-cccc-4ccc-8ccc-${userId.slice(-12)}`, householdId: HOUSEHOLD, userId, role, status: 'ACTIVE', invitedByUserId: null, invitedAt: null, joinedAt, firstJoinedAt: joinedAt, updatedAt: joinedAt });
    h.api.db.prepare('INSERT INTO household_members (membership_id, household_id, user_id, status, first_joined_at, data, role, is_household_owner) VALUES (?, ?, ?, ?, ?, ?, ?, 0)').run(`cccccccc-cccc-4ccc-8ccc-${userId.slice(-12)}`, HOUSEHOLD, userId, 'ACTIVE', joinedAt, data, role);
  };
  const ownerOf = (h: Gov, table: 'households' | 'pets', id: string): string => h.api.db.prepare(`SELECT owner_user_id FROM ${table} WHERE id = ?`).pluck().get(id) as string;

  it('EDGE-024-004 / REQ-USR24-009 (T3943): la baja admin de una propietaria con otros miembros ACTIVE NO responde 409: la propiedad del hogar y las mascotas pasan al ADMIN del hogar (prioridad) y no queda users.id', async () => {
    g = await bootGov();
    const andres = idOf(g, 'andres');
    const maria = idOf(g, 'maria.v');
    const carlos = idOf(g, 'carlos_88');
    addMember(g, carlos, 'ADMIN', '2026-06-01T10:00:00.000Z'); // mas reciente que maria, pero ADMIN: tiene prioridad
    expect((await resetQuota(g, g.root, andres)).status).toBe(200);
    const res = await deactivate(g, andres, 'andres');
    expect(res.status).toBe(200);
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(andres)).toBe(0);
    expect(ownerOf(g, 'households', HOUSEHOLD)).toBe(carlos);
    expect(g.api.db.prepare('SELECT is_household_owner, role FROM household_members WHERE household_id = ? AND user_id = ?').get(HOUSEHOLD, carlos)).toEqual({ is_household_owner: 1, role: 'ADMIN' });
    expect(g.api.db.prepare('SELECT count(*) FROM household_members WHERE user_id = ?').pluck().get(andres)).toBe(0);
    for (const n of ['01', '02', '03', '04', '05']) expect(ownerOf(g, 'pets', `11111111-1111-4111-8111-1111111111${n}`)).toBe(carlos);
    expect(g.api.db.prepare('SELECT count(*) FROM pet_assignments WHERE household_id = ?').pluck().get(HOUSEHOLD)).toBe(6); // 5 de andres (a nombre del nuevo principal) + la de maria
    expect(g.api.db.prepare('SELECT count(*) FROM pet_assignments WHERE assigned_by_user_id = ?').pluck().get(andres)).toBe(0);
    expect(ownerOf(g, 'pets', PET_MARIA)).toBe(maria);
    expect(g.api.db.prepare('SELECT target_ref FROM admin_quota_reset_log').pluck().all()).toEqual([null]);
    expect(auditDump(g)).not.toContain(andres);
  });

  it('sin ADMIN en el hogar, el miembro ACTIVE mas antiguo hereda la propiedad (T3943)', async () => {
    g = await bootGov();
    const andres = idOf(g, 'andres');
    const maria = idOf(g, 'maria.v');
    addMember(g, idOf(g, 'carlos_88'), 'CAREGIVER', '2026-06-01T10:00:00.000Z');
    expect((await deactivate(g, andres, 'andres')).status).toBe(200);
    expect(ownerOf(g, 'households', HOUSEHOLD)).toBe(maria);
    expect(ownerOf(g, 'pets', '11111111-1111-4111-8111-111111111101')).toBe(maria);
    expect(g.api.db.prepare('SELECT count(*) FROM household_members WHERE household_id = ? AND user_id = ?').pluck().get(HOUSEHOLD, andres)).toBe(0);
  });

  it('una mascota sin sucesor asignada a un hogar ajeno con miembros ACTIVE se TRANSFIERE (no se borra); las no asignadas se borran con la cuenta (T3943)', async () => {
    g = await bootGov();
    const andres = idOf(g, 'andres');
    const maria = idOf(g, 'maria.v');
    const res = await deactivate(g, maria, 'maria.v');
    expect(res.status).toBe(200);
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE username = ?').pluck().get('maria.v')).toBe(0);
    expect(ownerOf(g, 'pets', PET_MARIA)).toBe(andres);
    expect(g.api.db.prepare('SELECT assigned_by_user_id FROM pet_assignments WHERE pet_id = ? AND household_id = ?').pluck().get(PET_MARIA, HOUSEHOLD)).toBe(andres);
    expect(g.api.db.prepare('SELECT count(*) FROM pets WHERE owner_user_id = ?').pluck().get(maria)).toBe(0);
    expect(g.api.db.prepare('SELECT count(*) FROM pets WHERE id IN (?, ?)').pluck().get('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002')).toBe(0); // sin asignacion ni sucesor: se borran como en 023
    expect(ownerOf(g, 'households', HOUSEHOLD)).toBe(andres);
    expect(g.api.db.prepare('SELECT count(*) FROM household_members WHERE household_id = ?').pluck().get(HOUSEHOLD)).toBe(1);
  });

  it('sin miembros ACTIVE el hogar y las mascotas se borran con la cuenta como en 023 (T3943)', async () => {
    g = await bootGov();
    const andres = idOf(g, 'andres');
    g.api.db.prepare("UPDATE household_members SET status = 'LEFT', data = json_set(data, '$.status', 'LEFT') WHERE user_id = ?").run(idOf(g, 'maria.v'));
    g.api.db.prepare('DELETE FROM pet_assignments WHERE pet_id = ?').run(PET_MARIA);
    expect((await deactivate(g, andres, 'andres')).status).toBe(200);
    expect(g.api.db.prepare('SELECT count(*) FROM households WHERE id = ?').pluck().get(HOUSEHOLD)).toBe(0);
    expect(g.api.db.prepare('SELECT count(*) FROM pets WHERE id = ?').pluck().get(PET_MARIA)).toBe(1); // la de maria (ajena) se conserva
    expect(g.api.db.prepare('SELECT count(*) FROM pets WHERE owner_user_id = ?').pluck().get(andres)).toBe(0);
  });

  it('T3942 / EDGE-024-026 (REQ-USR24-010): la baja de la cuenta del propio actor responde 409 ERR-USR24-LAST-SUPER-ADMIN y no deja efectos', async () => {
    g = await bootGov();
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(g.root.email, lucia);
    const res = await deactivate(g, lucia, 'lucia.r');
    expect(problem(res)).toEqual({ status: 409, code: 'ERR-USR24-LAST-SUPER-ADMIN' });
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(lucia)).toBe(1);
    expect(g.api.db.prepare('SELECT count(*) FROM user_existence_trace').pluck().get()).toBe(0);
  });

  it('T3942: con otro SUPER_ADMIN activo (el actor raiz) la baja de una cuenta de un delegado SUPER_ADMIN procede; la de un usuario comun tambien', async () => {
    g = await bootGov();
    const delegate = await addAdmin(g, 'SUPER_NONROOT', 'sa2');
    const lucia = idOf(g, 'lucia.r');
    g.api.db.prepare('UPDATE users SET email = ? WHERE id = ?').run(delegate.email, lucia);
    expect((await deactivate(g, lucia, 'lucia.r')).status).toBe(200);
    expect(g.api.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(lucia)).toBe(0);
  });

  it('EDGE-024-023: dos reinicios simultaneos del mismo usuario se serializan: el historial encadena antes y despues sin filas duplicadas y la cuota queda en 0', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count) VALUES ('OWNER', ?, '2026-11-05', 'CALL', 5)").run(maria);
    const results = await Promise.all([resetQuota(g, g.root, maria), resetQuota(g, g.root, maria)]);
    expect(results.map((r) => r.status)).toEqual([200, 200]);
    const rows = g.api.db.prepare("SELECT value_before AS b, value_after AS a FROM admin_quota_reset_log WHERE target_ref = ? ORDER BY rowid").all(maria);
    // Serializados: el primero ve 5 -> 0 y el segundo ya ve 0 -> 0 (nunca dos veces 5 -> 0 ni un valor intermedio).
    expect(rows).toEqual([{ b: 5, a: 0 }, { b: 0, a: 0 }]);
    expect(g.api.db.prepare("SELECT COALESCE(SUM(count), 0) FROM ai_usage WHERE subject_key = ?").pluck().get(maria)).toBe(0);
    expect(g.api.db.prepare("SELECT COUNT(DISTINCT id) FROM admin_quota_reset_log").pluck().get()).toBe(2);
  });

  it('EDGE-024-027: dos bajas del mismo usuario (la segunda es 404 indistinto) y un reinicio sobre una cuenta dada de baja se rechaza sin escribir historial', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.doble');
    expect((await deactivate(g, id, 'baja.doble')).status).toBe(200);
    const second = await g.call(g.root, 'POST', '/api/admin/governance/step-up', { action: 'deactivate_user', targetId: id });
    expect(problem(second).status).toBe(404);
    expect(problem(await resetQuota(g, g.root, id)).status).toBe(404);
    expect(g.api.db.prepare('SELECT count(*) FROM admin_quota_reset_log').pluck().get()).toBe(0);
  });

  it('EDGE-024-025: la baja invalida las sesiones y los enlaces de restablecimiento pendientes de la cuenta', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.sesion');
    const cookie = ([] as string[]).concat((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'baja.sesion', password: 'Clave2026x!' }, contract: false })).headers['set-cookie'] as string | string[])[0]!.split(';')[0]!;
    expect((await portal(g, cookie)).status).toBe(200);
    expect((await deactivate(g, id, 'baja.sesion')).status).toBe(200);
    expect((await portal(g, cookie)).status).toBe(401);
    expect(g.api.db.prepare('SELECT count(*) FROM sessions WHERE user_id = ?').pluck().get(id)).toBe(0);
    expect(g.api.db.prepare('SELECT count(*) FROM password_reset_tokens WHERE user_id = ?').pluck().get(id)).toBe(0);
  });
});

describe('T3933 users.last_active_at [REQ-USR24-007, REQ-USR24-008, EDGE-024-005, INV-024-002]', () => {
  it('EDGE-024-005: las cuentas existentes quedan sin dato (sin relleno) y /admin muestra lastActiveAt null [REQ-USR24-007, REQ-USR24-008]', async () => {
    g = await bootGov();
    clearActivity(g);
    expect(lastActive(g, 'maria.v')).toBeNull();
    const detail = (await g.call(g.root, 'GET', `/api/admin/users/${idOf(g, 'maria.v')}`)).json as { lastActiveAt?: string | null };
    expect(detail.lastActiveAt).toBeNull();
  });

  it('una peticion autenticada escribe el instante (precision de minuto); otra dentro de la hora y del mismo dia civil de Bogota no escribe', async () => {
    g = await bootGov();
    clearActivity(g);
    await visitAt(g, '2026-11-05T12:07:41.500Z');
    expect(lastActive(g, 'maria.v')).toBe('2026-11-05T12:07:00.000Z');
    await visitAt(g, '2026-11-05T12:59:00.000Z');
    expect(lastActive(g, 'maria.v')).toBe('2026-11-05T12:07:00.000Z');
  });

  it('a la hora UTC siguiente se vuelve a escribir (a lo sumo una escritura por hora)', async () => {
    g = await bootGov();
    clearActivity(g);
    await visitAt(g, '2026-11-05T12:00:00.000Z');
    await visitAt(g, '2026-11-05T12:59:00.000Z');
    expect(lastActive(g, 'maria.v')).toBe('2026-11-05T12:00:00.000Z');
    await visitAt(g, '2026-11-05T13:01:00.000Z');
    expect(lastActive(g, 'maria.v')).toBe('2026-11-05T13:01:00.000Z');
  });

  it('D24-16: al cambiar el dia civil de America/Bogota hay una escritura adicional aunque no haya pasado una hora, y solo una al dia', async () => {
    g = await bootGov();
    clearActivity(g);
    await visitAt(g, '2026-11-06T04:50:00.000Z'); // 23:50 del 5 de noviembre en Bogota
    expect(lastActive(g, 'maria.v')).toBe('2026-11-06T04:50:00.000Z');
    await visitAt(g, '2026-11-06T05:10:00.000Z'); // 00:10 del 6 de noviembre en Bogota, 20 minutos despues
    expect(lastActive(g, 'maria.v')).toBe('2026-11-06T05:10:00.000Z');
    await visitAt(g, '2026-11-06T05:40:00.000Z'); // mismo dia civil y menos de una hora: no escribe
    expect(lastActive(g, 'maria.v')).toBe('2026-11-06T05:10:00.000Z');
  });

  it('visible en lista y detalle solo para SUPER_ADMIN y OPERATOR; SUPPORT = 403; el usuario nunca lo ve', async () => {
    g = await bootGov();
    clearActivity(g);
    setNow(g, '2026-11-05T12:07:00.000Z');
    await portal(g, g.maria);
    const maria = idOf(g, 'maria.v');
    const operator = await addAdmin(g, 'OPERATOR', 'op');
    const support = await addAdmin(g, 'SUPPORT', 'sp');
    for (const who of [g.root, operator]) {
      const list = (await g.call(who, 'GET', '/api/admin/users')).json as { items: Array<{ username: string; lastActiveAt?: string | null }> };
      expect(list.items.find((i) => i.username === 'maria.v')?.lastActiveAt).toBe('2026-11-05T12:07:00.000Z');
      expect(((await g.call(who, 'GET', `/api/admin/users/${maria}`)).json as { lastActiveAt: string }).lastActiveAt).toBe('2026-11-05T12:07:00.000Z');
    }
    expect(problem(await g.call(support, 'GET', '/api/admin/users')).status).toBe(403);
    expect(problem(await g.call(support, 'GET', `/api/admin/users/${maria}`)).status).toBe(403);
  });

  it('INV-024-002: ninguna respuesta del portal de la propia cuenta ni la sesion lleva lastActiveAt / last_active_at', async () => {
    g = await bootGov();
    await portal(g, g.maria);
    for (const url of ['/api/auth/session', '/api/account/profile', '/api/account/email/verification', '/api/pets', '/api/households']) {
      const res = await g.api.call('GET', url, { cookie: g.maria, contract: false });
      expect(res.text, url).not.toMatch(/lastActive|last_active/i);
    }
  });

  it('la actividad solo se escribe con una sesion valida: sin sesion o con la sesion cerrada no escribe nada', async () => {
    g = await bootGov();
    clearActivity(g);
    setNow(g, '2026-11-05T12:00:00.000Z');
    expect(problem(await portal(g, 'argos_session=inexistente')).status).toBe(401);
    expect(lastActive(g, 'maria.v')).toBeNull();
    const cookie = ([] as string[]).concat((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false })).headers['set-cookie'] as string | string[])[0]!.split(';')[0]!;
    expect((await g.api.call('POST', '/api/auth/logout', { cookie, contract: false })).status).toBe(204);
    expect(problem(await portal(g, cookie)).status).toBe(401);
    expect(lastActive(g, 'maria.v')).toBeNull();
  });
});

describe('limite 429 de la lectura del historial [trinity MEDIA-1, admin-users 0.2.0 listUserQuotaResets]', () => {
  it('la lectura 121 en el minuto responde 429 ERR-RATE-LIMITED con Retry-After; las 120 previas no', async () => {
    g = await bootGov();
    const maria = idOf(g, 'maria.v');
    let last = await history(g, g.root, maria);
    for (let n = 1; n < 120; n += 1) last = await history(g, g.root, maria);
    expect(last.status).toBe(200);
    const over = await history(g, g.root, maria);
    expect(problem(over)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(over.headers['retry-after'])).toBeGreaterThan(0);
  });
});
