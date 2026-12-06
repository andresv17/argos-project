/**
 * T3095 (021, Bloque N, [GH:#148]) migracion ADITIVA del punto de encuadre: SQLite `0052_avatar_focus.sql` y PostgreSQL `0048_avatar_focus.sql` (0050/0046 y 0051/0047 son de otros bloques). Cuatro
 * columnas anulables (pets y users, `avatar_focus_x/y`) sin DEFAULT ni relleno, CHECK de par y de rango, filas existentes en NULL/NULL, y repositorios (`replaceAvatar` con foco, `setAvatarFocus`,
 * `clearAvatar` limpia el foco). La paridad PostgreSQL contra una base real vive en `schema-parity.spec.ts` y se OMITE sin `TEST_DATABASE_URL` (esa omision no cuenta como verde).
 *
 * @implements REQ-PRF21-007, REQ-PRF21-010, INV-021-007
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { canonicalState, ARGOS, ANDRES } from '../../fixtures/application-harness.ts';
import { seedSqlite } from '../../fixtures/sqlite-harness.ts';

const PG_FILE = new URL('../../../src/infrastructure/persistence/postgres/migrations/0048_avatar_focus.sql', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

function legacyDir(before: string): string {
  const cache = join(process.cwd(), 'node_modules', '.cache');
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(join(cache, 'argos-t3095-'));
  dirs.push(dir);
  const upTo = join(dir, 'previas');
  mkdirSync(upTo);
  for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < before)) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
  return upTo;
}
const T = '2026-12-04T10:00:00.000Z';
const OBJ = (n: number): string => `00000000-0000-4000-8000-00000000000${n}`;

describe('T3095 SQLite 0052_avatar_focus', () => {
  it('[REQ-PRF21-010][INV-021-007] es la ultima migracion y las filas existentes quedan NULL/NULL sin relleno (se ven centradas)', () => {
    expect(readdirSync(DEFAULT_MIGRATIONS_DIR).sort().filter((n) => n >= '0052').slice(0, 1)).toEqual(['0052_avatar_focus.sql']); // 0053/0054 son de O e I-bis
    const upTo = legacyDir('0052');
    const path = join(upTo, '..', 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo });
    legacy.prepare('INSERT INTO users (id, username, password_hash, data, avatar_version, avatar_object_id) VALUES (?, ?, ?, ?, 2, ?)').run(OBJ(4), 'ana', 'h', JSON.stringify({ id: OBJ(4), username: 'ana', displayName: 'N', createdAt: T }), '11111111-1111-4111-8111-111111111111');
    legacy.close();
    const db = openSqliteDatabase(path);
    expect(db.prepare('SELECT avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y FROM users WHERE id = ?').get(OBJ(4))).toEqual({ avatar_version: 2, avatar_object_id: '11111111-1111-4111-8111-111111111111', avatar_focus_x: null, avatar_focus_y: null });
    db.close();
  });

  it.each(['pets', 'users'] as const)('[REQ-PRF21-007] CHECK de par y de rango en %s: un solo eje, -1 y 101 se rechazan; 0/100 y NULL/NULL pasan', (table) => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const insert = (id: string, x: number | null, y: number | null) =>
      table === 'users'
        ? db.prepare('INSERT INTO users (id, username, password_hash, data, avatar_focus_x, avatar_focus_y) VALUES (?, ?, ?, ?, ?, ?)').run(id, id, 'h', JSON.stringify({ id }), x, y)
        : db.prepare('INSERT INTO pets (id, owner_user_id, data, avatar_focus_x, avatar_focus_y) VALUES (?, ?, ?, ?, ?)').run(id, 'o', JSON.stringify({ id }), x, y);
    db.pragma('foreign_keys = OFF');
    expect(() => insert('a', 10, null)).toThrow(/CHECK constraint failed/);
    expect(() => insert('b', null, 10)).toThrow(/CHECK constraint failed/);
    expect(() => insert('c', -1, 5)).toThrow(/CHECK constraint failed/);
    expect(() => insert('d', 5, 101)).toThrow(/CHECK constraint failed/);
    expect(insert('e', 0, 100).changes).toBe(1);
    expect(insert('f', null, null).changes).toBe(1);
    db.close();
  });

  it('[NFR-021-004] la 0048 de Postgres es aditiva: ADD COLUMN nulas en pets y users, CHECK de par/rango NOT VALID + VALIDATE, sin DROP/DELETE/UPDATE/DEFAULT', () => {
    const sql = readFileSync(PG_FILE, 'utf8')
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    for (const table of ['pets', 'users']) {
      expect(sql).toContain(`ALTER TABLE ${table} ADD COLUMN avatar_focus_x SMALLINT;`);
      expect(sql).toContain(`ALTER TABLE ${table} ADD COLUMN avatar_focus_y SMALLINT;`);
      for (const axis of ['x', 'y']) expect(sql).toContain(`ALTER TABLE ${table} VALIDATE CONSTRAINT ${table}_avatar_focus_${axis}_check;`);
    }
    expect(sql).toMatch(/CHECK \(avatar_focus_x IS NULL OR avatar_focus_x BETWEEN 0 AND 100\) NOT VALID/);
    expect(sql).toMatch(/CHECK \(\(avatar_focus_y IS NULL AND avatar_focus_x IS NULL\) OR \(avatar_focus_y IS NOT NULL AND avatar_focus_x IS NOT NULL AND avatar_focus_y BETWEEN 0 AND 100\)\) NOT VALID/);
    expect(sql).not.toMatch(/\bDROP\b|\bDELETE\b|\bTRUNCATE\b|\bUPDATE\b|\bDEFAULT\b/i);
  });
});

describe.each([
  ['SQLite', async () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const uow = new SqliteUnitOfWork(db);
    await seedSqlite(uow, canonicalState());
    return uow;
  }],
  ['memoria', async () => new InMemoryUnitOfWork(canonicalState())],
] as const)('T3095 repositorios del foco (%s)', (_name, make) => {
  it('[REQ-PRF21-010] replaceAvatar guarda el foco o NULL, setAvatarFocus no cambia version ni objeto, y clearAvatar limpia el foco (la version no baja)', async () => {
    const uow = await make();
    await uow.runInTransaction(async (r) => {
      expect(await r.pets.findAvatar(ARGOS.id)).toMatchObject({ objectId: null, focus: null });
      expect(await r.pets.setAvatarFocus(ARGOS.id, { x: 1, y: 2 })).toBeNull(); // sin avatar: nada que reencuadrar
      expect(await r.pets.replaceAvatar(ARGOS.id, OBJ(1), null)).toEqual({ version: 1, objectId: OBJ(1), focus: null });
      expect(await r.pets.replaceAvatar(ARGOS.id, OBJ(2), null)).toEqual({ version: 2, objectId: OBJ(2), focus: null }); // sin foco = NULL
      expect(await r.pets.replaceAvatar(ARGOS.id, OBJ(3), { x: 30, y: 70 })).toEqual({ version: 3, objectId: OBJ(3), focus: { x: 30, y: 70 } });
      expect(await r.pets.setAvatarFocus(ARGOS.id, { x: 0, y: 100 })).toEqual({ version: 3, objectId: OBJ(3), focus: { x: 0, y: 100 } });
      expect([...(await r.pets.findAvatarFocuses([ARGOS.id]))]).toEqual([[ARGOS.id, { x: 0, y: 100 }]]);
      await r.pets.clearAvatar(ARGOS.id);
      expect(await r.pets.findAvatar(ARGOS.id)).toEqual({ version: 3, objectId: null, focus: null });
      expect([...(await r.pets.findAvatarFocuses([ARGOS.id]))]).toEqual([[ARGOS.id, null]]);

      expect(await r.users.setAvatarFocus(ANDRES, { x: 5, y: 5 })).toBeNull();
      expect(await r.users.replaceAvatar(ANDRES, OBJ(4), { x: 10, y: 90 })).toEqual({ version: 1, objectId: OBJ(4), focus: { x: 10, y: 90 } });
      expect(await r.users.setAvatarFocus(ANDRES, { x: 20, y: 80 })).toEqual({ version: 1, objectId: OBJ(4), focus: { x: 20, y: 80 } });
      await r.users.clearAvatar(ANDRES);
      expect(await r.users.findAvatar(ANDRES)).toEqual({ version: 1, objectId: null, focus: null });
    });
  });
});
