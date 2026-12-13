import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, addHours, auditDump, bootGov, problem, setNow, type Gov } from '../../fixtures/admin-governance-015.ts';
import { PASSWORDS } from '../../fixtures/application-harness.ts';

/**
 * T3579 (Feature 023, Bloque C, [GH:#164]; contratos auth-registration 0.5.0, admin-users 0.1.2 y admin-governance 0.4.1, APPROVED por Neo, T3825/T3826/T3827): cambio forzado de la clave temporal
 * (`users.must_change_password`, sesion restringida, caducidad de 24 h, `changeTemporaryPassword`) y step-up `reset_password` de `adminResetUserPassword` (un solo uso, ligado a la cuenta y a la accion).
 * REQ-USR23-009, REQ-USR23-010, INV-023-001, INV-ADM15-004.
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});

const GENERIC_403 = { status: 403, code: undefined };
const NEW_PASSWORD = 'Definitiva2026#';
const ref = (h: Gov, username: string): string => (h.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
const flag = (h: Gov, username: string): { must_change_password: number; temporary_password_issued_at: string | null } =>
  h.api.db.prepare('SELECT must_change_password, temporary_password_issued_at FROM users WHERE username = ?').get(username) as { must_change_password: number; temporary_password_issued_at: string | null };

async function grantFor(h: Gov, targetId: string, action = 'reset_password'): Promise<string> {
  const r = await h.call(h.root, 'POST', '/api/admin/governance/step-up', { action, targetId });
  expect(r.status, 'step-up').toBe(200);
  return (r.json as { grantId: string }).grantId;
}
const reset = async (h: Gov, userRef: string, body?: unknown) => h.call(h.root, 'POST', `/api/admin/users/${userRef}/password-reset`, body);
/** Emite la clave temporal de maria.v (con grant) y devuelve la clave en claro. */
async function issueTemporary(h: Gov): Promise<string> {
  const maria = ref(h, 'maria.v');
  const res = await reset(h, maria, { stepUpGrantId: await grantFor(h, maria) });
  expect(res.status).toBe(200);
  return (res.json as { temporaryPassword: string }).temporaryPassword;
}
const loginOf = (h: Gov, password: string, identifier = 'maria.v') => h.api.call('POST', '/api/auth/login', { body: { identifier, password }, contract: false });
const cookieOf = (res: { headers: Record<string, unknown> }): string => ([] as string[]).concat(res.headers['set-cookie'] as string | string[])[0]!.split(';')[0]!;
const post = (h: Gov, url: string, cookie: string, body?: unknown) => h.api.call('POST', url, { cookie, body, contract: false });

