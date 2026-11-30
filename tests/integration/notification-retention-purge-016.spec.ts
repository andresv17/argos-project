import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { purgeExpiredNotifications, runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { NOTIFICATION_PURGE_BATCH, NOTIFICATION_RETENTION_READ_DAYS, NOTIFICATION_RETENTION_UNREAD_DAYS, NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS } from '../../src/domain/platform/feature-016-limits.ts';
import { ANDRES, ARGOS, MARIA } from '../fixtures/application-harness.ts';
import { ENGINE_NAMES, HAS_POSTGRES, openEngine, stateWith, type IdentityEngine } from '../fixtures/identity-engines.ts';

/**
 * T2280 (Feature 016, Bloque G, GH #96; PRUEBAS ROJAS hasta T2281; `/keymaker`): la PURGA de notificaciones ejecutada igual contra memoria, SQLite y PostgreSQL (este se OMITE sin `TEST_DATABASE_URL`):
 * predicado de vigencia único de `Q16-01` = A (`created_at < now−60d OR read_at < now−30d`) en lista, resumen, lectura y purga; casos «creada día 0, leída día 59 → borrada el día 60» y «leída día 10 → borrada
 * el día 40»; `ACTION_REQUIRED` con fuente abierta de más de 60 días NO se purga y la resuelta sí (`EDGE-016-033`); lotes con UoW propia y `lock_timeout` (`EDGE-016-032`); los 5 conteos del contrato 003
 * no cambian (`REQ-RET16-002`); lectura concurrente con purga.
 *
 * @implements REQ-RET16-001, REQ-RET16-002, NFR-016-004
 * Cubre SC-016-019, SC-016-020; EDGE-016-032, EDGE-016-033
 */
const NOW = '2026-11-30T12:00:00.000Z';
const DAY_MS = 86_400_000;
const at = (daysAgo: number, extraMs = 0): string => new Date(Date.parse(NOW) - daysAgo * DAY_MS + extraMs).toISOString();
const nid = (n: number): string => `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const FIVE_COUNTS = ['auditRowsPurged', 'confirmationTokensPurged', 'invitationsPurged', 'membershipsPurged', 'sessionsPurged'];

const rec = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord => ({
  id: nid(n),
  recipientUserId: ANDRES,
  category: 'ACTIVITY',
  type: 'RECORD_CREATED',
  targetKind: 'PET_RECORDS',
  targetRef: ARGOS.id,
  petId: ARGOS.id,
  householdId: null,
  sourceId: null,
  params: { petName: 'Argos', actorLabel: 'maria.v' },
  dedupeKey: `RECORD_CREATED:${nid(n)}`,
  createdAt: at(1, n),
  readAt: null,
  resolvedAt: null,
  actorUserId: null,
  ...over,
});
const directed = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord =>
  rec(n, { category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, params: {}, sourceId: `inv-${n}`, dedupeKey: `CO_OWNER_INVITE_RECEIVED:inv-${n}`, ...over });

let engine: IdentityEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

for (const name of ENGINE_NAMES) {
  describe.skipIf(name === 'PostgreSQL' && !HAS_POSTGRES)(`T2280 purga de notificaciones (${name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<IdentityEngine> => {
      engine = await openEngine(name, stateWith([]));
      engine.clock.setClock(NOW.slice(0, 10), NOW);
      return engine;
    };
    const setNow = (e: IdentityEngine, iso: string): void => e.clock.setClock(iso.slice(0, 10), iso);
    const insert = (e: IdentityEngine, row: NotificationRecord) => e.read((r) => r.notifications.insert(row, 5000));
    const all = (e: IdentityEngine): Promise<NotificationRecord[]> => e.read((r) => r.notifications.listAll());
    /** Solo los avisos SEMBRADOS (el barrido de runMaintenance puede emitir los suyos con otros ids). */
    const idsOf = async (e: IdentityEngine): Promise<string[]> => (await all(e)).map((n) => n.id).filter((id) => id.startsWith('e0000000')).sort();
    const list = (e: IdentityEngine, nowIso: string) => e.read((r) => r.notifications.list({ recipientUserId: ANDRES, nowIso, section: 'all', limit: 200, after: null }));
    const summary = (e: IdentityEngine, nowIso: string) => e.read((r) => r.notifications.summary(ANDRES, nowIso));

    it('[REQ-RET16-001][SC-016-019][Q16-01 = A] «creada día 0, leída día 59»: vigente hasta el día 60 y borrada pasado el día 60 (created_at < now−60d), con la frontera estricta', async () => {
      const e = await boot();
      const created = at(0);
      await insert(e, rec(1, { createdAt: created, readAt: new Date(Date.parse(created) + 59 * DAY_MS).toISOString() }));
      setNow(e, new Date(Date.parse(created) + 59 * DAY_MS).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(0); // día 59: sigue
      setNow(e, new Date(Date.parse(created) + NOTIFICATION_RETENTION_UNREAD_DAYS * DAY_MS).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(0); // exactamente 60 d: la frontera es estricta
      expect(await idsOf(e)).toEqual([nid(1)]);
      setNow(e, new Date(Date.parse(created) + NOTIFICATION_RETENTION_UNREAD_DAYS * DAY_MS + 1).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(1); // día 60 cumplido: borrada
      expect(await idsOf(e)).toEqual([]);
    });

    it('[REQ-RET16-001][SC-016-019][Q16-01 = A] «leída día 10»: vigente hasta el día 40 y borrada pasado el día 40 (read_at < now−30d); una no leída no se acorta por lectura', async () => {
      const e = await boot();
      const created = at(0);
      const readAt = new Date(Date.parse(created) + 10 * DAY_MS).toISOString();
      await insert(e, rec(1, { createdAt: created, readAt }));
      await insert(e, rec(2, { createdAt: created, readAt: null }));
      setNow(e, new Date(Date.parse(readAt) + (NOTIFICATION_RETENTION_READ_DAYS - 1) * DAY_MS).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(0);
      setNow(e, new Date(Date.parse(readAt) + NOTIFICATION_RETENTION_READ_DAYS * DAY_MS).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(0); // exactamente 30 d desde la lectura
      setNow(e, new Date(Date.parse(readAt) + NOTIFICATION_RETENTION_READ_DAYS * DAY_MS + 1).toISOString());
      expect(await purgeExpiredNotifications(e.deps)).toBe(1); // día 40: la leída se borra; la no leída (día 40 < 60) sigue
      expect(await idsOf(e)).toEqual([nid(2)]);
    });

    it('[REQ-RET16-001][SC-016-019][EDGE-016-033] una ACTION_REQUIRED con fuente abierta de más de 60 días NO se purga; la ya resuelta sí; leída o no leída', async () => {
      const e = await boot();
      await insert(e, directed(1, { createdAt: at(90) })); // abierta, sin leer, 90 d
      await insert(e, directed(2, { createdAt: at(90), readAt: at(80) })); // abierta, leída hace 80 d (> 30)
      await insert(e, directed(3, { createdAt: at(90), resolvedAt: at(70), readAt: at(70) })); // resuelta hace 70 d
      await insert(e, directed(4, { createdAt: at(5), resolvedAt: at(1), readAt: at(1) })); // resuelta, vigente
      expect(await purgeExpiredNotifications(e.deps)).toBe(1); // solo la #3
      expect(await idsOf(e)).toEqual([nid(1), nid(2), nid(4)]);
    });

    it('[REQ-RET16-001][REQ-NOT16-010][SC-016-019] lista y resumen usan la MISMA condición de vigencia que la purga: lo purgado es exactamente lo que no se listaba ni contaba, y lo vigente no cambia', async () => {
      const e = await boot();
      await insert(e, rec(1, { createdAt: at(61) })); // vencida por antigüedad
      await insert(e, rec(2, { createdAt: at(20), readAt: at(31) })); // vencida por lectura
      await insert(e, rec(3, { createdAt: at(59) })); // vigente sin leer
      await insert(e, rec(4, { createdAt: at(40), readAt: at(29) })); // vigente leída
      await insert(e, directed(5, { createdAt: at(120) })); // pendiente abierta
      const listedBefore = (await list(e, NOW)).map((n) => n.id).sort();
      const summaryBefore = await summary(e, NOW);
      expect(listedBefore).toEqual([nid(3), nid(4), nid(5)]);
      expect(await purgeExpiredNotifications(e.deps)).toBe(2);
      expect(await idsOf(e)).toEqual(listedBefore); // la purga borra exactamente lo no listado
      expect((await list(e, NOW)).map((n) => n.id).sort()).toEqual(listedBefore);
      expect(await summary(e, NOW)).toEqual(summaryBefore);
    });

    it('[REQ-RET16-001][EDGE-016-032] la purga trabaja por LOTES de NOTIFICATION_PURGE_BATCH, cada uno en su propia UoW con lock_timeout, e idempotente (la segunda pasada borra 0)', async () => {
      const e = await boot();
      const total = NOTIFICATION_PURGE_BATCH * 2 + 100;
      for (let n = 1; n <= total; n += 1) await insert(e, rec(n, { createdAt: at(70, n), recipientUserId: n % 2 === 0 ? ANDRES : MARIA, petId: null, targetKind: 'ACCOUNT_NOTIFICATIONS', targetRef: null, category: 'ACTION_REQUIRED', resolvedAt: at(65), params: {}, dedupeKey: `K:${n}` }));
      await insert(e, rec(total + 1, { createdAt: at(1) })); // vigente
      const transactions: Array<{ lockTimeoutMs?: number } | undefined> = [];
      const uow = Object.create(e.deps.uow) as typeof e.deps.uow;
      uow.runInTransaction = ((work: never, options?: { lockTimeoutMs?: number }) => {
        transactions.push(options);
        return e.deps.uow.runInTransaction(work, options);
      }) as typeof uow.runInTransaction;
      const deleted = await purgeExpiredNotifications({ ...e.deps, uow });
      expect(deleted).toBe(total);
      expect(transactions.length).toBeGreaterThanOrEqual(3); // una UoW por lote: nunca una global
      expect(transactions.every((o) => o?.lockTimeoutMs === NOTIFICATION_SWEEP_LOCK_TIMEOUT_MS)).toBe(true);
      expect(await idsOf(e)).toEqual([nid(total + 1)]);
      expect(await purgeExpiredNotifications(e.deps)).toBe(0); // idempotente
    });

    it('[REQ-RET16-001][EDGE-016-032] el fallo de un lote (p. ej. 55P03) NO aborta el mantenimiento ni lanza: el lote se reintenta en la próxima pasada', async () => {
      const e = await boot();
      await insert(e, rec(1, { createdAt: at(70) }));
      const failing = Object.create(e.deps.uow) as typeof e.deps.uow;
      failing.runInTransaction = ((work: never, options?: { lockTimeoutMs?: number }) =>
        options?.lockTimeoutMs === undefined ? e.deps.uow.runInTransaction(work, options) : Promise.reject(Object.assign(new Error('lock_timeout'), { code: '55P03' }))) as typeof failing.runInTransaction;
      expect(Object.keys(await runMaintenance({ ...e.deps, uow: failing })).sort()).toEqual(FIVE_COUNTS);
      expect(await idsOf(e)).toEqual([nid(1)]); // el lote falló: la fila sigue
      await runMaintenance(e.deps);
      expect(await idsOf(e)).toEqual([]); // la siguiente pasada la purga
    });

    it('[REQ-RET16-002][SC-016-020] runMaintenance purga las vencidas SIN cambiar los 5 conteos del contrato 003 ni su forma, y sin escribir auditoría', async () => {
      const e = await boot();
      const baseline = await runMaintenance(e.deps);
      expect(Object.keys(baseline).sort()).toEqual(FIVE_COUNTS);
      let auditWrites = 0;
      const auditing = Object.create(e.deps.uow) as typeof e.deps.uow;
      auditing.runInTransaction = ((work: (r: never) => Promise<unknown>, options?: never) =>
        e.deps.uow.runInTransaction((r) => {
          const insert = r.auditLog.insert.bind(r.auditLog);
          r.auditLog.insert = (entry) => {
            auditWrites += 1;
            return insert(entry);
          };
          return work(r as never);
        }, options)) as typeof auditing.runInTransaction;
      await insert(e, rec(1, { createdAt: at(70) }));
      await insert(e, rec(2, { createdAt: at(2) }));
      const counts = await runMaintenance({ ...e.deps, uow: auditing });
      expect(counts).toEqual(baseline);
      expect(await idsOf(e)).toEqual([nid(2)]);
      expect(auditWrites).toBe(0); // INV-AUD-001: la purga no es una mutación del usuario
    });

    it('[EDGE-016-012][REQ-RET16-001][SC-016-019] lectura concurrente con purga: la lista nunca devuelve una fila vencida ni pierde una vigente, y nada lanza', async () => {
      const e = await boot();
      for (let n = 1; n <= 40; n += 1) await insert(e, rec(n, { createdAt: n % 2 === 0 ? at(70, n) : at(3, n) }));
      const alive = Array.from({ length: 20 }, (_, i) => nid(2 * i + 1)).sort();
      const reads = Promise.all(Array.from({ length: 5 }, () => list(e, NOW)));
      const purge = purgeExpiredNotifications(e.deps);
      const [pages, deleted] = [await reads, await purge];
      for (const page of pages) expect(page.map((n) => n.id).sort()).toEqual(alive);
      expect(deleted).toBe(20);
      expect((await list(e, NOW)).map((n) => n.id).sort()).toEqual(alive);
    });
  });
}
