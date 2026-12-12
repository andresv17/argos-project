import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, bootGov, auditDump, problem, type Gov } from '../../fixtures/admin-governance-015.ts';
import { PASSWORDS } from '../../fixtures/application-harness.ts';

/**
 * T3575 / T3576 / T3577 / T3579 (Feature 023, Bloque C, [GH:#164]; contrato admin-users 0.1.0 APPROVED por Neo): listado y detalle con cursor y total, historial de aceptados, reinicio de cuota, revocar sesiones, desbloquear y clave temporal.
 * REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-007, REQ-USR23-009, REQ-USR23-010, REQ-USR23-011, INV-023-001, D23-23.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const ref = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
interface Item {
  userRef: string;
  username: string;
  status: string;
  requestedAt: string;
  acceptedAt: string | null;
  deletedAt: string | null;
  deletionChannel: string | null;
  quota?: { scenes: { used: number; limit: number }; assistant: { used: number; limit: number }; suggestions: { used: number; limit: number } };
}
/** 0.1.2: el restablecimiento exige el grant `reset_password` de la cuenta (un solo uso). */
const resetBody = async (h: Gov, userRef: string): Promise<{ stepUpGrantId: string }> => {
  const grant = await h.call(h.root, 'POST', '/api/admin/governance/step-up', { action: 'reset_password', targetId: userRef });
  return { stepUpGrantId: (grant.json as { grantId: string }).grantId };
};
const list = async (h: Gov, query = '', who: { cookie: string } = h.root) => h.call(who, 'GET', `/api/admin/users${query}`);
const registration = (username: string, email: string) => ({ username, displayName: username, password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email, adultDeclaration: true, termsAccepted: true });

describe('T3575 GET /api/admin/users: busqueda, filtro, cursor y total [REQ-USR23-001, REQ-USR23-002, D23-23]', () => {
  it('REQ-USR23-012, SC-023-003: lista activos con cuotas y sin correo, fecha de nacimiento, edad ni contrasena; el total cuenta todas las paginas', async () => {
    g = await bootGov();
    const all = await list(g);
    expect(all.status).toBe(200);
    expect(all.headers['cache-control']).toBe('no-store');
    const body = all.json as { items: Item[]; nextCursor: string | null; total: number };
    expect(body.total).toBe(body.items.length);
    expect(body.nextCursor).toBeNull();
    const maria = body.items.find((i) => i.username === 'maria.v')!;
    expect(maria).toMatchObject({ userRef: ref(g, 'maria.v'), status: 'ACTIVE', deletedAt: null, deletionChannel: null });
    expect(Object.keys(maria.quota!).sort()).toEqual(['assistant', 'scenes', 'suggestions']);
    expect(maria.quota!.assistant).toEqual({ used: 0, limit: expect.any(Number) });
    expect(all.text).not.toMatch(/email|birth|age|password|hash/i);

    const page1 = (await list(g, '?limit=2')).json as { items: Item[]; nextCursor: string; total: number };
    expect([page1.items.length, page1.total, typeof page1.nextCursor]).toEqual([2, body.total, 'string']);
    const page2 = (await list(g, `?limit=2&cursor=${page1.nextCursor}`)).json as { items: Item[] };
    expect(page2.items.map((i) => i.username)).not.toContain(page1.items[0]!.username);
    expect([...page1.items, ...page2.items].map((i) => i.username)).toEqual(body.items.slice(0, page1.items.length + page2.items.length).map((i) => i.username));
  });

  it('q busca por nombre (sin distinguir mayusculas) y status filtra; un valor fuera del contrato es 422', async () => {
    g = await bootGov();
    const found = (await list(g, '?q=MARIA')).json as { items: Item[]; total: number };
    expect(found.items.map((i) => i.username)).toEqual(['maria.v']);
    expect(found.total).toBe(1);
    expect(((await list(g, '?status=INACTIVE')).json as { total: number }).total).toBe(0);
    for (const bad of ['?status=PENDING', '?limit=0', '?limit=51', '?cursor=%25%25', '?cursor=YWJj']) expect(problem(await list(g, bad)), bad).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
  });

  it('el detalle responde 404 ERR-USR23-NOT-FOUND para una referencia desconocida o mal formada, y los roles de la matriz se aplican', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    expect(((await g.call(g.root, 'GET', `/api/admin/users/${maria}`)).json as Item).username).toBe('maria.v');
    for (const bad of ['a0000000-0000-4000-8000-0000000000ff', 'no-es-una-referencia']) expect(problem(await g.call(g.root, 'GET', `/api/admin/users/${bad}`)), bad).toEqual({ status: 404, code: 'ERR-USR23-NOT-FOUND' });
    const support = await addAdmin(g, 'SUPPORT', 'sp');
    const operator = await addAdmin(g, 'OPERATOR', 'op');
    expect(problem(await list(g, '', support)).status).toBe(403);
    expect((await list(g, '', operator)).status).toBe(200);
    expect(problem(await g.call(operator, 'POST', `/api/admin/users/${maria}/unlock`)).status).toBe(403);
    expect((await g.call(null, 'GET', '/api/admin/users')).status).toBe(404);
  });
});

