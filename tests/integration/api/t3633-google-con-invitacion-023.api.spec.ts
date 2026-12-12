import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc, type FakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { ANA, REFERENCE_NOW, REFERENCE_TODAY, USERNAMES, identityState } from '../../fixtures/identity-fixtures.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * Alta con Google desde una invitacion por correo (023, Bloque F, 4B, [GH:#76]): el token viaja en el cuerpo, el correo de Google se compara contra el hash y todo desajuste es el 404 uniforme.
 * REQ-INV23-006, REQ-INV23-007, REQ-INV23-008, EDGE-023-002, EDGE-023-003.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const cookiesOf = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const valueOf = (r: ApiResponse, name: string): string => cookiesOf(r).find((c) => c.startsWith(`${name}=`))!.split(';')[0]!.split('=')[1]!;
const stateOfUrl = (url: string): string => new URL(url).searchParams.get('state')!;

async function setup(): Promise<{ a: Api; oidc: FakeGoogleOidc; token: string }> {
  const sender = new MemoryEmailSender();
  const oidc = fakeGoogleOidc();
  api = await createApi(identityState(), { email: { sender, publicBaseUrl: 'https://tipi.pet' }, google: { oidc, entropy: new SequentialEntropy() } });
  api.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
  const cookie = await api.login(USERNAMES[ANA]!);
  await api.call('POST', '/api/invitations/email', { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
  await flush();
  return { a: api, oidc, token: /invite=([A-Za-z0-9_-]+)/.exec(sender.sent[0]!.text)![1]! };
}
const startInvite = (a: Api, token: string) => a.call('POST', '/api/auth/google/start-invite', { body: { inviteToken: token }, contract: false });
const callback = (a: Api, start: ApiResponse) => a.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${stateOfUrl((start.json as { authorizationUrl: string }).authorizationUrl)}`, { csrf: false, contract: false, cookie: `argos_oauth=${valueOf(start, 'argos_oauth')}` });

describe('4B alta con Google desde invitacion [REQ-INV23-006, EDGE-023-003]', () => {
  it('EDGE-023-003: Google con el correo invitado: paso de usuario, cuenta PENDING y token consumido por la cuenta nueva', async () => {
    const { a, oidc, token } = await setup();
    oidc.identity = { sub: 'sub-invitada', email: 'Lucia@Ejemplo.com' };
    const start = await startInvite(a, token);
    expect(start.status).toBe(200);
    expect(start.headers['location']).toBeUndefined();
    const step = await callback(a, start);
    expect(step.status).toBe(200);
    const created = await a.call('POST', '/api/auth/google/username', { cookie: `argos_oauth=${valueOf(step, 'argos_oauth')}`, body: { username: 'lucia.google', adultDeclaration: true, termsAccepted: true }, contract: false });
    expect([created.status, created.json]).toEqual([201, { accountStatus: 'PENDING' }]);
    const row = a.db.prepare('SELECT status, consumed_by_user_id AS by FROM email_invitations').get() as { status: string; by: string };
    expect(row.status).toBe('CONSUMED');
    expect(row.by).toBe(a.db.prepare("SELECT id FROM users WHERE username = 'lucia.google'").pluck().get());
    expect(problemOf(await a.call('POST', '/api/invitations/email/validate', { body: { token }, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
  });

  it('Google con OTRO correo: el mismo 404 uniforme, sin paso de usuario ni cuenta, y la invitacion sigue pendiente', async () => {
    const { a, oidc, token } = await setup();
    oidc.identity = { sub: 'sub-otra', email: 'otra@ejemplo.com' };
    const done = await callback(a, await startInvite(a, token));
    expect(problemOf(done)).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect(a.db.prepare("SELECT count(*) FROM oauth_flow_states WHERE phase = 'USERNAME'").pluck().get()).toBe(0);
    expect(a.db.prepare('SELECT status FROM email_invitations').pluck().get()).toBe('PENDING');
  });

  it('token inexistente, revocado o mal formado al iniciar: 404 uniforme; sin token o con campos extra: 422', async () => {
    const { a, token } = await setup();
    expect(problemOf(await startInvite(a, 'x'.repeat(43)))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    a.db.prepare("UPDATE email_invitations SET status = 'REVOKED', email_ciphertext = NULL, email_key_version = NULL").run();
    expect(problemOf(await startInvite(a, token))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect((await a.call('POST', '/api/auth/google/start-invite', { body: {}, contract: false })).status).toBe(422);
    expect((await a.call('POST', '/api/auth/google/start-invite', { body: { inviteToken: token, otro: 1 }, contract: false })).status).toBe(422);
  });

  it('el estado del flujo solo guarda el id de la invitacion: ni el token ni el correo', async () => {
    const { a, oidc, token } = await setup();
    oidc.identity = { sub: 'sub-invitada', email: 'lucia@ejemplo.com' };
    await startInvite(a, token);
    const dump = JSON.stringify(a.db.prepare('SELECT * FROM oauth_flow_states').all());
    expect(dump).not.toContain(token);
    expect(dump).not.toContain('lucia');
  });
});
