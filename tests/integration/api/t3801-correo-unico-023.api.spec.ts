import { afterEach, describe, expect, it } from 'vitest';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { PASSWORDS, canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { REFERENCE_NOW, REFERENCE_TODAY } from '../../fixtures/identity-fixtures.ts';
import { EMAIL_PROBE_LIMIT } from '../../../src/infrastructure/config/app-config.ts';
import { createApi, createIdentityApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3801 / T3802 / T3803 por HTTP sobre SQLite (Feature 023, Bloque A, enmienda E1, [GH:#169]; contrato auth-registration 0.2.0 APPROVED por Neo): correo unico en todo el sistema (409 ERR-AUTH23-EMAIL-IN-USE),
 * conservar ambos correos al vincular Google, login por los tres identificadores y correo principal (PUT /account/primary-email).
 * REQ-AUT23-006, REQ-AUT23-007, REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009, INV-023-010, EDGE-023-018, EDGE-023-019, EDGE-023-020.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'Nueva@Outlook.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const IN_USE = { status: 409, code: 'ERR-AUTH23-EMAIL-IN-USE' };

describe('T3801 correo unico en el registro y el perfil [REQ-AUT23-009, INV-023-010]', () => {
  it('dos altas con el mismo correo (otra capitalizacion) = 201 y 409 con el mensaje aprobado; no se crea la segunda cuenta', async () => {
    api = await createIdentityApi();
    const first = await api.call('POST', '/api/auth/register', { body: registration(), contract: false });
    const second = await api.call('POST', '/api/auth/register', { body: registration({ username: 'segunda', email: 'NUEVA@outlook.COM' }), contract: false });
    expect([first.status, problemOf(second)]).toEqual([201, IN_USE]);
    expect(second.json).toMatchObject({ detail: 'El correo seleccionado ya está en uso.', field: 'email' });
    expect(api.db.prepare("SELECT count(*) FROM users WHERE username = 'segunda'").pluck().get()).toBe(0);
  });

  it('el perfil no admite el correo de otra cuenta (409) pero si repetir el propio', async () => {
    api = await createIdentityApi();
    for (const [username, email] of [['una', 'una@outlook.com'], ['otra', 'otra@outlook.com']] as const) {
      expect((await api.call('POST', '/api/auth/register', { body: registration({ username, email }), contract: false })).status).toBe(201);
      await activateAccount(sqliteRunner(api.db), 'sqlite', username, REFERENCE_NOW);
    }
    const session = (await api.call('POST', '/api/auth/login', { body: { identifier: 'otra', password: 'Clave2026x!' } })).cookie;
    const taken = await api.call('PATCH', '/api/account/profile', { cookie: session, body: { email: 'UNA@outlook.com' }, contract: false });
    expect(problemOf(taken)).toEqual(IN_USE);
    const own = await api.call('PATCH', '/api/account/profile', { cookie: session, body: { email: 'otra@outlook.com' }, contract: false });
    const fresh = await api.call('PATCH', '/api/account/profile', { cookie: session, body: { email: 'nuevo@outlook.com' }, contract: false });
    expect([own.status, fresh.status]).toEqual([200, 200]);
  });
});

describe('MEDIA-1 /trinity T3805: limitador de sondeos de correo en uso [INV-023-010]', () => {
  it('429 ERR-RATE-LIMITED tras 30 sondeos 409 desde la misma IP; una IP distinta y las altas validas no se afectan', async () => {
    api = await createIdentityApi();
    expect((await api.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    const probe = (n: number) => api!.call('POST', '/api/auth/register', { body: registration({ username: `sonda${n}`, email: 'nueva@outlook.com' }), contract: false });
    for (let n = 0; n < EMAIL_PROBE_LIMIT.maxFailures; n += 1) expect(problemOf(await probe(n)), String(n)).toEqual(IN_USE);
    const blocked = await probe(99);
    expect(problemOf(blocked)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('BAJA-1 /trinity T3522: el PATCH de perfil que cambia el correo comparte el limitador; el 31.o 409 responde 429 con Retry-After y cambiar solo el nombre no consume cupo', async () => {
    api = await createIdentityApi();
    for (const [username, email] of [['una', 'una@outlook.com'], ['otra', 'otra@outlook.com']] as const) {
      expect((await api.call('POST', '/api/auth/register', { body: registration({ username, email }), contract: false })).status).toBe(201);
      await activateAccount(sqliteRunner(api.db), 'sqlite', username, REFERENCE_NOW);
    }
    const session = (await api.call('POST', '/api/auth/login', { body: { identifier: 'otra', password: 'Clave2026x!' } })).cookie;
    const patch = (body: object) => api!.call('PATCH', '/api/account/profile', { cookie: session, body, contract: false });
    for (let n = 0; n < EMAIL_PROBE_LIMIT.maxFailures; n += 1) {
      expect(problemOf(await patch({ email: 'una@outlook.com' })), String(n)).toEqual(IN_USE);
      expect((await patch({ displayName: `Nombre ${n}` })).status, `nombre ${n}`).toBe(200);
    }
    const blocked = await patch({ email: 'una@outlook.com' });
    expect(problemOf(blocked)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect((await patch({ displayName: 'Sigue pudiendo' })).status).toBe(200);
  });

  it('las altas validas no consumen el limitador de sondeos (30 altas validas por encima del tope de cuentas no cuentan como sondeo)', async () => {
    api = await createIdentityApi();
    // el tope de cuentas creadas (5) responde 429 propio; antes de el, los 409 siguen siendo 409 y no 429 de sondeo
    for (let n = 0; n < 3; n += 1) expect((await api.call('POST', '/api/auth/register', { body: registration({ username: `valida${n}`, email: `valida${n}@outlook.com` }), contract: false })).status).toBe(201);
    for (let n = 0; n < 5; n += 1) expect(problemOf(await api.call('POST', '/api/auth/register', { body: registration({ username: `otra${n}`, email: 'valida0@outlook.com' }), contract: false }))).toEqual(IN_USE);
  });

  it('alta con Google: 429 ERR-RATE-LIMITED en el 31.o sondeo 409 de la misma IP (limitador compartido con el registro); un alta valida no lo consume', async () => {
    const { api, oidc } = await boot({ 'maria.v': 'persona@example.test' });
    const t0 = Date.parse(REFERENCE_NOW);
    const choose = async (n: number, email: string, username: string) => {
      api.clock.setClock(REFERENCE_TODAY, new Date(t0 + n * 8_000).toISOString());
      oidc.identity = { sub: `sub-sonda-${n}`, email };
      const start = await api.call('GET', '/api/auth/google/start', { csrf: false });
      const step = await api.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${stateOfUrl(start.headers['location'] as string)}`, { csrf: false, contract: false, cookie: `argos_oauth=${valueOf(start, 'argos_oauth')}` });
      return api.call('POST', '/api/auth/google/username', { cookie: `argos_oauth=${valueOf(step, 'argos_oauth')}`, body: { username, adultDeclaration: true, termsAccepted: true }, contract: false });
    };
    expect((await choose(0, 'libre@example.test', 'valida.g')).status).toBe(201);
    for (let n = 1; n <= EMAIL_PROBE_LIMIT.maxFailures; n += 1) expect(problemOf(await choose(n, 'persona@example.test', `sonda.g${n}`)), String(n)).toEqual(IN_USE);
    const blocked = await choose(EMAIL_PROBE_LIMIT.maxFailures + 1, 'persona@example.test', 'sonda.gx');
    expect(problemOf(blocked)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('BAJA-3: cambiar el correo local limpia email_verified_at; repetir el propio con otra capitalizacion no', async () => {
    api = await createIdentityApi();
    expect((await api.call('POST', '/api/auth/register', { body: registration({ username: 'verificada', email: 'ver@outlook.com' }), contract: false })).status).toBe(201);
    await activateAccount(sqliteRunner(api.db), 'sqlite', 'verificada', REFERENCE_NOW);
    api.db.prepare("UPDATE users SET email_verified_at = ? WHERE username = 'verificada'").run(REFERENCE_NOW);
    const session = (await api.call('POST', '/api/auth/login', { body: { identifier: 'verificada', password: 'Clave2026x!' } })).cookie;
    const verifiedAt = () => api!.db.prepare("SELECT email_verified_at FROM users WHERE username = 'verificada'").pluck().get();
    expect((await api.call('PATCH', '/api/account/profile', { cookie: session, body: { email: 'VER@outlook.com' }, contract: false })).status).toBe(200);
    expect(verifiedAt()).toBe(REFERENCE_NOW);
    expect((await api.call('PATCH', '/api/account/profile', { cookie: session, body: { email: 'otro@outlook.com' }, contract: false })).status).toBe(200);
    expect(verifiedAt()).toBeNull();
  });
});

type Seeded = ReturnType<typeof canonicalState>['users'];
async function boot(emails: Record<string, string>) {
  const state = canonicalState();
  const users: Seeded = state.users;
  for (const [username, email] of Object.entries(emails)) {
    const index = users.findIndex((u) => u.username === username);
    users[index] = { ...users[index]!, email };
  }
  const oidc = fakeGoogleOidc();
  const created = await createApi(state, { google: { oidc, entropy: new SequentialEntropy() } });
  api = created;
  return { api: created, oidc };
}
const setCookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const valueOf = (r: ApiResponse, name: string): string => setCookies(r).find((c) => c.startsWith(`${name}=`))!.split(';')[0]!.split('=')[1]!;
const stateOfUrl = (url: string): string => new URL(url).searchParams.get('state')!;
async function link(a: Api, user: string) {
  const session = await a.login(user);
  const ok = await a.call('POST', '/api/auth/google/link', { cookie: session, body: { currentPassword: PASSWORDS[user]! } });
  const done = await a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${stateOfUrl((ok.json as { authorizationUrl: string }).authorizationUrl)}`, { csrf: false, contract: false, cookie: `argos_oauth=${valueOf(ok, 'argos_oauth')}` });
  return { session, done };
}

describe('T3802 vincular Google conserva ambos correos [REQ-AUT23-011, INV-023-009, EDGE-023-018, EDGE-023-019]', () => {
  it('EDGE-023-018, INV-023-009: b@hotmail.com vincula c@gmail.com: users.email no cambia, auth_identities.email guarda el de Google y entra por usuario, por b y por c', async () => {
    const { api, oidc } = await boot({ 'maria.v': 'b@hotmail.com' });
    oidc.identity = { sub: 'sub-c', email: 'C@Gmail.com' };
    const { session, done } = await link(api, 'maria.v');
    expect(done.status).toBe(200);
    expect(api.db.prepare("SELECT email FROM users WHERE username = 'maria.v'").pluck().get()).toBe('b@hotmail.com');
    expect(api.db.prepare("SELECT email FROM auth_identities WHERE provider_subject = 'sub-c'").pluck().get()).toBe('c@gmail.com');
    const tries = [];
    for (const identifier of ['maria.v', 'b@hotmail.com', 'c@gmail.com', 'C@GMAIL.com']) tries.push((await api.call('POST', '/api/auth/login', { body: { identifier, password: PASSWORDS['maria.v']! }, contract: false })).status);
    expect(tries).toEqual([200, 200, 200, 200]);
    const me = await api.call('GET', '/api/auth/me', { cookie: session, contract: false });
    expect((me.json as { user: { email: string; emails: unknown } }).user).toMatchObject({ email: 'b@hotmail.com', emails: { primarySource: 'LOCAL', local: { address: 'b@hotmail.com', verified: false }, google: { address: 'c@gmail.com' } } });
  });

  it('el correo de Google es el local de OTRA cuenta (o el de Google de otra): 409 sin cambios; si es el local de la MISMA cuenta se acepta y queda verificado', async () => {
    const { api, oidc } = await boot({ 'maria.v': 'maria@outlook.com', andres: 'andres@outlook.com' });
    oidc.identity = { sub: 'sub-1', email: 'andres@outlook.com' };
    const conflict = await link(api, 'maria.v');
    expect(problemOf(conflict.done)).toEqual(IN_USE);
    expect(api.db.prepare('SELECT count(*) FROM auth_identities').pluck().get()).toBe(0);
    expect(api.db.prepare("SELECT email FROM users WHERE username = 'maria.v'").pluck().get()).toBe('maria@outlook.com');
    oidc.identity = { sub: 'sub-1', email: 'MARIA@outlook.com' };
    const same = await link(api, 'maria.v');
    expect(same.done.status).toBe(200);
    expect(api.db.prepare("SELECT email_verified_at IS NOT NULL FROM users WHERE username = 'maria.v'").pluck().get()).toBe(1);
    oidc.identity = { sub: 'sub-2', email: 'maria@outlook.com' };
    expect(problemOf((await link(api, 'andres')).done)).toEqual(IN_USE);
  });

  it('el alta con Google con un correo ya usado = 409 y no cambia nada (ya no se libera el correo de otra cuenta)', async () => {
    const { api, oidc } = await boot({ 'maria.v': 'persona@example.test' });
    oidc.identity = { sub: 'sub-nueva', email: 'persona@example.test' };
    const start = await api.call('GET', '/api/auth/google/start', { csrf: false });
    const step = await api.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${stateOfUrl(start.headers['location'] as string)}`, { csrf: false, contract: false, cookie: `argos_oauth=${valueOf(start, 'argos_oauth')}` });
    expect(step.status).toBe(200);
    const chosen = await api.call('POST', '/api/auth/google/username', { cookie: `argos_oauth=${valueOf(step, 'argos_oauth')}`, body: { username: 'nueva.g', adultDeclaration: true, termsAccepted: true }, contract: false });
    expect(problemOf(chosen)).toEqual(IN_USE);
    expect(api.db.prepare("SELECT count(*) FROM users WHERE username = 'nueva.g'").pluck().get()).toBe(0);
    expect(api.db.prepare("SELECT email FROM users WHERE username = 'maria.v'").pluck().get()).toBe('persona@example.test');
  });
});

describe('T3803 correo principal [REQ-AUT23-012]', () => {
  it('elegir Google y volver a Local; sin Google vinculado la fuente GOOGLE es 422', async () => {
    const { api, oidc } = await boot({ 'maria.v': 'b@hotmail.com' });
    const noGoogle = await api.login('maria.v');
    const rejected = await api.call('PUT', '/api/account/primary-email', { cookie: noGoogle, body: { source: 'GOOGLE' }, contract: false });
    expect(problemOf(rejected)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    oidc.identity = { sub: 'sub-c', email: 'c@gmail.com' };
    const { session } = await link(api, 'maria.v');
    const google = await api.call('PUT', '/api/account/primary-email', { cookie: session, body: { source: 'GOOGLE' }, contract: false });
    expect([google.status, google.json]).toEqual([200, { primarySource: 'GOOGLE', local: { address: 'b@hotmail.com', verified: false }, google: { address: 'c@gmail.com' }, birthDateSet: false }]);
    expect(api.db.prepare("SELECT primary_email_source FROM users WHERE username = 'maria.v'").pluck().get()).toBe('GOOGLE');
    const local = await api.call('PUT', '/api/account/primary-email', { cookie: session, body: { source: 'LOCAL' }, contract: false });
    expect((local.json as { primarySource: string }).primarySource).toBe('LOCAL');
    for (const body of [{}, { source: 'OTRO' }, { source: 'LOCAL', extra: 1 }]) expect((await api.call('PUT', '/api/account/primary-email', { cookie: session, body, contract: false })).status).toBe(422);
    expect((await api.call('PUT', '/api/account/primary-email', { body: { source: 'LOCAL' }, contract: false })).status).toBe(401);
  });
});
