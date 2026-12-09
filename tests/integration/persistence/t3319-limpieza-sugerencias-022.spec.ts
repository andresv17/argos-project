/**
 * T3319 (022, suggestions 0.3.0): paridad de la LIMPIEZA en memoria, SQLite y PostgreSQL (este ultimo con `TEST_DATABASE_URL`; sin ella se OMITE). `deleteInGroups` y `deleteAll` devuelven el
 * `groupId` de cada fila borrada; `GROUPS` y `ALL` reconcilian sin residuos y liberan cupos (derivados de las filas).
 *
 * @implements REQ-SUG22-009, REQ-SUG22-012
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { reconcileSuggestionGroups } from '../../../src/application/use-cases/suggestion-retention.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState, fixtures } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const U1 = fixtures.users[0].id as string;
const U2 = fixtures.users[1].id as string;
const NOW = '2026-12-07T10:00:00.000Z';
const group = (id: string, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({ id, status: 'Pending Review', priority: null, category: 'Otro', title: `titulo ${id}`, publicTitle: `publico ${id}`, mergedInto: null, embedding: [0.1, 0.2], classificationStatus: 'DONE', createdAt: NOW, updatedAt: NOW, ...over });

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
  describe.skipIf(factory.skip === true)(`limpieza de sugerencias (${factory.name})`, { timeout: 60_000 }, () => {
    let seq = 0;
    const boot = async (): Promise<UnitOfWorkPort> => {
      const engine = await factory.make();
      engines.push(engine);
      await engine.uow.runInTransaction(async (r) => {
        for (const u of fixtures.users.slice(0, 2)) {
          if ((await r.users.findById(u.id)) === null) await r.users.insert({ ...u, email: null, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h' });
        }
        for (const id of ['G1', 'G2', 'G3']) await r.suggestionGroups.insert(group(id));
        for (const [user, groupId] of [[U1, 'G1'], [U1, 'G2'], [U2, 'G2'], [U2, 'G3']] as const) await r.suggestions.insert({ id: `s-${factory.name}-${++seq}`, userId: user, groupId, body: 'texto', createdAt: NOW });
      });
      return engine.uow;
    };

    it('[REQ-SUG22-012] deleteInGroups devuelve el grupo de cada fila borrada; reconcilia G1 (sin autores) y anula derivados de G2; inexistentes se ignoran', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const gone = await r.suggestions.deleteInGroups(['G1', 'G9']);
        expect(gone).toEqual(['G1']);
        expect(await reconcileSuggestionGroups(r, ['G1', 'G9'])).toBe(1);
        expect(await r.suggestions.deleteInGroups([])).toEqual([]);
      });
      await uow.runInTransaction(async (r) => {
        expect((await r.suggestionGroups.findMany(['G1', 'G2', 'G3'])).map((g) => g.id).sort()).toEqual(['G2', 'G3']);
        expect(await r.suggestions.countInGroup('G2')).toBe(2);
      });
    });

    it('[REQ-SUG22-009][REQ-SUG22-012] deleteAll deja 0 filas y 0 grupos y libera el cupo diario y de pendientes de ambos usuarios', async () => {
      const uow = await boot();
      await uow.runInTransaction(async (r) => {
        const gone = await r.suggestions.deleteAll();
        expect([...gone].sort()).toEqual(['G1', 'G2', 'G2', 'G3']);
        expect(await reconcileSuggestionGroups(r, gone)).toBe(3);
      });
      await uow.runInTransaction(async (r) => {
        expect(await r.suggestionGroups.findMany(['G1', 'G2', 'G3'])).toEqual([]);
        for (const u of [U1, U2]) {
          expect(await r.suggestions.groupIdsOfUser(u)).toEqual([]);
          expect(await r.suggestions.countCreatedBetween(u, '2026-12-07T00:00:00.000Z', '2026-12-08T00:00:00.000Z')).toBe(0);
        }
      });
    });
  });
}