describe('step-up reset_password de adminResetUserPassword [admin-users 0.1.2, admin-governance 0.4.1]', () => {
  it('sin cuerpo, sin stepUpGrantId o con campos extra: 422 y la clave de la cuenta no cambia', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    expect(problem(await reset(g, maria)).status).toBe(422);
    expect(problem(await reset(g, maria, {})).status).toBe(422);
    expect(problem(await reset(g, maria, { stepUpGrantId: await grantFor(g, maria), extra: 1 })).status).toBe(422);
    expect((await loginOf(g, PASSWORDS['maria.v']!)).status).toBe(200);
    expect(flag(g, 'maria.v').must_change_password).toBe(0);
  });

  it('con un grant de otra accion (deactivate_user), de otra cuenta o inexistente: 403 generico sin codigo y sin clave nueva', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const otherAction = await grantFor(g, maria, 'deactivate_user');
    const otherAccount = await grantFor(g, ref(g, 'andres'));
    for (const stepUpGrantId of [otherAction, otherAccount, 'x'.repeat(12)]) expect(problem(await reset(g, maria, { stepUpGrantId }))).toEqual(GENERIC_403);
    expect(flag(g, 'maria.v').must_change_password).toBe(0);
    expect((await loginOf(g, PASSWORDS['maria.v']!)).status).toBe(200);
  });

  it('el grant es de UN solo uso: el segundo restablecimiento con el mismo grant es 403', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const grantId = await grantFor(g, maria);
    expect((await reset(g, maria, { stepUpGrantId: grantId })).status).toBe(200);
    expect(problem(await reset(g, maria, { stepUpGrantId: grantId }))).toEqual(GENERIC_403);
  });

  it('un grant reset_password no sirve para la baja y un grant de otra accion se rechaza sin quemarlo', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const grantId = await grantFor(g, maria);
    const deactivate = await g.call(g.root, 'POST', `/api/admin/users/${maria}/deactivate`, { stepUpGrantId: grantId, confirm: true, confirmUsername: 'maria.v', reason: 'ABUSE' });
    expect(problem(deactivate)).toEqual(GENERIC_403);
    expect((await reset(g, maria, { stepUpGrantId: grantId })).status).toBe(200); // el grant no se quemo en el intento ajeno
  });

  it('el step-up reset_password de una cuenta inexistente es 404 uniforme y la auditoria usa seudonimo, no el id', async () => {
    g = await bootGov();
    expect((await g.call(g.root, 'POST', '/api/admin/governance/step-up', { action: 'reset_password', targetId: '11111111-1111-4111-8111-111111111111' })).status).toBe(404);
    const maria = ref(g, 'maria.v');
    await grantFor(g, maria);
    expect(auditDump(g)).not.toContain(maria);
  });

  it('un administrador que no es la raiz recibe 403 de rol aunque otro emita el grant', async () => {
    g = await bootGov();
    const maria = ref(g, 'maria.v');
    const grantId = await grantFor(g, maria);
    const operator = await addAdmin(g, 'OPERATOR', 'op');
    expect(problem(await g.call(operator, 'POST', `/api/admin/users/${maria}/password-reset`, { stepUpGrantId: grantId }))).toEqual({ status: 403, code: 'ERR-ADM11-ROLE-NOT-AUTHORIZED' });
  });
});

