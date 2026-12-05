import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_COOKIE_PATTERN, ADMIN_SESSION_COOKIE, valueOf } from '../fixtures/admin-fixtures.ts';
import { bootEnv, loginAs, loginRoot, observable, onboard, problemCode, ROOT_IDENTITY, type Backend, type Env, type Resp } from '../fixtures/admin-delegates-011.ts';

/**
 * T3112..T3121 (021, Bloque O, [GH:#139]; anexo `admin-credentials-annex.md` APPROVED): acceso de administrador con usuario y contrasena por HTTP, sobre memoria y SQLite. Cubre alta con temporal
 * (una vez, `no-store`), acceso (credenciales invalidas indistinguibles, bloqueo 5/15 min, 429 por IP), cambio obligatorio con 403 `ERR-ADM21-PASSWORD-CHANGE-REQUIRED` en el resto (INV-021-011),
 * cambio voluntario que revoca otras sesiones, credencial del raiz solo con Google (DD-21-22), deshabilitar/reactivar (EDGE-021-029) y aislamiento de cookies (EDGE-021-028).
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, REQ-ADM21-013, REQ-ADM21-014, INV-021-009, INV-021-011, EDGE-021-025, EDGE-021-026, EDGE-021-027, EDGE-021-028, EDGE-021-029
 */
let env: Env | null = null;
afterEach(async () => {
  await env?.close();
  env = null;
});

const BACKENDS: readonly Backend[] = ['memory', 'sqlite'];
const NEW_PASSWORD = 'Nueva-clave-2026!';
const cookieOf = (r: Resp): string => {
  const raw = ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []).find((c) => c.startsWith(`${ADMIN_SESSION_COOKIE}=`));
  return `${ADMIN_SESSION_COOKIE}=${valueOf(raw)}`;
};
const create = (e: Env, cookie: string | null, username: string, role = 'OPERATOR'): Promise<Resp> => e.call('POST', '/api/admin/administrators', { cookie, body: { mode: 'PASSWORD', username, role } });
const login = (e: Env, username: string, password: string, ip?: string): Promise<Resp> => e.call('POST', '/api/admin/auth/password/login', { body: { username, password }, ...(ip === undefined ? {} : { ip }) });
const changePassword = (e: Env, cookie: string, currentPassword: string, newPassword: string): Promise<Resp> => e.call('POST', '/api/admin/session/password', { cookie, body: { currentPassword, newPassword } });
const tempOf = (r: Resp): string => (r.json as { temporaryPassword: string }).temporaryPassword;

