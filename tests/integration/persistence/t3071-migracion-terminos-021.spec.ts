/**
 * T3071 (021, Bloque L, [GH:#149]) migracion ADITIVA de la aceptacion de T&C: SQLite `0051_users_terms_acceptance.sql` y PostgreSQL `0047_users_terms_acceptance.sql` (0050/0046 son de
 * invite_channel). Dos columnas NULL sin DEFAULT ni relleno y CHECK de par (H-RAMA-T3068-03): ambas NULL (cuenta anterior) o ambas presentes.
 *
 * @implements REQ-REG21-003, NFR-021-004, INV-021-006
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

const PG_FILE = new URL('../../../src/infrastructure/persistence/postgres/migrations/0047_users_terms_acceptance.sql', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function legacyDir(before: string): string {
  const cache = join(process.cwd(), 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'argos-t3071-'));
  dirs.push(dir);
  const upTo = join(dir, 'previas');
  mkdirSync(upTo);
  for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < before)) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
  return upTo;
}
const T = '2026-12-04T10:00:00.000Z';

describe('T3071 SQLite 0051_users_terms_acceptance', () => {
  it('[REQ-REG21-003] cuentas anteriores quedan con NULL y NULL sin relleno; el CHECK de par rechaza un solo campo', () => {
    const upTo = legacyDir('0051');
    const path = join(upTo, '..', 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo });
    legacy.prepare('INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, ?, ?)').run('u1', 'ana', 'h', JSON.stringify({ id: 'u1', username: 'ana', displayName: 'N', createdAt: T }));
    legacy.close();
    const db = openSqliteDatabase(path);
    expect(db.prepare('SELECT terms_accepted_at, terms_version FROM users WHERE id = ?').get('u1')).toEqual({ terms_accepted_at: null, terms_version: null });
    const ins = (id: string, at: string | null, version: string | null) =>
      db.prepare('INSERT INTO users (id, username, password_hash, data, terms_accepted_at, terms_version) VALUES (?, ?, ?, ?, ?, ?)').run(id, id, 'h', JSON.stringify({ id, username: id, displayName: 'N', createdAt: T }), at, version);
    expect(() => ins('u2', T, null)).toThrow(/CHECK constraint failed/);
    expect(() => ins('u3', null, '0.1.0')).toThrow(/CHECK constraint failed/);
    expect(ins('u4', T, '0.1.0').changes).toBe(1);
    expect(ins('u5', null, null).changes).toBe(1);
    expect(db.prepare('SELECT id, terms_accepted_at, terms_version FROM users WHERE id IN (?, ?) ORDER BY id').all('u4', 'u5')).toEqual([
      { id: 'u4', terms_accepted_at: T, terms_version: '0.1.0' },
      { id: 'u5', terms_accepted_at: null, terms_version: null },
    ]);
    db.close();
  });

  it('[NFR-021-004] la 0047 de Postgres es aditiva: dos ADD COLUMN nulas, CHECK de par, sin DROP/DELETE/UPDATE de relleno', () => {
    const sql = readFileSync(PG_FILE, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(sql).toMatch(/ALTER TABLE users ADD COLUMN terms_accepted_at TEXT/);
    expect(sql).toMatch(/ALTER TABLE users ADD COLUMN terms_version TEXT/);
    expect(sql).toMatch(/CHECK \(\(terms_version IS NULL AND terms_accepted_at IS NULL\) OR \(terms_version IS NOT NULL AND terms_accepted_at IS NOT NULL/);
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b|\bUPDATE\b|\bDEFAULT\b/i);
  });
});
