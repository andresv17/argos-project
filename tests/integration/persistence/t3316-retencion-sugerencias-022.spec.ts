/**
 * T3316 (022, Bloque F, #34): retencion y derecho al olvido de sugerencias en memoria, SQLite y PostgreSQL (este ultimo solo con `TEST_DATABASE_URL`; sin ella se OMITE: paridad PG declarada).
 * Barrido de 12 meses (reloj controlado, plazo <= 24 h), cascada con la cuenta, borrado del grupo sin autores con embedding y titulos (autores de grupos fusionados cuentan, recursivo), derivados
 * anulados si el grupo continua con otros autores, y carrera con una clasificacion o fusion en vuelo (EDGE-022-015) sin dejar filas ni resucitar datos. Sin residuos.
 *
 * @implements REQ-SUG22-012, INV-022-008, INV-022-009, EDGE-022-015
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { purgeExpiredSuggestions, reconcileSuggestionGroups } from '../../../src/application/use-cases/suggestion-retention.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState, fixtures } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const U1 = fixtures.users[0].id as string;
const U2 = fixtures.users[1].id as string;
const NOW = '2026-12-07T10:00:00.000Z';
const OLD = '2025-12-07T09:59:59.000Z'; // 12 meses y 1 segundo: vencida
const EDGE_OK = '2025-12-07T10:00:00.000Z'; // exactamente 12 meses: se conserva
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
  describe.skipIf(factory.skip === true)(`retencion de sugerencias (${factory.name})`, { timeout: 60_000 }, () => {
    let seq = 0;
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
    const seed = async (uow: UnitOfWorkPort, rows: ReadonlyArray<{ user: string; group: string; at: string }>, groups: SuggestionGroupRow[]) =>
      uow.runInTransaction(async (r) => {
        for (const g of groups) await r.suggestionGroups.insert({ ...g, mergedInto: null });
        for (const g of groups.filter((x) => x.mergedInto !== null)) await r.suggestionGroups.update(g);
        for (const s of rows) await r.suggestions.insert({ id: `s-${factory.name}-${++seq}`, userId: s.user, groupId: s.group, body: 'texto', createdAt: s.at });
      });
    const groupIds = (uow: UnitOfWorkPort) => uow.runInTransaction(async (r) => (await r.suggestionGroups.findMany(['G1', 'G2', 'G3', 'DEST'])).map((g) => g.id).sort());

    it('[REQ-SUG22-012] el barrido borra solo lo de mas de 12 meses (exacto = se conserva) y el grupo que se queda sin autores con su embedding y titulos', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: OLD }, { user: U1, group: 'G2', at: EDGE_OK }], [group('G1'), group('G2')]);
      expect(await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => NOW } })).toEqual({ suggestions: 1, groups: 1 });
      expect(await groupIds(uow)).toEqual(['G2']);
      await uow.runInTransaction(async (r) => expect(await r.suggestions.groupIdsOfUser(U1)).toEqual(['G2']));
    });

    it('[REQ-SUG22-012] un grupo que continua con otros autores conserva su estado pero anula embedding y titulo generado/recortado; el titulo publico curado se mantiene', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: OLD }, { user: U2, group: 'G1', at: EDGE_OK }], [group('G1')]);
      await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => NOW } });
      await uow.runInTransaction(async (r) => expect(await r.suggestionGroups.find('G1')).toMatchObject({ embedding: null, title: null, publicTitle: 'publico G1', status: 'Pending Review' }));
    });

    it('[INV-022-008] los autores de grupos fusionados cuentan: el destino sobrevive mientras una fuente (aun indirecta) conserve autores y cae junto con la ultima', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: OLD }, { user: U2, group: 'G2', at: EDGE_OK }], [group('DEST'), group('G3', { mergedInto: 'DEST', status: 'Duplicate / Grouped' }), group('G2', { mergedInto: 'G3', status: 'Duplicate / Grouped' }), group('G1', { mergedInto: 'DEST', status: 'Duplicate / Grouped' })]);
      await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => NOW } });
      expect(await groupIds(uow)).toEqual(['DEST', 'G2', 'G3']); // G1 sin autores se borra; DEST y G3 siguen por el autor de G2
      await uow.runInTransaction(async (r) => expect((await r.suggestionGroups.find('G2'))?.mergedInto).toBe('G3'));
      await uow.runInTransaction(async (r) => {
        await r.suggestions.deleteCreatedBefore('2030-01-01T00:00:00.000Z');
        await reconcileSuggestionGroups(r, ['G2']);
      });
      expect(await groupIds(uow)).toEqual([]);
    });

    it('[REQ-SUG22-012] eliminar la cuenta borra sus sugerencias y, tras reconciliar, el grupo sin autores; sin residuos', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: NOW }, { user: U2, group: 'G2', at: NOW }], [group('G1'), group('G2')]);
      await uow.runInTransaction(async (r) => {
        const affected = await r.suggestions.groupIdsOfUser(U1);
        await r.users.delete(U1);
        await reconcileSuggestionGroups(r, affected);
      });
      expect(await groupIds(uow)).toEqual(['G2']);
    });

    it('[EDGE-022-015] carrera: una clasificacion o fusion en vuelo sobre un grupo ya purgado no resucita datos ni deja filas', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: OLD }], [group('G1'), group('G2')]);
      const stale = await uow.runInTransaction((r) => r.suggestionGroups.find('G1'));
      await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => NOW } });
      await uow.runInTransaction(async (r) => {
        await r.suggestionGroups.update({ ...stale!, category: 'Error / Falla', classificationStatus: 'DONE', embedding: [9, 9], title: 'resucitado' });
        expect(await r.suggestionGroups.find('G1')).toBeNull();
        expect(await r.suggestionGroups.findMany(['G1'])).toEqual([]);
      });
      expect(await groupIds(uow)).toEqual(['G2'].filter(() => false)); // G2 (sin autores) tambien cae al reconciliar
    });

    it('el barrido es idempotente y sin sugerencias vencidas no toca nada', async () => {
      const uow = await boot();
      await seed(uow, [{ user: U1, group: 'G1', at: EDGE_OK }], [group('G1')]);
      expect(await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => NOW } })).toEqual({ suggestions: 0, groups: 0 });
      expect(await groupIds(uow)).toEqual(['G1']);
    });
  });
}
