import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_SESSION_COOKIE, valueOf } from '../fixtures/admin-fixtures.ts';
import { bootEnv, loginAs, loginRoot, onboard, problemCode, ROOT_IDENTITY, type Backend, type Env, type Resp } from '../fixtures/admin-delegates-011.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { jpegOf, pngOf } from '../fixtures/user-avatar-011.ts';

/**
 * T3134..T3139 (021, Bloque I-bis, [GH:#139]; spec 021-ter, esquema `admin-profile`): `GET`/`PUT /api/admin/profile` (404 uniforme con `argos_session`, 403 sin origen propio, 428 sin `If-Match`, 412
 * obsoleto, 422 con campos extra como `adminId`, sin fila = 200 por defecto, auditoria sin valores, el nombre no aparece en `/administrators`), foto propia (JPEG/PNG/WebP <= 512 KiB cuadrada 64..1024,
 * 413/415/422/429, `GET` solo de la sesion con `nosniff` y `private`, `DELETE` idempotente, clave en el prefijo `admins/` y nunca en respuestas, sin huerfanos) y `POST /api/admin/session/revoke-others`.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, REQ-ADM21-009, INV-021-012, INV-021-013, EDGE-021-030, EDGE-021-031, EDGE-021-032
 */
let env: Env | null = null;
let storage: ControlledStorage;
afterEach(async () => {
  await env?.close();
  env = null;
});

const BACKENDS: readonly Backend[] = ['memory', 'sqlite'];
const boot = (backend: Backend): Promise<Env> => {
  storage = new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z'));
  return bootEnv(backend, { media: { storage, limits: DEFAULT_LIMITS } });
};
const etagOf = (r: Resp): string => String(r.headers['etag']);
const getProfile = (e: Env, cookie: string | null): Promise<Resp> => e.call('GET', '/api/admin/profile', { cookie });
const putProfile = (e: Env, cookie: string | null, body: unknown, ifMatch?: string, extra: Record<string, string> = {}): Promise<Resp> =>
  e.call('PUT', '/api/admin/profile', { cookie, body, headers: { ...(ifMatch === undefined ? {} : { 'if-match': ifMatch }), ...extra } });
const PREFS = { language: 'es', timeZone: 'America/Bogota', notifyPendingRegistrations: false, notifyOpenDisputes: true };
const putAvatar = (e: Env, cookie: string | null, bytes: Uint8Array, type = 'image/jpeg'): Promise<Resp> => e.call('PUT', '/api/admin/profile/avatar', { cookie, raw: bytes, headers: { 'content-type': type } });
const sessionCookie = (r: Resp): string => `${ADMIN_SESSION_COOKIE}=${valueOf(([] as string[]).concat((r.headers['set-cookie'] as string[]) ?? []).find((c) => c.startsWith(`${ADMIN_SESSION_COOKIE}=`)))}`;

