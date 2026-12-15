import { afterEach, describe, expect, it } from 'vitest';
import { MAX_FAILED_ATTEMPTS } from '../../../src/domain/auth/auth-policies.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, GOOGLE_EMAIL, GOOGLE_SUB, SequentialEntropy, fakeGoogleOidc, type FakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3975 (024, Bloque D, GH #180; `account-credentials` 0.1.1 APPROVED): `DELETE /api/account/google` por HTTP sobre SQLite (Google SIMULADO). REQ-CRD24-003, REQ-CRD24-005, INV-024-005, EDGE-024-009, EDGE-024-030, EDGE-024-031,
 * EDGE-024-032, T24-05. Cuenta de prueba: nacida con Google, con contrasena local (creada por CREATE_PASSWORD) y correo local verificado.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const PASSWORD = 'Argos-2026-Luna!';
const LOCAL_EMAIL = 'gina@ejemplo.com';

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

async function reauthenticate(a: Api, oidc: FakeGoogleOidc, session: string): Promise<void> {
  const started = await a.call('POST', '/api/account/password/create/reauth', { cookie: session, contract: false });
  expect(started.status).toBe(200);
  oidc.authTimeSeconds = nowSeconds(a) - 3;
  const done = await callback(a, `argos_oauth=${valueOf(cookieNamed(started, 'argos_oauth'))}`, `code=${GOOGLE_CODE}&state=${stateOfUrl((started.json as { authorizationUrl: string }).authorizationUrl)}`);
  expect(done.status).toBe(200);
}

const unlink = (a: Api, session: string | null, body: unknown = { currentPassword: PASSWORD }) => a.call('DELETE', '/api/account/google', { ...(session === null ? {} : { cookie: session }), body, contract: false });
const identities = (a: Api, userId: string): number => a.db.prepare('SELECT count(*) FROM auth_identities WHERE user_id = ?').pluck().get(userId) as number;

/** Cuenta con Google + contrasena local + correo local verificado; deja UNA prueba CREATE_PASSWORD sin consumir (para EDGE-024-031). */
async function readyAccount(a: Api, oidc: FakeGoogleOidc, options: { verified?: boolean; email?: string | null } = {}): Promise<{ session: string; userId: string }> {
  const account = await bornWithGoogle(a);
  await reauthenticate(a, oidc, account.session);
  await reauthenticate(a, oidc, account.session);
  expect((await a.call('POST', '/api/account/password/create', { cookie: account.session, body: { newPassword: PASSWORD }, contract: false })).status).toBe(204);
  const email = options.email === undefined ? LOCAL_EMAIL : options.email;
  a.db.prepare('UPDATE users SET email = ?, email_verified_at = ? WHERE id = ?').run(email, options.verified === false || email === null ? null : '2026-11-20T00:00:00.000Z', account.userId);
  return account;
}

