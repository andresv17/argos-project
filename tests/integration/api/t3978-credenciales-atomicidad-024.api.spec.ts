import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc, type FakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3978 (024, Bloque D, GH #180): propiedades transversales de las credenciales por HTTP sobre SQLite (Google SIMULADO): intencion CREATE_PASSWORD no intercambiable con DELETE, atomicidad de crear contrasena (T24-01, EDGE-024-029)
 * y de desvincular (EDGE-024-032: nada queda a medias si un paso falla). Nota H2 (lock): esta suite cubre SOLO el fallo de auditoria y el del proveedor de correo; el «fallo de resolucion del destinatario» no es alcanzable (el destinatario es el correo local ya validado) y no se declara. El aviso GOOGLE_UNLINKED es envio unico best-effort post-commit solo al correo local, sin reintento ni outbox [DECISION-NEO-2026-12-14-D]. Las demas suites del bloque: t3972, t3974 y t3975 (api), t3976 (plantillas) y el contrato de repositorios.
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

async function reauthenticate(a: Api, oidc: FakeGoogleOidc, session: string): Promise<void> {
  const started = await a.call('POST', '/api/account/password/create/reauth', { cookie: session, contract: false });
  expect(started.status).toBe(200);
  oidc.authTimeSeconds = nowSeconds(a) - 3;
  const done = await callback(a, `argos_oauth=${valueOf(cookieNamed(started, 'argos_oauth'))}`, `code=${GOOGLE_CODE}&state=${stateOfUrl((started.json as { authorizationUrl: string }).authorizationUrl)}`);
  expect(done.status).toBe(200);
}


const createPassword = (a: Api, session: string, body: unknown = { newPassword: PASSWORD }) => a.call('POST', '/api/account/password/create', { cookie: session, body, contract: false });
const unlink = (a: Api, session: string) => a.call('DELETE', '/api/account/google', { cookie: session, body: { currentPassword: PASSWORD }, contract: false });
const failAudit = (a: Api): void => void a.db.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT, 'fallo simulado'); END");
const restoreAudit = (a: Api): void => void a.db.exec('DROP TRIGGER fail_audit');

describe('T3978 intencion CREATE_PASSWORD no intercambiable con DELETE (T24-01, REQ-CRD24-002)', () => {
  it('una prueba CREATE_PASSWORD no sirve para eliminar la cuenta con Google (403 ERR-ACCOUNT-DELETE-REAUTH-REQUIRED) y la cuenta queda intacta', async () => {
    const { a, oidc } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session);
    const denied = await a.call('POST', '/api/account/deletion/google', { cookie: session, body: { confirmationPhrase: 'ELIMINAR MI CUENTA' }, contract: false });
    expect(problem(denied)).toEqual({ status: 403, code: 'ERR-ACCOUNT-DELETE-REAUTH-REQUIRED' });
    expect(a.db.prepare('SELECT count(*) FROM users WHERE id = ?').pluck().get(userId)).toBe(1);
    expect((await createPassword(a, session)).status).toBe(204);
  });
});

describe('T3978 atomicidad (T24-01, EDGE-024-029, EDGE-024-032)', () => {
  it('si crear la contrasena falla despues de consumir la prueba, todo se revierte: sigue sin contrasena y la prueba sigue vigente para el reintento', async () => {
    const { a, oidc, sender } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session);
    failAudit(a);
    expect((await createPassword(a, session)).status).toBe(500);
    expect(a.db.prepare('SELECT password_hash FROM users WHERE id = ?').pluck().get(userId)).toBe('!no-password!');
    expect(a.db.prepare("SELECT count(*) FROM oauth_flow_states WHERE intent = 'CREATE_PASSWORD' AND user_id = ?").pluck().get(userId)).toBe(1);
    await flush();
    expect(sender.sent.some((m) => m.subject.startsWith('Creaste una clave'))).toBe(false);
    restoreAudit(a);
    expect((await createPassword(a, session)).status).toBe(204);
  });

  it('si desvincular falla a mitad (auditoria), no queda a medias: la identidad, el correo principal y las pruebas siguen y no sale el aviso; sin el fallo, desvincula', async () => {
    const { a, oidc, sender } = await boot();
    const { session, userId } = await bornWithGoogle(a);
    await reauthenticate(a, oidc, session);
    await reauthenticate(a, oidc, session);
    expect((await createPassword(a, session)).status).toBe(204);
    a.db.prepare("UPDATE users SET email = 'gina@ejemplo.com', email_verified_at = '2026-11-20T00:00:00.000Z', primary_email_source = 'GOOGLE' WHERE id = ?").run(userId);
    failAudit(a);
    expect((await unlink(a, session)).status).toBe(500);
    await flush();
    expect(a.db.prepare('SELECT count(*) FROM auth_identities WHERE user_id = ?').pluck().get(userId)).toBe(1);
    expect(a.db.prepare('SELECT primary_email_source FROM users WHERE id = ?').pluck().get(userId)).toBe('GOOGLE');
    expect(a.db.prepare("SELECT count(*) FROM oauth_flow_states WHERE intent = 'CREATE_PASSWORD' AND user_id = ?").pluck().get(userId)).toBe(1);
    expect(sender.sent.some((m) => m.subject.startsWith('Desvinculaste Google'))).toBe(false);
    restoreAudit(a);
    expect((await unlink(a, session)).status).toBe(204);
  });
});
