import { readFileSync, existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_OAUTH_COOKIE, ADMIN_SESSION_COOKIE, adminCallback, adminKit, adminStart, cookieNamed as adminCookieNamed, staticRootWithIndex, stateOfUrl, valueOf as adminValueOf } from '../../fixtures/admin-fixtures.ts';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { OAUTH_LANDING_CONTENT_SECURITY_POLICY, OAUTH_LANDING_DESTINATIONS, oauthLandingPage } from '../../../src/infrastructure/http/routes/oauth-landing.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3995 (024 Bloque E, #190, D24-10 = B): callback de Google de usuario y de /admin con la pantalla «Continuando en Tipi».
 * @implements REQ-OAU24-001, REQ-OAU24-003, REQ-OAU24-004, INV-024-008, SC-024-005, EDGE-024-011
 */

const EXACT_CSP = "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const setCookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const cookieNamed = (r: ApiResponse, name: string): string | undefined => setCookies(r).find((c) => c.startsWith(`${name}=`));
const valueOf = (cookie: string | undefined): string => cookie!.split(';')[0]!.split('=')[1]!;
const stateOf = (r: ApiResponse): string => new URL(r.headers['location'] as string).searchParams.get('state')!;

/** Lo comun a las dos pantallas: cabeceras, ausencia de «ARGOS», de script y de recursos externos. */
function expectTipiLanding(r: ApiResponse, destination: string): void {
  expect(r.status).toBe(200);
  expect(r.headers['content-type']).toMatch(/^text\/html/);
  expect(r.headers['cache-control']).toBe('no-store');
  expect(r.headers['referrer-policy']).toBe('no-referrer');
  expect(r.headers['x-content-type-options']).toBe('nosniff');
  expect(r.headers['content-security-policy']).toBe(EXACT_CSP);
  expect(String(r.headers['content-security-policy'])).not.toMatch(/unsafe-inline|unsafe-eval/);
  expect(r.text).not.toMatch(/argos/i);
  expect(r.text).toContain('<title>Tipi</title>');
  expect(r.text).toContain('Continuando en Tipi');
  // Accesibilidad (T3993 e): `role="status"` va en un div interno, nunca en el landmark <main> (axe aria-allowed-role).
  expect(r.text).not.toMatch(/<main[^>]*role=/i);
  expect(r.text).toContain('<main class="landing"><div role="status" aria-live="polite">');
  expect(r.text).not.toMatch(/<script|\son[a-z]+\s*=|javascript:|<style|style=/i);
  expect(r.text).not.toMatch(/(?:src|href)="(?:https?:)?\/\//i);
  expect(r.text).toContain(`content="0;url=${destination.replaceAll('&', '&amp;')}"`);
  expect(r.text).not.toContain(GOOGLE_CODE);
}

async function userApi(): Promise<Api> {
  api = await createApi(canonicalState(), { google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } });
  return api;
}