describe('T3975 desvincular Google (REQ-CRD24-003, REQ-CRD24-005, INV-024-005)', () => {
  it('con contrasena y correo local verificado: 204, la identidad se va, el principal vuelve al local, se conservan las sesiones, se invalidan las pruebas y sale GOOGLE_UNLINKED sin datos de Google [INV-024-005, REQ-CRD24-005] [EDGE-024-009]', async () => {
    const { a, oidc, sender } = await boot();
    const { session, userId } = await readyAccount(a, oidc);
    a.db.prepare("UPDATE users SET primary_email_source = 'GOOGLE' WHERE id = ?").run(userId);
    expect(a.db.prepare("SELECT count(*) FROM oauth_flow_states WHERE intent = 'CREATE_PASSWORD' AND user_id = ?").pluck().get(userId)).toBe(1);
    const done = await unlink(a, session);
    await flush();
    expect([done.status, done.text, done.headers['cache-control']]).toEqual([204, '', 'no-store']);
    expect(identities(a, userId)).toBe(0);
    expect(a.db.prepare('SELECT primary_email_source FROM users WHERE id = ?').pluck().get(userId)).toBe('LOCAL');
    expect(a.db.prepare('SELECT count(*) FROM oauth_flow_states WHERE user_id = ?').pluck().get(userId)).toBe(0);
    expect((await a.call('GET', '/api/auth/me', { cookie: session, contract: false })).status).toBe(200);
    const notice = sender.sent.find((m) => m.subject.startsWith('Desvinculaste Google'))!;
    expect(notice.to).toBe(LOCAL_EMAIL);
    expect(notice.text + notice.html).not.toContain(GOOGLE_SUB);
    expect(notice.text + notice.html).not.toContain(GOOGLE_EMAIL);
    expect(notice.text + notice.html).not.toContain(PASSWORD);
    expect((await a.call('POST', '/api/auth/login', { body: { username: 'gina.google', password: PASSWORD }, contract: false })).status).toBe(200);
  });

  it('EDGE-024-031: un segundo intento responde 409 (la cuenta ya no tiene Google) y no envia otro aviso', async () => {
    const { a, oidc, sender } = await boot();
    const { session } = await readyAccount(a, oidc);
    expect((await unlink(a, session)).status).toBe(204);
    await flush();
    const before = sender.sent.length;
    const auditBefore = a.db.prepare('SELECT count(*) FROM audit_log').pluck().get();
    expect(problem(await unlink(a, session))).toEqual({ status: 409, code: 'ERR-CRD24-GOOGLE-NOT-LINKED' });
    await flush();
    expect(sender.sent).toHaveLength(before);
    expect(a.db.prepare('SELECT count(*) FROM audit_log').pluck().get()).toBe(auditBefore);
  });

  it('H5 / BAJA-1: si una desvinculacion simultanea ya quito la identidad (borra 0 filas), responde 409 ERR-CRD24-GOOGLE-NOT-LINKED, sin aviso, sin auditoria nueva y sin revertir nada mas', async () => {
    const { a, oidc, sender } = await boot();
    const { session, userId } = await readyAccount(a, oidc);
    await flush();
    const sentBefore = sender.sent.length;
    const auditBefore = a.db.prepare('SELECT count(*) FROM audit_log').pluck().get();
    // Simula la carrera (READ COMMITTED): la identidad se ve en la lectura pero el DELETE no afecta ninguna fila.
    a.db.exec('CREATE TRIGGER t_h5_noop BEFORE DELETE ON auth_identities BEGIN SELECT RAISE(IGNORE); END');
    expect(problem(await unlink(a, session))).toEqual({ status: 409, code: 'ERR-CRD24-GOOGLE-NOT-LINKED' });
    await flush();
    expect(sender.sent).toHaveLength(sentBefore);
    expect(a.db.prepare('SELECT count(*) FROM audit_log').pluck().get()).toBe(auditBefore);
    expect(identities(a, userId)).toBe(1);
  });

  it('sin contrasena local: 409 ERR-CRD24-LAST-ACCESS-METHOD y la identidad sigue', async () => {
    const { a } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    expect(problem(await unlink(a, session))).toEqual({ status: 409, code: 'ERR-CRD24-LAST-ACCESS-METHOD' });
    expect(identities(a, userId)).toBe(1);
  });

  it('EDGE-024-030: sin correo local verificado (sin correo o sin verificar): 409 ERR-CRD24-NO-LOCAL-EMAIL con el texto de Neo y nada cambia', async () => {
    const { a, oidc } = await boot();
    const { session, userId } = await readyAccount(a, oidc, { verified: false });
    const blocked = await unlink(a, session);
    expect(problem(blocked)).toEqual({ status: 409, code: 'ERR-CRD24-NO-LOCAL-EMAIL' });
    expect((blocked.json as { detail: string }).detail).toBe('Agrega y verifica primero un correo local en tu cuenta.');
    a.db.prepare('UPDATE users SET email = NULL, email_verified_at = NULL WHERE id = ?').run(userId);
    expect(problem(await unlink(a, session))).toEqual({ status: 409, code: 'ERR-CRD24-NO-LOCAL-EMAIL' });
    expect(identities(a, userId)).toBe(1);
  });

  it('contrasena incorrecta: 401 uniforme y nada cambia; el contador es el MISMO de changePassword y deleteAccount y el 429 sale antes del hash (T24-05)', async () => {
    const { a, oidc } = await boot();
    const { session, userId } = await readyAccount(a, oidc);
    expect((await unlink(a, session, { currentPassword: 'incorrecta-1' })).status).toBe(401);
    // Los fallos restantes hasta el bloqueo se gastan por changePassword y deleteAccount: el contador es uno solo por usuario.
    for (let i = 1; i < MAX_FAILED_ATTEMPTS; i += 1) {
      const route = i % 2 === 0 ? '/api/account/password' : '/api/account/deletion';
      const body = i % 2 === 0 ? { currentPassword: 'incorrecta-2', newPassword: 'Otra-Clave-2026!' } : { confirmationPhrase: 'ELIMINAR MI CUENTA', password: 'incorrecta-3', backupConfirmationToken: 'x'.repeat(32) };
      expect([401, 422]).toContain((await a.call('POST', route, { cookie: session, body, contract: false })).status);
    }
    const locked = await unlink(a, session);
    expect(problem(locked).status).toBe(429);
    expect(identities(a, userId)).toBe(1);
  });

  it('EDGE-024-032: un fallo del proveedor de correo tras el commit no revierte la desvinculacion', async () => {
    const { a, oidc, sender } = await boot();
    const { session, userId } = await readyAccount(a, oidc);
    sender.failNext = true;
    expect((await unlink(a, session)).status).toBe(204);
    await flush();
    expect(identities(a, userId)).toBe(0);
    expect(sender.sent.some((m) => m.subject.startsWith('Desvinculaste Google'))).toBe(false);
  });

  it('cuerpo invalido 422, sin sesion 401, sin CSRF 403', async () => {
    const { a, oidc } = await boot();
    const { session } = await readyAccount(a, oidc);
    for (const body of [{}, { currentPassword: '' }, { currentPassword: PASSWORD, extra: 1 }, { currentPassword: 5 }]) expect((await unlink(a, session, body)).status).toBe(422);
    expect((await unlink(a, null)).status).toBe(401);
    expect((await a.call('DELETE', '/api/account/google', { cookie: session, csrf: false, body: { currentPassword: PASSWORD }, contract: false })).status).toBe(403);
  });
});