describe('T3576 historial de los ultimos 10 aceptados [REQ-USR23-006]', () => {
  it('REQ-USR23-006: aprobar una solicitud la muestra; una fila con aceptacion NULL (cuenta previa a 0020) no aparece', async () => {
    g = await bootGov();
    expect((await g.api.call('POST', '/api/auth/register', { body: registration('aceptada.uno', 'uno@outlook.com'), contract: false })).status).toBe(201);
    const id = ref(g, 'aceptada.uno');
    expect((await g.call(g.root, 'POST', `/api/admin/registrations/${id}/approve`)).status).toBe(200);
    g.api.db.prepare("INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at) VALUES ('11111111-1111-4111-8111-111111111111', 'anterior.cuenta', 'anterior.cuenta', '2025-01-01T00:00:00.000Z', NULL)").run();
    const res = await g.call(g.root, 'GET', '/api/admin/signup-requests/accepted');
    const items = (res.json as { items: Array<{ username: string; requestedAt: string; acceptedAt: string }> }).items;
    expect(res.status).toBe(200);
    expect(items.map((i) => i.username)).toEqual(['aceptada.uno']);
    expect(Object.keys(items[0]!).sort()).toEqual(['acceptedAt', 'requestedAt', 'username']);
  });

  it('devuelve como maximo 10, del mas reciente al mas antiguo', async () => {
    g = await bootGov();
    const insert = g.api.db.prepare('INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at) VALUES (?, ?, ?, ?, ?)');
    for (let n = 1; n <= 12; n += 1) insert.run(`22222222-2222-4222-8222-${String(n).padStart(12, '0')}`, `cuenta.${n}`, `cuenta.${n}`, '2026-01-01T00:00:00.000Z', `2026-02-${String(n).padStart(2, '0')}T00:00:00.000Z`);
    const items = ((await g.call(g.root, 'GET', '/api/admin/signup-requests/accepted')).json as { items: Array<{ username: string }> }).items;
    expect(items.map((i) => i.username)).toEqual(Array.from({ length: 10 }, (_, n) => `cuenta.${12 - n}`));
  });
});

describe('T3577 reinicio de cuota por usuario [REQ-USR23-007]', () => {
  it('REQ-USR23-007: ASSISTANT y SUGGESTIONS vuelven a 0 con confirm; se audita sin username y los demas contadores no cambian', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const today = g.api.clock.todayIsoDate();
    const put = g.api.db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES ('OWNER', ?, ?, 'CALL', ?, 0)");
    put.run(maria, today, 3);
    put.run(`sug:${maria}`, today, 2);
    const quota = async () => ((await g!.call(g!.root, 'GET', `/api/admin/users/${maria}`)).json as Item).quota!;
    expect(await quota()).toMatchObject({ assistant: { used: 3 }, suggestions: { used: 2 } });
    const reset = (body: unknown) => g!.call(g!.root, 'POST', `/api/admin/users/${maria}/quota/reset`, body);
    expect(problem(await reset({ feature: 'ASSISTANT' }))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(problem(await reset({ feature: 'OTRA', confirm: true })).status).toBe(422);
    expect(problem(await reset({ feature: 'ASSISTANT', confirm: true, extra: 1 })).status).toBe(422);
    expect((await reset({ feature: 'ASSISTANT', confirm: true })).status).toBe(200);
    expect(await quota()).toMatchObject({ assistant: { used: 0 }, suggestions: { used: 2 } });
    expect((await reset({ feature: 'SUGGESTIONS', confirm: true })).status).toBe(200);
    expect(await quota()).toMatchObject({ assistant: { used: 0 }, suggestions: { used: 0 } });
    expect((await reset({ feature: 'SCENES', confirm: true })).status).toBe(200);
    const audit = g.api.db.prepare("SELECT action, object_ref AS objectRef, metadata FROM admin_audit_entries WHERE action = 'ADMIN_USER_QUOTA_RESET' ORDER BY rowid").all() as Array<{ action: string; objectRef: string; metadata: string }>;
    expect(audit.map((a) => JSON.parse(a.metadata).feature)).toEqual(['ASSISTANT', 'SUGGESTIONS', 'SCENES']);
    expect(audit[0]!.objectRef).toMatch(/^[0-9a-f]{64}$/);
    expect(auditDump(g)).not.toContain('maria.v');
    expect(auditDump(g)).not.toContain(maria);
  });
});

