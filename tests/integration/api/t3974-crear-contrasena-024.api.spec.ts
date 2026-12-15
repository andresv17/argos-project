import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc, type FakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3974 (024, Bloque D, GH #180; `account-credentials` 0.1.0 APPROVED): `POST /api/account/password/create` por HTTP sobre SQLite (Google SIMULADO, migracion 0084 incluida). REQ-CRD24-002, REQ-CRD24-004, EDGE-024-008, EDGE-024-029,
 * ERR-CRD24-PASSWORD-ALREADY-SET, ERR-CRD24-REAUTH-REQUIRED, T24-01. La ruta de inicio (`/api/account/password/create/reauth`) no esta en el contrato 0.1.0: se pide a /architect (ver informe).
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const PASSWORD = 'Argos-2026-Luna!';

async function boot(): Promise<{ a: Api; oidc: FakeGoogleOidc; sender: MemoryEmailSender }> {
  const oidc = fakeGoogleOidc();
  const sender = new MemoryEmailSender();
  const a = await createApi(canonicalState(), { google: { oidc, entropy: new SequentialEntropy() }, email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  api = a;
  return { a, oidc, sender };
}

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const setCookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const cookieNamed = (r: ApiResponse, name: string): string | undefined => setCookies(r).find((c) => c.startsWith(`${name}=`));
const valueOf = (cookie: string | undefined): string => cookie!.split(';')[0]!.split('=')[1]!;
const stateOfUrl = (url: string): string => new URL(url).searchParams.get('state')!;
const callback = (a: Api, oauth: string | null, query: string) => a.call('GET', `/api/auth/google/callback?${query}`, { csrf: false, cookie: oauth });
const problem = (r: ApiResponse): { status: number; code: string } => ({ status: r.status, code: (r.json as { code: string }).code });
const nowSeconds = (a: Api): number => Date.parse(a.clock.nowIsoTimestamp()) / 1000;

async function googleLogin(a: Api): Promise<string> {
  const start = await a.call('GET', '/api/auth/google/start', { csrf: false });
  const done = await callback(a, `argos_oauth=${valueOf(cookieNamed(start, 'argos_oauth'))}`, `code=${GOOGLE_CODE}&state=${stateOfUrl(start.headers['location'] as string)}`);
  return `argos_session=${valueOf(cookieNamed(done, 'argos_session'))}`;
}

async function bornWithGoogle(a: Api, username = 'gina.google'): Promise<{ session: string; userId: string }> {
  const start = await a.call('GET', '/api/auth/google/start', { csrf: false });
  const step = await callback(a, `argos_oauth=${valueOf(cookieNamed(start, 'argos_oauth'))}`, `code=${GOOGLE_CODE}&state=${stateOfUrl(start.headers['location'] as string)}`);
  const chosen = await a.call('POST', '/api/auth/google/username', { cookie: `argos_oauth=${valueOf(cookieNamed(step, 'argos_oauth'))}`, body: { username, adultDeclaration: true, termsAccepted: true }, contract: false });
  expect(chosen.status).toBe(201);
  await activateAccount(sqliteRunner(a.db), 'sqlite', username, a.clock.nowIsoTimestamp());
  const userId = (a.db.prepare('SELECT id FROM users WHERE lower(username) = lower(?)').get(username) as { id: string }).id;
  return { session: await googleLogin(a), userId };
}

const startReauth = (a: Api, session: string | null, path = '/api/account/password/create/reauth') => a.call('POST', path, { ...(session === null ? {} : { cookie: session }), contract: false });
const createPassword = (a: Api, session: string | null, body: unknown = { newPassword: PASSWORD }) => a.call('POST', '/api/account/password/create', { ...(session === null ? {} : { cookie: session }), body, contract: false });

async function reauthenticate(a: Api, oidc: FakeGoogleOidc, session: string, path = '/api/account/password/create/reauth'): Promise<string> {
  const started = await startReauth(a, session, path);
  expect(started.status).toBe(200);
  oidc.authTimeSeconds = nowSeconds(a) - 3;
  const done = await callback(a, `argos_oauth=${valueOf(cookieNamed(started, 'argos_oauth'))}`, `code=${GOOGLE_CODE}&state=${stateOfUrl((started.json as { authorizationUrl: string }).authorizationUrl)}`);
  expect(done.status).toBe(200);
  return done.text;
}

describe('T3974 crear contrasena en cuenta solo-Google (REQ-CRD24-002, T24-01)', () => {
  it('con re-autenticacion reciente fija la primera contrasena, permite entrar con usuario y contrasena, cierra las otras sesiones y envia PASSWORD_CREATED [SC-024-004]', async () => {
    const { a, oidc, sender } = await boot();
    const { session } = await bornWithGoogle(a);
    const other = await googleLogin(a);
    expect((await a.call('GET', '/api/auth/me', { cookie: other, contract: false })).status).toBe(200);
    await reauthenticate(a, oidc, session);
    const created = await createPassword(a, session);
    await flush();
    expect([created.status, created.text, created.headers['cache-control']]).toEqual([204, '', 'no-store']);
    expect((await a.call('GET', '/api/auth/me', { cookie: session, contract: false })).status).toBe(200);
    expect((await a.call('GET', '/api/auth/me', { cookie: other, contract: false })).status).toBe(401);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gina.google', password: PASSWORD }, contract: false })).status).toBe(200);
    expect(a.db.prepare('SELECT count(*) FROM oauth_flow_states WHERE intent = ?').pluck().get('CREATE_PASSWORD')).toBe(0);
    const notice = sender.sent.find((m) => m.subject.startsWith('Creaste una clave'))!;
    expect(notice.text).toContain('desde «Mi cuenta»');
    expect(notice.text + notice.html).not.toContain(PASSWORD);
  });

  it('sin prueba de re-autenticacion responde 403 ERR-CRD24-REAUTH-REQUIRED y la cuenta sigue sin contrasena', async () => {
    const { a } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    expect(problem(await createPassword(a, session))).toEqual({ status: 403, code: 'ERR-CRD24-REAUTH-REQUIRED' });
    expect(a.db.prepare('SELECT password_hash FROM users WHERE id = ?').pluck().get(userId)).toBe('!no-password!');
  });

  it('T3977: el retorno de la re-autenticacion de CREATE_PASSWORD aterriza en Seguridad con la marca reauth=password (paso 2 de la SPA); el de DELETE sigue sin ella', async () => {
    const { a, oidc } = await boot();
    const { session } = await bornWithGoogle(a);
    const created = await reauthenticate(a, oidc, session);
    expect(created).toContain('url=/cuenta?tab=seguridad&amp;reauth=password"');
    const deleted = await reauthenticate(a, oidc, session, '/api/account/deletion/reauth');
    expect(deleted).toContain('url=/cuenta?tab=seguridad"');
    expect(deleted).not.toContain('reauth=password');
  });

  it('una prueba de DELETE no sirve para crear contrasena (intencion no intercambiable) y no se consume', async () => {
    const { a, oidc } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session, '/api/account/deletion/reauth');
    expect(problem(await createPassword(a, session))).toEqual({ status: 403, code: 'ERR-CRD24-REAUTH-REQUIRED' });
    expect(a.db.prepare("SELECT count(*) FROM oauth_flow_states WHERE intent = 'DELETE' AND user_id = ? AND pending_subject IS NOT NULL").pluck().get(userId)).toBe(1);
  });

  it('la prueba es de un solo uso y de ESTA sesion: otra sesion del mismo usuario recibe 403 y, tras el exito, repetir da 409 ERR-CRD24-PASSWORD-ALREADY-SET sin sobrescribir', async () => {
    const { a, oidc } = await boot();
    const { session } = await bornWithGoogle(a);
    const other = await googleLogin(a);
    await reauthenticate(a, oidc, session);
    expect(problem(await createPassword(a, other))).toEqual({ status: 403, code: 'ERR-CRD24-REAUTH-REQUIRED' });
    expect((await createPassword(a, session)).status).toBe(204);
    expect(problem(await createPassword(a, session, { newPassword: 'Otra-Clave-2026!' }))).toEqual({ status: 409, code: 'ERR-CRD24-PASSWORD-ALREADY-SET' });
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gina.google', password: PASSWORD }, contract: false })).status).toBe(200);
  });

  it('EDGE-024-029: dos peticiones concurrentes con la misma prueba: una crea (204) y la otra pierde (403 o 409); la contrasena queda fija y no se sobrescribe', async () => {
    const { a, oidc } = await boot();
    const { session } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session);
    const [first, second] = await Promise.all([createPassword(a, session, { newPassword: PASSWORD }), createPassword(a, session, { newPassword: 'Otra-Clave-2026!' })]);
    expect([first.status, second.status].sort()).toEqual([204, first.status === 204 ? second.status : first.status].sort());
    expect([first.status, second.status].filter((s) => s === 204)).toHaveLength(1);
    expect([403, 409]).toContain(first.status === 204 ? second.status : first.status);
    const winner = first.status === 204 ? PASSWORD : 'Otra-Clave-2026!';
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gina.google', password: winner }, contract: false })).status).toBe(200);
  });

  it('una contrasena debil es 422 y NO consume la prueba (el reintento con una valida funciona)', async () => {
    const { a, oidc } = await boot();
    const { session } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session);
    expect((await createPassword(a, session, { newPassword: 'corta' })).status).toBe(422);
    expect((await createPassword(a, session, { newPassword: PASSWORD, extra: 1 })).status).toBe(422);
    expect((await createPassword(a, session)).status).toBe(204);
  });

  it('cuerpo mayor que 1024 bytes se rechaza antes de procesarlo (hoy 422 generico: el 413 del contrato no tiene codigo en el catalogo, pendiente de /architect); sin sesion 401; sin CSRF 403; el inicio con contrasena ya fijada es 409', async () => {
    const { a, oidc } = await boot();
    const { session } = await bornWithGoogle(a);
    expect((await createPassword(a, session, { newPassword: 'x'.repeat(2000) })).status).toBe(422);
    expect((await createPassword(a, null)).status).toBe(401);
    expect((await a.call('POST', '/api/account/password/create', { cookie: session, csrf: false, body: { newPassword: PASSWORD }, contract: false })).status).toBe(403);
    await reauthenticate(a, oidc, session);
    expect((await createPassword(a, session)).status).toBe(204);
    expect(problem(await startReauth(a, session))).toEqual({ status: 409, code: 'ERR-CRD24-PASSWORD-ALREADY-SET' });
  });
});
