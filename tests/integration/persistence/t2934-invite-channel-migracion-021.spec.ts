/**
 * T2934 (021, Bloque B, D2; AD-21-08, NFR-021-004) migracion ADITIVA del canal de invitacion de hogar:
 *  - SQLite `0050_household_invitations_invite_channel.sql`: columna `invite_channel` NOT NULL DEFAULT 'USERNAME' con CHECK de dos valores; relleno unico a `EMAIL` de las filas con etiqueta `por correo <8 hex>`;
 *    ninguna otra columna cambia y las filas por username (incluida una cuyo texto no cumple la etiqueta exacta) quedan en `USERNAME`.
 *  - Postgres `0046_household_invitations_invite_channel.sql` equivale a la anterior (texto, sin ejecutar contra PostgreSQL real aqui: la paridad viva corre con `TEST_DATABASE_URL`).
 *
 * @implements REQ-CAD21-001, REQ-CAD21-002, NFR-021-004, EDGE-021-014
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

const PG_FILE = new URL('../../../src/infrastructure/persistence/postgres/migrations/0046_household_invitations_invite_channel.sql', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function legacyDir(before: string): string {
  const cache = join(process.cwd(), 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'argos-t2934-'));
  dirs.push(dir);
  const upTo = join(dir, 'previas');
  mkdirSync(upTo);
  for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < before)) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
  return upTo;
}

describe('T2934 SQLite 0050_household_invitations_invite_channel', () => {
  it('[AD-21-08][EDGE-021-014] rellena a EMAIL solo las filas con la etiqueta exacta; el resto queda USERNAME; la migracion es aditiva y no cambia otras columnas', () => {
    const upTo0049 = legacyDir('0050');
    const path = join(upTo0049, '..', 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo0049 });
    const user = JSON.stringify({ id: 'u1', username: 'ana', displayName: 'N', createdAt: '2026-01-01T00:00:00.000Z' });
    legacy.prepare('INSERT INTO users (id, username, password_hash, data) VALUES (?, ?, ?, ?)').run('u1', 'ana', 'h', user);
    legacy.prepare('INSERT INTO households (id, owner_user_id, data) VALUES (?, ?, ?)').run('h1', 'u1', JSON.stringify({ id: 'h1', name: 'H', ownerUserId: 'u1', createdAt: '2026-01-01T00:00:00.000Z' }));
    const insert = legacy.prepare(
      "INSERT INTO household_invitations (id, household_id, invitee_username, invitee_user_id, invited_by_user_id, role_on_join, status, created_at, responded_at) VALUES (?, 'h1', ?, NULL, 'u1', 'READER', 'INVITED', '2026-01-02T00:00:00.000Z', NULL)",
    );
    insert.run('i1', 'por correo 0a1b2c3d');
    insert.run('i2', 'por correo 0A1B2C3E'); // mayusculas: no es la etiqueta (la genera siempre en minusculas)
    insert.run('i3', 'por correo 0a1b2c3');
    insert.run('i4', 'ana.perez');
    insert.run('i5', 'por correo 0a1b2c3d4');
    const before = legacy.prepare('SELECT id, household_id, invitee_username, status, created_at FROM household_invitations ORDER BY id').all();
    legacy.close();

    const migrated = openSqliteDatabase(path);
    expect(migrated.prepare('SELECT id, invite_channel FROM household_invitations ORDER BY id').all()).toEqual([
      { id: 'i1', invite_channel: 'EMAIL' },
      { id: 'i2', invite_channel: 'USERNAME' },
      { id: 'i3', invite_channel: 'USERNAME' },
      { id: 'i4', invite_channel: 'USERNAME' },
      { id: 'i5', invite_channel: 'USERNAME' },
    ]);
    expect(migrated.prepare('SELECT id, household_id, invitee_username, status, created_at FROM household_invitations ORDER BY id').all()).toEqual(before);
    expect(() => migrated.prepare("UPDATE household_invitations SET invite_channel = 'OTRO' WHERE id = 'i1'").run()).toThrow(/CHECK constraint failed/);
    migrated.prepare("INSERT INTO household_invitations (id, household_id, invitee_username, invited_by_user_id, role_on_join, status, created_at) VALUES ('i6', 'h1', 'x.y', 'u1', 'READER', 'INVITED', '2026-01-03T00:00:00.000Z')").run();
    expect(migrated.prepare("SELECT invite_channel FROM household_invitations WHERE id = 'i6'").pluck().get()).toBe('USERNAME'); // DEFAULT
    migrated.close();
  });

  it('[NFR-021-004] la 0046 de Postgres es aditiva (solo ALTER ADD COLUMN y un UPDATE de relleno), con DEFAULT, NOT NULL y CHECK de dos valores', () => {
    const sql = readFileSync(PG_FILE, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(sql).toMatch(/ALTER TABLE household_invitations ADD COLUMN invite_channel TEXT NOT NULL DEFAULT 'USERNAME' CHECK \(invite_channel IN \('EMAIL', 'USERNAME'\)\)/);
    expect(sql).toMatch(/UPDATE household_invitations SET invite_channel = 'EMAIL' WHERE invitee_username ~ '\^por correo \[0-9a-f\]\{8\}\$'/);
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b/i);
  });
});
