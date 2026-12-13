/**
 * T3515 (023, Bloque A, [GH:#169]) migracion ADITIVA de la fecha de nacimiento de la cuenta: SQLite `0061_users_birth_date.sql` y PostgreSQL `0057_users_birth_date.sql`.
 * Una columna `users.birth_date` TEXT anulable sin DEFAULT ni relleno (cuentas anteriores con NULL), CHECK de longitud 10; la escribe solo `insert` y `update` NUNCA la toca (INV-023-001).
 *
 * @implements REQ-AUT23-003, REQ-AUT23-005, INV-023-001
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import type { UserAccount } from '../../../src/application/ports/repositories.port.ts';

const PG_FILE = new URL('../../../src/infrastructure/persistence/postgres/migrations/0057_users_birth_date.sql', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function legacyDir(before: string): string {
  const cache = join(process.cwd(), 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'argos-t3515-'));
  dirs.push(dir);
  const upTo = join(dir, 'previas');
  mkdirSync(upTo);
  for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < before)) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
  return upTo;
}
const T = '2026-12-10T10:00:00.000Z';
const UID = 'b2000000-0000-4000-8000-000000000001';
const profile = (id: string) => JSON.stringify({ id, username: id, displayName: 'N', createdAt: T });

describe('T3515 SQLite 0061_users_birth_date', () => {
  it('[REQ-AUT23-005] las cuentas anteriores quedan con NULL sin relleno; la columna es anulable, sin DEFAULT y con CHECK de longitud', () => {
    const upTo = legacyDir('0061');
    const path = join(upTo, '..', 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo });
    legacy.prepare('INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, ?, ?)').run('u1', 'ana', 'h', profile('u1'));
    legacy.close();
    const db = openSqliteDatabase(path);
    expect(db.prepare('SELECT birth_date FROM users WHERE id = ?').get('u1')).toEqual({ birth_date: null });
    const column = (db.prepare("SELECT name, \"notnull\" AS nn, dflt_value AS d, type FROM pragma_table_info('users') WHERE name = 'birth_date'").all() as Array<{ nn: number; d: string | null; type: string }>)[0];
    expect(column).toMatchObject({ nn: 0, d: null, type: 'TEXT' });
    const ins = (id: string, birth: string | null) => db.prepare('INSERT INTO users (id, username, password_hash, data, birth_date) VALUES (?, ?, ?, ?, ?)').run(id, id, 'h', profile(id), birth);
    expect(() => ins('u2', '1990-5-2')).toThrow(/CHECK constraint failed/);
    expect(ins('u3', '1990-05-20').changes).toBe(1);
    expect(ins('u4', null).changes).toBe(1);
    db.close();
  });

  it('[INV-023-001] el repositorio escribe birth_date solo en insert, la lee, la deja fuera de users.data y update NUNCA la modifica', async () => {
    const upTo = legacyDir('9999');
    const db = openSqliteDatabase(join(upTo, '..', 'argos.sqlite'), { migrationsDir: upTo });
    const uow = new SqliteUnitOfWork(db);
    const account: UserAccount = { id: UID, username: 'ana', displayName: 'Ana', createdAt: T, email: 'ana@ej.co', preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h', birthDate: '1990-05-20' };
    await uow.runInTransaction(async (r) => r.users.insert(account));
    expect(db.prepare('SELECT birth_date, data FROM users WHERE id = ?').get(UID)).toEqual({ birth_date: '1990-05-20', data: expect.not.stringMatching(/1990|birth/i) });
    await uow.runInTransaction(async (r) => r.users.update({ ...account, displayName: 'Ana Dos', birthDate: '1970-01-01' }));
    const stored = await uow.runInTransaction((r) => r.users.findById(UID));
    expect([stored?.birthDate, stored?.displayName]).toEqual(['1990-05-20', 'Ana Dos']);
    db.close();
  });
});

describe('T3515 PostgreSQL 0057_users_birth_date', () => {
  it('[NFR-023-001] es aditiva: un ADD COLUMN nulo, CHECK de longitud NOT VALID + VALIDATE, sin DROP/DELETE/UPDATE de relleno ni DEFAULT', () => {
    const sql = readFileSync(PG_FILE, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(sql).toMatch(/ALTER TABLE users ADD COLUMN birth_date TEXT;/);
    expect(sql).toMatch(/CHECK \(birth_date IS NULL OR length\(birth_date\) = 10\) NOT VALID/);
    expect(sql).toMatch(/VALIDATE CONSTRAINT users_birth_date_check/);
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b|\bUPDATE\b|\bDEFAULT\b/i);
  });
});
