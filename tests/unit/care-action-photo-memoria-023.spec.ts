import { describe, expect, it } from 'vitest';
import { sweepCareActionPhotoDays } from '../../src/application/use-cases/care-action-photo-maintenance.ts';
import { AttachCareActionPhotoUseCase, GetCareActionPhotoUseCase, ListCareActionPhotosUseCase } from '../../src/application/use-cases/care-action-photo-use-cases.ts';
import type { CareLogRecord, CareRoutineRecord } from '../../src/application/ports/care.port.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { ANDRES, ARGOS, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { jpegWithExif } from '../fixtures/orientation-images-020.ts';

/**
 * T3697 (023, Bloque I, [GH:#112]): los mismos casos de uso contra el repositorio EN MEMORIA (los API corren sobre SQLite): adjuntar, 409 sin consumir cupo, cuota, lectura solo de propietarios, interruptor apagado y SIN purga (0.2.0).
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, INV-023-006
 */
const NOW = '2026-11-26T15:00:00.000Z';
const ROUTINE = '55555555-5555-4555-8555-000000000001';
const ENTRY = '77777777-7777-4777-8777-777777777701';
const routine: CareRoutineRecord = {
  id: ROUTINE, seriesId: ROUTINE, petId: ARGOS.id, kind: 'MEAL', title: 'Desayuno', instructions: null, doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  startDate: '2026-11-20', endDate: null, ongoing: true, active: true, effectiveFrom: '2026-11-20T05:00:00.000Z', effectiveTo: null, supersedesRoutineId: null, version: 1, createdByUserId: ANDRES, createdAt: NOW, updatedAt: NOW,
};
const entry: CareLogRecord = {
  id: ENTRY, petId: ARGOS.id, routineId: ROUTINE, seriesId: ROUTINE, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE', note: null, late: false, performedByUserId: ANDRES, performedByLinkId: null, performedByLabel: null,
  revertedByLinkId: null, performedAt: NOW, doseAmountAtTime: null, doseUnitAtTime: null, revertedAt: null, revertedByUserId: null, revertReason: null,
};

function setup(enabled = true) {
  const state = canonicalState();
  state.careRoutines = [routine];
  state.careLog = [{ ...entry }];
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  const storage = new ControlledStorage(() => new Date(NOW));
  const deps: ApplicationDeps = { ...h.deps, media: { storage, limits: DEFAULT_LIMITS }, ...(enabled ? { carePhotoEnabled: true } : {}) };
  return { h, deps, storage, state };
}
const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
};

