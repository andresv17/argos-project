import { afterEach, describe, expect, it } from 'vitest';
import { auditDump, bootGov, problem, reloginAdmin, addAdmin, type AdminSession, type Gov } from '../../fixtures/admin-governance-015.ts';

/**
 * T3578 (Feature 023, Bloque C, [GH:#164]; contratos admin-users 0.1.0 `deactivateUser` y admin-governance 0.4.0 `deactivate_user`, APPROVED por Neo, T3572): baja administrativa solo SUPER_ADMIN con step-up de un solo uso, doble confirmacion,
 * motivo codificado, limite 429, auditoria sin datos personales, 409 ERR-ACCOUNT-OWNS-SHARED-* sin cascada, canal ADMIN_BAJA y una sola fila de traza (EDGE-023-006).
 * REQ-USR23-008, REQ-USR23-004, INV-023-001, INV-023-002, EDGE-023-006.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const registration = (username: string, email: string) => ({ username, displayName: username, password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email, adultDeclaration: true, termsAccepted: true });
const idOf = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const exists = (h: Gov, username: string): boolean => h.api.db.prepare('SELECT count(*) FROM users WHERE username = ?').pluck().get(username) === 1;

/** Cuenta nueva ya aprobada por /admin (con traza de aceptacion). */
async function approved(h: Gov, username: string): Promise<string> {
  expect((await h.api.call('POST', '/api/auth/register', { body: registration(username, `${username}@outlook.com`), contract: false })).status).toBe(201);
  const id = idOf(h, username);
  expect((await h.call(h.root, 'POST', `/api/admin/registrations/${id}/approve`)).status).toBe(200);
  return id;
}
async function grantFor(h: Gov, who: AdminSession, targetId: string, action = 'deactivate_user'): Promise<string> {
  const r = await h.call(who, 'POST', '/api/admin/governance/step-up', { action, targetId });
  expect(r.status, 'step-up').toBe(200);
  expect(Object.keys(r.json as object).sort()).toEqual(['expiresAt', 'grantId']);
  return (r.json as { grantId: string }).grantId;
}
const deactivate = (h: Gov, who: AdminSession, id: string, body: Record<string, unknown>, extra?: { ip?: string }) => h.call(who, 'POST', `/api/admin/users/${id}/deactivate`, body, extra);
const full = (grantId: string, over: Record<string, unknown> = {}) => ({ stepUpGrantId: grantId, confirm: true, confirmUsername: 'baja.uno', reason: 'ABUSE', ...over });
const GENERIC_403 = { status: 403, code: undefined };

