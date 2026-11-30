import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { CreateCareLinkUseCase, LogViaCareLinkUseCase, RevertViaCareLinkUseCase, SetCareLinkRoutineOptInUseCase } from '../../src/application/use-cases/care-link-use-cases.ts';
import { runMaintenance } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { ANDRES, CARE_ENGINE_FACTORIES, EARLY, MARIA, MEAL, MED, PET, careCases, usernameOf, type CareEngine } from '../fixtures/care-012.ts';

/**
 * T2231 (Feature 016, Bloque C, GH #95; PRUEBAS ROJAS hasta T2233/T2234; `/keymaker`): Modo Cuidador sobre memoria y SQLite (PostgreSQL se omite sin `TEST_DATABASE_URL`). Contenido clínico GENÉRICO
 * (`Q16-08` = B): ni `medicationName` ni `doseText` en ningún aviso, `routineName` prohibido en `CARE_DOSE_*` y `CARE_ROUTINE_OVERDUE`, y en `CARE_ROUTINE_DONE` opcional SOLO para rutinas que no son de medicación
 * (prueba NEGATIVA: una rutina de medicación, o de clasificación no fiable, nunca lo emite). Etiqueta «Cuidador temporal» del enlace sin id, token ni hash (`Q16-10` = B). Destinatarios: titulares y
 * co-propietarios, nunca el autor (`Q16-12` = A). Barrido de `runMaintenance`: rutina vencida y enlace por vencer, idempotente, ventana de 14 días, sin cambiar los 5 conteos.
 *
 * @implements REQ-EMI16-001, REQ-EMI16-003, REQ-EMI16-008, REQ-EMI16-011, INV-NOT16-001, INV-NOT16-004
 * Cubre SC-016-008, SC-016-010, SC-016-013, SC-016-015, SC-016-022, SC-016-028; EDGE-016-006, EDGE-016-007, EDGE-016-017, EDGE-016-018, EDGE-016-029
 */
let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const LINK_LABEL = 'Maria Vecina';
const all = (e: CareEngine): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
const ofType = (rows: readonly NotificationRecord[], type: string): NotificationRecord[] => rows.filter((n) => n.type === type);
const recipientsOf = (rows: readonly NotificationRecord[]): string[] => rows.map((n) => n.recipientUserId).sort();
const occ = (routineId: string, time: string, status = 'DONE') => ({ routineId, occurrenceDate: '2026-11-26', occurrenceTime: time, status });
const DAYS = [1, 2, 3, 4, 5, 6, 7];

