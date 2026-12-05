/**
 * T3162 (021, Bloque P, [GH:#139]): purga por LOTES de `admin_notification_reads` con `event_created_at` anterior a 90 dias (EDGE-021-034), dentro del planificador existente
 * (`runMaintenance`; sin planificador nuevo). 91 dias se borran, 89 y el borde exacto de 90 se conservan; idempotente y reanudable; una UoW por lote con `lock_timeout` corto.
 * Memoria, SQLite y PostgreSQL real (solo con `TEST_DATABASE_URL`; sin ella se OMITE y no cuenta como verde).
 *
 * @implements REQ-ADM21-015, EDGE-021-034, NFR-021-010
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { purgeAdminNotificationReads, runMaintenance } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { ADMIN_NOTIFICATION_READ_PURGE_BATCH, ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS } from '../../../src/domain/platform/feature-021-limits.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const NOW = '2026-12-05T12:00:00.000Z';
const DAY = 86_400_000;
const day = (n: number): string => new Date(Date.parse(NOW) - n * DAY).toISOString();
const A1 = '10000000-0000-4000-8000-000000000001';
const A2 = '10000000-0000-4000-8000-000000000002';
const EPOCH = '1970-01-01T00:00:00.000Z';

interface Engine { readonly uow: UnitOfWorkPort; dispose(): Promise<void> }
const engines: Engine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.dispose();
});
const FACTORIES: ReadonlyArray<{ name: string; make: () => Promise<Engine>; skip?: boolean }> = [
  { name: 'memoria', make: async () => ({ uow: new InMemoryUnitOfWork(canonicalState()), dispose: async () => {} }) },
  { name: 'SQLite', make: async () => ({ uow: new SqliteUnitOfWork(openSqliteDatabase(IN_MEMORY_DATABASE)), dispose: async () => {} }) },
  { name: 'PostgreSQL', skip: TEST_DATABASE_URL === undefined || TEST_DATABASE_URL === '', make: async () => ((e) => ({ uow: e.uowA, dispose: () => e.dispose() }))(await createPostgresConcurrentEngine()) },
];
const clock = (): FixedClockAdapter => {
  const c = new FixedClockAdapter();
  c.setClock(NOW.slice(0, 10), NOW);
  return c;
};

for (const factory of FACTORIES) {
  describe.skipIf(factory.skip === true)(`T3162 purga de lecturas de la campana de /admin (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<UnitOfWorkPort> => {
      const engine = await factory.make();
      engines.push(engine);
      return engine.uow;
    };
    const keys = (uow: UnitOfWorkPort, adminId: string): Promise<string[]> => uow.runInTransaction((r) => r.adminNotificationReads.listReadKeys(adminId, EPOCH, 5000));
    const seed = (uow: UnitOfWorkPort): Promise<void> =>
      uow.runInTransaction(async (r) => {
        const repo = r.adminNotificationReads;
        await repo.markRead(A1, [{ key: 'REGISTRATION:vieja', createdAt: day(91) }, { key: 'DISPUTE:borde', createdAt: day(90) }, { key: 'DISPUTE:reciente', createdAt: day(89) }], day(1));
        await repo.markRead(A2, [{ key: 'REGISTRATION:vieja', createdAt: day(91) }, { key: 'REGISTRATION:otra', createdAt: day(120) }, { key: 'DISPUTE:nueva', createdAt: day(1) }], day(1));
      });

    it('[EDGE-021-034] borra las filas de 91 dias y conserva las de 90 (borde) y 89; cuenta solo lo borrado', async () => {
      const uow = await boot();
      await seed(uow);
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(3);
      expect(await keys(uow, A1)).toEqual(['DISPUTE:reciente', 'DISPUTE:borde']);
      expect(await keys(uow, A2)).toEqual(['DISPUTE:nueva']);
    });

    it('[EDGE-021-034] es idempotente: la segunda pasada no borra nada ni cambia filas', async () => {
      const uow = await boot();
      await seed(uow);
      await purgeAdminNotificationReads({ uow, clock: clock() });
      const before = [await keys(uow, A1), await keys(uow, A2)];
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(0);
      expect([await keys(uow, A1), await keys(uow, A2)]).toEqual(before);
    });

    it('[EDGE-021-034] sin filas la purga es un no-op y no lanza', async () => {
      const uow = await boot();
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(0);
    });

    it('[NFR-021-010] va por lotes con tope: mas filas que el lote se purgan en varias transacciones con lock_timeout corto y converge', async () => {
      const uow = await boot();
      const total = ADMIN_NOTIFICATION_READ_PURGE_BATCH + 101;
      await uow.runInTransaction(async (r) => {
        const events = Array.from({ length: total }, (_, n) => ({ key: `REGISTRATION:v${n}`, createdAt: day(100 + (n % 5)) }));
        await r.adminNotificationReads.markRead(A1, events, day(1));
        await r.adminNotificationReads.markRead(A1, [{ key: 'DISPUTE:vive', createdAt: day(1) }], day(1));
      });
      const opts: Array<number | undefined> = [];
      const counting = { uow: { ...uow, runInTransaction: <R>(fn: (r: never) => Promise<R>, o?: { lockTimeoutMs?: number }) => (opts.push(o?.lockTimeoutMs), uow.runInTransaction(fn as never, o as never)) }, clock: clock() };
      expect((await purgeAdminNotificationReads(counting as never)).readsPurged).toBe(total);
      expect(opts).toHaveLength(2);
      expect(opts.every((v) => v === ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS)).toBe(true);
      expect(ADMIN_NOTIFICATION_READ_PURGE_LOCK_TIMEOUT_MS).toBeLessThanOrEqual(5000);
      expect(await keys(uow, A1)).toEqual(['DISPUTE:vive']);
    });

    it('[NFR-021-010] con el presupuesto agotado la pasada se corta entre lotes y la siguiente reanuda hasta converger', async () => {
      const uow = await boot();
      const total = ADMIN_NOTIFICATION_READ_PURGE_BATCH + 7;
      await uow.runInTransaction((r) => r.adminNotificationReads.markRead(A1, Array.from({ length: total }, (_, n) => ({ key: `REGISTRATION:v${n}`, createdAt: day(120) })), day(1)));
      const base = clock();
      let calls = 0;
      const slow = { timeZone: base.timeZone, todayIsoDate: () => base.todayIsoDate(), nowIsoTimestamp: () => (calls++ === 0 ? NOW : new Date(Date.parse(NOW) + 3_600_000).toISOString()) };
      expect((await purgeAdminNotificationReads({ uow, clock: slow } as never)).readsPurged).toBe(ADMIN_NOTIFICATION_READ_PURGE_BATCH);
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(7);
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(0);
    });

    it('un lote que falla termina la pasada sin lanzar y sin borrar a medias; la siguiente lo reintenta', async () => {
      const uow = await boot();
      await seed(uow);
      const failing = { ...uow, runInTransaction: async () => { throw new Error('lock'); } };
      const quiet = console.error;
      console.error = () => {};
      try {
        expect((await purgeAdminNotificationReads({ uow: failing, clock: clock() } as never)).readsPurged).toBe(0);
      } finally {
        console.error = quiet;
      }
      expect(await keys(uow, A2)).toHaveLength(3);
      expect((await purgeAdminNotificationReads({ uow, clock: clock() })).readsPurged).toBe(3);
    });

    it('[EDGE-021-034] runMaintenance integra la purga sin cambiar la forma de MaintenanceResult', async () => {
      const uow = await boot();
      await seed(uow);
      const result = await runMaintenance({ uow, clock: clock() } as never);
      expect(Object.keys(result).sort()).toEqual(['auditRowsPurged', 'confirmationTokensPurged', 'invitationsPurged', 'membershipsPurged', 'sessionsPurged']);
      expect(await keys(uow, A2)).toEqual(['DISPUTE:nueva']);
    });
  });
}
