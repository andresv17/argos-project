import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { registerCsrfGuard } from '../../src/infrastructure/http/plugins/csrf-guard.ts';
import { canonicalState } from '../fixtures/application-harness.ts';
import { createApi, type Api } from '../integration/api/api-harness.ts';

/**
 * T2543 (018, Bloque B, B4; `/seraph`; REQ-SEC18-003): cookies `Secure/HttpOnly/SameSite`, invalidacion al logout y al cambio de contrasena, sesiones concurrentes, fijacion de sesion,
 * caducidad por inactividad y por tope, CSRF de la API de usuario y limitacion de intentos de login. Solo local (`app.inject`, SQLite en memoria, reloj fijo). Las pruebas ROJAS
 * documentan hallazgos para `/keymaker` (T2558); el resto fija el comportamiento correcto como regresion.
 *
 * @implements REQ-SEC18-003, REQ-SEC18-006, REQ-AUTH2-002, REQ-AUTH-003, REQ-AUTH-004, INV-AUTH2-002, INV-AUTH-003, INV-AUTH-005, INV-AUTH-007
 */

let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const PASSWORD = { andres: 'Argos2026a', 'maria.v': 'Luna2026b', carlos_88: 'Carlos2026c' } as const;
const login = (a: Api, username: string, password: string, extra: { cookie?: string | null; ip?: string } = {}) => a.call('POST', '/api/auth/login', { contract: false, body: { username, password }, ...extra });
const me = (a: Api, cookie: string | null) => a.call('GET', '/api/auth/me', { cookie, contract: false });

describe('T2543 [REQ-SEC18-003] atributos de la cookie de sesion', () => {
  it('el login emite argos_session HttpOnly + Secure + SameSite=Strict + Path=/ + Max-Age 24 h con un token de 43 caracteres base64url; el logout la expira con los MISMOS atributos', async () => {
    api = await createApi(canonicalState(), { cookieSecure: true });
    const r = await login(api, 'andres', PASSWORD.andres);
    expect(r.status).toBe(200);
    expect(r.setCookie).toMatch(/^argos_session=[A-Za-z0-9_-]+; Max-Age=86400; Path=\/; HttpOnly; Secure; SameSite=Strict$/);
    expect(r.json).not.toHaveProperty('sessionToken');
    expect(r.text).not.toMatch(/argos_session|token-0001/);
    const out = await api.call('POST', '/api/auth/logout', { cookie: r.cookie, contract: false });
    expect(out.setCookie).toMatch(/^argos_session=; Max-Age=0; Path=\/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; Secure; SameSite=Strict$/);
  });

  it('las respuestas con sesion viva bajo /api son `private, no-store` (el boton Atras no restaura datos de una sesion cerrada)', async () => {
    api = await createApi(canonicalState(), { cookieSecure: true });
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    for (const url of ['/api/auth/me', '/api/pets', '/api/households']) {
      const r = await api.call('GET', url, { cookie, contract: false });
      expect([url, r.status, r.headers['cache-control']]).toEqual([url, 200, 'private, no-store']);
    }
  });
});

