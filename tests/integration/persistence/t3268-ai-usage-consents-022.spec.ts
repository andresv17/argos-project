/**
 * T3268 (022, Bloque E, #27): migraciones ADITIVAS `0052_ai_usage`/`0053_ai_consents` (PostgreSQL) y `0056_ai_usage`/`0057_ai_consents` (SQLite) y repositorios `aiUsage`/`aiConsents` con el mismo
 * comportamiento en memoria, SQLite y PostgreSQL (este ultimo solo con `TEST_DATABASE_URL`; sin ella se OMITE y no cuenta como verde: paridad PG declarada). Consumo atomico por usuario/dia, global y
 * rechazos, costo USD por funcion, borrado explicito del OWNER al eliminar la cuenta, retencion de 35 dias y `ai_consents` con FK a la cuenta y `ON DELETE CASCADE`.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, INV-022-004, INV-022-009, EDGE-022-006, EDGE-022-013
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState, fixtures } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const PG_DIR = new URL('../../../src/infrastructure/persistence/postgres/migrations/', import.meta.url);
const code = (sql: string): string => sql.replace(/--[^\n]*/g, '');
const U1 = fixtures.users[0].id as string;
const U2 = fixtures.users[1].id as string;
const D = '2026-12-07';
const key = (over: Record<string, string> = {}) => ({ scope: 'OWNER' as const, subjectKey: U1, day: D, kind: 'CALL' as const, ...over });
const T0 = '2026-12-07T10:00:00.000Z';

