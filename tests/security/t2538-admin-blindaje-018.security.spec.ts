import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_ROUTE_REGISTRY, PUBLIC_PRE_SESSION } from '../../src/infrastructure/http/admin-role-registry.ts';
import { ADMIN_SESSION_COOKIE, adminKit, cookieNamed, setCookies } from '../fixtures/admin-fixtures.ts';
import { adminLogin } from '../fixtures/admin-fixtures.ts';
import { bootEnv, loginRoot, observable, onboard, type Env } from '../fixtures/admin-delegates-011.ts';
import { canonicalState } from '../fixtures/application-harness.ts';
import { createApi, type Api } from '../integration/api/api-harness.ts';
import { staticRootWithIndex } from '../fixtures/admin-fixtures.ts';

/**
 * T2538 (018, Bloque B, B2; `/seraph`; REQ-SEC18-001; M18-10): blindaje de `/admin` — SOLO especificaciones de `/admin`, que REFERENCIAN la matriz central (`ADMIN_ROUTE_REGISTRY`,
 * ya contrastada con las rutas montadas por `t1525-registro-central-rutas-h7-011` y con los roles por `t1525-rol-por-peticion-h7-011`) sin duplicar sus casos de rol: aqui se prueba
 * (a) rol estricto = autorizacion en BACKEND, ignorando cabeceras y cookies ajenas; (b) la sesion de administracion y la de usuario no se intercambian; (c) CSRF en toda mutacion;
 * (d) cookie de sesion de administracion; (e) revocacion y caducidad; (f) respuestas autenticadas no cacheables. Solo local (`app.inject`).
 *
 * @implements REQ-SEC18-001, REQ-ADM11-003, REQ-ADM11-004, INV-ADM11-001, INV-ADM9-002, INV-AUTH-007
 */

const UUID = '00000000-0000-4000-8000-0000000000aa';
const concrete = (path: string): string => path.replace(/\{[A-Za-z]+\}/g, UUID);
const GATED = ADMIN_ROUTE_REGISTRY.filter((e) => e.access !== PUBLIC_PRE_SESSION);
const MUTATING = GATED.filter((e) => e.method !== 'GET');
const READS = GATED.filter((e) => e.method === 'GET');

let env: Env | null = null;
let api: Api | null = null;
afterEach(async () => {
  await env?.close();
  await api?.close();
  env = null;
  api = null;
});

