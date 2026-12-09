/**
 * T3417/T3418 (022, `suggestions` 0.4.0): paridad de `suggestion_groups.public_description` en memoria, SQLite y PostgreSQL (este ultimo con `TEST_DATABASE_URL`; sin ella se OMITE). La columna es aditiva y
 * nullable: ida y vuelta con texto, `null` por defecto y retiro por `update`.
 *
 * @implements REQ-SUG22-016, INV-022-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const NOW = '2026-12-08T10:00:00.000Z';
const group = (id: string, over: Partial<SuggestionGroupRow> = {}): SuggestionGroupRow => ({ id, status: 'Planned', priority: null, category: 'Otro', title: null, publicTitle: 'Titulo', mergedInto: null, embedding: null, classificationStatus: 'UNCLASSIFIED', createdAt: NOW, updatedAt: NOW, ...over });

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
  describe.skipIf(factory.skip === true)(`public_description de suggestion_groups (${factory.name})`, { timeout: 60_000 }, () => {
    it('[REQ-SUG22-016] ida y vuelta: sin valor = null; con texto; update lo cambia y `null` lo retira; no toca otras columnas', async () => {
      const engine = await factory.make();
      engines.push(engine);
      const id = `G-${factory.name}`;
      await engine.uow.runInTransaction(async (r) => {
        await r.suggestionGroups.insert(group(id));
        await r.suggestionGroups.insert(group(`${id}-b`, { publicDescription: 'Una frase curada.' }));
      });
      await engine.uow.runInTransaction(async (r) => {
        expect((await r.suggestionGroups.find(id))?.publicDescription ?? null).toBeNull();
        expect((await r.suggestionGroups.find(`${id}-b`))?.publicDescription).toBe('Una frase curada.');
        const g = (await r.suggestionGroups.find(id))!;
        await r.suggestionGroups.update({ ...g, publicDescription: 'x'.repeat(300) });
      });
      await engine.uow.runInTransaction(async (r) => {
        expect((await r.suggestionGroups.find(id))?.publicDescription).toHaveLength(300);
        const g = (await r.suggestionGroups.find(id))!;
        await r.suggestionGroups.update({ ...g, publicDescription: null });
      });
      await engine.uow.runInTransaction(async (r) => {
        const g = (await r.suggestionGroups.find(id))!;
        expect(g.publicDescription ?? null).toBeNull();
        expect(g.publicTitle).toBe('Titulo');
      });
    });
  });
}
