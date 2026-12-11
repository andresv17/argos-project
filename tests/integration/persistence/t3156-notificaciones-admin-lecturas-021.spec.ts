/**
 * T3156/T3157 (021, Bloque P, [GH:#139]): migracion ADITIVA `0055_admin_notification_reads.sql` (SQLite) / `0051_admin_notification_reads.sql` (PostgreSQL) y repositorio
 * `adminNotificationReads` con el mismo comportamiento en memoria, SQLite y PostgreSQL (este ultimo solo con `TEST_DATABASE_URL`; sin ella se OMITE y no cuenta como verde).
 * Solo CREATE, sin clave foranea, CHECK de longitudes, PK `(admin_id, event_key)` e `INSERT ... ON CONFLICT DO NOTHING` idempotente (la primera lectura gana). La paridad estatica
 * PostgreSQL/SQLite vive en `schema-parity.spec.ts`.
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-034, EDGE-021-035, NFR-021-010
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const PG_DIR = new URL('../../../src/infrastructure/persistence/postgres/migrations/', import.meta.url);
const code = (sql: string): string => sql.replace(/--[^\n]*/g, '');
const A1 = '10000000-0000-4000-8000-000000000001';
const A2 = '10000000-0000-4000-8000-000000000002';
const T0 = '2026-12-05T10:00:00.000Z';
const T1 = '2026-12-05T11:00:00.000Z';
const day = (n: number): string => new Date(Date.parse(T0) - n * 86_400_000).toISOString();

describe('migraciones 0051 (PostgreSQL) y 0055 (SQLite) admin_notification_reads: aditivas y solo CREATE', () => {
  const files: ReadonlyArray<readonly [string, string]> = [
    ['sqlite 0055', join(DEFAULT_MIGRATIONS_DIR, '0055_admin_notification_reads.sql')],
    ['postgres 0051', fileURLToPath(new URL('0051_admin_notification_reads.sql', PG_DIR))],
  ];
  it.each(files)('[NFR-021-010] %s: una tabla y un indice, sin ALTER/UPDATE/DROP/INSERT/DELETE ni claves foraneas ni relleno', (_name, path) => {
    const sql = code(readFileSync(path, 'utf8'));
    expect(sql.match(/\bCREATE TABLE\b/g)).toHaveLength(1);
    expect(sql.match(/\bCREATE INDEX\b/g)).toHaveLength(1);
    for (const forbidden of [/\bALTER\b/i, /\bUPDATE\b/i, /\bDROP\b/i, /\bINSERT\b/i, /\bDELETE\b/i, /\bREFERENCES\b/i, /\bFOREIGN KEY\b/i, /\bDEFAULT\b/i]) expect(sql).not.toMatch(forbidden);
    expect(sql).toMatch(/PRIMARY KEY \(admin_id, event_key\)/);
    expect(sql).toMatch(/length\(admin_id\) = 36/);
    expect(sql).toMatch(/length\(event_key\) BETWEEN 3 AND 80/);
  });

  it('la numeracion es la reservada: SQLite 0055 y PostgreSQL 0051, sin colisiones ni huecos', () => {
    const sqlite = readdirSync(DEFAULT_MIGRATIONS_DIR).sort();
    const pg = readdirSync(fileURLToPath(PG_DIR)).sort();
    for (const list of [sqlite, pg]) expect(new Set(list.map((n) => n.slice(0, 4))).size).toBe(list.length);
    expect(sqlite.filter((n) => /^005[45]_/.test(n))).toEqual(['0054_admin_profiles.sql', '0055_admin_notification_reads.sql']); // 0056/0057 (022) las cubre t3268; la 0058 (suggestions) la cubre t3311
    expect(pg.filter((n) => /^005[01]_/.test(n))).toEqual(['0050_admin_profiles.sql', '0051_admin_notification_reads.sql']); // 0052/0053 (022) las cubre t3268
  });

  it('CHECK de SQLite: admin_id de 36, clave de 3..80, PK compuesta unica y sin filas al nacer', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    expect(db.prepare('SELECT count(*) FROM admin_notification_reads').pluck().get()).toBe(0);
    const row = (over: Partial<Record<string, string>> = {}) =>
      db.prepare('INSERT INTO admin_notification_reads VALUES (@admin_id, @event_key, @event_created_at, @read_at)').run({ admin_id: A1, event_key: 'REGISTRATION:abc', event_created_at: T0, read_at: T1, ...over });
    expect(() => row({ admin_id: 'corto' })).toThrow(/CHECK/);
    expect(() => row({ event_key: 'ab' })).toThrow(/CHECK/);
    expect(() => row({ event_key: `REGISTRATION:${'x'.repeat(68)}` })).toThrow(/CHECK/); // 81 caracteres
    expect(row({ event_key: `REGISTRATION:${'x'.repeat(67)}` }).changes).toBe(1); // 80
    expect(row().changes).toBe(1);
    expect(() => row()).toThrow(/UNIQUE|PRIMARY/);
    expect(row({ admin_id: A2 }).changes).toBe(1); // otra identidad, misma clave
    db.close();
  });
});