describe.each(BACKENDS)('T3112 acceso de administrador con contrasena (%s)', (backend) => {
  it('[REQ-ADM21-010][INV-021-009] el alta con modo PASSWORD devuelve la temporal UNA vez con no-store y no la deja en logs ni auditoria', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const created = await create(env, root, 'Ana.Admin');
    expect(created.status).toBe(201);
    expect(String(created.headers['cache-control'])).toContain('no-store');
    const body = created.json as { adminId: string; username: string; role: string; temporaryPassword: string; mustChangePassword: boolean };
    expect(body).toMatchObject({ username: 'Ana.Admin', role: 'OPERATOR', mustChangePassword: true });
    expect(body.temporaryPassword.length).toBeGreaterThanOrEqual(10);
    // no sale por la lista ni en logs ni en la auditoria
    const list = await env.call('GET', '/api/admin/administrators', { cookie: root });
    expect(list.text).not.toContain(body.temporaryPassword);
    expect(JSON.stringify(list.json)).toContain('Ana.Admin');
    expect(env.logs.join('\n')).not.toContain(body.temporaryPassword);
    if (env.db !== null) expect(JSON.stringify(env.db.prepare('SELECT * FROM admin_audit_entries').all())).not.toContain(body.temporaryPassword);
  });

  it('[EDGE-021-027] el usuario duplicado (sin distinguir mayusculas) se rechaza; un rol que no concede el actor, tambien', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    expect((await create(env, root, 'ana.admin')).status).toBe(201);
    const dup = await create(env, root, 'ANA.ADMIN');
    expect([dup.status, problemCode(dup)]).toEqual([409, 'ERR-AUTH-USERNAME-TAKEN']);
    const bad = await create(env, root, 'x');
    expect([bad.status, problemCode(bad)]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
    const sa = await onboard(env, root, 'super@example.test', 'SUPER_ADMIN');
    const grant = await create(env, sa.cookie, 'otro.super', 'SUPER_ADMIN');
    expect([grant.status, problemCode(grant)]).toEqual([403, 'ERR-ADM11-GRANT-FORBIDDEN']);
    const op = await onboard(env, root, 'operador@example.test', 'OPERATOR');
    expect((await create(env, op.cookie, 'otro.admin')).status).toBe(403);
  });

  it('[REQ-ADM21-011][INV-021-011][REQ-ADM21-012] primer acceso: cookie, mustChangePassword, 403 en todo salvo cambiar la contrasena; el cambio libera el portal', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const temp = tempOf(await create(env, root, 'ana.admin'));
    const session = await login(env, 'Ana.Admin', temp);
    expect(session.status).toBe(200);
    expect(session.json).toEqual({ authenticated: true, mustChangePassword: true });
    expect(String(session.headers['cache-control'])).toContain('no-store');
    expect(cookieOf(session)).toMatch(ADMIN_COOKIE_PATTERN);
    const cookie = cookieOf(session);
    for (const [method, url] of [['GET', '/api/admin/session'], ['GET', '/api/admin/me'], ['GET', '/api/admin/registrations'], ['GET', '/api/admin/profile'], ['POST', '/api/admin/session/revoke-others']] as const) {
      const r = await env.call(method, url, { cookie });
      expect([method, url, r.status, problemCode(r)]).toEqual([method, url, 403, 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED']);
    }
    const weak = await changePassword(env, cookie, temp, 'corta');
    expect([weak.status, problemCode(weak)]).toEqual([422, 'ERR-AUTH-WEAK-PASSWORD']);
    const wrong = await changePassword(env, cookie, 'No-es-la-actual-1!', NEW_PASSWORD);
    expect([wrong.status, problemCode(wrong)]).toEqual([401, 'ERR-AUTH-INVALID-CREDENTIALS']);
    const changed = await changePassword(env, cookie, temp, NEW_PASSWORD);
    expect(changed.status).toBe(204);
    const rotated = cookieOf(changed);
    expect(rotated).not.toBe(cookie);
    expect((await env.call('GET', '/api/admin/session', { cookie: rotated })).status).toBe(200);
    expect(((await env.call('GET', '/api/admin/me', { cookie: rotated })).json as { role: string }).role).toBe('OPERATOR');
    // la temporal ya no entra; la nueva si y sin cambio obligatorio
    expect((await login(env, 'ana.admin', temp)).status).toBe(401);
    const again = await login(env, 'ana.admin', NEW_PASSWORD);
    expect(again.json).toEqual({ authenticated: true, mustChangePassword: false });
  });

  it('[REQ-ADM21-012][DD-21-23] el cambio voluntario exige la actual y revoca las demas sesiones y conserva la actual', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const temp = tempOf(await create(env, root, 'ana.admin'));
    const first = cookieOf(await login(env, 'ana.admin', temp));
    const firstChange = await changePassword(env, first, temp, NEW_PASSWORD);
    expect(firstChange.status).toBe(204);
    const firstRotated = cookieOf(firstChange);
    const second = cookieOf(await login(env, 'ana.admin', NEW_PASSWORD));
    expect((await env.call('GET', '/api/admin/session', { cookie: firstRotated })).status).toBe(200);
    const secondChange = await changePassword(env, second, NEW_PASSWORD, 'Otra-clave-2027#');
    expect(secondChange.status).toBe(204);
    const secondRotated = cookieOf(secondChange);
    expect((await env.call('GET', '/api/admin/session', { cookie: secondRotated })).status).toBe(200);
    expect((await env.call('GET', '/api/admin/session', { cookie: firstRotated })).status).toBe(404);
  });

  it('[H-TRINITY-021O BAJA-1] el cambio de contrasena rota el token de la sesion en curso: el viejo muere y la cookie nueva conserva las flags', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const temp = tempOf(await create(env, root, 'ana.admin'));
    const old = cookieOf(await login(env, 'ana.admin', temp));
    const changed = await changePassword(env, old, temp, NEW_PASSWORD);
    expect(changed.status).toBe(204);
    const raw = ([] as string[]).concat((changed.headers['set-cookie'] as string | string[] | undefined) ?? []).find((c) => c.startsWith(`${ADMIN_SESSION_COOKIE}=`)) ?? '';
    expect(raw).toMatch(/HttpOnly/i);
    expect(raw).toMatch(/SameSite=Strict/i);
    expect(raw).toMatch(/Max-Age=\d+/i);
    expect(raw).toMatch(/Path=/i);
    expect(cookieOf(changed)).not.toBe(old);
    expect((await env.call('GET', '/api/admin/session', { cookie: old })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/session', { cookie: cookieOf(changed) })).status).toBe(200);
  });

  it('[H-TRINITY-021O BAJA-2] un login con cookie previa del navegador invalida solo esa sesion; otras sesiones del usuario siguen', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const temp = tempOf(await create(env, root, 'ana.admin'));
    const a = cookieOf(await login(env, 'ana.admin', temp));
    const afterChange = await changePassword(env, a, temp, NEW_PASSWORD);
    const browser1 = cookieOf(afterChange);
    const other = cookieOf(await login(env, 'ana.admin', NEW_PASSWORD));
    const relogin = await env.call('POST', '/api/admin/auth/password/login', { cookie: browser1, body: { username: 'ana.admin', password: NEW_PASSWORD } });
    expect(relogin.status).toBe(200);
    expect((await env.call('GET', '/api/admin/session', { cookie: browser1 })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/session', { cookie: other })).status).toBe(200);
    expect((await env.call('GET', '/api/admin/session', { cookie: cookieOf(relogin) })).status).toBe(200);
  });

  it('[H-TRINITY-021O BAJA-3] la propiedad sobrante no se refleja en field (valor constante)', async () => {
    env = await bootEnv(backend);
    const r = await env.call('POST', '/api/admin/auth/password/login', { body: { username: 'ana.admin', password: 'x', '<img src=x>': 1 } });
    expect(r.status).toBe(422);
    expect(r.text).not.toContain('img');
  });

  it('[EDGE-021-025][INV-021-010] usuario inexistente, contrasena erronea y cuenta deshabilitada dan la MISMA respuesta', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const made = await create(env, root, 'ana.admin');
    const temp = tempOf(made);
    const adminId = (made.json as { adminId: string }).adminId;
    expect((await env.call('POST', `/api/admin/administrators/${adminId}/disable`, { cookie: root })).status).toBe(200);
    const unknown = observable(await login(env, 'nadie.existe', 'Cualquiera-1234!'));
    const wrong = observable(await login(env, 'ana.admin', 'Equivocada-1234!'));
    const disabled = observable(await login(env, 'ana.admin', temp));
    expect(unknown.status).toBe(401);
    expect(wrong).toEqual(unknown);
    expect(disabled).toEqual(unknown);
  });

  it('[H-RAMA-021O-02] un usuario con formato invalido responde igual que uno inexistente y NO se guarda (ni siquiera de 254 caracteres)', async () => {
    env = await bootEnv(backend);
    const unknown = observable(await login(env, 'nadie.existe', 'Cualquiera-1234!'));
    for (const bad of ['x', 'con espacio', 'raro!@#', 'a'.repeat(254)]) expect(observable(await login(env, bad, 'Cualquiera-1234!'))).toEqual(unknown);
    if (env.db !== null) {
      const rows = env.db.prepare('SELECT username_lower FROM admin_credential_attempts').all() as Array<{ username_lower: string }>;
      expect(rows.map((r) => r.username_lower)).toEqual(['nadie.existe']);
    }
  });

  it('[EDGE-021-026] 5 fallos en 15 min bloquean el usuario (429 con la clave correcta) y el limite por IP responde 429 sin escribir', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const temp = tempOf(await create(env, root, 'ana.admin'));
    for (let i = 0; i < 5; i += 1) expect((await login(env, 'ana.admin', 'Equivocada-1234!', '10.9.0.1')).status).toBe(401);
    const locked = await login(env, 'ana.admin', temp, '10.9.0.2');
    expect([locked.status, problemCode(locked)]).toEqual([429, 'ERR-AUTH-TOO-MANY-ATTEMPTS']);
    // 15 min despues el bloqueo vence
    env.at(16 * 60_000);
    expect((await login(env, 'ana.admin', temp, '10.9.0.3')).status).toBe(200);
    // limite por IP: 30 fallos de usuarios distintos desde una misma IP
    for (let i = 0; i < 30; i += 1) await login(env, `inexistente${i}`, 'Equivocada-1234!', '10.9.9.9');
    const ipBlocked = await login(env, 'ana.admin', temp, '10.9.9.9');
    expect([ipBlocked.status, problemCode(ipBlocked)]).toEqual([429, 'ERR-RATE-LIMITED']);
    expect(Number(ipBlocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('[REQ-ADM21-014][EDGE-021-029] deshabilitar revoca sesiones de inmediato; reactivar conserva el cambio pendiente; los delegados de Google siguen por su ruta', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const made = await create(env, root, 'ana.admin');
    const adminId = (made.json as { adminId: string }).adminId;
    const cookie = cookieOf(await login(env, 'ana.admin', tempOf(made)));
    const off = await env.call('POST', `/api/admin/administrators/${adminId}/disable`, { cookie: root });
    expect([off.status, (off.json as { status: string }).status]).toEqual([200, 'DISABLED']);
    expect(JSON.stringify(off.json)).not.toContain('password');
    expect((await env.call('DELETE', '/api/admin/session', { cookie })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/me', { cookie })).status).toBe(404);
    const twice = await env.call('POST', `/api/admin/administrators/${adminId}/disable`, { cookie: root });
    expect(twice.status).toBe(409);
    const on = await env.call('POST', `/api/admin/administrators/${adminId}/reactivate`, { cookie: root });
    expect([on.status, (on.json as { status: string; mustChangePassword: boolean }).status, (on.json as { mustChangePassword: boolean }).mustChangePassword]).toEqual([200, 'ACTIVE', true]);
    const back = await login(env, 'ana.admin', tempOf(made));
    expect(back.json).toEqual({ authenticated: true, mustChangePassword: true });
    const self = await env.call('POST', `/api/admin/administrators/${adminId}/disable`, { cookie: cookieOf(back) });
    expect(self.status).toBe(403); // sin rol de SUPER_ADMIN ni con cambio pendiente
  });

  it('[REQ-ADM21-013][DD-21-22] solo el raiz con sesion de Google crea su credencial; otro SUPER_ADMIN y las sesiones por contrasena reciben 403; el raiz conserva Google', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const sa = await onboard(env, root, 'super@example.test', 'SUPER_ADMIN');
    const other = await env.call('POST', '/api/admin/me/credential', { cookie: sa.cookie, body: { username: 'super.user' } });
    expect([other.status, problemCode(other)]).toEqual([403, 'ERR-ADM11-ROLE-NOT-AUTHORIZED']);
    const made = await create(env, root, 'ana.admin', 'SUPER_ADMIN');
    const byPassword = cookieOf(await login(env, 'ana.admin', tempOf(made)));
    expect((await env.call('POST', '/api/admin/me/credential', { cookie: byPassword, body: { username: 'otra' } })).status).toBe(403);
    const mine = await env.call('POST', '/api/admin/me/credential', { cookie: root, body: { username: 'raiz.admin' } });
    expect(mine.status).toBe(201);
    expect(String(mine.headers['cache-control'])).toContain('no-store');
    const twice = await env.call('POST', '/api/admin/me/credential', { cookie: root, body: { username: 'raiz.dos' } });
    expect(twice.status).toBe(409);
    const rootPassword = await login(env, 'raiz.admin', tempOf(mine));
    expect(rootPassword.status).toBe(200);
    const rootCookie = cookieOf(rootPassword);
    const rootChange = await changePassword(env, rootCookie, tempOf(mine), NEW_PASSWORD);
    expect(rootChange.status).toBe(204);
    // mismo admin_id y rol raiz con la sesion por contrasena; la de Google sigue viva hasta el cambio (que revoca las demas, tambien las de Google)
    const me = (await env.call('GET', '/api/admin/me', { cookie: cookieOf(rootChange) })).json as { adminId: string; isRoot: boolean; role: string };
    const googleMe = (await loginAs(env, ROOT_IDENTITY)).cookie;
    const meGoogle = (await env.call('GET', '/api/admin/me', { cookie: googleMe })).json as { adminId: string };
    expect([me.isRoot, me.role, me.adminId]).toEqual([true, 'SUPER_ADMIN', meGoogle.adminId]);
  });

  it('[EDGE-021-028][INV-ADM9-002] la cookie de usuario no autentica las rutas del delta y la de administracion no autentica /api/account/*', async () => {
    env = await bootEnv(backend);
    const root = await loginRoot(env);
    const made = await create(env, root, 'ana.admin');
    const cookie = cookieOf(await login(env, 'ana.admin', tempOf(made)));
    for (const [method, url] of [['POST', '/api/admin/session/password'], ['POST', '/api/admin/me/credential'], ['GET', '/api/admin/profile'], ['POST', '/api/admin/session/revoke-others']] as const) {
      const r = await env.call(method, url, { cookie: 'argos_session=intruso', body: method === 'POST' ? {} : undefined });
      expect([method, url, r.status, r.text]).toEqual([method, url, 404, 'Not Found']);
    }
    const account = await env.call('GET', '/api/pets', { cookie });
    expect(account.status).toBe(401);
  });
});
