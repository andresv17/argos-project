import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { AddVaccinationUseCase } from '../../src/application/use-cases/record-use-cases.ts';
import { asMembers, emitNotifications, type NotificationEvent } from '../../src/application/use-cases/notification-emitter.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, NOW, PET, makeCoOwners, usernameOf, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * T2251 (Feature 016, Bloque E, GH #96; PRUEBAS ROJAS hasta T2253; `/keymaker`): la emisión RESPETA las preferencias (`Q16-06` = A): con la categoría informativa apagada NO se crea la fila (ni leída ni
 * oculta), reactivar NO rellena lo que pasó mientras estuvo apagada, `ACTION_REQUIRED` nunca se omite aunque las tres estén apagadas (`INV-NOT16-005`), y la preferencia se lee DENTRO de la misma
 * unidad de trabajo que la emisión (lectura coherente frente a un cambio concurrente: lo escrito en la UoW se ve en esa UoW; lo revertido no deja efecto). Memoria y SQLite (PostgreSQL se omite sin
 * `TEST_DATABASE_URL`, sin marcarse verde). Las preferencias se siembran con `putPreferences` del puerto único (firma en `notification-preferences-parity-016.spec.ts`).
 *
 * @implements REQ-PRE16-003, INV-NOT16-005, EDGE-016-009, EDGE-016-010
 * Cubre SC-016-018
 */
type Prefs = { caregiver: boolean; activity: boolean; healthQr: boolean };
const ALL_ON: Prefs = { caregiver: true, activity: true, healthQr: true };
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const all = (e: Engine012): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
const setPrefs = (e: Engine012, who: string, prefs: Prefs): Promise<void> =>
  e.run((r) => (r.notifications as unknown as { putPreferences(u: string, p: Prefs, now: string): Promise<void> }).putPreferences(who, prefs, NOW));
const rowsFor = (rows: readonly NotificationRecord[], who: string, type?: string): NotificationRecord[] => rows.filter((n) => n.recipientUserId === who && (type === undefined || n.type === type));

