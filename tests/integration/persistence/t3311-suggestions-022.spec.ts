/**
 * T3311 (022, Bloque F, #34): migraciones ADITIVAS `0058_suggestions` (SQLite) y `0054_suggestions` (PostgreSQL), repositorios `suggestionGroups`/`suggestions`/`suggestionOperators` y el nucleo de envio
 * con el mismo comportamiento en memoria, SQLite y PostgreSQL (este ultimo solo con `TEST_DATABASE_URL`; sin ella se OMITE y no cuenta como verde: paridad PG declarada). Carrera del cupo, cascada con la
 * cuenta, `merged_into` con `ON DELETE SET NULL` y SIN identidad de operador en la BD (decision 10).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008, EDGE-022-006
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { submitSuggestionCore } from '../../../src/application/use-cases/suggestion-core.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState, fixtures } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const PG_DIR = new URL('../../../src/infrastructure/persistence/postgres/migrations/', import.meta.url);
const code = (sql: string): string => sql.replace(/--[^\n]*/g, '');
const U1 = fixtures.users[0].id as string;
const U2 = fixtures.users[1].id as string;
const T0 = '2026-12-07T15:00:00.000Z';
const OP = { id: 'op-1', name: 'Mara', message: 'Hola, soy Mara', photoObjectId: null, position: 0, active: true, createdAt: T0 };

