import { afterEach, describe, expect, it } from 'vitest';
import { MemoryEmailSender } from '../../../src/infrastructure/adapters/memory-email-sender.adapter.ts';
import { ANA, ELENA, IDENTITY_PASSWORDS, USERNAMES } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/** T3632 (023, Bloque F): al eliminar la cuenta del invitador sus invitaciones por correo pendientes quedan REVOKED y su enlace deja de servir. REQ-INV23-005, EDGE-023-007. */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const flush = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('T3632 baja del invitador [REQ-INV23-005, EDGE-023-007]', () => {
  it('EDGE-023-007: eliminar la cuenta revoca las pendientes; el token ya no valida ni permite registrarse; las de otra persona no se tocan', async () => {
    const sender = new MemoryEmailSender();
    api = await createIdentityApi({ email: { sender, publicBaseUrl: 'https://tipi.pet' } });
    const elena = await api.login('elena.solo');
    const ana = await api.login(USERNAMES[ANA]!);
    await api.call('POST', '/api/invitations/email', { cookie: elena, body: { email: 'lucia@ejemplo.com' }, contract: false });
    await api.call('POST', '/api/invitations/email', { cookie: ana, body: { email: 'otra@ejemplo.com' }, contract: false });
    await flush();
    const token = /invite=([A-Za-z0-9_-]+)/.exec(sender.sent[0]!.text)![1]!;
    const confirmation = await api.issueConfirmationToken(ELENA);
    const deleted = await api.call('POST', '/api/account/deletion', { cookie: elena, body: { confirmationPhrase: 'ELIMINAR MI CUENTA', password: IDENTITY_PASSWORDS['elena.solo'], backupConfirmationToken: confirmation } });
    expect(deleted.status).toBe(204);
    const statuses = api.db.prepare('SELECT status FROM email_invitations ORDER BY created_at, id').pluck().all();
    expect(statuses.sort()).toEqual(['PENDING', 'REVOKED']);
    // C-5: la fila del usuario eliminado ya no enlaza a la persona ni a su correo.
    const revoked = api.db.prepare("SELECT inviter_user_id AS i, email_hash AS h FROM email_invitations WHERE status = 'REVOKED'").get() as { i: string; h: string };
    expect(revoked.i).not.toBe(ELENA);
    expect(revoked.h).toBe('0'.repeat(64));
    expect(api.db.prepare("SELECT email_hash FROM email_invitations WHERE status = 'PENDING'").pluck().get()).not.toBe('0'.repeat(64));
    expect(problemOf(await api.call('POST', '/api/invitations/email/validate', { body: { token }, contract: false }))).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
    const registered = await api.call('POST', '/api/auth/register', { body: { username: 'lucia.nueva', displayName: 'Lucia', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'lucia@ejemplo.com', adultDeclaration: true, termsAccepted: true, inviteToken: token }, contract: false });
    expect(problemOf(registered)).toEqual({ status: 404, code: 'ERR-INV23-NOT-FOUND' });
  });
});