describe.each(BACKENDS)('T3134 perfil propio editable (%s)', (backend) => {
  it('[EDGE-021-031][INV-021-012] sin fila: 200 con valores por defecto, ETag y SIN adminId; los tres roles leen solo el propio', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const r = await getProfile(env, root);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      displayName: null,
      email: 'admin.uno@example.test',
      role: 'SUPER_ADMIN',
      isRoot: true,
      avatarVersion: null,
      preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true },
      authMethods: { google: true, password: false },
    });
    expect(String(r.headers['cache-control'])).toContain('no-store');
    expect(etagOf(r)).toMatch(/^"[a-f0-9]{32}"$/);
    expect(r.text).not.toContain('adminId');
    for (const role of ['OPERATOR', 'SUPPORT']) {
      const other = await onboard(env, root, `${role.toLowerCase()}@example.test`, role);
      const own = await getProfile(env, other.cookie);
      expect([own.status, (own.json as { role: string; isRoot: boolean }).role, (own.json as { isRoot: boolean }).isRoot]).toEqual([200, role, false]);
    }
  });

  it('[EDGE-021-032][REQ-ADM21-005] PUT: 428 sin If-Match, 422 mal formado/campos extra/vacio, 412 obsoleto, y el primer PUT crea la fila', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const initial = etagOf(await getProfile(env, root));
    const missing = await putProfile(env, root, { displayName: 'Laura' });
    expect([missing.status, problemCode(missing)]).toEqual([428, 'ERR-ADM21-PRECONDITION-REQUIRED']);
    for (const [body, field] of [
      [{ adminId: '00000000-0000-4000-8000-000000000001', displayName: 'x' }, 'body'],
      [{ email: 'a@b.co' }, 'body'],
      [{ role: 'SUPPORT' }, 'body'],
      [{ avatarVersion: 3 }, 'body'],
      [{}, 'body'],
      [{ displayName: '<b>x</b>' }, 'displayName'],
      [{ displayName: '   ' }, 'displayName'],
      [{ displayName: 'x'.repeat(61) }, 'displayName'],
      [{ displayName: 'a\u0007b' }, 'displayName'],
      [{ displayName: 'Ana\u202Eorez' }, 'displayName'],
      [{ displayName: 'Ana\u200Bperez' }, 'displayName'],
      [{ displayName: 'Ana\u0085perez' }, 'displayName'],
      [{ displayName: 'Ana\u2066perez' }, 'displayName'],
      [{ displayName: 'Ana\uFEFFperez' }, 'displayName'],
      [{ preferences: { ...PREFS, timeZone: 'Mars/Olympus' } }, 'timeZone'],
      [{ preferences: { ...PREFS, language: 'en' } }, 'language'],
      [{ preferences: { language: 'es', timeZone: null, notifyOpenDisputes: true } }, 'notifyPendingRegistrations'],
      [{ preferences: { ...PREFS, extra: true } }, 'preferences'],
    ] as const) {
      const r = await putProfile(env, root, body, initial);
      expect([JSON.stringify(body), r.status, problemCode(r)]).toEqual([JSON.stringify(body), 422, 'ERR-SCHEMA-VALIDATION-FAILED']);
      expect((r.json as { field?: string }).field).toBe(field);
    }
    expect((await putProfile(env, root, { displayName: 'Laura' }, 'no-es-un-etag')).status).toBe(422);
    const stale = await putProfile(env, root, { displayName: 'Laura' }, '"abcdefgh12345678abcdefgh12345678"');
    expect([stale.status, problemCode(stale)]).toEqual([412, 'ERR-ADM11-PRECONDITION-FAILED']);
    // nada se escribio: sigue por defecto y con el mismo ETag
    expect(etagOf(await getProfile(env, root))).toBe(initial);
    const ok = await putProfile(env, root, { displayName: '  Laura Gómez  ', preferences: PREFS }, initial);
    expect(ok.status).toBe(200);
    expect(ok.json).toMatchObject({ displayName: 'Laura Gómez', preferences: PREFS });
    expect(etagOf(ok)).not.toBe(initial);
    // reemplazo parcial: solo preferencias; luego borrar el nombre con null
    const prefsOnly = await putProfile(env, root, { preferences: { ...PREFS, notifyOpenDisputes: false } }, etagOf(ok));
    expect(prefsOnly.json).toMatchObject({ displayName: 'Laura Gómez', preferences: { notifyOpenDisputes: false } });
    const cleared = await putProfile(env, root, { displayName: null }, etagOf(prefsOnly));
    expect((cleared.json as { displayName: string | null }).displayName).toBeNull();
    // con la version vieja: 412
    expect((await putProfile(env, root, { displayName: 'Otra' }, etagOf(ok))).status).toBe(412);
  });

  it('[EDGE-021-032] dos PUT concurrentes con el mismo ETag: solo uno gana (200) y el otro recibe 412', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const etag = etagOf(await getProfile(env, root));
    const results = await Promise.all([putProfile(env, root, { displayName: 'Uno' }, etag), putProfile(env, root, { displayName: 'Dos' }, etag)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 412]);
  });

  it('[INV-021-012] el nombre no sale a otros administradores, ni a la lista, ni a logs ni a la auditoria; cada administrador escribe solo el suyo', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const op = await onboard(env, root, 'operador@example.test', 'OPERATOR');
    const etag = etagOf(await getProfile(env, root));
    await putProfile(env, root, { displayName: 'Nombre Secreto Raíz' }, etag);
    const opEtag = etagOf(await getProfile(env, op.cookie));
    const opSaved = await putProfile(env, op.cookie, { displayName: 'Operadora Ana' }, opEtag);
    expect(opSaved.status).toBe(200);
    // el del operador no se ve en el raiz y viceversa
    expect(((await getProfile(env, root)).json as { displayName: string }).displayName).toBe('Nombre Secreto Raíz');
    expect(((await getProfile(env, op.cookie)).json as { displayName: string }).displayName).toBe('Operadora Ana');
    const list = await env.call('GET', '/api/admin/administrators', { cookie: root });
    expect(list.text).not.toContain('Operadora Ana');
    expect(list.text).not.toContain('Nombre Secreto');
    expect(env.logs.join('\n')).not.toContain('Nombre Secreto');
    if (env.db !== null) {
      const audit = JSON.stringify(env.db.prepare('SELECT * FROM admin_audit_entries').all());
      expect(audit).not.toContain('Secreto');
      expect(audit).toContain('ADMIN_PROFILE_UPDATED');
    }
  });

  it('[REQ-ADM21-003] precedencia: el nombre propio de /api/admin/me sale de admin_profiles', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    await putProfile(env, root, { displayName: 'Perfil Propio' }, etagOf(await getProfile(env, root)));
    const me = await env.call('GET', '/api/admin/me', { cookie: root });
    expect((me.json as { displayName?: string }).displayName).toBe('Perfil Propio');
  });

  it('[REQ-ADM21-009][EDGE-021-030] argos_session da el 404 uniforme; sin origen propio, 403; sin X-Argos-Request, 403', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    for (const [method, url] of [['GET', '/api/admin/profile'], ['PUT', '/api/admin/profile'], ['GET', '/api/admin/profile/avatar'], ['PUT', '/api/admin/profile/avatar'], ['DELETE', '/api/admin/profile/avatar'], ['POST', '/api/admin/session/revoke-others']] as const) {
      const r = await env.call(method, url, { cookie: 'argos_session=intruso', body: method === 'PUT' ? {} : undefined });
      expect([method, url, r.status, r.text]).toEqual([method, url, 404, 'Not Found']);
    }
    const foreign = await putProfile(env, root, { displayName: 'X' }, etagOf(await getProfile(env, root)), { origin: 'https://evil.example' });
    expect([foreign.status, problemCode(foreign)]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    const noCsrf = await env.call('PUT', '/api/admin/profile', { cookie: root, body: { displayName: 'X' }, csrf: false, headers: { 'if-match': etagOf(await getProfile(env, root)) } });
    expect(noCsrf.status).toBe(403);
  });
});