describe('T2543 [REQ-SEC18-003] invalidacion de la sesion en el SERVIDOR', () => {
  it('logout revoca en el servidor: la cookie reutilizada responde 401 y el logout sin sesion o con basura es 204 idempotente', async () => {
    api = await createApi(canonicalState());
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    expect((await me(api, cookie)).status).toBe(200);
    expect((await api.call('POST', '/api/auth/logout', { cookie, contract: false })).status).toBe(204);
    expect((await me(api, cookie)).status).toBe(401);
    expect((await api.call('POST', '/api/auth/logout', { cookie, contract: false })).status).toBe(204);
    expect((await api.call('POST', '/api/auth/logout', { cookie: 'argos_session=' + 'Z'.repeat(43), contract: false })).status).toBe(204);
  });

  it('el token de sesion se guarda como SHA-256 (nunca en claro) en la base: un volcado de `sessions` no sirve para suplantar', async () => {
    api = await createApi(canonicalState());
    const r = await login(api, 'andres', PASSWORD.andres);
    const token = r.cookie!.split('=')[1]!;
    const rows = api.db.prepare('SELECT token_hash FROM sessions').all() as Array<{ token_hash: string }>;
    expect(rows.length).toBe(1);
    expect(rows[0]!.token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(rows[0]!.token_hash).not.toBe(token);
    expect(JSON.stringify(api.dump())).not.toContain(token);
  });

  it('el cambio de contrasena conserva SOLO la sesion que lo pidio y revoca las demas (concurrentes); la contrasena anterior deja de servir', async () => {
    api = await createApi(canonicalState());
    const a = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const b = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const c = (await login(api, 'andres', PASSWORD.andres)).cookie;
    expect([a, b, c].every((x) => x !== null) && new Set([a, b, c]).size === 3).toBe(true);
    const change = await api.call('POST', '/api/account/password', { cookie: b, contract: false, body: { currentPassword: PASSWORD.andres, newPassword: 'NuevaClave2026!x' } });
    expect(change.status).toBe(204);
    expect([(await me(api, a)).status, (await me(api, b)).status, (await me(api, c)).status]).toEqual([401, 200, 401]);
    expect((await login(api, 'andres', PASSWORD.andres)).status).toBe(401);
    expect((await login(api, 'andres', 'NuevaClave2026!x')).status).toBe(200);
  });

  it('un cambio de contrasena con la contrasena actual equivocada NO revoca ninguna sesion', async () => {
    api = await createApi(canonicalState());
    const a = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const b = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const bad = await api.call('POST', '/api/account/password', { cookie: b, contract: false, body: { currentPassword: 'Incorrecta2026!', newPassword: 'NuevaClave2026!x' } });
    expect(bad.status).toBe(401);
    expect([(await me(api, a)).status, (await me(api, b)).status]).toEqual([200, 200]);
  });

  it('fijacion de sesion: un login que presenta una cookie previa (de un atacante) emite un token NUEVO y la cookie previa no queda autenticada', async () => {
    api = await createApi(canonicalState());
    const planted = 'argos_session=' + 'P'.repeat(43);
    const r = await login(api, 'andres', PASSWORD.andres, { cookie: planted });
    expect(r.status).toBe(200);
    expect(r.cookie).not.toBe(planted);
    expect((await me(api, planted)).status).toBe(401);
    expect((await me(api, r.cookie)).status).toBe(200);
  });
});

describe('T2543 [REQ-SEC18-003] caducidad (INV-AUTH2-002): 30 min de inactividad y 24 h de tope absoluto', () => {
  it('31 min sin actividad -> 401; con actividad cada 20 min la sesion sigue viva hasta el tope; a las 24 h exactas desde el login -> 401 aunque haya actividad reciente', async () => {
    api = await createApi(canonicalState());
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const at = (ms: number) => api!.clock.setClock('2026-11-05', new Date(Date.parse('2026-11-05T12:00:00.000Z') + ms).toISOString());
    at(20 * 60_000);
    expect((await me(api, cookie)).status).toBe(200);
    at(40 * 60_000);
    expect((await me(api, cookie)).status).toBe(200); // la peticion de los 20 min renovo la inactividad
    at(24 * 3_600_000 - 60_000);
    // mantener viva en pasos de 20 min hasta justo antes del tope
    for (let t = 60 * 60_000; t < 24 * 3_600_000 - 60_000; t += 20 * 60_000) {
      at(t);
      expect((await me(api, cookie)).status).toBe(200);
    }
    at(24 * 3_600_000 - 60_000);
    expect((await me(api, cookie)).status).toBe(200);
    at(24 * 3_600_000);
    expect((await me(api, cookie)).status).toBe(401);
    const idle = (await login(api, 'carlos_88', PASSWORD.carlos_88)).cookie;
    at(24 * 3_600_000 + 31 * 60_000);
    expect((await me(api, idle)).status).toBe(401);
  });
});

describe('T2543 [REQ-SEC18-003] CSRF de la API de usuario (INV-AUTH-007)', () => {
  it('[REQ-SEC18-007] toda mutacion de /api/auth y /api/account sin `X-Argos-Request: 1` exacto responde 403 ERR-AUTH-CSRF-REJECTED, incluso con sesion valida y antes de leer el cuerpo', async () => {
    api = await createApi(canonicalState());
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const targets: Array<[string, string]> = [['POST', '/api/auth/register'], ['POST', '/api/auth/login'], ['POST', '/api/auth/logout'], ['POST', '/api/account/password'], ['PATCH', '/api/account/profile'], ['POST', '/api/account/deletion'], ['POST', '/api/auth/google/link'], ['POST', '/api/account/deletion/reauth'], ['POST', '/api/pets']];
    for (const [method, url] of targets) {
      for (const value of [undefined, 'true', '0', '1 ', 'yes']) {
        const headers: Record<string, string> = value === undefined ? {} : { 'x-argos-request': value };
        const r = await api.call(method, url, { cookie, csrf: false, headers, body: {}, contract: false });
        expect([method, url, String(value), r.status, (r.json as { code?: string } | undefined)?.code]).toEqual([method, url, String(value), 403, 'ERR-AUTH-CSRF-REJECTED']);
      }
    }
  });

  it('la API no habilita CORS: un preflight OPTIONS desde un origen ajeno no recibe `Access-Control-Allow-*` y una respuesta con sesion no refleja el origen', async () => {
    api = await createApi(canonicalState());
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    const pre = await api.call('OPTIONS', '/api/account/password', { csrf: false, contract: false, headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'x-argos-request' } });
    expect(Object.keys(pre.headers).filter((h) => h.startsWith('access-control-'))).toEqual([]);
    const r = await api.call('GET', '/api/auth/me', { cookie, contract: false, headers: { origin: 'https://evil.example' } });
    expect(Object.keys(r.headers).filter((h) => h.startsWith('access-control-'))).toEqual([]);
  });

  // H-S2-01 (BAJA, CWE-352): la guarda enumera los verbos mutantes (POST/PUT/PATCH/DELETE) en una lista blanca; Fastify 5 admite el verbo QUERY (y cualquier verbo registrado con `route`),
  // que no cambia estado por definicion pero SI puede ser mutante si alguien lo registra: una guarda segura debe tratar como mutante todo verbo que no sea GET/HEAD/OPTIONS.
  it('[H-S2-01] el guarda CSRF exige la cabecera tambien a un verbo no seguro no enumerado (QUERY) registrado en la aplicacion', async () => {
    const app = Fastify();
    app.addContentTypeParser('*', { parseAs: 'buffer' }, (_request, body, done) => done(null, body));
    registerCsrfGuard(app);
    app.route({ method: 'QUERY' as 'GET', url: '/api/x', handler: async () => ({ ok: true }) });
    const noHeader = await app.inject({ method: 'QUERY' as 'GET', url: '/api/x', payload: '{}', headers: { 'content-type': 'application/json' } });
    await app.close();
    expect(noHeader.statusCode).toBe(403);
  });
});

