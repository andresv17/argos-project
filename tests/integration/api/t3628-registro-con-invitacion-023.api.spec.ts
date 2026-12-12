import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3628 por HTTP sobre SQLite (023, Bloque F, [GH:#76]): registro con `inviteToken`, sin precarga del correo; el servidor valida la coincidencia contra el hash y consume en la misma transaccion.
 * REQ-INV23-006, REQ-INV23-007, REQ-INV23-008, EDGE-023-002, EDGE-023-003.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'lucia.nueva', displayName: 'Lucia', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'lucia@ejemplo.com', adultDeclaration: true, termsAccepted: true, ...overrides });

async function invited(): Promise<{ a: Api; token: string }> {
  const sender = new MemoryEmailSender();
  api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
  const cookie = await api.login(USERNAMES[ANA]!);
  await api.call('POST', '/api/invitations/email', { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
  await flush();
  return { a: api, token: /invite=([A-Za-z0-9_-]+)/.exec(sender.sent[0]!.text)![1]! };
}

describe('T3628 registro con invitacion [REQ-INV23-006, REQ-INV23-007, REQ-INV23-008]', () => {
  it('REQ-INV23-007, REQ-INV23-008: invitar, registrarse con el mismo correo (otra capitalizacion) = 201 PENDING; el token queda consumido por la nueva cuenta y reusarlo = 404', async () => {
    const { a, token } = await invited();
    const created = await a.call('POST', '/api/auth/register', { body: registration({ email: 'LUCIA@Ejemplo.com', inviteToken: token }), contract: false });
    expect([created.status, created.json]).toEqual([201, { accountStatus: 'PENDING' }]);
    const row = a.db.prepare('SELECT status, consumed_by_user_id AS by FROM email_invitations').get() as { status: string; by: string };
    expect(row.status).toBe('CONSUMED');
    expect(row.by).toBe(a.db.prepare("SELECT id FROM users WHERE username = 'lucia.nueva'").pluck().get());
    expect(problemOf(await a.call('POST', '/api/invitations/email/validate', { body: { token }, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    const reuse = await a.call('POST', '/api/auth/register', { body: registration({ username: 'otra.cuenta', inviteToken: token }), contract: false });
    expect(problemOf(reuse)).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    expect(a.db.prepare("SELECT count(*) FROM users WHERE username = 'otra.cuenta'").pluck().get()).toBe(0);
  });

  it('un correo distinto del invitado o un token inexistente dan el mismo 404 y no crean cuenta', async () => {
    const { a, token } = await invited();
    const mismatch = await a.call('POST', '/api/auth/register', { body: registration({ email: 'otra@ejemplo.com', inviteToken: token }), contract: false });
    const unknown = await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: 'x'.repeat(43) }), contract: false });
    expect([problemOf(mismatch), problemOf(unknown)]).toEqual([{ status: 404, code: 'ERR-INV23-NOT-FOUND' }, { status: 404, code: 'ERR-INV23-NOT-FOUND' }]);
    expect(mismatch.json).toEqual(unknown.json);
    expect(a.db.prepare("SELECT count(*) FROM users WHERE username = 'lucia.nueva'").pluck().get()).toBe(0);
    expect(a.db.prepare('SELECT status FROM email_invitations').pluck().get()).toBe('PENDING');
  });

  it('un token vencido o revocado = 404; el registro sin invitacion sigue igual', async () => {
    const { a, token } = await invited();
    a.db.prepare("UPDATE email_invitations SET expires_at = '2026-01-01T00:00:00.000Z'").run();
    expect((await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: token }), contract: false })).status).toBe(404);
    expect((await a.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
  });

  it('el correo ya en uso sigue siendo 409 aun con invitacion vigente (unicidad global D23-19)', async () => {
    const { a, token } = await invited();
    a.db.prepare("UPDATE users SET email = 'lucia@ejemplo.com' WHERE username = ?").run(USERNAMES[ANA]);
    expect(problemOf(await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: token }), contract: false }))).toEqual({ status: 409, code: 'ERR-AUTH23-EMAIL-IN-USE' });
  });

  it('inviteToken no textual = 422', async () => {
    const { a } = await invited();
    expect((await a.call('POST', '/api/auth/register', { body: registration({ inviteToken: 5 }), contract: false })).status).toBe(422);
  });
});