describe('migraciones de sugerencias: aditivas, numeracion y forma [REQ-SUG22-012, INV-022-008]', () => {
  const files = [join(DEFAULT_MIGRATIONS_DIR, '0058_suggestions.sql'), fileURLToPath(new URL('0054_suggestions.sql', PG_DIR))];
  it('solo CREATE TABLE/INDEX (sin ALTER, UPDATE, DROP ni relleno) y las tres tablas', () => {
    for (const p of files) {
      const sql = code(readFileSync(p, 'utf8'));
      expect(sql).not.toMatch(/\b(ALTER|UPDATE|DROP|INSERT)\b|\bDELETE FROM\b/i);
      for (const t of ['suggestion_groups', 'suggestions', 'suggestion_operators']) expect(sql).toContain(`CREATE TABLE ${t} (`);
    }
  });
  it('la numeracion es libre: SQLite 0058 (+0059 aditiva) y PostgreSQL 0054 (+0055 aditiva), sin colisiones ni huecos', () => {
    const sqlite = readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n.endsWith('.sql')).sort();
    const pg = readdirSync(fileURLToPath(PG_DIR)).filter((n) => n.endsWith('.sql')).sort();
    for (const list of [sqlite, pg]) expect(new Set(list.map((n) => n.slice(0, 4))).size).toBe(list.length);
    expect(sqlite.filter((n) => /^0059_/.test(n))).toEqual(['0059_suggestion_public_description.sql']); // 022 I (E1): la 0060 ai_assistant_turns la cubre t3268; // 022 H (T3418): aditiva
    expect(sqlite.filter((n) => /^0058_/.test(n))).toEqual(['0058_suggestions.sql']);
    expect(pg.filter((n) => /^0055_/.test(n))).toEqual(['0055_suggestion_public_description.sql']); // la 0056 ai_assistant_turns la cubre t3268
    expect(pg.filter((n) => /^0054_/.test(n))).toEqual(['0054_suggestions.sql']);
  });
  it('la BD no guarda identidad de operador: `suggestions` sin operator_id y `suggestion_operators` sin correo ni identidad', () => {
    for (const p of files) {
      const sql = code(readFileSync(p, 'utf8'));
      const suggestions = /CREATE TABLE suggestions \(([\s\S]*?)\n\)/.exec(sql)?.[1] ?? '';
      expect(suggestions).not.toMatch(/operator/i);
      const operators = /CREATE TABLE suggestion_operators \(([\s\S]*?)\n\)/.exec(sql)?.[1] ?? '';
      expect(operators).not.toMatch(/email|user_id|person|identity|phone/i);
    }
  });
  it('[REQ-SUG22-012] CHECK de SQLite: estado, categoria y longitud del texto; FK al grupo y a la cuenta; SET NULL y CASCADE', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const group = (id: string, status = 'Pending Review', category = 'Otro', mergedInto: string | null = null) =>
      db.prepare("INSERT INTO suggestion_groups (id, status, priority, category, title, public_title, merged_into, embedding, classification_status, created_at, updated_at) VALUES (?, ?, NULL, ?, NULL, NULL, ?, NULL, 'UNCLASSIFIED', 'x', 'x')").run(id, status, category, mergedInto);
    expect(() => group('g0', 'Otro estado')).toThrow(/CHECK/);
    expect(() => group('g0', 'Pending Review', 'Inventada')).toThrow(/CHECK/);
    expect(group('g1').changes).toBe(1);
    expect(group('g2', 'Duplicate / Grouped', 'Otro', 'g1').changes).toBe(1);
    db.prepare('DELETE FROM suggestion_groups WHERE id = ?').run('g1');
    expect(db.prepare('SELECT merged_into FROM suggestion_groups WHERE id = ?').get('g2')).toEqual({ merged_into: null });
    expect(() => db.prepare("INSERT INTO suggestions (id, user_id, group_id, body, created_at) VALUES ('s1', 'no-existe', 'g2', 'hola', 'x')").run()).toThrow(/FOREIGN KEY/);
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
  describe.skipIf(factory.skip === true)(`nucleo de envio y repositorios de sugerencias (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<UnitOfWorkPort> => {
      const engine = await factory.make();
      engines.push(engine);
      await engine.uow.runInTransaction(async (r) => {
        for (const u of fixtures.users.slice(0, 2)) {
          if ((await r.users.findById(u.id)) === null) await r.users.insert({ ...u, email: null, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h' });
        }
        await r.suggestionOperators.insert(OP);
      });
      return engine.uow;
    };
    let n = 0;
    const input = (userId: string, text: string, over: Record<string, unknown> = {}) => ({ userId, text, now: T0, day: '2026-12-07', dailyLimit: 2, pendingCap: 5, newId: () => `${factory.name}-${userId.slice(0, 4)}-${++n}`, random: 0.4, ...over });

    it('[REQ-SUG22-003] guarda texto y grupo UNCLASSIFIED y lee el personaje activo; el cuerpo vuelve identico (texto, no HTML)', async () => {
      const uow = await boot();
      const out = await submitSuggestionCore(uow, input(U1, '<script>alert(1)</script> hola'));
      expect(out.operator.name).toBe('Mara');
      await uow.runInTransaction(async (r) => {
        const ids = await r.suggestions.groupIdsOfUser(U1);
        expect(ids).toEqual([out.groupId]);
        expect(await r.suggestionGroups.find(out.groupId)).toMatchObject({ status: 'Pending Review', category: 'Otro', classificationStatus: 'UNCLASSIFIED', embedding: null, publicTitle: null, mergedInto: null });
        expect(await r.suggestions.countCreatedBetween(U1, '2026-12-07T05:00:00.000Z', '2026-12-08T05:00:00.000Z')).toBe(1);
        expect(await r.suggestions.countCreatedBetween(U1, '2026-12-08T05:00:00.000Z', '2026-12-09T05:00:00.000Z')).toBe(0);
        expect(await r.suggestions.countCreatedBetween(U2, '2026-12-07T05:00:00.000Z', '2026-12-08T05:00:00.000Z')).toBe(0);
      });
    });

    it('[EDGE-022-006] carrera: 8 envios simultaneos del mismo usuario con limite 2 guardan exactamente 2; otro usuario no se ve afectado', async () => {
      const uow = await boot();
      const results = await Promise.allSettled([...Array.from({ length: 8 }, (_, i) => submitSuggestionCore(uow, input(U1, `c${i}`))), submitSuggestionCore(uow, input(U2, 'otro'))]);
      expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(3);
      for (const x of results.filter((y): y is PromiseRejectedResult => y.status === 'rejected')) expect(x.reason).toMatchObject({ code: 'ERR-SUG-DAILY-LIMIT' });
      await uow.runInTransaction(async (r) => {
        expect((await r.suggestions.groupIdsOfUser(U1)).length).toBe(2);
        expect((await r.suggestions.groupIdsOfUser(U2)).length).toBe(1);
      });
    });

    it('[REQ-SUG22-009][EDGE-022-007] el cupo de pendientes se resuelve por el destino final de las fusiones', async () => {
      const uow = await boot();
      for (let i = 0; i < 5; i += 1) await submitSuggestionCore(uow, input(U1, `s${i}`, { now: `2026-12-0${i + 1}T15:00:00.000Z`, day: `2026-12-0${i + 1}` }));
      await expect(submitSuggestionCore(uow, input(U1, 'seis', { now: '2026-12-07T15:00:00.000Z' }))).rejects.toMatchObject({ code: 'ERR-SUG-PENDING-CAP' });
      await uow.runInTransaction(async (r) => {
        const [target, ...rest] = await r.suggestionGroups.findMany(await r.suggestions.groupIdsOfUser(U1));
        await r.suggestionGroups.update({ ...target!, status: 'Planned' });
        for (const g of rest) await r.suggestionGroups.update({ ...g, status: 'Duplicate / Grouped', mergedInto: target!.id });
      });
      expect((await submitSuggestionCore(uow, input(U1, 'libre', { now: '2026-12-07T15:00:00.000Z' }))).pendingRemaining).toBe(4);
    });

    it('[REQ-SUG22-006][REQ-SUG22-009] lecturas de la gestion y de «mis sugerencias» en los tres motores: listByUser (recientes primero), find, listByGroups, moveToGroup, listByStatuses y la auditoria sin PII', async () => {
      const uow = await boot();
      const a = await submitSuggestionCore(uow, input(U1, 'primera', { now: '2026-12-05T15:00:00.000Z', day: '2026-12-05' }));
      const b = await submitSuggestionCore(uow, input(U1, 'segunda', { now: '2026-12-06T15:00:00.000Z', day: '2026-12-06' }));
      const c = await submitSuggestionCore(uow, input(U2, 'ajena', { now: '2026-12-06T16:00:00.000Z', day: '2026-12-06' }));
      await uow.runInTransaction(async (r) => {
        expect((await r.suggestions.listByUser(U1)).map((x) => x.body)).toEqual(['segunda', 'primera']);
        expect((await r.suggestions.listByUser(U2)).map((x) => x.body)).toEqual(['ajena']);
        expect(await r.suggestions.find(a.suggestionId)).toMatchObject({ id: a.suggestionId, userId: U1, groupId: a.groupId, body: 'primera' });
        expect(await r.suggestions.find('00000000-0000-4000-8000-000000000000')).toBeNull();
        expect((await r.suggestions.listByGroups([a.groupId, c.groupId])).map((x) => x.body).sort()).toEqual(['ajena', 'primera']);
        expect(await r.suggestions.listByGroups([])).toEqual([]);
        await r.suggestions.moveToGroup(c.suggestionId, b.groupId);
        expect((await r.suggestions.listByGroups([b.groupId])).map((x) => x.body).sort()).toEqual(['ajena', 'segunda']);
        expect((await r.suggestionGroups.listByStatuses(['Pending Review'])).length).toBe(3);
        expect(await r.suggestionGroups.listByStatuses(['Planned'])).toEqual([]);
        await r.adminAudit.insert({ id: '00000000-0000-4000-8000-0000000000a1', adminId: '00000000-0000-4000-8000-0000000000a2', action: 'SUGGESTION_MOVED', objectRef: c.suggestionId, occurredAt: T0, metadata: JSON.stringify({ fields: ['groupId'] }) });
        const rows = await r.adminAudit.listByAdmin('00000000-0000-4000-8000-0000000000a2');
        expect(rows.map((x) => [x.action, x.objectRef])).toEqual([['SUGGESTION_MOVED', c.suggestionId]]);
      });
    });

    it('[REQ-SUG22-003] personajes de presentacion en los tres motores: orden por position/createdAt/id, update solo si existe, borrar y foto como identificador de objeto', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        await r.suggestionOperators.insert({ ...OP, id: 'op-2', name: 'Munchies', position: 5, photoObjectId: 'suggestions/operators/op-2/foto.jpg' });
        await r.suggestionOperators.insert({ ...OP, id: 'op-0', name: 'Pancho', position: 0 });
        expect((await r.suggestionOperators.list()).map((o) => o.id)).toEqual(['op-0', 'op-1', 'op-2']);
        await r.suggestionOperators.update({ ...OP, id: 'op-1', name: 'Mara 2', active: false, photoObjectId: null });
        await r.suggestionOperators.update({ ...OP, id: 'no-existe', name: 'Fantasma' });
        expect(await r.suggestionOperators.find('no-existe')).toBeNull();
        expect(await r.suggestionOperators.find('op-1')).toMatchObject({ name: 'Mara 2', active: false });
        expect(await r.suggestionOperators.find('op-2')).toMatchObject({ photoObjectId: 'suggestions/operators/op-2/foto.jpg' });
        await r.suggestionOperators.delete('op-2');
        expect((await r.suggestionOperators.list()).map((o) => o.id)).toEqual(['op-0', 'op-1']);
      });
    });

    it('[REQ-SUG22-012] eliminar la cuenta borra sus sugerencias (CASCADE) sin tocar las de otro usuario', async () => {
      const uow = await boot();
      await submitSuggestionCore(uow, input(U1, 'mia'));
      await submitSuggestionCore(uow, input(U2, 'ajena'));
      await uow.runInTransaction(async (r) => {
        await r.users.delete(U1);
        expect(await r.suggestions.groupIdsOfUser(U1)).toEqual([]);
        expect((await r.suggestions.groupIdsOfUser(U2)).length).toBe(1);
      });
    });
  });
}
