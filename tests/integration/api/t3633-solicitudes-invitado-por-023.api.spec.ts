import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { ANDRES, USERS } from '../../fixtures/application-harness.ts';
import { createApi, type Api } from './api-harness.ts';

/** 5B (023, Bloque F): /admin → Solicitudes marca «Invitado por X» leyendo email_invitations, sin correos. REQ-INV23-008, REQ-INV23-010. */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NOW = '2026-11-23T12:00:00.000Z';

async function seedPending(a: Api, name: string): Promise<string> {
  const id = randomUUID();
  await a.deps.uow.runInTransaction((r) => r.users.insert({ id, username: name, displayName: name, createdAt: NOW, email: `${name}@example.test`, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'argon2$fixture', accountStatus: 'PENDING' }));
  return id;
}

describe('5B invitado por X en Solicitudes [REQ-INV23-008]', () => {
  it('la cuenta que consumio una invitacion lleva invitedBy con el usuario del invitador; las demas no; nunca un correo', async () => {
    const kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
    api = await createApi(undefined, { admin: kit.admin });
    api.clock.setClock(NOW.slice(0, 10), NOW);
    const { cookie } = await adminLogin(api);
    const invited = await seedPending(api, 'invitada.uno');
    await seedPending(api, 'sin.invitacion');
    api.db
      .prepare("INSERT INTO email_invitations (id, inviter_user_id, email_hash, token_hash, expires_at, status, created_at, last_sent_at, resend_count, consumed_at, consumed_by_user_id) VALUES (?, ?, ?, ?, ?, 'CONSUMED', ?, ?, 0, ?, ?)")
      .run(randomUUID(), ANDRES, 'a'.repeat(64), 'b'.repeat(64), '2026-12-30T00:00:00.000Z', NOW, NOW, NOW, invited);
    const list = await api.call('GET', '/api/admin/registrations', { cookie: cookie!, contract: false });
    const items = (list.json as { items: { username: string; invitedBy?: string }[] }).items;
    expect(items.find((i) => i.username === 'invitada.uno')?.invitedBy).toBe(USERS.find((u) => u.id === ANDRES)!.username);
    expect(items.find((i) => i.username === 'sin.invitacion')).not.toHaveProperty('invitedBy');
    expect(list.text).not.toContain('@');
  });
});