describe('repositorio en memoria: adjuntar, leer y conservar (0.2.0, sin purga)', () => {
  it('titular: adjunta (sin EXIF), 409 la segunda vez sin consumir cupo, lista y URL firmada de 300 s, sin purgeAfter', async () => {
    const { deps, storage, h } = setup();
    const attach = new AttachCareActionPhotoUseCase(deps);
    expect(await attach.execute(ANDRES, ENTRY, jpegWithExif())).toEqual({ actionId: ENTRY });
    expect(await codeOf(attach.execute(ANDRES, ENTRY, jpegWithExif()))).toBe('ERR-FOT23-ALREADY-ATTACHED');
    expect(await h.uow.runInTransaction((r) => r.careActionPhotos.uploadedOnDay(`user:${ANDRES}`, '2026-11-26'))).toBe(1);
    expect(await storage.keys('care/')).toHaveLength(1);
    expect((await new ListCareActionPhotosUseCase(deps).execute(ANDRES, ARGOS.id, undefined)).photos).toMatchObject([{ actionId: ENTRY, uploadedBy: 'ACCOUNT' }]);
    const read = await new GetCareActionPhotoUseCase(deps).execute(ANDRES, ENTRY);
    expect(Object.keys(read).sort()).toEqual(['expiresAt', 'url']);
    expect(storage.readUrlRequests.at(-1)?.ttlSeconds).toBe(300);
  });

  it('apagado por defecto: 404 uniforme y nada escrito; una cuenta ajena a la accion tambien recibe 404', async () => {
    const off = setup(false);
    expect(await codeOf(new AttachCareActionPhotoUseCase(off.deps).execute(ANDRES, ENTRY, jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    expect(await off.storage.keys('care/')).toEqual([]);
    const on = setup();
    expect(await codeOf(new AttachCareActionPhotoUseCase(on.deps).execute(MARIA, ENTRY, jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(new GetCareActionPhotoUseCase(on.deps).execute(MARIA, ENTRY))).toBe('ERR-PET-NOT-FOUND');
  });

  it('413/415 no consumen cupo y no dejan objeto; la cuota llena es 429 y la fila nueva respeta los CHECK', async () => {
    const { deps, storage, h } = setup();
    const attach = new AttachCareActionPhotoUseCase(deps);
    expect(await codeOf(attach.execute(ANDRES, ENTRY, new Uint8Array(2_097_153)))).toBe('ERR-FOT23-TOO-LARGE');
    expect(await codeOf(attach.execute(ANDRES, ENTRY, new Uint8Array([1, 2, 3])))).toBe('ERR-FOT23-UNSUPPORTED-TYPE');
    expect(await h.uow.runInTransaction((r) => r.careActionPhotos.uploadedOnDay(`user:${ANDRES}`, '2026-11-26'))).toBe(0);
    expect(await storage.keys('care/')).toEqual([]);
    for (let i = 0; i < 10; i += 1) await h.uow.runInTransaction((r) => r.careActionPhotos.bumpDay(`user:${ANDRES}`, '2026-11-26'));
    expect(await codeOf(attach.execute(ANDRES, ENTRY, jpegWithExif()))).toBe('ERR-FOT23-DAILY-LIMIT');
    await expect(
      h.uow.runInTransaction((r) =>
        r.careActionPhotos.insert({ id: 'x', careLogEntryId: ENTRY, petId: ARGOS.id, objectKey: 'k', mime: 'application/pdf', sizeBytes: 5, uploadedBy: 'ACCOUNT', careAccessRef: `user:${ANDRES}`, uploadedByUserId: ANDRES, uploadedByLinkId: null, createdAt: NOW }),
      ),
    ).rejects.toThrow(/CHECK/);
  });

  it('sin purga: tras 200 dias, y tras barrer mantenimiento, la foto sigue y su objeto tambien; la baja de la cuenta la deja sin autor; solo el borrado de la mascota la quita', async () => {
    const { deps, storage, h } = setup();
    await new AttachCareActionPhotoUseCase(deps).execute(ANDRES, ENTRY, jpegWithExif());
    h.clock.setClock('2027-06-14', '2027-06-14T15:00:00.000Z');
    expect(await sweepCareActionPhotoDays(deps)).toEqual({ daysPurged: 1 }); // solo el contador del dia viejo
    expect(await h.uow.runInTransaction((r) => r.careActionPhotos.listByPet(ARGOS.id, null, 100))).toHaveLength(1);
    expect(await storage.keys('care/')).toHaveLength(1);
    expect(Object.keys(h.uow.snapshot().careActionPhotos?.[0] ?? {})).not.toContain('purgeAfter');
    // baja de la cuenta que la subio: la foto SOBREVIVE (FK SET NULL)
    await h.uow.runInTransaction((r) => r.users.delete(ANDRES));
    expect(h.uow.snapshot().careActionPhotos?.map((p) => p.uploadedByUserId)).toEqual([null]);
    // borrado de la mascota: cascada
    await h.uow.runInTransaction((r) => r.pets.delete(ARGOS.id));
    expect(h.uow.snapshot().careActionPhotos ?? []).toEqual([]);
  });

  it('lectura solo para propietarios: un miembro sin titularidad y un cuidador (incluido quien subio) reciben 404 uniforme en lectura y listado', async () => {
    const { deps } = setup();
    await new AttachCareActionPhotoUseCase(deps).execute(ANDRES, ENTRY, jpegWithExif());
    expect(await codeOf(new GetCareActionPhotoUseCase(deps).execute(MARIA, ENTRY))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(new ListCareActionPhotosUseCase(deps).execute(MARIA, ARGOS.id, undefined))).toBe('ERR-PET-NOT-FOUND');
  });
});