describe('T3995 callback de usuario [REQ-OAU24-001, REQ-OAU24-003, REQ-OAU24-004, INV-024-008]', () => {
  it('«Elige tu usuario» y el acceso con sesion: pantalla Tipi, cabeceras exactas y cookie argos_session Strict [REQ-OAU24-001, REQ-OAU24-003, REQ-OAU24-004] [REQ-OAU24-002, SC-024-005]', async () => {
    const a = await userApi();
    const start = async () => {
      const r = await a.call('GET', '/api/auth/google/start', { csrf: false });
      return { oauth: `argos_oauth=${valueOf(cookieNamed(r, 'argos_oauth'))}`, state: stateOf(r) };
    };
    const first = await start();
    const pending = await a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${first.state}`, { csrf: false, cookie: first.oauth });
    expectTipiLanding(pending, '/elige-usuario');
    const created = await a.call('POST', '/api/auth/google/username', { cookie: `argos_oauth=${valueOf(cookieNamed(pending, 'argos_oauth'))}`, body: { username: 'persona.tipi', adultDeclaration: true, termsAccepted: true }, contract: false });
    expect(created.status).toBe(201);
    await activateAccount(sqliteRunner(a.db), 'sqlite', 'persona.tipi', a.clock.nowIsoTimestamp());
    const second = await start();
    const done = await a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${second.state}`, { csrf: false, cookie: second.oauth });
    expectTipiLanding(done, '/');
    const session = cookieNamed(done, 'argos_session')!;
    expect(session).toContain('HttpOnly');
    expect(session).toContain('SameSite=Strict');
    expect(session).toContain('Path=/');
  });

  it('[EDGE-024-011] el fallo del callback no menciona «ARGOS» ni refleja code/state', async () => {
    const a = await userApi();
    const r = await a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${'Z'.repeat(43)}`, { csrf: false, cookie: `argos_oauth=${'O'.repeat(43)}`, contract: false });
    expect(r.status).toBe(400);
    // El `type` URN es un identificador tecnico; lo visible (title y detail) no menciona la marca anterior.
    const problem = JSON.parse(r.text) as { title: string; detail: string };
    expect(`${problem.title} ${problem.detail}`).not.toMatch(/argos/i);
    expect(r.text).not.toContain(GOOGLE_CODE);
    expect(r.text).not.toContain('Z'.repeat(43));
  });
});

describe('T3995 callback de /admin [REQ-OAU24-001, REQ-OAU24-003, REQ-OAU24-004, INV-024-008]', () => {
  it('sesion de administracion Strict y pantalla Tipi con la misma CSP exacta', async () => {
    const kit = adminKit();
    const a = await createApi(undefined, { admin: kit.admin, staticRoot: staticRootWithIndex() });
    api = a;
    const started = await adminStart(a);
    const oauth = adminValueOf(adminCookieNamed(started, ADMIN_OAUTH_COOKIE));
    const done = await adminCallback(a, oauth, `code=${GOOGLE_CODE}&state=${stateOfUrl(started.headers['location'] as string)}`);
    expectTipiLanding(done, '/admin');
    const session = adminCookieNamed(done, ADMIN_SESSION_COOKIE)!;
    expect(session).toContain('HttpOnly');
    expect(session).toContain('SameSite=Strict');
  });
});

describe('T3995 estaticas [INV-024-008, REQ-OAU24-003]', () => {
  it('la CSP exportada es exactamente la de INV-024-008', () => {
    expect(OAUTH_LANDING_CONTENT_SECURITY_POLICY).toBe(EXACT_CSP);
  });

  it('el destino es constante del servidor: la funcion solo acepta la lista cerrada y las rutas la invocan con identificadores constantes, nunca con la peticion', () => {
    expect(() => oauthLandingPage('https://ajeno.example/' as never)).toThrow('Destino de la pantalla intermedia no permitido.');
    expect(() => oauthLandingPage('//ajeno.example' as never)).toThrow('Destino de la pantalla intermedia no permitido.');
    for (const destination of OAUTH_LANDING_DESTINATIONS) expect(destination).toMatch(/^\/(?!\/)[A-Za-z0-9/?=&_-]*$/);
    for (const file of ['src/infrastructure/http/routes/google-auth.routes.ts', 'src/infrastructure/http/routes/admin.routes.ts']) {
      const source = readFileSync(file, 'utf8');
      const calls = [...source.matchAll(/oauthLandingPage\(([^;]*)\)\)?;/g)].map((m) => m[1]!);
      expect(calls.length, file).toBeGreaterThan(0);
      for (const argument of calls) expect(argument, `${file}: ${argument}`).not.toMatch(/request|query|code|state|req\./i);
    }
    const module = readFileSync('src/infrastructure/http/routes/oauth-landing.ts', 'utf8');
    expect(module).not.toMatch(/request\.|\.query|\.body|\.headers/);
  });

  it('la hoja de marca y el logo existen en public/, sin @import ni url() externos', () => {
    expect(existsSync('public/oauth-continuando.css')).toBe(true);
    expect(existsSync('public/brand/tipi-logo-vertical.svg')).toBe(true);
    const css = readFileSync('public/oauth-continuando.css', 'utf8');
    expect(css).not.toMatch(/@import|url\(/i);
  });
});