describe('T3579 revocar sesiones, desbloquear y clave temporal [REQ-USR23-009, REQ-USR23-010]', () => {
  it('REQ-USR23-010: revocar sesiones cierra las sesiones de la persona y NO la desbloquea; desbloquear es otra accion (409 si no esta bloqueada)', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const cookie = await g.api.login('maria.v');
    expect((await g.api.call('GET', '/api/auth/me', { cookie, contract: false })).status).toBe(200);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/sessions/revoke`)).status).toBe(200);
    expect((await g.api.call('GET', '/api/auth/me', { cookie, contract: false })).status).toBe(401);
    expect(problem(await g.call(g.root, 'POST', `/api/admin/users/${maria}/unlock`)).status).toBe(409);
    for (let n = 0; n < 5; n += 1) await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: `mala-${n}` }, contract: false });
    expect((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false })).status).toBe(429);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/unlock`)).status).toBe(200);
    expect((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false })).status).toBe(200);
  });

  it('[contrato 0.1.1] el detalle expone locked (solo ACTIVE): false sin fallos, true tras 5 fallos, false tras desbloquear', async () => {
    const gov = await bootGov();
    g = gov;
    const maria = ref(gov, 'maria.v');
    const lockedOf = async (): Promise<unknown> => (await gov.call(gov.root, 'GET', `/api/admin/users/${maria}`)).json as { locked?: boolean };
    expect(((await lockedOf()) as { locked?: boolean }).locked).toBe(false);
    for (let n = 0; n < 5; n += 1) await gov.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: `mala-${n}` }, contract: false });
    expect(((await lockedOf()) as { locked?: boolean }).locked).toBe(true);
    expect((await gov.call(gov.root, 'POST', `/api/admin/users/${maria}/unlock`)).status).toBe(200);
    expect(((await lockedOf()) as { locked?: boolean }).locked).toBe(false);
  });

  it('MEDIA-1 /trinity (EDGE-023-024): la clave temporal y revocar sesiones consumen un enlace de restablecimiento pendiente', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const seed = (id: string): void => {
      g!.api.db.prepare("INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at, consumed_at) VALUES (?, ?, ?, '2026-11-05T10:00:00.000Z', '2099-01-01T00:00:00.000Z', NULL)").run(id, maria, id.repeat(64).slice(0, 64));
    };
    const pending = (): number => g!.api.db.prepare("SELECT count(*) FROM password_reset_tokens WHERE consumed_at IS NULL").pluck().get() as number;
    seed('a');
    expect(pending()).toBe(1);
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/sessions/revoke`)).status).toBe(200);
    expect(pending()).toBe(0);
    seed('b');
    expect((await g.call(g.root, 'POST', `/api/admin/users/${maria}/password-reset`, await resetBody(g, maria))).status).toBe(200);
    expect(pending()).toBe(0);
  });

  it('la clave temporal sale una vez (no-store), sirve para entrar, cierra la sesion previa y no queda en auditoria ni logs', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const before = await g.api.login('maria.v');
    const res = await g.call(g.root, 'POST', `/api/admin/users/${maria}/password-reset`, await resetBody(g, maria));
    const { temporaryPassword } = res.json as { temporaryPassword: string };
    expect([res.status, res.headers['cache-control'], Object.keys(res.json as object)]).toEqual([200, 'no-store', ['temporaryPassword']]);
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(12);
    expect((await g.api.call('GET', '/api/auth/me', { cookie: before, contract: false })).status).toBe(401);
    expect((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: PASSWORDS['maria.v'] }, contract: false })).status).toBe(401);
    expect((await g.api.call('POST', '/api/auth/login', { body: { identifier: 'maria.v', password: temporaryPassword }, contract: false })).status).toBe(200);
    expect(auditDump(g)).not.toContain(temporaryPassword);
    expect(g.logs.join('\n')).not.toContain(temporaryPassword);
    expect(auditDump(g)).toContain('ADMIN_USER_PASSWORD_RESET');
  });

  it('una cuenta solo con Google responde 409 ERR-USR23-GOOGLE-ONLY', async () => {
    g = await bootGov();
    g.api.db.prepare("UPDATE users SET password_hash = '!no-password!' WHERE username = 'andres'").run();
    expect(problem(await g.call(g.root, 'POST', `/api/admin/users/${ref(g, 'andres')}/password-reset`, await resetBody(g, ref(g, 'andres'))))).toEqual({ status: 409, code: 'ERR-USR23-GOOGLE-ONLY' });
  });
});