for (const factory of CARE_ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2231 emisión de Modo Cuidador (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async () => {
      engine = await factory.make();
      engine.setNow(EARLY);
      const use = careCases(engine.deps);
      await use.setAccess(ANDRES, PET, MARIA, { level: 'BASIC_LOG' });
      return { e: engine, use };
    };

    it('[SC-016-008][SC-016-010][Q16-08 = B] una toma de MEDICACIÓN avisa a los titulares (no al autor) con texto clínico GENÉRICO: sin medicamento, dosis ni nombre de rutina', async () => {
      const { e, use } = await boot();
      const routine = (await use.createRoutine(ANDRES, PET, MED)) as unknown as { id: string };
      e.setNow('2026-11-26T13:10:00.000Z');
      const entry = (await use.log(MARIA, PET, occ(routine.id, '08:00'))).entry as { id: string };
      const rows = await all(e);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ recipientUserId: ANDRES, category: 'CAREGIVER', type: 'CARE_DOSE_LOGGED', targetKind: 'PET_CARE', targetRef: PET, petId: PET, sourceId: null, dedupeKey: `CARE_DOSE_LOGGED:${entry.id}`, actorUserId: MARIA, resolvedAt: null });
      expect(rows[0]?.params).toEqual({ petName: expect.any(String), occurredAt: '2026-11-26T13:10:00.000Z', actorLabel: usernameOf(MARIA) });
      const text = JSON.stringify(rows);
      for (const forbidden of ['Amoxicilina', '250', 'MG', 'routineName', 'medicationName', 'doseText', 'Con comida']) expect(text).not.toContain(forbidden);
    });

    it('[Q16-08 = B] CARE_ROUTINE_DONE: routineName opcional SOLO para comida o paseo; una rutina de medicación, de clasificación no fiable (OTHER) o con título inválido NUNCA lo emite', async () => {
      const { e, use } = await boot();
      const meal = (await use.createRoutine(ANDRES, PET, MEAL)) as unknown as { id: string };
      const other = (await use.createRoutine(ANDRES, PET, { kind: 'OTHER', title: 'Amoxicilina en la comida', timesOfDay: ['10:00'], daysOfWeek: DAYS, startDate: '2026-11-20', ongoing: true })) as unknown as { id: string };
      const digits = (await use.createRoutine(ANDRES, PET, { kind: 'MEAL', title: 'Pienso 9851123456', timesOfDay: ['11:00'], daysOfWeek: DAYS, startDate: '2026-11-20', ongoing: true })) as unknown as { id: string };
      e.setNow('2026-11-26T16:00:00.000Z');
      await use.log(MARIA, PET, occ(meal.id, '09:00'));
      await use.log(MARIA, PET, occ(other.id, '10:00'));
      await use.log(MARIA, PET, occ(digits.id, '11:00'));
      const rows = ofType(await all(e), 'CARE_ROUTINE_DONE');
      expect(rows).toHaveLength(3);
      expect(rows.find((n) => n.params['routineName'] === 'Cena')?.dedupeKey).toMatch(/^CARE_ROUTINE_DONE:/); // comida: routineName opcional presente
      expect(rows.filter((n) => 'routineName' in n.params).map((n) => n.params['routineName'])).toEqual(['Cena']);
      expect(rows.every((n) => n.recipientUserId === ANDRES && n.params['actorLabel'] === usernameOf(MARIA))).toBe(true); // las otras dos SÍ se emitieron, sin routineName
      expect(JSON.stringify(rows)).not.toContain('Amoxicilina');
      expect(JSON.stringify(rows)).not.toContain('9851123456');
    });

    it('[REQ-EMI16-003] deshacer una toma avisa de la reversión con el mismo contenido genérico, a los titulares y no al revertidor', async () => {
      const { e, use } = await boot();
      const routine = (await use.createRoutine(ANDRES, PET, MED)) as unknown as { id: string };
      e.setNow('2026-11-26T13:10:00.000Z');
      const entry = (await use.log(MARIA, PET, occ(routine.id, '08:00'))).entry as { id: string };
      e.setNow('2026-11-26T13:15:00.000Z');
      await use.revert(MARIA, PET, entry.id);
      const reverted = ofType(await all(e), 'CARE_DOSE_REVERTED');
      expect(reverted).toHaveLength(1);
      expect(reverted[0]).toMatchObject({ recipientUserId: ANDRES, dedupeKey: `CARE_DOSE_REVERTED:${entry.id}`, actorUserId: MARIA });
      expect(reverted[0]?.params).toEqual({ petName: expect.any(String), occurredAt: '2026-11-26T13:15:00.000Z', actorLabel: usernameOf(MARIA) });
      await use.revert(MARIA, PET, entry.id); // idempotente: revertir lo ya revertido no duplica el aviso
      expect(ofType(await all(e), 'CARE_DOSE_REVERTED')).toHaveLength(1);
    });

    it('[SC-016-013][EDGE-016-007] el reintento de la misma toma devuelve la fila existente y NO duplica el aviso; una ráfaga de tomas crea un aviso por toma', async () => {
      const { e, use } = await boot();
      const meal = (await use.createRoutine(ANDRES, PET, MEAL)) as unknown as { id: string };
      e.setNow('2026-11-26T14:40:00.000Z');
      await use.log(MARIA, PET, occ(meal.id, '09:00'));
      await use.log(MARIA, PET, occ(meal.id, '09:00')); // reintento
      expect(await all(e)).toHaveLength(1);
      await use.log(MARIA, PET, occ(meal.id, '09:30'));
      expect(new Set((await all(e)).map((n) => n.dedupeKey)).size).toBe(2);
    });

    it('[SC-016-010][Q16-10 = B][EDGE-016-017] una toma y su reversión por ENLACE TEMPORAL avisan con «Cuidador temporal», sin id, token ni hash del enlace; el primer uso avisa UNA vez al creador', async () => {
      const { e, use } = await boot();
      const meal = (await use.createRoutine(ANDRES, PET, MEAL)) as unknown as { id: string };
      const med = (await use.createRoutine(ANDRES, PET, MED)) as unknown as { id: string };
      await new SetCareLinkRoutineOptInUseCase(e.deps).execute(ANDRES, PET, med.id, { enabled: true });
      const created = await new CreateCareLinkUseCase(e.deps).execute(ANDRES, PET, { label: LINK_LABEL, ttlHours: 24 });
      const linkId = (created.link as { id: string }).id;
      e.setNow('2026-11-26T13:10:00.000Z');
      const logVia = new LogViaCareLinkUseCase(e.deps);
      const dose = await logVia.execute(created.token, { token: created.token, routineId: med.id, date: '2026-11-26', time: '08:00' });
      e.setNow('2026-11-26T14:40:00.000Z');
      await logVia.execute(created.token, { token: created.token, routineId: meal.id, date: '2026-11-26', time: '09:00' });
      const rows = await all(e);
      const dosed = ofType(rows, 'CARE_DOSE_LOGGED');
      const done = ofType(rows, 'CARE_ROUTINE_DONE');
      const first = ofType(rows, 'CARE_LINK_FIRST_USE');
      expect(dosed).toHaveLength(1);
      expect(done).toHaveLength(1);
      expect(first).toHaveLength(1); // el segundo uso del mismo enlace no duplica
      for (const row of [...dosed, ...done, ...first]) {
        expect(row).toMatchObject({ recipientUserId: ANDRES, category: 'CAREGIVER', actorUserId: null }); // creador y titular son la misma persona: UNA fila
        expect(row.params['actorLabel']).toBe('Cuidador temporal');
      }
      expect(done[0]?.params['routineName']).toBe('Cena');
      expect(dosed[0]?.params).toEqual({ petName: expect.any(String), occurredAt: '2026-11-26T13:10:00.000Z', actorLabel: 'Cuidador temporal' });
      const entryId = (dose.entry as { entryId: string }).entryId;
      e.setNow('2026-11-26T13:20:00.000Z');
      await new RevertViaCareLinkUseCase(e.deps).execute(created.token, { token: created.token, entryId, confirmNotGiven: true });
      const reverted = ofType(await all(e), 'CARE_DOSE_REVERTED');
      expect(reverted).toHaveLength(1);
      expect(reverted[0]?.params['actorLabel']).toBe('Cuidador temporal');
      const text = JSON.stringify(await all(e));
      for (const secret of [created.token, linkId, LINK_LABEL, 'Amoxicilina', '250']) expect(text).not.toContain(secret);
      const hash = (await e.run((r) => r.careLinks.listByPet(PET)))[0]!.tokenHash;
      expect(text).not.toContain(hash);
    });

    it('[SC-016-015][EDGE-016-018][EDGE-016-029] el barrido avisa UNA vez cada rutina vencida (ocurrencia = due_at), solo dentro de la ventana de 14 días, a titulares y no al cuidador; repetirlo no duplica y no cambia los 5 conteos', async () => {
      const { e, use } = await boot();
      await use.createRoutine(ANDRES, PET, { kind: 'MEAL', title: 'Cena vieja', timesOfDay: ['09:00'], daysOfWeek: DAYS, startDate: '2026-10-01', ongoing: true });
      e.setNow('2026-11-26T15:00:00.000Z');
      const counts = await runMaintenance(e.deps);
      expect(Object.keys(counts).sort()).toEqual(['auditRowsPurged', 'confirmationTokensPurged', 'invitationsPurged', 'membershipsPurged', 'sessionsPurged']);
      const overdue = ofType(await all(e), 'CARE_ROUTINE_OVERDUE');
      expect(overdue.length).toBeGreaterThan(0);
      expect(recipientsOf(overdue).every((id) => id === ANDRES)).toBe(true); // Q16-12 = A: titulares, no el cuidador
      const windowStart = Date.parse('2026-11-26T15:00:00.000Z') - 14 * 86_400_000;
      for (const row of overdue) {
        expect(Date.parse(row.params['occurredAt'] as string)).toBeGreaterThanOrEqual(windowStart);
        expect(Object.keys(row.params).sort()).toEqual(['occurredAt', 'petName']); // sin routineName ni actorLabel (Q16-08 = B)
        expect(row.dedupeKey).toBe(`CARE_ROUTINE_OVERDUE:${row.dedupeKey.split(':')[1]}:${(row.params['occurredAt'] as string).slice(0, 16)}`);
      }
      expect(new Set(overdue.map((n) => n.dedupeKey)).size).toBe(overdue.length);
      expect(JSON.stringify(overdue)).not.toContain('Cena vieja');
      await runMaintenance(e.deps);
      expect(ofType(await all(e), 'CARE_ROUTINE_OVERDUE')).toHaveLength(overdue.length); // idempotente por (rutina, due_at)
    });

    it('[SC-016-015][Q16-09 = A] CARE_LINK_EXPIRING: un enlace que vence en menos de 24 h avisa una vez al creador (no al vencer más tarde); el aviso no lleva etiqueta, id ni token', async () => {
      const { e, use } = await boot();
      void use;
      const soon = await new CreateCareLinkUseCase(e.deps).execute(ANDRES, PET, { label: LINK_LABEL, ttlHours: 24 });
      const later = await new CreateCareLinkUseCase(e.deps).execute(ANDRES, PET, { label: 'Otro enlace', ttlHours: 72 });
      e.setNow('2026-11-26T12:00:00.000Z');
      await runMaintenance(e.deps);
      const rows = ofType(await all(e), 'CARE_LINK_EXPIRING');
      expect(rows).toHaveLength(1); // solo el de 24 h; el de 72 h aún no
      expect(rows[0]).toMatchObject({ recipientUserId: ANDRES, category: 'CAREGIVER', targetKind: 'PET_CARE', petId: PET, actorUserId: null });
      expect(Object.keys(rows[0]!.params).sort()).toEqual(['occurredAt', 'petName']);
      expect(rows[0]?.params['occurredAt']).toBe((soon.link as { expiresAt: string }).expiresAt);
      await runMaintenance(e.deps);
      expect(ofType(await all(e), 'CARE_LINK_EXPIRING')).toHaveLength(1);
      const text = JSON.stringify(await all(e));
      for (const secret of [soon.token, later.token, (soon.link as { id: string }).id, LINK_LABEL]) expect(text).not.toContain(secret);
      expect(rows[0]?.dedupeKey).toMatch(/^CARE_LINK_EXPIRING:[0-9a-f]{32}$/); // referencia opaca: 32 hex de SHA-256, nunca el id
    });
  });
}
