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
  it('borra terminales y vencidas mas viejas que ttl_days (7) y conserva la PENDING vigente y las recientes', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    seedInvitation(api, 1, 'CONSUMED', 10, -3); // terminal vieja: se borra
    seedInvitation(api, 2, 'REVOKED', 10, -3); // terminal vieja: se borra
    seedInvitation(api, 3, 'PENDING', 20, -8); // vencida hace mas de ttl_days: se borra
    seedInvitation(api, 4, 'PENDING', 10, 5); // reenviada: sigue vigente aunque creada hace 10 dias: se conserva
    seedInvitation(api, 5, 'CONSUMED', 2, -1); // terminal reciente: se conserva
    const result = await purgeEmailInvitationRows(api.deps);
    expect(result).toEqual({ rowsPurged: 3, verificationTokensPurged: 0 });
    expect(api.db.prepare('SELECT id FROM email_invitations ORDER BY id').pluck().all()).toEqual(['inv-4', 'inv-5']);
    expect(await purgeEmailInvitationRows(api.deps)).toEqual({ rowsPurged: 0, verificationTokensPurged: 0 });
  });

  it('el plazo sale de la clave del catalogo: con ttl_days = 30 no se borra lo de 10 dias', async () => {
    api = await createApi();
    api.clock.setClock(NOW.slice(0, 10), NOW);
    api.db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at) VALUES ('invitations.email.ttl_days', '30', 'prueba', '2026-11-20T00:00:00.000Z')").run();
    seedInvitation(api, 1, 'CONSUMED', 10, -3);
    seedInvitation(api, 2, 'REVOKED', 40, -3);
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
