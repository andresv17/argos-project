import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import type { PetCoOwnerRecord } from '../../src/application/ports/co-ownership.port.ts';
import { NOTIFICATION_MAX_PER_RECIPIENT } from '../../src/domain/platform/feature-016-limits.ts';
import { ANDRES, ARGOS, CARLOS, LUCIA, LUNA, MARIA } from '../fixtures/application-harness.ts';
import { ENGINE_NAMES, HAS_POSTGRES, openEngine, stateWith, type IdentityEngine } from '../fixtures/identity-engines.ts';
import { HOUSEHOLD_ID } from '../fixtures/share-harness.ts';

/**
 * T2220 (Feature 016, Bloque B, GH #95; PRUEBAS ROJAS hasta T2222; `/keymaker`): suite de PARIDAD del repositorio de notificaciones ejecutada igual contra memoria, SQLite y PostgreSQL (este se OMITE sin
 * `TEST_DATABASE_URL`): crear, idempotencia por `dedupe_key`, listar por cursor, resumen, marcar leída, marcar todo, `resolveBySource`, tope por destinatario, `CHECK`, predicado de acceso único
 * (lista, resumen, lectura y «marcar todo» comparten la misma condición, EDGE-016-036), predicado de vigencia único (Q16-01 = A), pendientes abiertas (Q16-05 = C) y cascadas por FK.
 *
 * @implements REQ-NOT16-001, REQ-NOT16-002, REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-010, REQ-NOT16-011, REQ-EMI16-007, REQ-EMI16-010, INV-NOT16-002, INV-NOT16-007, NFR-016-002, NFR-016-004, STATE-NOTIF16-001
 * Cubre SC-016-003, SC-016-004, SC-016-027; EDGE-016-005, EDGE-016-012, EDGE-016-025, EDGE-016-026, EDGE-016-033, EDGE-016-036
 */