describe.each(BACKENDS)('T3136 foto propia del administrador (%s)', (backend) => {
  it('[REQ-ADM21-006][INV-021-013] subir, leer con nosniff/private, versionar, reemplazar sin huerfanos y borrar de forma idempotente; la clave vive en admins/ y nunca sale', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const adminId = ((await env.call('GET', '/api/admin/session', { cookie: root })).json as { adminId: string }).adminId;
    const first = await putAvatar(env, root, jpegOf(128, 128));
    expect([first.status, first.json]).toEqual([200, { avatarVersion: 1 }]);
    expect(first.text).not.toContain('admins/');
    const keys = await storage.keys('admins/');
    expect(keys).toHaveLength(1);
    expect(keys[0]).toMatch(new RegExp(`^admins/${adminId}/avatar/[0-9a-f-]{36}$`));
    const read = await env.call('GET', '/api/admin/profile/avatar?v=1', { cookie: root });
    expect([read.status, read.headers['content-type'], read.headers['x-content-type-options'], String(read.headers['cache-control'])]).toEqual([200, 'image/jpeg', 'nosniff', 'private, max-age=300']);
    expect(String(read.headers['vary'])).toContain('Cookie');
    expect(String((await env.call('GET', '/api/admin/profile/avatar?v=9', { cookie: root })).headers['cache-control'])).toBe('private, no-cache');
    expect(((await getProfile(env, root)).json as { avatarVersion: number }).avatarVersion).toBe(1);
    expect(((await env.call('GET', '/api/admin/me', { cookie: root })).json as { avatarVersion: number }).avatarVersion).toBe(1);
    expect((await env.call('GET', '/api/admin/me/avatar?v=1', { cookie: root })).status).toBe(200);
    // reemplazo: version 2 y un solo objeto vivo
    const second = await putAvatar(env, root, pngOf(256, 256), 'image/png');
    expect(second.json).toEqual({ avatarVersion: 2 });
    expect(await storage.keys('admins/')).toHaveLength(1);
    expect((await env.call('GET', '/api/admin/profile/avatar?v=2', { cookie: root })).headers['content-type']).toBe('image/png');
    // borrar: 204 idempotente, 404 despues, y no queda objeto
    expect((await env.call('DELETE', '/api/admin/profile/avatar', { cookie: root })).status).toBe(204);
    expect((await env.call('DELETE', '/api/admin/profile/avatar', { cookie: root })).status).toBe(204);
    const gone = await env.call('GET', '/api/admin/profile/avatar', { cookie: root });
    expect([gone.status, problemCode(gone)]).toEqual([404, 'ERR-PRF11-AVATAR-NOT-FOUND']);
    expect(await storage.keys('admins/')).toHaveLength(0);
    expect(((await getProfile(env, root)).json as { avatarVersion: number | null }).avatarVersion).toBeNull();
    // subir de nuevo no baja la version
    expect((await putAvatar(env, root, jpegOf(128, 128))).json).toEqual({ avatarVersion: 3 });
  });

  it('[REQ-ADM21-006] 413, 415 (tipo declarado distinto de la firma, firma desconocida) y 422 (no cuadrada, fuera de rango); no se guarda nada', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const big = new Uint8Array(524_289);
    big.set(jpegOf(128, 128));
    expect((await putAvatar(env, root, big)).status).toBe(413);
    expect((await putAvatar(env, root, jpegOf(128, 128), 'image/png')).status).toBe(415);
    expect((await putAvatar(env, root, new TextEncoder().encode('no soy una imagen'), 'image/jpeg')).status).toBe(415);
    const wide = await putAvatar(env, root, jpegOf(200, 100));
    expect([wide.status, problemCode(wide)]).toEqual([422, 'ERR-PRF11-AVATAR-INVALID-IMAGE']);
    expect((await putAvatar(env, root, jpegOf(32, 32))).status).toBe(422);
    expect((await putAvatar(env, root, jpegOf(2048, 2048))).status).toBe(422);
    expect(await storage.keys('admins/')).toHaveLength(0);
    expect(((await getProfile(env, root)).json as { avatarVersion: number | null }).avatarVersion).toBeNull();
  });

  it('[INV-021-012] un administrador no lee ni borra la foto de otro; las subidas tienen limite por administrador (429)', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const op = await onboard(env, root, 'operador@example.test', 'OPERATOR');
    expect((await putAvatar(env, root, jpegOf(128, 128))).status).toBe(200);
    expect((await env.call('GET', '/api/admin/profile/avatar', { cookie: op.cookie })).status).toBe(404);
    expect((await env.call('DELETE', '/api/admin/profile/avatar', { cookie: op.cookie })).status).toBe(204);
    expect(await storage.keys('admins/')).toHaveLength(1); // la del raiz sigue
    let last = 200;
    for (let i = 0; i < 10; i += 1) last = (await putAvatar(env, op.cookie, jpegOf(128, 128))).status;
    expect(last).toBe(200);
    const limited = await putAvatar(env, op.cookie, jpegOf(128, 128));
    expect([limited.status, problemCode(limited)]).toEqual([429, 'ERR-RATE-LIMITED']);
    // el limite del operador no afecta al raiz
    expect((await putAvatar(env, root, jpegOf(128, 128))).status).toBe(200);
  });

  it('[REQ-ADM21-006] almacenamiento caido = error de servicio y no queda fila ni objeto huerfano', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    storage.down = true;
    const down = await putAvatar(env, root, jpegOf(128, 128));
    expect(down.status).toBeGreaterThanOrEqual(500);
    storage.down = false;
    expect(await storage.keys('admins/')).toHaveLength(0);
    expect(((await getProfile(env, root)).json as { avatarVersion: number | null }).avatarVersion).toBeNull();
  });
});

