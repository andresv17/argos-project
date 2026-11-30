import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { ANDRES, MARIA } from '../fixtures/application-harness.ts';
import { CARE_ENGINE_FACTORIES, EARLY, PET, type CareEngine } from '../fixtures/care-012.ts';
import { AssignPetToHouseholdUseCase, UnassignPetFromHouseholdUseCase } from '../../src/application/use-cases/assignment-use-cases.ts';
import { HOUSEHOLD_ID } from '../fixtures/share-harness.ts';

/**
 * T2285 previo (Feature 016, GH #96; BAJA-1 de /oracle, decisión de Neo): desasignar una mascota de un hogar borra EN LA MISMA TRANSACCIÓN los avisos que pierden acceso (REQ-RET16-003).
 *
 * @implements REQ-RET16-003, REQ-HOUSE2-003
 */
let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const SEEDED_AT = '2026-11-25T10:00:00.000Z';
const mid = (n: number): string => `f0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let counter = 0;

type Kind = 'cg' | 'qr' | 'act' | 'hh' | 'dir';
/** Una fila de cada clase para un destinatario: CAREGIVER y HEALTH_QR de la mascota (solo titulares), ACTIVITY de la mascota (titulares o miembros del hogar), del hogar y dirigida (sin mascota ni hogar). */
function row(kind: Kind, recipientUserId: string, pet: string, actorUserId: string | null = null, actorLabel: string | null = null): NotificationRecord {
  counter += 1;
  const id = mid(counter);
  const base = { id, recipientUserId, targetRef: pet, petId: pet, householdId: null, sourceId: null, createdAt: SEEDED_AT, readAt: null, resolvedAt: null, actorUserId } as const;
  const label = actorLabel === null ? {} : { actorLabel };
  switch (kind) {
    case 'cg':
      return { ...base, category: 'CAREGIVER', type: 'CARE_DOSE_LOGGED', targetKind: 'PET_CARE', params: { petName: 'Mascota', occurredAt: SEEDED_AT, ...label }, dedupeKey: `CARE_DOSE_LOGGED:${id}` };
    case 'qr':
      return { ...base, category: 'HEALTH_QR', type: 'QR_SCANNED', targetKind: 'PET_QR', params: { petName: 'Mascota', occurredAt: SEEDED_AT }, dedupeKey: `QR_SCANNED:${id}` };
    case 'act':
      return { ...base, category: 'ACTIVITY', type: 'RECORD_CREATED', targetKind: 'PET_RECORDS', params: { petName: 'Mascota', ...label }, dedupeKey: `RECORD_CREATED:${id}` };
    case 'hh':
      return { ...base, category: 'ACTIVITY', type: 'MEMBER_JOINED', targetKind: 'HOUSEHOLD', targetRef: HOUSEHOLD_ID, petId: null, householdId: HOUSEHOLD_ID, params: { ...label }, dedupeKey: `MEMBER_JOINED:${id}` };
    case 'dir':
      return { ...base, category: 'ACTION_REQUIRED', type: 'CO_OWNER_INVITE_RECEIVED', targetKind: 'SOLICITUDES', targetRef: 'co-propiedad', petId: null, sourceId: `inv-${id.slice(-6)}`, params: {}, dedupeKey: `CO_OWNER_INVITE_RECEIVED:${id}` };
  }
}

for (const factory of CARE_ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`gancho de desasignación de mascota (${factory.name})`, { timeout: 60_000 }, () => {
    it('[REQ-RET16-003] mascota desasignada del hogar: los avisos que pierden acceso se borran en la misma transacción y la mascota reasignada no los recupera', async () => {
      engine = await factory.make();
      const e = engine;
      e.setNow(EARLY);
      const seed = async (rows: readonly NotificationRecord[]): Promise<NotificationRecord[]> => {
        for (const r of rows) await e.run((repos) => repos.notifications.insert(r, 500));
        return [...rows];
      };
      const surviving = async (seeded: readonly NotificationRecord[]): Promise<string[]> => {
        const present = new Set((await e.run((r) => r.notifications.listAll())).map((n) => n.id));
        return seeded.filter((n) => present.has(n.id)).map((n) => n.id);
      };
      const maria = await seed([row('act', MARIA, PET), row('hh', MARIA, PET), row('dir', MARIA, PET)]);
      const andres = await seed([row('act', ANDRES, PET), row('cg', ANDRES, PET)]);
      await new UnassignPetFromHouseholdUseCase(e.deps).execute(ANDRES, PET, HOUSEHOLD_ID);
      // María solo veía la mascota por el hogar: pierde ACTIVITY de la mascota; conserva el aviso del hogar (sigue siendo miembro) y el dirigido.
      expect(await surviving(maria)).toEqual([maria[1]!.id, maria[2]!.id]);
      // El titular conserva todo.
      expect(await surviving(andres)).toEqual(andres.map((n) => n.id));
      await new AssignPetToHouseholdUseCase(e.deps).execute(ANDRES, PET, HOUSEHOLD_ID);
      expect(await surviving(maria)).toEqual([maria[1]!.id, maria[2]!.id]);
    });
  });
}