/** Un evento informativo de cada categoría configurable, hacia MARIA, con una clave de idempotencia distinta por número. */
const EVENTS: ReadonlyArray<{ readonly pref: keyof Prefs; readonly make: (n: number) => NotificationEvent; readonly type: string }> = [
  { pref: 'caregiver', type: 'CARE_ROUTINE_OVERDUE', make: (n) => ({ type: 'CARE_ROUTINE_OVERDUE', now: NOW, actorUserId: null, recipients: asMembers([MARIA]), target: { kind: 'PET_CARE', ref: PET }, petId: PET, sourceId: null, dedupeKey: `CARE_ROUTINE_OVERDUE:t2251:${n}`, params: { petName: 'Argos', occurredAt: NOW } }) },
  { pref: 'activity', type: 'RECORD_CREATED', make: (n) => ({ type: 'RECORD_CREATED', now: NOW, actorUserId: ANDRES, recipients: asMembers([MARIA]), target: { kind: 'PET_RECORDS', ref: PET }, petId: PET, sourceId: `rec-${n}`, dedupeKey: `RECORD_CREATED:t2251:${n}`, params: { petName: 'Argos', actorLabel: 'andres' } }) },
  { pref: 'healthQr', type: 'VACCINE_DUE_SOON', make: (n) => ({ type: 'VACCINE_DUE_SOON', now: NOW, actorUserId: null, recipients: asMembers([MARIA]), target: { kind: 'PET_RECORDS', ref: PET }, petId: PET, sourceId: null, dedupeKey: `VACCINE_DUE_SOON:t2251:${n}`, params: { petName: 'Argos', occurredAt: NOW } }) },
];

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2251 emisión y preferencias (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      engine.setNow(NOW);
      await makeCoOwners(engine, [MARIA]);
      return engine;
    };
    const emit = (e: Engine012, event: NotificationEvent): Promise<number> => e.run((r) => emitNotifications(e.deps, r, event));

    for (const { pref, make, type } of EVENTS) {
      it(`[Q16-06 = A][SC-016-018] ${pref}: activa (o sin fila) emite; apagada NO crea fila; reactivar NO rellena lo ocurrido; luego vuelve a emitir`, async () => {
        const e = await boot();
        expect(await emit(e, make(1))).toBe(1); // sin fila de preferencias = todo activo
        await setPrefs(e, MARIA, { ...ALL_ON, [pref]: false });
        expect(await emit(e, make(2))).toBe(0);
        expect(await emit(e, make(3))).toBe(0);
        expect(rowsFor(await all(e), MARIA, type).map((n) => n.dedupeKey)).toEqual([make(1).dedupeKey]); // ni leída ni oculta: NO hay fila
        await setPrefs(e, MARIA, ALL_ON);
        expect(rowsFor(await all(e), MARIA, type)).toHaveLength(1); // reactivar no rellena los eventos 2 y 3
        expect(await emit(e, make(4))).toBe(1);
        expect(rowsFor(await all(e), MARIA, type).map((n) => n.dedupeKey).sort()).toEqual([make(1).dedupeKey, make(4).dedupeKey].sort());
      });
    }

    it('[EDGE-016-009] apagar una categoría no afecta a las otras ni a otros destinatarios', async () => {
      const e = await boot();
      await setPrefs(e, MARIA, { caregiver: true, activity: false, healthQr: true });
      expect(await emit(e, EVENTS[0]!.make(10))).toBe(1);
      expect(await emit(e, EVENTS[1]!.make(10))).toBe(0);
      expect(await emit(e, EVENTS[2]!.make(10))).toBe(1);
      const both = await emit(e, { ...EVENTS[1]!.make(11), recipients: asMembers([MARIA, ANDRES]), actorUserId: null });
      expect(both).toBe(1); // ANDRES (sin fila, todo activo) recibe; MARIA (activity apagada) no
      expect(rowsFor(await all(e), ANDRES, 'RECORD_CREATED')).toHaveLength(1);
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(0);
    });

    it('[INV-NOT16-005][EDGE-016-010] ACTION_REQUIRED NUNCA se omite: con las tres categorías apagadas la solicitud dirigida y la de aprobación se crean igual', async () => {
      const e = await boot();
      await setPrefs(e, MARIA, { caregiver: false, activity: false, healthQr: false });
      const pending: NotificationEvent = { type: 'OWNER_REQUEST_PENDING', now: NOW, actorUserId: ANDRES, recipients: asMembers([MARIA]), target: { kind: 'SOLICITUDES', ref: 'aprobaciones' }, petId: PET, sourceId: 'req-t2251', dedupeKey: 'OWNER_REQUEST_PENDING:req-t2251', params: { petName: 'Argos' } };
      expect(await emit(e, pending)).toBe(1);
      const rows = rowsFor(await all(e), MARIA, 'OWNER_REQUEST_PENDING');
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ category: 'ACTION_REQUIRED', resolvedAt: null, readAt: null });
      for (const { make } of EVENTS) expect(await emit(e, make(20))).toBe(0); // y las informativas siguen apagadas
    });

    it('[REQ-PRE16-003][SC-016-018] por un caso de uso real: con Actividad apagada, un registro clínico de otra persona NO deja aviso a quien la apagó; reactivar no lo rellena', async () => {
      const e = await boot();
      const add = (): Promise<unknown> => new AddVaccinationUseCase(e.deps).execute(ANDRES, PET, { vaccineName: 'Rabia', appliedAt: '2026-11-20', nextBoosterAt: '2027-11-20' });
      await setPrefs(e, MARIA, { caregiver: true, activity: false, healthQr: true });
      await add();
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(0);
      await setPrefs(e, MARIA, ALL_ON);
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(0); // sin relleno
      await add();
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(1);
      expect(usernameOf(ANDRES)).toBe('andres');
    });

    it('[REQ-PRE16-003][EDGE-016-009] lectura coherente DENTRO de la UoW: la preferencia escrita en la misma transacción manda sobre la emisión posterior; si la UoW revierte, no queda ni la preferencia ni el aviso', async () => {
      const e = await boot();
      const inUow = await e.run(async (r) => {
        await (r.notifications as unknown as { putPreferences(u: string, p: Prefs, now: string): Promise<void> }).putPreferences(MARIA, { ...ALL_ON, activity: false }, NOW);
        return emitNotifications(e.deps, r, EVENTS[1]!.make(30));
      });
      expect(inUow).toBe(0); // la emisión vio la preferencia de ESA transacción (no una lectura anterior ni una caché)
      await expect(
        e.run(async (r) => {
          await (r.notifications as unknown as { putPreferences(u: string, p: Prefs, now: string): Promise<void> }).putPreferences(MARIA, ALL_ON, NOW);
          expect(await emitNotifications(e.deps, r, EVENTS[1]!.make(31))).toBe(1); // reactivada en la misma UoW: se emite
          throw new Error('revierte');
        }),
      ).rejects.toThrow('revierte');
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(0);
      expect(await emit(e, EVENTS[1]!.make(32))).toBe(0); // la reactivación revertida no dejó efecto: sigue apagada
    });

    it('[REQ-PRE16-003] emisiones en paralelo con un cambio de preferencia: cada emisión es todo-o-nada según la preferencia confirmada, nunca una fila a medias; tras confirmarse el PUT ninguna emisión posterior la ignora', async () => {
      const e = await boot();
      const burst = Promise.all([1, 2, 3, 4].map((n) => emit(e, EVENTS[1]!.make(40 + n))));
      const change = setPrefs(e, MARIA, { ...ALL_ON, activity: false });
      const made = await burst;
      await change;
      for (const n of made) expect([0, 1]).toContain(n);
      const before = rowsFor(await all(e), MARIA, 'RECORD_CREATED').length;
      expect(before).toBe(made.reduce((a, b) => a + b, 0));
      expect(await emit(e, EVENTS[1]!.make(50))).toBe(0);
      expect(rowsFor(await all(e), MARIA, 'RECORD_CREATED')).toHaveLength(before);
    });
  });
}