describe('T3578 baja administrativa con step-up [REQ-USR23-008]', () => {
  it('SUPER_ADMIN raiz con grant, confirm, confirmUsername y reason: 200, cuenta eliminada, traza ADMIN_BAJA e Inactivo en la lista; auditoria sin datos personales', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const res = await deactivate(g, g.root, id, full(await grantFor(g, g.root, id)));
    expect([res.status, res.headers['cache-control']]).toEqual([200, 'no-store']);
    expect(exists(g, 'baja.uno')).toBe(false);
    const trace = g.api.db.prepare("SELECT username_pseudonym AS u, deletion_channel AS channel, removed_at AS at, purge_after AS purge, accepted_at AS accepted FROM user_existence_trace WHERE username_key = 'baja.uno'").all() as Array<Record<string, string | null>>;
    expect(trace).toHaveLength(1);
    expect(trace[0]).toMatchObject({ u: 'baja.uno', channel: 'ADMIN_BAJA' });
    expect(typeof trace[0]!.accepted).toBe('string');
    expect(typeof trace[0]!.purge).toBe('string');
    const listed = ((await g.call(g.root, 'GET', '/api/admin/users?status=INACTIVE')).json as { items: Array<{ username: string; status: string; deletionChannel: string; userRef: string }>; total: number });
    expect(listed.total).toBe(1);
    expect(listed.items[0]).toMatchObject({ username: 'baja.uno', status: 'INACTIVE', deletionChannel: 'ADMIN_BAJA' });
    const rows = g.api.db.prepare("SELECT action, object_ref AS objectRef, metadata FROM admin_audit_entries WHERE action = 'ADMIN_USER_DEACTIVATED'").all() as Array<{ objectRef: string; metadata: string }>;
    expect(rows).toHaveLength(1);
    expect(rows[0]!.objectRef).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.parse(rows[0]!.metadata)).toEqual({ reason: 'ABUSE' });
    const dump = auditDump(g);
    expect(dump).not.toContain('baja.uno');
    expect(dump).not.toContain(id);
    // El nombre queda reservado: el registro responde igual que uno ocupado.
    expect(problem(await g.api.call('POST', '/api/auth/register', { body: registration('Baja.Uno', 'otro@outlook.com'), contract: false }))).toEqual({ status: 409, code: 'ERR-AUTH-USERNAME-TAKEN' });
    // Una cuenta ya eliminada no admite otro step-up (404 uniforme) y no se duplica la traza.
    expect((await g.call(g.root, 'POST', '/api/admin/governance/step-up', { action: 'deactivate_user', targetId: id })).status).toBe(404);
    expect(g.api.db.prepare('SELECT count(*) FROM user_existence_trace WHERE username_key = ?').pluck().get('baja.uno')).toBe(1);
  });

  it('0.1.3: reason TEST_ACCOUNT («Usuario de prueba») se acepta, se guarda con la fila de traza y la lista/detalle devuelven deletionReason; la baja voluntaria queda en null', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const res = await deactivate(g, g.root, id, full(await grantFor(g, g.root, id), { reason: 'TEST_ACCOUNT' }));
    expect(res.status).toBe(200);
    const trace = g.api.db.prepare("SELECT deletion_reason AS reason, reserved_until AS until, removed_at AS at FROM user_existence_trace WHERE username_key = 'baja.uno'").get() as { reason: string; until: string; at: string };
    expect(trace.reason).toBe('TEST_ACCOUNT');
    expect(Date.parse(trace.until) - Date.parse(trace.at)).toBe(30 * 86_400_000);
    const listed = (await g.call(g.root, 'GET', '/api/admin/users?status=INACTIVE')).json as { items: Array<{ userRef: string; deletionReason: string | null }> };
    expect(listed.items).toHaveLength(1);
    expect(listed.items[0]!.deletionReason).toBe('TEST_ACCOUNT');
    const detail = (await g.call(g.root, 'GET', `/api/admin/users/${listed.items[0]!.userRef}`)).json as { deletionReason: string | null };
    expect(detail.deletionReason).toBe('TEST_ACCOUNT');
    // La auditoria guarda solo el codigo (sin username).
    expect(JSON.parse((g.api.db.prepare("SELECT metadata FROM admin_audit_entries WHERE action = 'ADMIN_USER_DEACTIVATED'").get() as { metadata: string }).metadata)).toEqual({ reason: 'TEST_ACCOUNT' });
  });

  it('sin grant, con grant de otra accion u otra cuenta, o reutilizado: 403 generico sin codigo y la cuenta sigue', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const other = await approved(g, 'baja.dos');
    const bad = [full('x'.repeat(10)), full(await grantFor(g, g.root, id, 'set_person_id').catch(() => 'y'.repeat(10))), full(await grantFor(g, g.root, other))];
    for (const body of bad) expect(problem(await deactivate(g, g.root, id, body))).toEqual(GENERIC_403);
    expect(exists(g, 'baja.uno')).toBe(true);
    const one = await grantFor(g, g.root, id);
    expect((await deactivate(g, g.root, id, full(one))).status).toBe(200);
    expect(problem(await deactivate(g, g.root, other, full(one, { confirmUsername: 'baja.dos' })))).toEqual(GENERIC_403);
    expect(exists(g, 'baja.dos')).toBe(true);
  });

  it('el grant de otra sesion de /admin no sirve (B-2) y un administrador que no es SUPER_ADMIN recibe 403 de rol', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const grantId = await grantFor(g, g.root, id);
    const second = await reloginAdmin(g, g.root);
    expect(problem(await deactivate(g, second, id, full(grantId)))).toEqual(GENERIC_403);
    const operator = await addAdmin(g, 'OPERATOR', 'op2');
    expect(problem(await deactivate(g, operator, id, full(grantId)))).toEqual({ status: 403, code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
    expect(exists(g, 'baja.uno')).toBe(true);
  });

  it('confirmUsername distinto, reason fuera del enum o confirm distinto de true = 422 sin borrar; un cuerpo con propiedades extra tambien', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const cases: Array<Record<string, unknown>> = [{ confirmUsername: 'otro.nombre' }, { confirmUsername: 'BAJA.UNO' }, { reason: 'porque si' }, { reason: undefined }, { confirm: false }, { confirm: 'true' }, { extra: 1 }];
    for (const over of cases) {
      const res = await deactivate(g, g.root, id, full(await grantFor(g, g.root, id), over));
      expect(problem(res), JSON.stringify(over)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
      expect(res.text).not.toContain('baja.uno');
    }
    expect(exists(g, 'baja.uno')).toBe(true);
  });

  it('024 (T3943): una cuenta propietaria de un hogar con otros miembros activos YA NO se bloquea con 409: se da de baja y la propiedad pasa al miembro ACTIVE (la autobaja voluntaria conserva el 409)', async () => {
    g = await bootGov();
    const andres = idOf(g, 'andres');
    const maria = idOf(g, 'maria.v');
    const res = await deactivate(g, g.root, andres, full(await grantFor(g, g.root, andres), { confirmUsername: 'andres' }));
    expect(res.status).toBe(200);
    expect(exists(g, 'andres')).toBe(false);
    expect(g.api.db.prepare('SELECT owner_user_id FROM households').pluck().get()).toBe(maria);
    expect(g.api.db.prepare('SELECT count(*) FROM pets WHERE owner_user_id = ?').pluck().get(maria)).toBe(8); // 3 propias + 5 de andres
    expect(g.api.db.prepare("SELECT count(*) FROM user_existence_trace WHERE username_key = 'andres'").pluck().get()).toBe(1);
  });

  it('baja voluntaria previa: la baja admin responde 404 ERR-USR23-NOT-FOUND y queda UNA sola fila de traza (EDGE-023-006)', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    const login = await g.api.call('POST', '/api/auth/login', { body: { identifier: 'baja.uno', password: 'Clave2026x!' }, contract: false });
    expect(login.status).toBe(200);
    const cookie = login.cookie!;
    const grantId = await grantFor(g, g.root, id);
    // La cuenta se elimina por el canal voluntario (simulado por la misma transaccion de borrado del portal) antes de que llegue la baja admin.
    const token = await g.api.issueConfirmationToken(id);
    const voluntary = await g.api.call('POST', '/api/account/deletion', { cookie, body: { confirmationPhrase: 'ELIMINAR MI CUENTA', password: 'Clave2026x!', backupConfirmationToken: token } });
    expect(voluntary.status).toBe(204);
    expect(problem(await deactivate(g, g.root, id, full(grantId)))).toEqual({ status: 404, code: 'ERR-USR23-NOT-FOUND' });
    expect(g.api.db.prepare("SELECT deletion_channel FROM user_existence_trace WHERE username_key = 'baja.uno'").pluck().all()).toEqual(['SELF_PORTAL']);
  });

  it('limite de tasa: el intento 11 desde la misma IP responde 429 con Retry-After, contando los fallidos y antes de reverificar', async () => {
    g = await bootGov();
    const id = await approved(g, 'baja.uno');
    for (let n = 0; n < 10; n += 1) expect(problem(await deactivate(g, g.root, id, full('z'.repeat(12)), { ip: '10.23.0.9' })), String(n)).toEqual(GENERIC_403);
    const blocked = await deactivate(g, g.root, id, full(await grantFor(g, g.root, id).catch(() => 'z'.repeat(12))), { ip: '10.23.0.9' });
    expect(problem(blocked)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(exists(g, 'baja.uno')).toBe(true);
  });
});
