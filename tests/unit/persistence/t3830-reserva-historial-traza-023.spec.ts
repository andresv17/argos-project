import { copyFileSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { UserExistenceTraceRepository } from '../../../src/application/ports/user-existence-trace.port.ts';
import { RESERVATION_DAYS, reservedUntilOf, purgeAfterOf, DEACTIVATION_REASONS } from '../../../src/domain/account/user-existence-trace.ts';
import { memoryUserExistenceTraceRepository } from '../../../src/infrastructure/persistence/memory/in-memory-user-existence-trace.ts';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase, type SqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { sqliteUserExistenceTraceRepository } from '../../../src/infrastructure/persistence/sqlite/sqlite-user-existence-trace.ts';

/**
 * T3830 / T3832 (Feature 023, Bloque C; admin-users 0.1.3 APPROVED por Neo 2026-12-13): la RESERVA del nombre (30 dias, `reserved_until > now`) se separa del HISTORIAL de la traza (36 meses);
 * un mismo nombre acumula varias filas historicas (id distinto) consultables; `deletion_reason` se persiste. Paridad memoria / SQLite (la 0081 equivale a la 0077 de PostgreSQL, NO verificada en vivo).
 */
const DELETED = '2026-12-13T10:00:00.000Z';
const day = (iso: string, days: number): string => new Date(Date.parse(iso) + days * 86_400_000).toISOString();
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

let db: SqliteDatabase | null = null;
afterEach(() => {
  db?.close();
  db = null;
});

const backends: ReadonlyArray<readonly [string, () => UserExistenceTraceRepository]> = [
  ['memoria', () => memoryUserExistenceTraceRepository({ users: [], userExistenceTrace: [] })],
  [
    'sqlite',
    () => {
      db = openSqliteDatabase(IN_MEMORY_DATABASE);
      return sqliteUserExistenceTraceRepository(db);
    },
  ],
];

const baja = (n: number, deletedAt: string, reason: 'ABUSE' | 'TEST_ACCOUNT' | null, username = 'Luna.Repetida') => ({
  id: id(n),
  username,
  requestedAt: '2026-01-01T00:00:00.000Z',
  acceptedAt: '2026-01-02T00:00:00.000Z',
  deletedAt,
  channel: reason === null ? ('SELF_PORTAL' as const) : ('ADMIN_BAJA' as const),
  reason,
  reservedUntil: reservedUntilOf(deletedAt),
  purgeAfter: purgeAfterOf(deletedAt),
});

describe('T3830 reglas puras de la reserva [REQ-USR23-013, D23-05 b]', () => {
  it('la reserva es baja + 30 dias exactos y el historial sigue en 36 meses', () => {
    expect(RESERVATION_DAYS).toBe(30);
    expect(reservedUntilOf(DELETED)).toBe('2027-01-12T10:00:00.000Z');
    expect(purgeAfterOf(DELETED)).toBe('2029-12-13T10:00:00.000Z');
    expect(() => reservedUntilOf('13/12/2026')).toThrow('Instante UTC invalido');
  });

  it('el enum de motivos incluye TEST_ACCOUNT y conserva el orden del contrato 0.1.3', () => {
    expect([...DEACTIVATION_REASONS]).toEqual(['ABUSE', 'DUPLICATE_ACCOUNT', 'OWNER_REQUEST', 'LEGAL_REQUEST', 'TEST_ACCOUNT', 'OTHER']);
  });
});

describe.each(backends)('T3830 traza %s: reserva de 30 dias e historial por nombre', (_name, make) => {
  it('la reserva vale hasta reserved_until (estricta) y se libera sin esperar la purga; sin fila no hay reserva', async () => {
    const repo = make();
    await repo.recordDeletion(baja(1, DELETED, 'ABUSE'));
    const until = reservedUntilOf(DELETED);
    expect(await repo.isUsernameReserved('luna.repetida', DELETED)).toBe(true);
    expect(await repo.isUsernameReserved('luna.repetida', day(DELETED, 29))).toBe(true);
    expect(await repo.isUsernameReserved('luna.repetida', until)).toBe(false); // reserved_until > now, estricto
    expect(await repo.isUsernameReserved('luna.repetida', day(DELETED, 31))).toBe(false);
    expect(await repo.isUsernameReserved('otro.nombre', DELETED)).toBe(false);
    // El historial sigue consultable aunque la reserva ya no proteja el nombre.
    expect(await repo.findDirectoryEntry(id(1))).toMatchObject({ username: 'Luna.Repetida', status: 'INACTIVE' });
  });

  it('un mismo nombre acumula varias filas historicas con id distinto, todas consultables, cada una con su motivo', async () => {
    const repo = make();
    await repo.recordAcceptance({ id: id(10), username: 'Luna.Repetida', requestedAt: '2026-01-01T00:00:00.000Z', acceptedAt: '2026-01-02T00:00:00.000Z' });
    await repo.recordDeletion(baja(11, DELETED, 'ABUSE')); // cierra la fila viva id(10)
    // Reserva vencida: el nombre vuelve a darse de alta (fila viva nueva) y se vuelve a dar de baja.
    await repo.recordAcceptance({ id: id(12), username: 'Luna.Repetida', requestedAt: '2027-02-01T00:00:00.000Z', acceptedAt: '2027-02-02T00:00:00.000Z' });
    await repo.recordDeletion(baja(13, '2027-03-01T10:00:00.000Z', 'TEST_ACCOUNT'));
    await repo.recordAcceptance({ id: id(14), username: 'Luna.Repetida', requestedAt: '2027-04-01T00:00:00.000Z', acceptedAt: '2027-04-02T00:00:00.000Z' });
    await repo.recordDeletion(baja(15, '2027-05-01T10:00:00.000Z', null));

    const all = await repo.listDirectory({ q: 'luna.repetida', status: 'INACTIVE' }, null, 10);
    expect(all).toHaveLength(3);
    expect(await repo.countDirectory({ q: 'luna.repetida', status: 'INACTIVE' })).toBe(3);
    expect(new Set(all.map((row) => row.ref)).size).toBe(3);
    const byDate = [...all].sort((a, b) => (a.deletedAt ?? '').localeCompare(b.deletedAt ?? ''));
    expect(byDate.map((row) => row.deletionReason)).toEqual(['ABUSE', 'TEST_ACCOUNT', null]);
    expect(byDate.map((row) => row.deletionChannel)).toEqual(['ADMIN_BAJA', 'ADMIN_BAJA', 'SELF_PORTAL']);
    // La reserva de la ultima baja corre sola; la de las anteriores ya vencio.
    expect(await repo.isUsernameReserved('luna.repetida', '2027-05-15T00:00:00.000Z')).toBe(true);
    expect(await repo.isUsernameReserved('luna.repetida', '2027-06-15T00:00:00.000Z')).toBe(false);
    // La purga del historial (36 meses) borra por fila y no toca las demas.
    expect(await repo.purgeDue(purgeAfterOf('2027-03-01T10:00:00.000Z'))).toBe(2);
    expect(await repo.countDirectory({ q: 'luna.repetida', status: 'INACTIVE' })).toBe(1);
  });

  it('una baja sin fila viva previa crea la fila con motivo y reserva; una alta viva duplicada no crea otra (indice parcial)', async () => {
    const repo = make();
    await repo.recordAcceptance({ id: id(20), username: 'Viva.Uno', requestedAt: '2026-01-01T00:00:00.000Z', acceptedAt: null });
    await repo.recordAcceptance({ id: id(21), username: 'VIVA.uno', requestedAt: '2026-01-01T00:00:00.000Z', acceptedAt: null });
    expect(await repo.findDirectoryEntry(id(21))).toBeNull();
    await repo.recordDeletion(baja(22, DELETED, 'TEST_ACCOUNT', 'Sin.Fila'));
    expect(await repo.findDirectoryEntry(id(22))).toMatchObject({ username: 'Sin.Fila', deletionReason: 'TEST_ACCOUNT', status: 'INACTIVE' });
    expect(await repo.isUsernameReserved('sin.fila', DELETED)).toBe(true);
  });
});

describe('T3830 la migracion 0081 sobre filas existentes [REQ-USR23-004]', () => {
  it('el indice parcial permite filas removidas repetidas y rechaza dos vivas; reserved_until y deletion_reason existen y el enum es cerrado', () => {
    db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const columns = (db.prepare("SELECT name FROM pragma_table_info('user_existence_trace')").all() as Array<{ name: string }>).map((c) => c.name);
    expect(columns).toEqual(expect.arrayContaining(['reserved_until', 'deletion_reason']));
    const insert = db.prepare("INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, removed_at, deletion_channel, deletion_reason, reserved_until, purge_after) VALUES (?, 'x', 'x', 't', 'r', 'ADMIN_BAJA', ?, 'u', 'p')");
    insert.run(id(30), 'ABUSE');
    insert.run(id(31), 'TEST_ACCOUNT'); // mismo username_key, otra fila historica
    expect(() => insert.run(id(32), 'NO_EXISTE')).toThrow(/CHECK/);
    const live = db.prepare("INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at) VALUES (?, 'x', 'x', 't')");
    live.run(id(33));
    expect(() => live.run(id(34))).toThrow(/UNIQUE/);
  });
});

describe('T3830 relleno de la 0081 para bajas existentes [REQ-USR23-004, D23-05 b]', () => {
  it('las bajas previas reciben reserved_until = removed_at + 30 dias, sin motivo; las filas vivas quedan sin reserva', () => {
    const dir = mkdtempSync(join(tmpdir(), 'argos-0081-'));
    const before = join(dir, 'antes');
    mkdirSync(before);
    for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR)) if (name.endsWith('.sql') && !name.startsWith('0081')) copyFileSync(join(DEFAULT_MIGRATIONS_DIR, name), join(before, name));
    const path = join(dir, 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: before });
    const insert = legacy.prepare('INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at, removed_at, deletion_channel, purge_after) VALUES (?, ?, ?, ?, NULL, ?, ?, ?)');
    insert.run(id(40), 'Vieja', 'vieja', '2026-01-01T00:00:00.000Z', '2026-12-01T08:30:15.250Z', 'ADMIN_BAJA', '2029-12-01T08:30:15.250Z');
    insert.run(id(41), 'Viva', 'viva', '2026-01-01T00:00:00.000Z', null, null, null);
    legacy.close();
    const migrated = openSqliteDatabase(path);
    const rows = migrated.prepare('SELECT id, reserved_until AS r, deletion_reason AS d FROM user_existence_trace ORDER BY id').all();
    migrated.close();
    expect(rows).toEqual([
      { id: id(40), r: '2026-12-31T08:30:15.250Z', d: null },
      { id: id(41), r: null, d: null },
    ]);
  });
});
