import { afterEach, describe, expect, it } from 'vitest';
import { purgeEmailInvitationRows } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/** C-4 (023, Bloque F): rotar la clave HMAC invalida los hashes pendientes y el mantenimiento los retira. REQ-INV23-010, INV-023-003. */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('C-4 rotacion de la clave de invitaciones', () => {
  it('con otra version la invitacion pendiente no coincide al registrarse (404) y el mantenimiento la revoca; la nueva con la clave nueva funciona', async () => {
    const sender = new MemoryEmailSender();
    api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
    const cookie = await api.login(USERNAMES[ANA]!);
    await api.call('POST', '/api/invitations/email', { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
    await flush();
    const token = /invite=([A-Za-z0-9_-]+)/.exec(sender.sent[0]!.text)![1]!;
    expect(api.db.prepare('SELECT email_hash_version FROM email_invitations').pluck().get()).toBe(1);
    // Rotacion: clave y version nuevas.
    (api.deps as { inviteHmac?: { secret: string; version: number } }).inviteHmac = { secret: 'rotada-'.padEnd(40, 'x'), version: 2 };
    const body = { username: 'lucia.nueva', displayName: 'Lucia', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'lucia@ejemplo.com', adultDeclaration: true, termsAccepted: true, inviteToken: token };
    expect(problemOf(await api.call('POST', '/api/auth/register', { body, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    await purgeEmailInvitationRows(api.deps);
    expect(api.db.prepare('SELECT status FROM email_invitations').pluck().get()).toBe('REVOKED');
    await api.call('POST', '/api/invitations/email', { cookie, body: { email: 'lucia@ejemplo.com' }, contract: false });
    expect(api.db.prepare("SELECT email_hash_version FROM email_invitations WHERE status = 'PENDING'").pluck().get()).toBe(2);
  });
});