describe('cambio forzado de la clave temporal [auth-registration 0.5.0, T3579]', () => {
  it('el restablecimiento marca must_change_password y la hora de emision; la clave temporal no queda en auditoria ni logs', async () => {
    g = await bootGov();
    expect(flag(g, 'maria.v')).toEqual({ must_change_password: 0, temporary_password_issued_at: null });
    const temporary = await issueTemporary(g);
    expect(flag(g, 'maria.v')).toEqual({ must_change_password: 1, temporary_password_issued_at: expect.any(String) });
    expect(auditDump(g)).not.toContain(temporary);
    expect(g.logs.join('\n')).not.toContain(temporary);
  });

  it('el login con la clave temporal responde 200 no-store con passwordChangeRequired: true; el login normal no lo trae', async () => {
    g = await bootGov();
    const normal = await loginOf(g, PASSWORDS['andres']!, 'andres');
    expect(normal.status).toBe(200);
    expect((normal.json as Record<string, unknown>)['passwordChangeRequired']).toBeUndefined();
    const temporary = await issueTemporary(g);
    const res = await loginOf(g, temporary);
    expect([res.status, res.headers['cache-control'], (res.json as Record<string, unknown>)['passwordChangeRequired']]).toEqual([200, 'no-store', true]);
    expect(res.text).not.toContain(temporary);
  });

  it('la sesion restringida solo permite changeTemporaryPassword y el cierre de sesion; el resto responde 403 ERR-ACC-FORBIDDEN', async () => {
    g = await bootGov();
    const cookie = cookieOf(await loginOf(g, await issueTemporary(g)));
    for (const [method, url, body] of [
      ['GET', '/api/auth/me', undefined],
      ['GET', '/api/pets', undefined],
      ['PATCH', '/api/account/profile', { displayName: 'Otra' }],
      ['POST', '/api/account/password', { currentPassword: 'x', newPassword: NEW_PASSWORD }],
      ['POST', '/api/account/deletion', {}],
    ] as const) {
      const res = await g.api.call(method, url, { cookie, body, contract: false });
      expect(problem(res), `${method} ${url}`).toEqual({ status: 403, code: 'ERR-ACC-FORBIDDEN' });
    }
    expect((await post(g, '/api/auth/logout', cookie)).status).toBe(204);
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: NEW_PASSWORD })).status).toBe(401);
  });

  it('changeTemporaryPassword: 204 sin pedir la actual, limpia el flag, invalida la temporal, deja la sesion normal y revoca las demas', async () => {
    g = await bootGov();
    const temporary = await issueTemporary(g);
    const first = cookieOf(await loginOf(g, temporary));
    const second = cookieOf(await loginOf(g, temporary));
    const res = await post(g, '/api/account/password/temporary', first, { newPassword: NEW_PASSWORD });
    expect([res.status, res.headers['cache-control']]).toEqual([204, 'no-store']);
    expect(flag(g, 'maria.v').must_change_password).toBe(0);
    expect((await g.api.call('GET', '/api/auth/me', { cookie: first, contract: false })).status).toBe(200); // ya no es restringida
    expect((await g.api.call('GET', '/api/auth/me', { cookie: second, contract: false })).status).toBe(401); // las demas se revocan
    expect((await loginOf(g, temporary)).status).toBe(401); // la temporal queda invalidada
    const fresh = await loginOf(g, NEW_PASSWORD);
    expect([fresh.status, (fresh.json as Record<string, unknown>)['passwordChangeRequired']]).toEqual([200, undefined]);
    expect(auditDump(g)).not.toContain(NEW_PASSWORD);
    expect(g.logs.join('\n')).not.toContain(NEW_PASSWORD);
  });

  it('changeTemporaryPassword rechaza una sesion normal (403), la contrasena debil o igual a la temporal y los campos extra (422); sin sesion 401', async () => {
    g = await bootGov();
    const normal = await g.api.login('andres');
    expect(problem(await post(g, '/api/account/password/temporary', normal, { newPassword: NEW_PASSWORD }))).toEqual({ status: 403, code: 'ERR-ACC-FORBIDDEN' });
    expect((await g.api.call('POST', '/api/account/password/temporary', { body: { newPassword: NEW_PASSWORD }, contract: false })).status).toBe(401);
    const temporary = await issueTemporary(g);
    const cookie = cookieOf(await loginOf(g, temporary));
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: 'corta' }))).toEqual({ status: 422, code: 'ERR-AUTH-WEAK-PASSWORD' });
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: temporary })).status).toBe(422);
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: NEW_PASSWORD, currentPassword: temporary })).status).toBe(422);
    expect(problem(await post(g, '/api/account/password/temporary', cookie, {})).status).toBe(422);
    expect(flag(g, 'maria.v').must_change_password).toBe(1); // ningun intento fallido la limpia
  });

  it('caducidad de 24 h: pasada la hora de emision + 24 h el login es el 401 uniforme y la sesion restringida cae', async () => {
    g = await bootGov();
    const temporary = await issueTemporary(g);
    const issued = flag(g, 'maria.v').temporary_password_issued_at!;
    setNow(g, addHours(issued, 23.9));
    const late = await loginOf(g, temporary); // 23,9 h: aun vigente
    expect(late.status).toBe(200);
    const cookie = cookieOf(late);
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: 'Corta1!' })).status).toBe(422); // la sesion restringida sigue viva
    setNow(g, addHours(issued, 24));
    expect(problem(await loginOf(g, temporary))).toEqual({ status: 401, code: 'ERR-AUTH-INVALID-CREDENTIALS' });
    expect(problem(await post(g, '/api/account/password/temporary', cookie, { newPassword: NEW_PASSWORD })).status).toBe(401);
    expect(flag(g, 'maria.v').must_change_password).toBe(1);
  });

  it('un nuevo restablecimiento renueva la emision (vuelve a valer 24 h)', async () => {
    g = await bootGov();
    const first = await issueTemporary(g);
    const issuedFirst = flag(g, 'maria.v').temporary_password_issued_at!;
    g.api.db.prepare("UPDATE users SET temporary_password_issued_at = ? WHERE username = 'maria.v'").run(addHours(issuedFirst, -25)); // emision antigua: la primera ya vencio
    expect((await loginOf(g, first)).status).toBe(401);
    const second = await issueTemporary(g);
    expect((await loginOf(g, second)).status).toBe(200);
    expect(flag(g, 'maria.v').temporary_password_issued_at).not.toBe(addHours(issuedFirst, -25));
  });
});