describe('T2538 [REQ-SEC18-001] (a) el rol se decide en el backend: credenciales o cabeceras ajenas no abren ninguna ruta de la matriz', () => {
  it('[REQ-SEC18-001] sin sesion de administracion, TODA ruta de la matriz (mutaciones incluidas) responde el mismo 404 uniforme que una ruta inexistente, aunque la peticion lleve cabeceras de identidad/rol falsificadas', async () => {
    env = await bootEnv('memory');
    const reference = observable(await env.call('GET', '/api/admin/ruta-que-no-existe-t2538', {}));
    const forged = { 'x-admin-role': 'SUPER_ADMIN', 'x-role': 'SUPER_ADMIN', 'x-forwarded-user': 'admin.uno@example.test', 'x-forwarded-email': 'admin.uno@example.test', 'x-goog-authenticated-user-email': 'accounts.google.com:admin.uno@example.test', authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJyb2xlIjoiU1VQRVJfQURNSU4ifQ.', 'x-http-method-override': 'GET' };
    const leaks: string[] = [];
    for (const entry of GATED) {
      const body = entry.method === 'GET' ? undefined : {};
      const r = await env.call(entry.method, concrete(entry.path), { headers: forged, ...(body === undefined ? {} : { body }) });
      const o = observable(r);
      if (o.status !== 404 || o.text !== reference.text) leaks.push(`${entry.method} ${entry.path} -> ${o.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('una cookie con forma de sesion de administracion pero inventada (o con el rol dentro del valor) no abre nada: el rol sale de la base, no de la cookie', async () => {
    env = await bootEnv('memory');
    for (const value of ['A'.repeat(43), 'SUPER_ADMIN', Buffer.from(JSON.stringify({ role: 'SUPER_ADMIN', adminId: UUID })).toString('base64url'), `${'A'.repeat(43)}; role=SUPER_ADMIN`]) {
      const r = await env.call('GET', '/api/admin/administrators', { cookie: `${ADMIN_SESSION_COOKIE}=${value}` });
      expect([value.slice(0, 12), r.status, r.text]).toEqual([value.slice(0, 12), 404, 'Not Found']);
    }
  });

  it('la sesion de un USUARIO (`argos_session`) no abre ninguna ruta de la matriz y la de ADMINISTRACION no abre la API de usuario (credenciales no intercambiables)', async () => {
    api = await createApi(canonicalState(), { admin: adminKit().admin, staticRoot: staticRootWithIndex() });
    const user = await api.login('andres');
    const reference = (await api.call('GET', '/api/admin/ruta-que-no-existe-t2538', { contract: false })).text;
    for (const entry of READS) {
      const r = await api.call('GET', concrete(entry.path), { cookie: user, contract: false });
      expect([entry.path, r.status, r.text]).toEqual([entry.path, 404, reference]);
    }
    const admin = await adminLogin(api);
    expect(admin.cookie).toMatch(/^argos_admin_session=[A-Za-z0-9_-]{43}$/);
    for (const url of ['/api/auth/me', '/api/pets', '/api/households', '/api/notifications']) {
      const r = await api.call('GET', url, { cookie: admin.cookie, contract: false });
      expect([url, r.status]).toEqual([url, 401]);
    }
  });
});

describe('T2538 [REQ-SEC18-001] (b) CSRF en toda la superficie mutante de /admin, tambien con sesion valida', () => {
  it('[REQ-SEC18-007] cada operacion no-GET de la matriz sin `X-Argos-Request: 1` responde 403 ERR-AUTH-CSRF-REJECTED con una sesion de SUPER_ADMIN valida (antes de sesion, rol, cuerpo y efecto)', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const failures: string[] = [];
    for (const entry of MUTATING) {
      for (const value of [undefined, 'true', '0', '1 ']) {
        const headers: Record<string, string> = value === undefined ? {} : { 'x-argos-request': value };
        const r = await env.call(entry.method, concrete(entry.path), { cookie: root, csrf: false, headers, body: {} });
        if (r.status !== 403 || (r.json as { code?: string } | undefined)?.code !== 'ERR-AUTH-CSRF-REJECTED') failures.push(`${entry.method} ${entry.path} [${String(value)}] -> ${r.status}`);
      }
    }
    expect(failures).toEqual([]);
  });
});

describe('T2538 [REQ-SEC18-001] (b2) origen ajeno en las mutaciones de /admin (defensa en profundidad, REQ-ADM9-005)', () => {
  // Dos clases (decision A de /architect, claude/architect-018-casoB-2026-12-02.md; INV-ADM15-004, TRI-F-05/23): gobernanza y disputas responden el 403 GENERICO de `/admin` (sin `code`),
  // para que el origen ajeno no se distinga del rol insuficiente; el resto de `admin.routes` responde `ERR-AUTH-CSRF-REJECTED`.
  const isGeneric = (path: string): boolean => path.startsWith('/api/admin/governance') || path.startsWith('/api/admin/disputes') || path.endsWith('/person-id') || path.endsWith('/deactivate') || path.endsWith('/password-reset'); // 023 (T3579): la clave temporal con step-up `reset_password` esta en admin-governance.routes.ts:40 y responde el mismo 403 generico (sin `code`) que la baja; 023 (T3578): la baja con step-up responde el 403 generico de gobernanza
  const GENERIC_403 = MUTATING.filter((e) => isGeneric(e.path));
  const CSRF_403 = MUTATING.filter((e) => !isGeneric(e.path));
  const codeOf = (r: { json: unknown }): string => (r.json as { code?: string } | undefined)?.code ?? '';

  it('la clasificacion cubre las 13 operaciones de gobernanza y disputas (baja administrativa y clave temporal de 023, person-id, step-up de gobernanza, 4 de arbitraje unico y 5+1 de disputas) y deja el resto en la clase CSRF', () => {
    expect(GENERIC_403.length).toBe(13);
    expect(GENERIC_403.length + CSRF_403.length).toBe(MUTATING.length);
  });

  it('cada operacion no-GET de admin.routes con sesion valida, la cabecera CSRF y `Origin` AJENO responde 403 ERR-AUTH-CSRF-REJECTED', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const accepted: string[] = [];
    for (const entry of CSRF_403) {
      const r = await env.call(entry.method, concrete(entry.path), { cookie: root, headers: { origin: 'https://evil.example' }, body: {} });
      if (r.status !== 403 || codeOf(r) !== 'ERR-AUTH-CSRF-REJECTED') accepted.push(`${entry.method} ${entry.path} -> ${r.status} ${codeOf(r)}`);
    }
    expect(accepted).toEqual([]);
  });

  it('las operaciones de gobernanza y disputas con `Origin` AJENO responden 403 generico (about:blank / Forbidden, sin `code`, sin ids ni ruta, no-store) y el cuerpo es IGUAL entre recursos distintos y respecto del 403 generico de potestad', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const OTHER = '00000000-0000-4000-8000-0000000000bb';
    const failures: string[] = [];
    const bodies = new Set<string>();
    for (const entry of GENERIC_403) {
      const label = `${entry.method} ${entry.path}`;
      const foreign = await env.call(entry.method, concrete(entry.path), { cookie: root, headers: { origin: 'https://evil.example' }, body: {} });
      const other = await env.call(entry.method, concrete(entry.path).replace(UUID, OTHER), { cookie: root, headers: { origin: 'https://evil2.example' }, body: {} });
      const body = foreign.json as { type?: string; title?: string; status?: number; code?: string } | undefined;
      if (foreign.status !== 403) failures.push(`${label} origen ajeno -> ${foreign.status}`);
      if (body?.type !== 'about:blank' || body.title !== 'Forbidden' || body.status !== 403 || body.code !== undefined) failures.push(`${label} cuerpo no generico`);
      if (foreign.text.includes(UUID) || foreign.text.includes('/api/admin')) failures.push(`${label} el cuerpo filtra id o ruta`);
      if (foreign.headers['cache-control'] !== 'no-store') failures.push(`${label} sin cache-control no-store`);
      if (foreign.text !== other.text) failures.push(`${label} el cuerpo depende del recurso u origen (enumeracion)`);
      bodies.add(foreign.text);
    }
    // no-enumeracion: el cuerpo del 403 por origen ajeno es el MISMO 403 generico en todas las operaciones (el del rol/potestad en el manejador es este mismo `forbidden`).
    if (bodies.size !== 1) failures.push(`cuerpos distintos entre operaciones: ${bodies.size}`);
    expect(failures).toEqual([]);
  });
});

describe('T2538 [REQ-SEC18-001] (c) cookie de sesion de administracion', () => {
  it('Set-Cookie del acceso: HttpOnly, SameSite=Strict, Path acotado a /api/admin, Max-Age de 30 min y Secure cuando COOKIE_SECURE=true; el cuerpo y la cookie no filtran el rol', async () => {
    api = await createApi(canonicalState(), { admin: adminKit().admin, cookieSecure: true, staticRoot: staticRootWithIndex() });
    const { done } = await adminLogin(api);
    const session = cookieNamed(done, ADMIN_SESSION_COOKIE);
    expect(session).toMatch(/^argos_admin_session=[A-Za-z0-9_-]{43}; Max-Age=1800; Path=\/api\/admin; HttpOnly; Secure; SameSite=Strict$/);
    expect(setCookies(done).join('\n')).not.toMatch(/SUPER_ADMIN|OPERATOR|SUPPORT/);
    expect(done.headers['cache-control']).toBe('no-store');
  });
});

describe('T2538 [REQ-SEC18-001] (d) revocacion y caducidad de la sesion de administracion (el servidor es la fuente de verdad)', () => {
  it('DELETE /api/admin/session revoca en el servidor: la misma cookie reutilizada responde el 404 uniforme en toda la matriz de lectura', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    expect((await env.call('GET', '/api/admin/session', { cookie: root })).status).toBe(200);
    const out = await env.call('DELETE', '/api/admin/session', { cookie: root, headers: { origin: 'http://localhost' } });
    expect(out.status).toBeLessThan(300);
    for (const entry of READS) {
      const r = await env.call('GET', concrete(entry.path), { cookie: root });
      expect([entry.path, r.status]).toEqual([entry.path, 404]);
    }
  });

  it('inactividad de 10 min (tope absoluto 30): tras 11 min sin peticiones de mutacion la cookie deja de abrir /admin; una lectura NO renueva la inactividad', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    env.at(8 * 60_000);
    expect((await env.call('GET', '/api/admin/session', { cookie: root })).status).toBe(200); // lectura a los 8 min: NO renueva la inactividad
    env.at(11 * 60_000); // 11 min desde el acceso (> 10 min de inactividad); si la lectura hubiera renovado, seguiria vigente
    const r = await env.call('GET', '/api/admin/session', { cookie: root });
    expect([r.status, r.text]).toEqual([404, 'Not Found']);
  });

  it('quitar el correo de la lista cerrada revoca la sesion viva en la PETICION siguiente (sin esperar a la caducidad)', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const delegate = await onboard(env, root, 'delegado.t2538@example.test', 'OPERATOR');
    expect(delegate.cookie).toMatch(/^argos_admin_session=[A-Za-z0-9_-]{43}$/);
    expect((await env.call('GET', '/api/admin/me', { cookie: delegate.cookie })).status).toBe(200);
    // El SUPER_ADMIN raiz deshabilita al delegado; su cookie viva debe dejar de servir de inmediato.
    const list = await env.call('GET', '/api/admin/administrators', { cookie: root });
    const row = (list.json as { items: Array<{ adminId: string; email: string; etag: string }> }).items.find((d) => d.email === 'delegado.t2538@example.test')!;
    const off = await env.call('POST', `/api/admin/administrators/${row.adminId}/disable`, { cookie: root, headers: { 'if-match': row.etag } });
    expect(off.status).toBeLessThan(300);
    const after = await env.call('GET', '/api/admin/me', { cookie: delegate.cookie });
    expect([after.status, after.text]).toEqual([404, 'Not Found']);
  });
});

describe('T2538 [REQ-SEC18-001] (e) las respuestas autenticadas de /admin no se almacenan en cache', () => {
  it('toda lectura 200 de la matriz con SUPER_ADMIN lleva Cache-Control: no-store (o private, no-store); ninguna se puede reutilizar desde una cache compartida', async () => {
    env = await bootEnv('memory');
    const root = await loginRoot(env);
    const cacheable: string[] = [];
    for (const entry of READS) {
      const r = await env.call('GET', concrete(entry.path), { cookie: root });
      if (r.status !== 200) continue; // rutas con parametros de ruta ficticios responden 404/422: no aplica
      const cc = String(r.headers['cache-control'] ?? '');
      if (!/no-store/.test(cc)) cacheable.push(`${entry.path} cache-control=${cc === '' ? '(ausente)' : cc}`);
    }
    expect(cacheable).toEqual([]);
  });
});
