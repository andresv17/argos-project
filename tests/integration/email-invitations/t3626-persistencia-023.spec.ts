import { afterEach, describe, expect, it } from 'vitest';
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../src/application/ports/email-invitation.port.ts';
import { addDaysIso, hashInviteEmail, hashInviteToken, isInviteTokenShape, normalizeInviteEmail } from '../../../src/domain/invitations/email-invitation.ts';
import { memoryEmailInvitationRepository } from '../../../src/infrastructure/persistence/memory/in-memory-email-invitation-repository.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqliteEmailInvitationRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-email-invitation-repository.ts';

/** T3626 (023, Bloque F): hashes, un solo uso, rotacion y paridad memoria/SQLite. REQ-INV23-003, REQ-INV23-010, INV-023-003. */
const NOW = '2026-12-10T12:00:00.000Z';
const TOKEN = 'tokenSecretoDeInvitacion_0123456789-abcdef';
const EMAIL = 'lucia@ejemplo.com';
const SECRET = 'a'.repeat(64);

const record = (over: Partial<EmailInvitationRecord> = {}): EmailInvitationRecord => ({
  id: 'inv-1', inviterUserId: 'user-1', emailHash: hashInviteEmail(EMAIL, SECRET), emailHashVersion: 1, tokenHash: hashInviteToken(TOKEN), expiresAt: addDaysIso(NOW, 7), status: 'PENDING',
  contextKind: null, contextRef: null, contextRole: null, createdAt: NOW, lastSentAt: NOW, resendCount: 0, consumedAt: null, consumedByUserId: null, ...over,
});

let db: SqliteDatabase | null = null;
afterEach(() => {
  db?.close();
  db = null;
});

const engines: ReadonlyArray<readonly [string, () => EmailInvitationRepositoryPort]> = [
  ['memoria', () => memoryEmailInvitationRepository({})],
  ['sqlite', () => { db = openSqliteDatabase(IN_MEMORY_DATABASE); return sqliteEmailInvitationRepository(db); }],
];

describe('T3626 dominio [INV-023-003]', () => {
  it('INV-023-003: el hash del token es SHA-256 y el del correo es HMAC; ninguno contiene el original', () => {
    expect(hashInviteToken(TOKEN)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(TOKEN)).not.toContain(TOKEN);
    expect(hashInviteEmail(EMAIL, SECRET)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteEmail(EMAIL, SECRET)).not.toBe(hashInviteEmail(EMAIL, 'b'.repeat(64)));
  });
  it('normaliza el correo y descarta formas invalidas o > 254', () => {
    expect(normalizeInviteEmail('  Lucia@Ejemplo.COM ')).toBe(EMAIL);
    expect([normalizeInviteEmail('sin-arroba'), normalizeInviteEmail(`${'a'.repeat(250)}@b.co`), normalizeInviteEmail(7)]).toEqual([null, null, null]);
    expect([isInviteTokenShape(TOKEN), isInviteTokenShape('corto'), isInviteTokenShape('x'.repeat(30) + '!')]).toEqual([true, false, false]);
  });
});

describe.each(engines)('T3626 repositorio %s', (_name, make) => {
  it('inserta, busca por hash del token y cuenta vigentes', async () => {
    const repo = make();
    await repo.insert(record(), null);
    expect((await repo.findByTokenHash(hashInviteToken(TOKEN)))?.id).toBe('inv-1');
    expect(await repo.findByTokenHash(hashInviteToken('otro'))).toBeNull();
    expect(await repo.countActiveByInviter('user-1', NOW)).toBe(1);
    expect(await repo.countActiveByInviter('user-1', addDaysIso(NOW, 8))).toBe(0);
    expect((await repo.findActiveByInviterAndEmail('user-1', hashInviteEmail(EMAIL, SECRET), NOW))?.id).toBe('inv-1');
  });
  it('el token es de un solo uso: el segundo consumo y el consumo vencido fallan', async () => {
    const repo = make();
    await repo.insert(record(), null);
    expect(await repo.consume('inv-1', 'user-9', NOW)).toBe(true);
    expect(await repo.consume('inv-1', 'user-8', NOW)).toBe(false);
    expect(await repo.findById('inv-1')).toMatchObject({ status: 'CONSUMED', consumedByUserId: 'user-9', consumedAt: NOW });
    await repo.insert(record({ id: 'inv-2', tokenHash: hashInviteToken('x2') }), null);
    expect(await repo.consume('inv-2', 'user-9', addDaysIso(NOW, 8))).toBe(false);
  });
  it('reenviar rota el hash: el token anterior ya no se encuentra y el contador sube', async () => {
    const repo = make();
    await repo.insert(record(), null);
    expect(await repo.rotateToken('inv-1', hashInviteToken('nuevo'), addDaysIso(NOW, 14), NOW, null)).toBe(true);
    expect(await repo.findByTokenHash(hashInviteToken(TOKEN))).toBeNull();
    expect(await repo.findByTokenHash(hashInviteToken('nuevo'))).toMatchObject({ id: 'inv-1', resendCount: 1 });
  });
  it('revocar es idempotente y revokePendingByInviter solo toca las PENDING del invitador', async () => {
    const repo = make();
    await repo.insert(record(), null);
    await repo.insert(record({ id: 'inv-2', tokenHash: hashInviteToken('b') }), null);
    await repo.insert(record({ id: 'inv-3', inviterUserId: 'user-2', tokenHash: hashInviteToken('c') }), null);
    expect([await repo.revoke('inv-1'), await repo.revoke('inv-1')]).toEqual([true, false]);
    expect(await repo.revokePendingByInviter('user-1')).toBe(1);
    expect((await repo.findById('inv-2'))?.status).toBe('REVOKED');
    expect((await repo.findById('inv-3'))?.status).toBe('PENDING');
    expect((await repo.listPendingSealedByInviter('user-1', NOW)).length).toBe(0);
  });
  it('purgeBefore (por expires_at) borra lo vencido y no lo vigente', async () => {
    const repo = make();
    await repo.insert(record(), null);
    await repo.insert(record({ id: 'inv-2', tokenHash: hashInviteToken('b'), status: 'REVOKED', expiresAt: NOW }), null);
    expect(await repo.purgeBefore(addDaysIso(NOW, 1), 10)).toBe(1); // H-03: el plazo corre desde expires_at, no desde created_at
    expect((await repo.findById('inv-1'))?.id).toBe('inv-1');
  });
});

describe('T3626 la base no contiene el token ni el correo en claro [REQ-INV23-010]', () => {
  it('volcado de la tabla SQLite', async () => {
    db = openSqliteDatabase(IN_MEMORY_DATABASE);
    await sqliteEmailInvitationRepository(db).insert(record(), null);
    const dump = JSON.stringify(db.prepare('SELECT * FROM email_invitations').all());
    expect(dump).not.toContain(TOKEN);
    expect(dump).not.toContain(EMAIL);
    expect(dump).not.toContain('ejemplo.com');
  });
});