describe.each(BACKENDS)('T3138 cerrar mis otras sesiones (%s)', (backend) => {
  it('[REQ-ADM21-007][INV-021-005] revoca solo las otras del mismo administrador, conserva la actual, no toca a otros, es idempotente y audita solo el conteo', async () => {
    env = await boot(backend);
    const a = await loginAs(env, ROOT_IDENTITY);
    const b = await loginAs(env, ROOT_IDENTITY);
    const c = await loginAs(env, ROOT_IDENTITY);
    const op = await onboard(env, a.cookie, 'operador@example.test', 'OPERATOR');
    expect((await env.call('POST', '/api/admin/session/revoke-others', { cookie: a.cookie })).json).toEqual({ revoked: 2 });
    expect((await env.call('GET', '/api/admin/session', { cookie: a.cookie })).status).toBe(200);
    expect((await env.call('GET', '/api/admin/session', { cookie: b.cookie })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/session', { cookie: c.cookie })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/session', { cookie: op.cookie })).status).toBe(200);
    expect((await env.call('POST', '/api/admin/session/revoke-others', { cookie: a.cookie })).json).toEqual({ revoked: 0 });
    // origen ajeno: 403 sin revocar
    const d = await loginAs(env, ROOT_IDENTITY);
    const foreign = await env.call('POST', '/api/admin/session/revoke-others', { cookie: a.cookie, headers: { origin: 'https://evil.example' } });
    expect([foreign.status, problemCode(foreign)]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
    expect((await env.call('GET', '/api/admin/session', { cookie: d.cookie })).status).toBe(200);
    if (env.db !== null) {
      const rows = env.db.prepare("SELECT object_ref FROM admin_audit_entries WHERE action = 'ADMIN_OTHER_SESSIONS_REVOKED' ORDER BY occurred_at").all() as Array<{ object_ref: string }>;
      expect(rows.map((r) => r.object_ref)).toEqual(['2', '0']);
    }
  });

  it('[REQ-ADM21-007] con una cuenta por contraseña tambien conserva la actual y revoca las demas', async () => {
    env = await boot(backend);
    const root = await loginRoot(env);
    const made = await env.call('POST', '/api/admin/administrators', { cookie: root, body: { mode: 'PASSWORD', username: 'ana.admin', role: 'OPERATOR' } });
    const temp = (made.json as { temporaryPassword: string }).temporaryPassword;
    const first = sessionCookie(await env.call('POST', '/api/admin/auth/password/login', { body: { username: 'ana.admin', password: temp } }));
    expect((await env.call('POST', '/api/admin/session/password', { cookie: first, body: { currentPassword: temp, newPassword: 'Nueva-clave-2026!' } })).status).toBe(204);
    const second = sessionCookie(await env.call('POST', '/api/admin/auth/password/login', { body: { username: 'ana.admin', password: 'Nueva-clave-2026!' } }));
    expect((await env.call('POST', '/api/admin/session/revoke-others', { cookie: second })).json).toEqual({ revoked: 1 }); // `first` seguia viva (era la actual al cambiar la contrasena)
    const third = sessionCookie(await env.call('POST', '/api/admin/auth/password/login', { body: { username: 'ana.admin', password: 'Nueva-clave-2026!' } }));
    expect((await env.call('POST', '/api/admin/session/revoke-others', { cookie: third })).json).toEqual({ revoked: 1 });
    expect((await env.call('GET', '/api/admin/session', { cookie: second })).status).toBe(404);
    expect((await env.call('GET', '/api/admin/session', { cookie: third })).status).toBe(200);
  });
});
