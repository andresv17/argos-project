import { afterEach, describe, expect, it } from 'vitest';
import { purgeEmailInvitationRows } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { createApi, type Api } from './api/api-harness.ts';

/** Retencion de email_invitations (plazo = invitations.email.ttl_days) y de email_verification_tokens cableada al mantenimiento (023, Bloque F). REQ-INV23-010, INV-023-003. */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const NOW = '2026-12-20T12:00:00.000Z';
const day = (n: number): string => new Date(Date.parse(NOW) - n * 86_400_000).toISOString();

function seedInvitation(a: Api, n: number, status: string, createdDaysAgo: number, expiresDaysAhead: number): void {
  a.db
    .prepare('INSERT INTO email_invitations (id, inviter_user_id, email_hash, token_hash, expires_at, status, created_at, last_sent_at, resend_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)')
    .run(`inv-${n}`, 'u', 'a'.repeat(64), String(n).padStart(64, '0'), day(-expiresDaysAhead), status, day(createdDaysAgo), day(createdDaysAgo));
}

describe('retencion de invitaciones por correo [REQ-INV23-010]', () => {
  it('H-03: el plazo corre desde expires_at (no created_at): borra lo vencido hace mas de ttl_days (7) y conserva la vigente, la reciente y el vinculo de una cuenta PENDING', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    const [pendingUser] = api.db.prepare('SELECT id FROM users LIMIT 1').pluck().all() as string[];
    api.db.prepare("UPDATE users SET account_status = 'PENDING' WHERE id = ?").run(pendingUser);
    seedInvitation(api, 1, 'CONSUMED', 20, -10); // vencida hace 10 d: se borra
    seedInvitation(api, 2, 'REVOKED', 20, -10); // se borra
    seedInvitation(api, 3, 'PENDING', 20, -8); // PENDING vencida hace 8 d: se borra
    seedInvitation(api, 4, 'PENDING', 30, 5); // reenviada, vigente aunque creada hace 30 d: se conserva
    seedInvitation(api, 5, 'CONSUMED', 9, -2); // vencida hace 2 d: se conserva
    seedInvitation(api, 6, 'CONSUMED', 40, -20); // consumida por una cuenta PENDING: se conserva «Invitado por X»
    api.db.prepare("UPDATE email_invitations SET consumed_by_user_id = ? WHERE id = 'inv-6'").run(pendingUser);
    const result = await purgeEmailInvitationRows(api.deps);
    expect(result).toEqual({ rowsPurged: 3, verificationTokensPurged: 0 });
    expect(api.db.prepare('SELECT id FROM email_invitations ORDER BY id').pluck().all()).toEqual(['inv-4', 'inv-5', 'inv-6']);
    expect(await purgeEmailInvitationRows(api.deps)).toEqual({ rowsPurged: 0, verificationTokensPurged: 0 });
  });

  it('el plazo sale de la clave del catalogo: con ttl_days = 30 no se borra lo vencido hace 10 dias, si lo de hace 40', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    api.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES ('invitations.email.ttl_days', '30', 'prueba', '2026-11-20T00:00:00.000Z')").run();
    seedInvitation(api, 1, 'CONSUMED', 20, -10);
    seedInvitation(api, 2, 'REVOKED', 60, -40);
    expect((await purgeEmailInvitationRows(api.deps)).rowsPurged).toBe(1);
    expect(api.db.prepare('SELECT id FROM email_invitations').pluck().all()).toEqual(['inv-1']);
  });

  it('los tokens de verificacion consumidos o vencidos con mas de 30 dias se borran; los recientes y los vigentes se conservan', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    const userId = api.db.prepare('SELECT id FROM users LIMIT 1').pluck().get() as string;
    const insert = api.db.prepare('INSERT INTO email_verification_tokens (id, user_id, email_hash, token_hash, created_at, expires_at, consumed_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    insert.run('t1', userId, 'a'.repeat(64), '1'.repeat(64), day(40), day(39), day(39)); // consumido y viejo
    insert.run('t2', userId, 'a'.repeat(64), '2'.repeat(64), day(40), day(39), null); // vencido y viejo
    insert.run('t3', userId, 'a'.repeat(64), '3'.repeat(64), day(5), day(4), null); // vencido pero reciente (pendiente de 30 dias)
    insert.run('t4', userId, 'a'.repeat(64), '4'.repeat(64), day(1), day(-1), null); // vigente
    expect((await purgeEmailInvitationRows(api.deps)).verificationTokensPurged).toBe(2);
    expect(api.db.prepare('SELECT id FROM email_verification_tokens ORDER BY id').pluck().all()).toEqual(['t3', 't4']);
  });
});
