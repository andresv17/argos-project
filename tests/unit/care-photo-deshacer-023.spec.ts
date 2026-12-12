import { describe, expect, it } from 'vitest';
import type { CareLogRecord, CareRoutineRecord } from '../../src/application/ports/care.port.ts';
import type { CareActionPhotoRecord } from '../../src/application/ports/care-action-photo.port.ts';
import { RevertCareLogEntryUseCase } from '../../src/application/use-cases/care-log-use-cases.ts';
import { ANDRES, ARGOS, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';

/**
 * Cierre del Bloque I (023, [GH:#112]): MEDIA-2 (deshacer una accion purga su foto).
 * @implements REQ-FOT23-003, INV-023-006
 */
const NOW = '2026-11-26T15:00:00.000Z';
const FAR = '2027-02-24T15:00:00.000Z';
const ROUTINE: CareRoutineRecord = {
  id: '55555555-5555-4555-8555-000000000001', seriesId: '55555555-5555-4555-8555-000000000001', petId: ARGOS.id, kind: 'MEAL', title: 'Desayuno', instructions: null, doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  startDate: '2026-11-20', endDate: null, ongoing: true, active: true, effectiveFrom: '2026-11-20T05:00:00.000Z', effectiveTo: null, supersedesRoutineId: null, version: 1, createdByUserId: ANDRES, createdAt: NOW, updatedAt: NOW,
} as CareRoutineRecord;
const ENTRY: CareLogRecord = {
  id: 'e0000000-0000-4000-8000-000000000001', petId: ARGOS.id, routineId: ROUTINE.id, seriesId: ROUTINE.id, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE', note: null, late: false, performedByUserId: ANDRES, performedByLinkId: null,
  revertedByLinkId: null, performedAt: NOW, doseAmountAtTime: null, doseUnitAtTime: null, revertedAt: null, revertedByUserId: null, revertReason: null,
} as CareLogRecord;
const photo = (over: Partial<CareActionPhotoRecord>): CareActionPhotoRecord => ({
  id: 'p0000000-0000-4000-8000-000000000001', careLogEntryId: ENTRY.id, petId: ARGOS.id, objectKey: `care/${ARGOS.id}/photo/a0000000-0000-4000-8000-0000000000b1`, mime: 'image/jpeg', sizeBytes: 10,
  uploadedBy: 'ACCOUNT', careAccessRef: `user:${ANDRES}`, uploadedByUserId: ANDRES, uploadedByLinkId: null, createdAt: NOW, purgeAfter: FAR, ...over,
});

describe('MEDIA-2: deshacer una accion purga su foto (fila y objeto) con la misma transaccion y la cola de borrado', () => {
  it('sin almacen: la fila de la foto desaparece junto con la reversion y la clave queda en la cola con DELETE', async () => {
    const state = canonicalState();
    state.careRoutines = [{ ...ROUTINE }];
    state.careLog = [{ ...ENTRY }];
    state.careActionPhotos = [photo({})];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    await new RevertCareLogEntryUseCase(h.deps).execute(ANDRES, ARGOS.id, ENTRY.id, {});
    const after = h.uow.snapshot();
    expect(after.careLog?.find((e) => e.id === ENTRY.id)?.revertedAt).toBe(NOW);
    expect(after.careActionPhotos ?? []).toEqual([]);
    expect(after.mediaQueue.find((e) => e.objectKey === photo({}).objectKey)).toMatchObject({ reason: 'DELETE' });
  });

  it('con almacen: el objeto se borra tras el commit y la fila de la cola se retira', async () => {
    const state = canonicalState();
    state.careRoutines = [{ ...ROUTINE }];
    state.careLog = [{ ...ENTRY }];
    const rec = photo({});
    state.careActionPhotos = [rec];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    const storage = new ControlledStorage(() => new Date(NOW));
    await storage.put(rec.objectKey, new Uint8Array([1, 2, 3]), 'image/jpeg');
    expect(await storage.keys('care/')).toEqual([rec.objectKey]);
    await new RevertCareLogEntryUseCase({ ...h.deps, media: { storage, limits: DEFAULT_LIMITS } }).execute(ANDRES, ARGOS.id, ENTRY.id, {});
    expect(await storage.keys('care/')).toEqual([]);
    expect(h.uow.snapshot().careActionPhotos ?? []).toEqual([]);
  });

  it('deshacer una accion sin foto no toca la cola ni las fotos de otras acciones', async () => {
    const state = canonicalState();
    state.careRoutines = [{ ...ROUTINE }];
    const other: CareLogRecord = { ...ENTRY, id: 'e0000000-0000-4000-8000-000000000002', occurrenceTime: '11:00' };
    state.careLog = [{ ...ENTRY }, other];
    state.careActionPhotos = [photo({ careLogEntryId: other.id })];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    await new RevertCareLogEntryUseCase(h.deps).execute(ANDRES, ARGOS.id, ENTRY.id, {});
    expect(h.uow.snapshot().careActionPhotos?.map((p) => p.careLogEntryId)).toEqual([other.id]);
    expect(h.uow.snapshot().mediaQueue).toEqual([]);
  });
});