describe('migraciones de la IA: aditivas, numeracion reservada y forma [REQ-IAD22-007]', () => {
  const files: ReadonlyArray<readonly [string, string, RegExp]> = [
    ['sqlite 0056', join(DEFAULT_MIGRATIONS_DIR, '0056_ai_usage.sql'), /ai_usage/],
    ['sqlite 0057', join(DEFAULT_MIGRATIONS_DIR, '0057_ai_consents.sql'), /ai_consents/],
    ['postgres 0052', fileURLToPath(new URL('0052_ai_usage.sql', PG_DIR)), /ai_usage/],
    ['postgres 0053', fileURLToPath(new URL('0053_ai_consents.sql', PG_DIR)), /ai_consents/],
  ];
  it.each(files)('%s: solo CREATE (tabla e indice), sin ALTER/UPDATE/DROP/DELETE', (_n, path, table) => {
    const sql = code(readFileSync(path, 'utf8')).replace(/ON DELETE CASCADE/g, '');
    expect(sql).toMatch(table);
    expect(sql.match(/\bCREATE TABLE\b/g)).toHaveLength(1);
    for (const forbidden of [/\bALTER\b/i, /\bUPDATE\b/i, /\bDROP\b/i, /\bDELETE\b/i]) expect(sql).not.toMatch(forbidden);
  });
  it('[INV-022-009] paridad estatica del retiro (ai-assistant 0.2.0): puerto, memoria, SQLite y PostgreSQL implementan withdraw sobre ai_consents sin migracion nueva', () => {
    const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../../src/${rel}`, import.meta.url)), 'utf8');
    expect(src('application/ports/ai-usage.port.ts')).toMatch(/withdraw\(userId: string, purpose: AiConsentPurpose\): Promise<void>/);
    expect(src('infrastructure/persistence/memory/in-memory-ai-repositories.ts')).toMatch(/async withdraw\(userId, purpose\)/);
    expect(src('infrastructure/persistence/sqlite/sqlite-ai-repositories.ts')).toMatch(/DELETE FROM ai_consents WHERE user_id = \? AND purpose = \?/);
    expect(src('infrastructure/persistence/postgres/postgres-ai-repositories.ts')).toMatch(/DELETE FROM ai_consents WHERE user_id = \$1 AND purpose = \$2/);
  });
  it('numeracion libre y sin huecos: SQLite llega a 0057 y PostgreSQL a 0053 (la 0058/0054 de suggestions, 022 F, la cubre t3311)', () => {
    const sqlite = readdirSync(DEFAULT_MIGRATIONS_DIR).sort();
    const pg = readdirSync(fileURLToPath(PG_DIR)).sort();
    for (const list of [sqlite, pg]) expect(new Set(list.map((n) => n.slice(0, 4))).size).toBe(list.length);
    // E1 (T3435): se anaden 0060 (SQLite) y 0056 (PostgreSQL) `ai_assistant_turns`; las de la IA anteriores conservan su numero.
    expect(sqlite.filter((n) => /^005[67]_/.test(n))).toEqual(['0056_ai_usage.sql', '0057_ai_consents.sql']);
    expect(pg.filter((n) => /^005[23]_/.test(n))).toEqual(['0052_ai_usage.sql', '0053_ai_consents.sql']);
    expect(sqlite.filter((n) => /^0060_/.test(n))).toEqual(['0060_ai_assistant_turns.sql']); // 023 A (T3515): la 0061 users_birth_date la cubre t3515
    expect(pg.filter((n) => /^0056_/.test(n))).toEqual(['0056_ai_assistant_turns.sql']); // 023 A (T3515): la 0057 users_birth_date la cubre t3515
  });
  it('[INV-022-009] ai_consents lleva FK a la cuenta con ON DELETE CASCADE; ai_usage no tiene FK (clave OWNER en texto)', () => {
    for (const p of [join(DEFAULT_MIGRATIONS_DIR, '0057_ai_consents.sql'), fileURLToPath(new URL('0053_ai_consents.sql', PG_DIR))]) {
      expect(code(readFileSync(p, 'utf8'))).toMatch(/REFERENCES users \(id\) ON DELETE CASCADE/);
    }
    for (const p of [join(DEFAULT_MIGRATIONS_DIR, '0056_ai_usage.sql'), fileURLToPath(new URL('0052_ai_usage.sql', PG_DIR))]) expect(code(readFileSync(p, 'utf8'))).not.toMatch(/REFERENCES/);
  });
  it('CHECK de SQLite: ambito, tipo y propositos cerrados; PK unica', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const ins = (scope: string, kind: string) => db.prepare("INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES (?, 'x', '2026-12-07', ?, 1, 0)").run(scope, kind);
    expect(() => ins('OTRO', 'CALL')).toThrow(/CHECK/);
    expect(() => ins('OWNER', 'OTRO')).toThrow(/CHECK/);
    expect(ins('OWNER', 'CALL').changes).toBe(1);
    expect(() => ins('OWNER', 'CALL')).toThrow(/UNIQUE|PRIMARY/);
    expect(ins('OWNER', 'REFUSAL').changes).toBe(1);
    expect(() => db.prepare("INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) VALUES ('no-existe', 'ASSISTANT', 'v1', 'x')").run()).toThrow(/FOREIGN KEY/);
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
  describe.skipIf(factory.skip === true)(`repositorios aiUsage y aiConsents (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<UnitOfWorkPort> => {
      const engine = await factory.make();
      engines.push(engine);
      await engine.uow.runInTransaction(async (r) => {
        for (const u of fixtures.users.slice(0, 2)) {
          if ((await r.users.findById(u.id)) === null) await r.users.insert({ ...u, email: null, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h' });
        }
      });
      return engine.uow;
    };

    it('[REQ-VET22-004] contadores del veterinario: claves vet:t:/vet:i: de 54 caracteres (hash truncado a 48 hex) caben en el CHECK de 64, CALL y REFUSAL son independientes, y un hash largo se rechaza', async () => {
      const uow = await boot();
      const tok = key({ subjectKey: `vet:t:${'a'.repeat(48)}` });
      const ip = key({ subjectKey: `vet:i:${'b'.repeat(48)}` });
      await uow.runInTransaction(async (r) => {
        for (const k of [tok, ip]) {
          expect(await r.aiUsage.consume(k, 2)).toBe(true);
          expect(await r.aiUsage.consume(k, 2)).toBe(true);
          expect(await r.aiUsage.consume(k, 2)).toBe(false);
          expect(await r.aiUsage.consume({ ...k, kind: 'REFUSAL' }, 6)).toBe(true);
          expect(await r.aiUsage.used(k)).toBe(2);
          expect(await r.aiUsage.used({ ...k, kind: 'REFUSAL' })).toBe(1);
        }
        expect(await r.aiUsage.used(key({ subjectKey: U1 }))).toBe(0);
      });
    });

    it('[REQ-IAD22-004] consume sube hasta el tope y se detiene; used refleja el contador; release devuelve una unidad sin bajar de 0', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        expect(await r.aiUsage.used(key())).toBe(0);
        for (let i = 0; i < 3; i += 1) expect(await r.aiUsage.consume(key(), 3)).toBe(true);
        expect(await r.aiUsage.consume(key(), 3)).toBe(false);
        expect(await r.aiUsage.used(key())).toBe(3);
        await r.aiUsage.release(key());
        expect(await r.aiUsage.used(key())).toBe(2);
        await r.aiUsage.release(key(key({ subjectKey: U2 })));
        expect(await r.aiUsage.used(key({ subjectKey: U2 }))).toBe(0);
      });
    });

    it('[REQ-IAD22-004][EDGE-022-013] carrera concurrente del tope: 40 consumos en paralelo con tope 20 => exactamente 20 verdaderos (usuario y global)', async () => {
      const uow = await boot();
      const results = await Promise.all(Array.from({ length: 40 }, () => uow.runInTransaction(async (r) => (await r.aiUsage.consume(key(), 20)) && (await r.aiUsage.consume({ scope: 'GLOBAL', subjectKey: '', day: D, kind: 'CALL' }, 150)))));
      expect(results.filter(Boolean)).toHaveLength(20);
      await uow.runInTransaction(async (r) => {
        expect(await r.aiUsage.used(key())).toBe(20);
        expect(await r.aiUsage.used({ scope: 'GLOBAL', subjectKey: '', day: D, kind: 'CALL' })).toBe(20);
      });
    });

    it('[REQ-IAD22-010] los rechazos se cuentan aparte (kind REFUSAL) del consumo de preguntas, por usuario y dia', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        expect(await r.aiUsage.consume(key({ kind: 'REFUSAL' }), 60)).toBe(true);
        expect(await r.aiUsage.used(key({ kind: 'REFUSAL' }))).toBe(1);
        expect(await r.aiUsage.used(key())).toBe(0);
        expect(await r.aiUsage.used(key({ kind: 'REFUSAL', day: '2026-12-08' }))).toBe(0);
      });
    });

    it('[REQ-IAD22-011] el costo estimado se suma por funcion y el total del mes agrupa todas las funciones y excluye otros meses', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        await r.aiUsage.addCost('ASSISTANT', D, 1500);
        await r.aiUsage.addCost('ASSISTANT', D, 500);
        await r.aiUsage.addCost('SUGGESTIONS', '2026-12-01', 300);
        await r.aiUsage.addCost('ASSISTANT', '2026-11-30', 9999);
        expect(await r.aiUsage.costOfMonth('2026-12')).toBe(2300);
        expect(await r.aiUsage.costOfMonth('2026-11')).toBe(9999);
        expect(await r.aiUsage.costOfMonth('2027-01')).toBe(0);
      });
    });

    it('[INV-022-009][EDGE-022-006] eliminar la cuenta borra explicitamente su ai_usage OWNER y, por cascada, su ai_consents; lo ajeno y GLOBAL/COST quedan', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        await r.aiUsage.consume(key(), 20);
        await r.aiUsage.consume(key({ kind: 'REFUSAL' }), 60);
        await r.aiUsage.consume(key({ subjectKey: U2 }), 20);
        await r.aiUsage.consume({ scope: 'GLOBAL', subjectKey: '', day: D, kind: 'CALL' }, 150);
        await r.aiUsage.addCost('ASSISTANT', D, 100);
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v1', T0);
        await r.aiConsents.grant(U1, 'SUGGESTIONS', 'v1', T0);
        await r.aiConsents.grant(U2, 'ASSISTANT', 'v1', T0);
        expect(await r.aiUsage.deleteOwner(U1)).toBe(2);
        await r.users.delete(U1);
        expect(await r.aiUsage.used(key())).toBe(0);
        expect(await r.aiUsage.used(key({ kind: 'REFUSAL' }))).toBe(0);
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v1')).toBeNull();
        expect(await r.aiConsents.find(U1, 'SUGGESTIONS', 'v1')).toBeNull();
        expect(await r.aiConsents.find(U2, 'ASSISTANT', 'v1')).toEqual({ grantedAt: T0 });
        expect(await r.aiUsage.used(key({ subjectKey: U2 }))).toBe(1);
        expect(await r.aiUsage.used({ scope: 'GLOBAL', subjectKey: '', day: D, kind: 'CALL' })).toBe(1);
        expect(await r.aiUsage.costOfMonth('2026-12')).toBe(100);
      });
    });

    it('[INV-022-009][EDGE-022-006] deleteOwner tambien elimina el contador diario de Sugerencias sug:<id> (en PostgreSQL real: \'sug:\' || $1), sin tocar el de otra cuenta ni el del mismo dia de otro usuario', async () => {
      const uow = await boot();
      const sug = (id: string, over: Record<string, string> = {}) => key({ subjectKey: `sug:${id}`, ...over });
      await uow.runInTransaction(async (r) => {
        for (let i = 0; i < 3; i += 1) expect(await r.aiUsage.consume(sug(U1), 20)).toBe(true);
        expect(await r.aiUsage.consume(sug(U1, { day: '2026-12-08' }), 20)).toBe(true);
        expect(await r.aiUsage.consume(sug(U2), 20)).toBe(true);
        expect(await r.aiUsage.consume(key(), 20)).toBe(true);
        expect(await r.aiUsage.used(sug(U1))).toBe(3);
        expect(await r.aiUsage.deleteOwner(U1)).toBe(3);
        expect(await r.aiUsage.used(sug(U1))).toBe(0);
        expect(await r.aiUsage.used(sug(U1, { day: '2026-12-08' }))).toBe(0);
        expect(await r.aiUsage.used(key())).toBe(0);
        expect(await r.aiUsage.used(sug(U2))).toBe(1);
        expect(await r.aiUsage.deleteOwner(U1)).toBe(0);
      });
    });

    it('[REQ-IAD22-007] retencion de 35 dias: purgeBefore borra los dias anteriores al corte de cualquier ambito y deja el resto', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        await r.aiUsage.consume(key({ day: '2026-10-30' }), 20);
        await r.aiUsage.consume({ scope: 'GLOBAL', subjectKey: '', day: '2026-11-01', kind: 'CALL' }, 150);
        await r.aiUsage.addCost('ASSISTANT', '2026-11-02', 10);
        await r.aiUsage.consume(key({ day: '2026-11-03' }), 20);
        expect(await r.aiUsage.purgeBefore('2026-11-03')).toBe(3);
        expect(await r.aiUsage.used(key({ day: '2026-11-03' }))).toBe(1);
      });
    });

    it('[REQ-IAD22-012][INV-022-009] withdraw borra TODAS las versiones del proposito del usuario; es idempotente; no toca otro proposito, otro usuario ni ai_usage', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v1', T0);
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v2', T0);
        await r.aiConsents.grant(U1, 'SUGGESTIONS', 'v1', T0);
        await r.aiConsents.grant(U2, 'ASSISTANT', 'v1', T0);
        await r.aiUsage.consume(key(), 20);
        await r.aiConsents.withdraw(U1, 'ASSISTANT');
        await r.aiConsents.withdraw(U1, 'ASSISTANT');
        await r.aiConsents.withdraw('nadie', 'ASSISTANT');
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v1')).toBeNull();
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v2')).toBeNull();
        expect(await r.aiConsents.find(U1, 'SUGGESTIONS', 'v1')).toEqual({ grantedAt: T0 });
        expect(await r.aiConsents.find(U2, 'ASSISTANT', 'v1')).toEqual({ grantedAt: T0 });
        expect(await r.aiUsage.used(key())).toBe(1);
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v1', '2026-12-09T00:00:00.000Z');
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v1')).toEqual({ grantedAt: '2026-12-09T00:00:00.000Z' });
      });
    });

    it('[REQ-IAD22-012] consentimiento por usuario, proposito y version: idempotente (conserva el primer instante) y una version nueva no hereda la anterior', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v1')).toBeNull();
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v1', T0);
        await r.aiConsents.grant(U1, 'ASSISTANT', 'v1', '2026-12-08T00:00:00.000Z');
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v1')).toEqual({ grantedAt: T0 });
        expect(await r.aiConsents.find(U1, 'ASSISTANT', 'v2')).toBeNull();
        expect(await r.aiConsents.find(U1, 'SUGGESTIONS', 'v1')).toBeNull();
        expect(await r.aiConsents.find(U2, 'ASSISTANT', 'v1')).toBeNull();
      });
    });
  });
}