const NOW = '2026-11-30T12:00:00.000Z';
const DAY_MS = 86_400_000;
const at = (daysAgo: number, extraMs = 0): string => new Date(Date.parse(NOW) - daysAgo * DAY_MS + extraMs).toISOString();
const nid = (n: number): string => `d0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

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
/** Aviso de acción requerida de la clase *solicitud dirigida* (sin mascota ni hogar). */
const directed = (n: number, over: Partial<NotificationRecord> = {}): NotificationRecord =>
  rec(n, { category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, householdId: null, sourceId: `inv-${n}`, params: {}, dedupeKey: `CO_OWNER_INVITE_RECEIVED:inv-${n}`, ...over });

let engine: IdentityEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const coOwner = (userId: string, status: PetCoOwnerRecord['status'], petId: string = ARGOS.id): PetCoOwnerRecord => ({
  id: `c0000000-0000-4000-8000-0000000000${userId.slice(-2)}`,
  petId,
  userId,
  userPseudonym: null,
  status,
  invitedByUserId: ANDRES,
  invitedAt: at(5),
  expiresAt: at(-2),
  joinedAt: status === 'ACTIVE' ? at(4) : null,
  leftAt: status === 'LEFT' ? at(1) : null,
  promotionKind: null,
  promotionNoticeAckAt: null,
  version: 1,
});

for (const name of ENGINE_NAMES) {
  describe.skipIf(name === 'PostgreSQL' && !HAS_POSTGRES)(`T2220 paridad del repositorio de notificaciones (${name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<IdentityEngine> => {
      engine = await openEngine(name, stateWith([]));
      return engine;
    };
    const run = <T>(e: IdentityEngine, work: Parameters<IdentityEngine['read']>[0]): Promise<T> => e.read(work) as Promise<T>;
    const insert = (e: IdentityEngine, row: NotificationRecord, max = NOTIFICATION_MAX_PER_RECIPIENT) => run<string>(e, (r) => r.notifications.insert(row, max));
    const list = (e: IdentityEngine, over: Record<string, unknown> = {}, who = ANDRES) =>
      run<NotificationRecord[]>(e, (r) => r.notifications.list({ recipientUserId: who, nowIso: NOW, section: 'all', limit: 50, after: null, ...over } as never));
    const summary = (e: IdentityEngine, who = ANDRES) => run<{ unread: number; pendingAction: number; attention: number }>(e, (r) => r.notifications.summary(who, NOW));
    const ids = (rows: readonly NotificationRecord[]): string[] => rows.map((r) => r.id);

    it('[REQ-NOT16-001][SC-016-003] crea una fila y la devuelve con todas las columnas del modelo (incluidos resolved_at y actor_user_id)', async () => {
      const e = await boot();
      expect(await insert(e, rec(1, { actorUserId: MARIA, sourceId: 'src-1' }))).toBe('CREATED');
      const [row] = await list(e);
      expect(row).toEqual(rec(1, { actorUserId: MARIA, sourceId: 'src-1' }));
      expect(Object.keys(row!).sort()).toEqual(
        ['actorUserId', 'category', 'createdAt', 'dedupeKey', 'householdId', 'id', 'params', 'petId', 'readAt', 'recipientUserId', 'resolvedAt', 'sourceId', 'targetKind', 'targetRef', 'type'].sort(),
      );
    });

    it('[REQ-EMI16-006][EDGE-016-018] idempotencia: la misma (destinatario, dedupe_key) no duplica; otro destinatario con la misma clave sí crea', async () => {
      const e = await boot();
      expect(await insert(e, rec(1, { dedupeKey: 'K-1' }))).toBe('CREATED');
      expect(await insert(e, rec(2, { dedupeKey: 'K-1' }))).toBe('DUPLICATE');
      expect(await insert(e, rec(3, { dedupeKey: 'K-1', recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }))).toBe('CREATED');
      expect(ids(await list(e))).toEqual([nid(1)]);
      expect(ids(await list(e, {}, MARIA))).toEqual([nid(3)]);
    });

    it('[REQ-NOT16-003][EDGE-016-013] lista por cursor keyset (created_at DESC, id DESC): páginas sin repetir ni saltar, y cursor con la posición de una fila ajena solo da filas propias', async () => {
      const e = await boot();
      for (let n = 1; n <= 5; n += 1) await insert(e, rec(n, { createdAt: at(1, n * 1000) }));
      await insert(e, rec(6, { recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' }, createdAt: at(1, 2500) }));
      const first = await list(e, { limit: 3 });
      expect(ids(first)).toEqual([nid(5), nid(4), nid(3)]);
      const last = first.at(-1)!;
      const second = await list(e, { limit: 3, after: { createdAt: last.createdAt, id: last.id } });
      expect(ids(second)).toEqual([nid(2), nid(1)]);
      // posición de la fila AJENA (nid 6, de MARIA): solo filas propias con created_at menor
      const foreign = await list(e, { limit: 10, after: { createdAt: at(1, 2500), id: nid(6) } });
      expect(ids(foreign)).toEqual([nid(2), nid(1)]);
      // desempate por id con el mismo created_at
      await insert(e, rec(7, { createdAt: at(1, 9000) }));
      await insert(e, rec(8, { createdAt: at(1, 9000) }));
      expect(ids(await list(e, { limit: 2 }))).toEqual([nid(8), nid(7)]);
    });

    it('[REQ-NOT16-003][Q16-05] section=pending devuelve ACTION_REQUIRED abiertas (leídas o no); section=recent el resto; sin section, todo en un orden', async () => {
      const e = await boot();
      await insert(e, directed(1, { createdAt: at(1, 1) }));
      await insert(e, directed(2, { createdAt: at(1, 2), readAt: at(0, -5000) })); // abierta pero leída: sigue pendiente
      await insert(e, directed(3, { createdAt: at(1, 3), readAt: at(0, -5000), resolvedAt: at(0, -5000) })); // resuelta: actividad
      await insert(e, rec(4, { createdAt: at(1, 4) }));
      expect(ids(await list(e, { section: 'pending' }))).toEqual([nid(2), nid(1)]);
      expect(ids(await list(e, { section: 'recent' }))).toEqual([nid(4), nid(3)]);
      expect(ids(await list(e, { section: 'all' }))).toEqual([nid(4), nid(3), nid(2), nid(1)]);
    });

    it('[REQ-NOT16-004][Q16-05 = C] el resumen cuenta unread, pendingAction (fuente abierta, leída o no) y attention = no leídas U pendientes abiertas sin doble conteo', async () => {
      const e = await boot();
      await insert(e, rec(1)); // no leída informativa
      await insert(e, rec(2, { readAt: at(0, -1000) })); // leída informativa
      await insert(e, directed(3)); // pendiente no leída (cuenta en las tres)
      await insert(e, directed(4, { readAt: at(0, -1000) })); // pendiente abierta leída
      await insert(e, directed(5, { readAt: at(0, -1000), resolvedAt: at(0, -1000) })); // resuelta y leída: no cuenta
      expect(await summary(e)).toEqual({ unread: 2, pendingAction: 2, attention: 3 });
      expect(await summary(e, MARIA)).toEqual({ unread: 0, pendingAction: 0, attention: 0 });
    });

    it('[REQ-NOT16-005][EDGE-016-005] markRead: un UPDATE ... RETURNING idempotente con read_at estable; no lee filas ajenas ni inexistentes', async () => {
      const e = await boot();
      await insert(e, rec(1));
      const first = await run<NotificationRecord | null>(e, (r) => r.notifications.markRead(nid(1), ANDRES, NOW));
      expect(first?.readAt).toBe(NOW);
      const later = new Date(Date.parse(NOW) + 5 * 60_000).toISOString();
      const second = await run<NotificationRecord | null>(e, (r) => r.notifications.markRead(nid(1), ANDRES, later));
      expect(second).toEqual(first);
      expect(await run(e, (r) => r.notifications.markRead(nid(1), MARIA, NOW))).toBeNull(); // ajena
      expect(await run(e, (r) => r.notifications.markRead(nid(99), ANDRES, NOW))).toBeNull(); // inexistente
    });

    it('[Q16-05 = C][EDGE-016-026] abrir una ACTION_REQUIRED abierta fija read_at pero NO resolved_at: sigue en pendientes y en attention', async () => {
      const e = await boot();
      await insert(e, directed(1));
      const opened = await run<NotificationRecord | null>(e, (r) => r.notifications.markRead(nid(1), ANDRES, NOW));
      expect(opened?.readAt).toBe(NOW);
      expect(opened?.resolvedAt).toBeNull();
      expect(await summary(e)).toEqual({ unread: 0, pendingAction: 1, attention: 1 });
      expect(ids(await list(e, { section: 'pending' }))).toEqual([nid(1)]);
    });

    it('[REQ-NOT16-006][Q16-05 = C] markAllRead marca solo las informativas no leídas propias, nunca las pendientes abiertas ni las ajenas; es idempotente', async () => {
      const e = await boot();
      await insert(e, rec(1));
      await insert(e, rec(2));
      await insert(e, directed(3)); // pendiente abierta: intocable
      await insert(e, directed(4, { resolvedAt: at(0, -1000) })); // resuelta pero no leída: sí se marca
      await insert(e, rec(5, { recipientUserId: MARIA, petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }));
      expect(await run(e, (r) => r.notifications.markAllRead(ANDRES, NOW))).toBe(3);
      const mine = await list(e);
      expect(mine.filter((n) => n.readAt !== null).map((n) => n.id).sort()).toEqual([nid(1), nid(2), nid(4)]);
      expect(mine.find((n) => n.id === nid(3))?.readAt).toBeNull();
      expect((await list(e, {}, MARIA))[0]?.readAt).toBeNull();
      expect(await run(e, (r) => r.notifications.markAllRead(ANDRES, NOW))).toBe(0);
    });

    it('[REQ-EMI16-007][EDGE-016-025] resolveBySource resuelve por source_id concreto (no por ancla): fija resolved_at y read_at con COALESCE; la hermana con la misma ancla sigue abierta', async () => {
      const e = await boot();
      await insert(e, rec(1, { category: 'ACTION_REQUIRED', type: 'OWNER_REQUEST_PENDING', targetKind: 'SOLICITUDES', targetRef: 'aprobaciones', sourceId: 'req-P1', dedupeKey: 'OWNER_REQUEST_PENDING:req-P1' }));
      await insert(e, rec(2, { category: 'ACTION_REQUIRED', type: 'OWNER_REQUEST_PENDING', targetKind: 'SOLICITUDES', targetRef: 'aprobaciones', sourceId: 'req-P2', dedupeKey: 'OWNER_REQUEST_PENDING:req-P2', readAt: at(0, -9000) }));
      await insert(e, rec(3)); // informativa: no se toca aunque comparta source_id nulo
      expect(await run(e, (r) => r.notifications.resolveBySource('req-P1', NOW))).toBe(1);
      expect(await run(e, (r) => r.notifications.resolveBySource('req-P1', NOW))).toBe(0); // idempotente
      expect(await run(e, (r) => r.notifications.resolveBySource('req-P2', NOW))).toBe(1);
      const byId = new Map((await list(e)).map((n) => [n.id, n]));
      expect(byId.get(nid(1))).toMatchObject({ resolvedAt: NOW, readAt: NOW });
      expect(byId.get(nid(2))).toMatchObject({ resolvedAt: NOW, readAt: at(0, -9000) }); // read_at no cambia (READ -> READ)
      expect(byId.get(nid(3))).toMatchObject({ resolvedAt: null, readAt: null });
      expect(await run(e, (r) => r.notifications.resolveBySource('no-existe', NOW))).toBe(0);
    });

    it('[REQ-EMI16-010] tope por destinatario: descarta primero las leídas más antiguas, luego las informativas no leídas más antiguas; nunca una ACTION_REQUIRED abierta', async () => {
      const e = await boot();
      await insert(e, rec(1, { createdAt: at(3), readAt: at(2) })); // leída vieja
      await insert(e, rec(2, { createdAt: at(2) })); // informativa no leída
      await insert(e, directed(3, { createdAt: at(4) })); // AR abierta, la más vieja de todas
      expect(await insert(e, rec(4, { createdAt: at(1) }), 3)).toBe('CREATED');
      expect(ids(await list(e)).sort()).toEqual([nid(2), nid(3), nid(4)].sort()); // cayó la leída
      expect(await insert(e, rec(5, { createdAt: at(0, -3000) }), 3)).toBe('CREATED');
      expect(ids(await list(e)).sort()).toEqual([nid(3), nid(4), nid(5)].sort()); // cayó la informativa no leída más antigua (nid 2)
      await insert(e, directed(6, { createdAt: at(0, -2000) }), 3); // una ACTION_REQUIRED nueva desplaza a informativas, nunca a una abierta
      await insert(e, directed(7, { createdAt: at(0, -1000) }), 3);
      const rows = await list(e);
      expect(rows.filter((n) => n.category === 'ACTION_REQUIRED')).toHaveLength(3);
      // con solo ACTION_REQUIRED abiertas, una informativa no cabe: no se crea
      const only = await openEngine(name, stateWith([]));
      try {
        for (const n of [1, 2, 3]) await only.read((r) => r.notifications.insert(directed(n, { createdAt: at(1, n) }), 3));
        expect(await only.read((r) => r.notifications.insert(rec(9), 3))).toBe('CAP_REACHED');
        expect(await only.read((r) => r.notifications.list({ recipientUserId: ANDRES, nowIso: NOW, section: 'all', limit: 50, after: null } as never))).toHaveLength(3);
      } finally {
        await only.dispose();
      }
    });

    it('[REQ-EMI16-010] con el tope real de 500: la fila 501 desplaza a la leída más antigua y el total queda en 500', async () => {
      const e = await boot();
      await run(e, async (r) => {
        for (let n = 1; n <= NOTIFICATION_MAX_PER_RECIPIENT; n += 1) await r.notifications.insert(rec(n, { createdAt: at(10, n), readAt: n === 1 ? at(5) : null }), NOTIFICATION_MAX_PER_RECIPIENT);
        return r.notifications.insert(rec(501, { createdAt: at(0, -1000) }), NOTIFICATION_MAX_PER_RECIPIENT);
      });
      const rows = await run<NotificationRecord[]>(e, (r) => r.notifications.listAll());
      expect(rows).toHaveLength(NOTIFICATION_MAX_PER_RECIPIENT);
      expect(rows.some((n) => n.id === nid(1))).toBe(false);
      expect(rows.some((n) => n.id === nid(501))).toBe(true);
    });

    it('[REQ-NOT16-002][NFR-016-002] los CHECK y las claves foráneas rechazan en los tres motores con la misma semántica', async () => {
      const e = await boot();
      const bad: Array<[string, NotificationRecord]> = [
        ['categoría fuera del enum', rec(1, { category: 'OTRA' as never })],
        ['target_kind fuera del enum', rec(2, { targetKind: 'URL' as never })],
        ['type vacío', rec(3, { type: '' })],
        ['type de 41 caracteres', rec(4, { type: 'T'.repeat(41) })],
        ['target_ref de 37 caracteres', rec(5, { targetRef: 'a'.repeat(37) })],
        ['dedupe_key vacía', rec(6, { dedupeKey: '' })],
        ['dedupe_key de 129 caracteres', rec(7, { dedupeKey: 'k'.repeat(129) })],
        ['source_id vacío', rec(8, { sourceId: '' })],
        ['source_id de 65 caracteres', rec(9, { sourceId: 's'.repeat(65) })],
        ['params de más de 512 caracteres', rec(10, { params: { petName: 'a'.repeat(300), actorLabel: 'b'.repeat(300) } })],
        ['PET_RECORDS sin pet_id', rec(11, { petId: null })],
        ['HOUSEHOLD sin household_id', rec(12, { targetKind: 'HOUSEHOLD', targetRef: HOUSEHOLD_ID, petId: null })],
        ['id que no mide 36', rec(13, { id: 'corto' })],
        ['destinatario inexistente (FK)', rec(14, { recipientUserId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' })],
        ['mascota inexistente (FK)', rec(15, { petId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' })],
        ['hogar inexistente (FK)', rec(16, { householdId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' })],
        ['actor inexistente (FK)', rec(17, { actorUserId: 'ffffffff-ffff-4fff-8fff-ffffffffffff' })],
      ];
      for (const [label, row] of bad) await expect(insert(e, row), label).rejects.toThrow(/constraint/i);
      expect(await run<NotificationRecord[]>(e, (r) => r.notifications.listAll())).toEqual([]);
    });

    it('[REQ-NOT16-010][EDGE-016-036][INV-NOT16-002] acceso a la mascota por categoría: titular sí; un miembro del Tipi solo para ACTIVITY; sin acceso ni se lista, ni cuenta, ni se lee, ni se marca', async () => {
      const e = await boot();
      // ANDRES es titular de ARGOS y miembro del Tipi donde LUNA (de MARIA) está asignada.
      await insert(e, rec(1, { category: 'CAREGIVER', type: 'CARE_ROUTINE_DONE', targetKind: 'PET_CARE', params: { petName: 'Argos', routineName: 'Paseo', occurredAt: NOW, actorLabel: 'maria.v' } })); // acceso: titular
      await insert(e, rec(2, { petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'maria.v' } })); // ACTIVITY por asignación al Tipi: acceso
      await insert(e, rec(3, { category: 'CAREGIVER', type: 'CARE_DOSE_LOGGED', targetKind: 'PET_CARE', petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', occurredAt: NOW, actorLabel: 'maria.v' } })); // CAREGIVER sobre mascota ajena: sin acceso
      await insert(e, rec(4, { category: 'HEALTH_QR', type: 'QR_SCANNED', targetKind: 'PET_QR', petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', occurredAt: NOW } })); // HEALTH_QR sobre mascota ajena: sin acceso
      expect(ids(await list(e)).sort()).toEqual([nid(1), nid(2)]);
      expect((await summary(e)).unread).toBe(2); // misma condición que la lista
      expect(await run(e, (r) => r.notifications.markRead(nid(3), ANDRES, NOW))).toBeNull();
      expect(await run(e, (r) => r.notifications.markAllRead(ANDRES, NOW))).toBe(2);
      const raw = await run<NotificationRecord[]>(e, (r) => r.notifications.listAll());
      expect(raw.filter((n) => n.readAt === null).map((n) => n.id).sort()).toEqual([nid(3), nid(4)]); // las inaccesibles siguen intactas
    });

    it('[NFR-016-004][REQ-NOT16-010] co-propietario ACTIVE tiene acceso; INVITED/LEFT no; el acceso se revalida en cada consulta (sin copia del permiso en la fila)', async () => {
      const e = await boot();
      await insert(e, rec(1, { recipientUserId: LUCIA, params: { petName: 'Argos', actorLabel: 'andres' } }));
      expect(await list(e, {}, LUCIA)).toEqual([]); // sin acceso todavía
      await run(e, (r) => r.coOwners.insert(coOwner(LUCIA, 'ACTIVE')));
      expect(ids(await list(e, {}, LUCIA))).toEqual([nid(1)]);
      expect((await summary(e, LUCIA)).unread).toBe(1);
      await run(e, (r) => r.coOwners.transition(coOwner(LUCIA, 'ACTIVE').id, 'ACTIVE', { status: 'LEFT', leftAt: NOW }));
      expect(await list(e, {}, LUCIA)).toEqual([]);
      expect(await summary(e, LUCIA)).toEqual({ unread: 0, pendingAction: 0, attention: 0 });
      expect(await run(e, (r) => r.notifications.markRead(nid(1), LUCIA, NOW))).toBeNull();
    });

    it('[REQ-NOT16-010][INV-NOT16-007] el contexto de hogar exige membresía ACTIVE; la clase solicitud dirigida (sin pet_id ni household_id) siempre es visible mientras vigente', async () => {
      const e = await boot();
      await insert(e, rec(1, { category: 'ACTIVITY', type: 'MEMBER_LEFT', targetKind: 'HOUSEHOLD', targetRef: HOUSEHOLD_ID, petId: null, householdId: HOUSEHOLD_ID, params: { actorLabel: 'maria.v' }, recipientUserId: MARIA }));
      await insert(e, directed(2, { recipientUserId: LUCIA })); // el invitado no es miembro de nada
      expect(ids(await list(e, {}, MARIA))).toEqual([nid(1)]);
      expect(ids(await list(e, {}, LUCIA))).toEqual([nid(2)]);
      await run(e, async (r) => {
        const m = (await r.households.listMemberships(HOUSEHOLD_ID)).find((x) => x.userId === MARIA)!;
        await r.households.saveMembership({ ...m, status: 'LEFT' });
      });
      expect(await list(e, {}, MARIA)).toEqual([]);
      expect((await summary(e, MARIA)).unread).toBe(0);
      expect(ids(await list(e, {}, LUCIA))).toEqual([nid(2)]);
    });

    it('[Q16-01 = A][SC-016-019] predicado de vigencia único: lista, resumen y lectura excluyen vencidas aunque la purga no haya corrido; una ACTION_REQUIRED abierta no vence', async () => {
      const e = await boot();
      await insert(e, rec(1, { createdAt: at(61) })); // vencida por creación
      await insert(e, rec(2, { createdAt: at(59), readAt: at(31) })); // vencida por lectura
      await insert(e, rec(3, { createdAt: at(60) })); // justo en el borde de creación: created_at < now-60d es falso -> vigente
      await insert(e, rec(4, { createdAt: at(40), readAt: at(30) })); // justo en el borde de lectura: vigente
      await insert(e, directed(5, { createdAt: at(120) })); // abierta sin leer durante 120 días: no se purga ni se oculta
      await insert(e, directed(6, { createdAt: at(120), readAt: at(100), resolvedAt: at(100) })); // resuelta y vieja: vencida
      expect(ids(await list(e)).sort()).toEqual([nid(3), nid(4), nid(5)]);
      expect(await summary(e)).toEqual({ unread: 2, pendingAction: 1, attention: 2 });
      expect(await run(e, (r) => r.notifications.markRead(nid(1), ANDRES, NOW))).toBeNull();
      expect(await run(e, (r) => r.notifications.markRead(nid(2), ANDRES, NOW))).toBeNull();
      expect(await run(e, (r) => r.notifications.markAllRead(ANDRES, NOW))).toBe(1); // solo la 3: la 4 ya estaba leída y la 5 es una pendiente abierta
    });

    it('[REQ-RET16-003][EDGE-016-002][EDGE-016-003] cascadas por FK: borrar mascota u hogar borra sus avisos; borrar al destinatario borra los suyos; borrar al actor deja actor_user_id en NULL (Q16-16 = B)', async () => {
      const e = await boot();
      await insert(e, rec(1, { actorUserId: CARLOS }));
      await insert(e, rec(2, { petId: LUNA.id, targetRef: LUNA.id, params: { petName: 'Luna', actorLabel: 'andres' } }));
      await insert(e, rec(3, { recipientUserId: LUCIA, category: 'ACTION_REQUIRED', type: 'HOUSEHOLD_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'tipi', petId: null, params: {}, sourceId: 'hi-1', dedupeKey: 'HI:hi-1' }));
      await run(e, (r) => r.users.delete(CARLOS));
      expect((await run<NotificationRecord[]>(e, (r) => r.notifications.listAll())).find((n) => n.id === nid(1))?.actorUserId).toBeNull();
      await run(e, (r) => r.pets.delete(LUNA.id));
      expect((await run<NotificationRecord[]>(e, (r) => r.notifications.listAll())).map((n) => n.id).sort()).toEqual([nid(1), nid(3)]);
      await run(e, (r) => r.users.delete(LUCIA));
      expect((await run<NotificationRecord[]>(e, (r) => r.notifications.listAll())).map((n) => n.id)).toEqual([nid(1)]);
    });

    it('[STATE-NOTIF16-001] ciclo CREATED (sin leer) -> READ (estable) -> PURGED (la fila vencida deja de verse; no vuelve a UNREAD)', async () => {
      const e = await boot();
      await insert(e, rec(1));
      expect((await list(e))[0]?.readAt).toBeNull();
      await run(e, (r) => r.notifications.markRead(nid(1), ANDRES, at(35)));
      expect((await list(e, {}))).toEqual([]); // leída hace 35 días: vencida para el instante NOW
      const raw = await run<NotificationRecord[]>(e, (r) => r.notifications.listAll());
      expect(raw[0]?.readAt).toBe(at(35)); // la lectura no se revierte
    });
  });
}