describe('T2543 [REQ-SEC18-003][REQ-SEC18-006] limitacion de intentos de login (INV-AUTH-005)', () => {
  it('[REQ-SEC18-006] 5 fallos sobre el mismo identificador bloquean (429) incluso con la contrasena correcta; un identificador inexistente se comporta IGUAL (sin enumeracion de usuarios)', async () => {
    api = await createApi(canonicalState());
    const run = async (user: string, good: string) => {
      const codes: string[] = [];
      for (let i = 0; i < 6; i += 1) codes.push(String((await login(api!, user, `mala${i}`)).status));
      codes.push(String((await login(api!, user, good)).status));
      return codes;
    };
    const known = await run('maria.v', PASSWORD['maria.v']);
    const unknown = await run('no.existe', 'Luna2026b');
    expect(known).toEqual(['401', '401', '401', '401', '401', '429', '429']);
    expect(unknown).toEqual(known);
  });

  // H-S2-02 (ALTA, CWE-307/CWE-770, ASVS 2.2.1 / V11.1.4; T2567): el unico limitador es POR IDENTIFICADOR. Un atacante desde una sola IP prueba MILES de usuarios distintos sin ser frenado
  // (credential stuffing/rociado de contrasenas) y cada identificador inexistente escribe una fila en `login_attempts` (crecimiento sin cota de la tabla = DoS de almacenamiento).
  it('[H-S2-02] una sola IP no puede probar 200 identificadores distintos sin recibir 429 ni dejar 200 filas de fallos (limitador por IP efectiva / global)', async () => {
    api = await createApi(canonicalState());
    const statuses: number[] = [];
    for (let i = 0; i < 200; i += 1) statuses.push((await login(api, `rociado${i}`, 'Contrasena2026!x', { ip: '203.0.113.9' })).status);
    const rows = (api.db.prepare('SELECT COUNT(*) AS n FROM login_attempts').get() as { n: number }).n;
    expect(statuses.includes(429)).toBe(true);
    expect(rows).toBeLessThan(200);
  });

  // H-S2-03 (BAJA, CWE-613/ASVS V3.3.4): no existe forma de listar ni cerrar de una vez las demas sesiones salvo cambiar la contrasena (cuentas solo-Google no tienen contrasena). Sin prueba roja:
  // exige contrato nuevo (Caso B a /architect). Esta prueba solo fija que HOY no existe el endpoint para que el cambio sea deliberado.
  it('[H-S2-03] caracterizacion: no hay endpoint de revocacion global/listado de sesiones montado (hallazgo BAJA: requiere contrato)', async () => {
    api = await createApi(canonicalState());
    const cookie = (await login(api, 'andres', PASSWORD.andres)).cookie;
    for (const [method, url] of [['GET', '/api/auth/sessions'], ['POST', '/api/auth/logout-all'], ['DELETE', '/api/auth/sessions'], ['POST', '/api/account/sessions/revoke']] as const) {
      const r = await api.call(method, url, { cookie, contract: false, ...(method === 'GET' ? {} : { body: {} }) });
      expect([method, url, r.status]).toEqual([method, url, 404]);
    }
  });
});