interface Engine { readonly uow: UnitOfWorkPort; dispose(): Promise<void> }
const engines: Engine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.dispose();
});
const FACTORIES: ReadonlyArray<{ name: string; make: () => Promise<Engine>; skip?: boolean }> = [
  { name: 'memoria', make: async () => ({ uow: new InMemoryUnitOfWork(canonicalState()), dispose: async () => {} }) },
  { name: 'SQLite', make: async () => ({ uow: new SqliteUnitOfWork(openSqliteDatabase(IN_MEMORY_DATABASE)), dispose: async () => {} }) },
  { name: 'PostgreSQL', skip: TEST_DATABASE_URL === undefined, make: async () => ((e) => ({ uow: e.uowA, dispose: () => e.dispose() }))(await createPostgresConcurrentEngine()) },
];

for (const factory of FACTORIES) {
  describe.skipIf(factory.skip === true)(`repositorio adminNotificationReads (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<UnitOfWorkPort> => {
      const engine = await factory.make();
      engines.push(engine);
      return engine.uow;
    };

    it('[REQ-ADM21-015] sin filas el estado es vacio; markRead inserta y devuelve cuantas claves nuevas; es idempotente y la primera lectura gana', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const repo = r.adminNotificationReads;
        expect(await repo.listReadKeys(A1, day(90), 500)).toEqual([]);
        expect(await repo.markRead(A1, [{ key: 'REGISTRATION:a', createdAt: day(1) }, { key: 'DISPUTE:b', createdAt: day(2) }], T0)).toBe(2);
        expect(await repo.markRead(A1, [{ key: 'REGISTRATION:a', createdAt: day(1) }, { key: 'DISPUTE:c', createdAt: day(3) }], T1)).toBe(1); // 'a' ya estaba
        expect(await repo.markRead(A1, [{ key: 'REGISTRATION:a', createdAt: day(1) }], T1)).toBe(0);
        expect(await repo.markRead(A1, [], T1)).toBe(0);
        expect(await repo.listReadKeys(A1, day(90), 500)).toEqual(['REGISTRATION:a', 'DISPUTE:b', 'DISPUTE:c']); // del evento mas reciente al mas antiguo
      });
    });

    it('[INV-021-014] cada administrador ve solo lo suyo; la misma clave puede estar leida por dos', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const repo = r.adminNotificationReads;
        await repo.markRead(A1, [{ key: 'REGISTRATION:a', createdAt: day(1) }], T0);
        await repo.markRead(A2, [{ key: 'REGISTRATION:a', createdAt: day(1) }, { key: 'DISPUTE:z', createdAt: day(2) }], T0);
        expect(await repo.listReadKeys(A1, day(90), 500)).toEqual(['REGISTRATION:a']);
        expect(await repo.listReadKeys(A2, day(90), 500)).toEqual(['REGISTRATION:a', 'DISPUTE:z']);
        expect(await repo.listReadKeys('10000000-0000-4000-8000-000000000003', day(90), 500)).toEqual([]);
      });
    });

    it('[EDGE-021-034] la ventana excluye eventos anteriores al corte y el tope limita el resultado', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const repo = r.adminNotificationReads;
        await repo.markRead(A1, [{ key: 'REGISTRATION:viejo', createdAt: day(91) }, { key: 'REGISTRATION:borde', createdAt: day(90) }, { key: 'DISPUTE:nuevo', createdAt: day(1) }], T0);
        expect(await repo.listReadKeys(A1, day(90), 500)).toEqual(['DISPUTE:nuevo', 'REGISTRATION:borde']);
        expect(await repo.listReadKeys(A1, day(90), 1)).toEqual(['DISPUTE:nuevo']);
      });
    });

    it('[EDGE-021-035] un lote de 200 claves se persiste entero y el GET devuelve como mucho el tope', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const repo = r.adminNotificationReads;
        const events = Array.from({ length: 200 }, (_v, i) => ({ key: `REGISTRATION:id-${String(i).padStart(3, '0')}`, createdAt: new Date(Date.parse(T0) - i * 1000).toISOString() }));
        expect(await repo.markRead(A1, events, T0)).toBe(200);
        expect(await repo.listReadKeys(A1, day(90), 500)).toHaveLength(200);
        expect(await repo.listReadKeys(A1, day(90), 50)).toHaveLength(50);
      });
    });
  });
}
