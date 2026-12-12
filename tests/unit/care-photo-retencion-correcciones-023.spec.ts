import { describe, expect, it } from 'vitest';
import type { CareLogRecord, CareRoutineRecord } from '../../src/application/ports/care.port.ts';
import type { CareActionPhotoRecord } from '../../src/application/ports/care-action-photo.port.ts';
import { DeleteAccountUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import { AttachCareActionPhotoUseCase } from '../../src/application/use-cases/care-action-photo-use-cases.ts';
import { UnassignPetFromHouseholdUseCase } from '../../src/application/use-cases/assignment-use-cases.ts';
import { SetCaregiverAccessUseCase } from '../../src/application/use-cases/care-routine-use-cases.ts';
import { LeavePetUseCase } from '../../src/application/use-cases/co-ownership-use-cases.ts';
import { ChangeMemberRoleUseCase, LeaveHouseholdUseCase, RemoveMemberUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { CONFIRMATION_PHRASE } from '../../src/domain/account/account-deletion-guards.ts';
import { ANDRES, ANDRES_PETS, ARGOS, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { jpegWithExif } from '../fixtures/orientation-images-020.ts';
import { ANA_PETS, BRUNO, IDENTITY_PASSWORDS, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../fixtures/identity-fixtures.ts';

/**
 * Lote de correcciones del Bloque I (023, [GH:#112]): retencion de la foto del cuidador frente a la baja de cuenta, la perdida de acceso efectivo, la cola de borrado y la cuota por usuario.
 * «Acceso de cuidador» = acceso EFECTIVO (CAREGIVER ACTIVE con la mascota asignada, BASIC_LOG o mas, sin `care_until` vencido); termina en el primer instante en que deja de cumplirse (REQ-FOT23-003).
 * @implements REQ-FOT23-003, INV-023-006, D23-12
 */
const FAR = '2027-02-24T15:00:00.000Z';

const photo = (over: Partial<CareActionPhotoRecord>): CareActionPhotoRecord => ({
  id: 'p0000000-0000-4000-8000-000000000001',
  careLogEntryId: 'e0000000-0000-4000-8000-000000000001',
  petId: ANA_PETS[0]!.id,
  objectKey: `care/${ANA_PETS[0]!.id}/photo/p0000000-0000-4000-8000-000000000001`,
  mime: 'image/jpeg',
  sizeBytes: 10,
  uploadedBy: 'LINK',
  careAccessRef: 'link:x',
  uploadedByUserId: null,
  uploadedByLinkId: 'f0000000-0000-4000-8000-000000000001',
  createdAt: '2026-03-01T10:00:00.000Z',
  purgeAfter: FAR,
  ...over,
});

describe('ALTA-1: la baja de la cuenta creadora revoca los enlaces y las fotos del enlace caen al vencimiento de la revocacion', () => {
  it('INV-023-006: el enlace activo del creador se revoca con ACCOUNT_DELETED y la foto del enlace queda con purgeAfter = ahora (no el vencimiento original)', async () => {
    const state = identityState();
    const linkId = 'f0000000-0000-4000-8000-000000000001';
    state.careLinks = [{ id: linkId, petId: ANA_PETS[0]!.id, tokenHash: 'a'.repeat(64), label: 'Vecina', createdByUserId: BRUNO, createdAt: '2026-03-01T10:00:00.000Z', expiresAt: '2099-01-01T00:00:00.000Z', revokedAt: null, revokedByUserId: null, revokeReason: null, version: 1 }];
    state.careActionPhotos = [photo({})];
    const h = createHarness(state);
    h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    await h.uow.runInTransaction((r) => r.sessions.save('ses-bruno', { userId: BRUNO, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null }));
    const token = (await h.uow.runInTransaction((r) => h.deps.backupTokens.issue(r, BRUNO, h.deps.clock.nowIsoTimestamp()))).token;
    expect(await new DeleteAccountUseCase(h.deps).execute(BRUNO, 'ses-bruno', { confirmationPhrase: CONFIRMATION_PHRASE, password: IDENTITY_PASSWORDS['bruno.admin'], backupConfirmationToken: token })).toBe(204);
    const after = h.uow.snapshot();
    expect(after.careLinks?.find((l) => l.id === linkId)).toMatchObject({ revokedAt: REFERENCE_NOW, revokeReason: 'ACCOUNT_DELETED' });
    expect(after.careActionPhotos?.map((p) => p.purgeAfter)).toEqual([REFERENCE_NOW]);
  });
});

/** María pasa a CAREGIVER ACTIVE de Casa Vallejo (con Argos asignada) con nivel BASIC_LOG y una foto subida por ella a las 15:00 (vence a 90 dias). */
const NOW = '2026-11-26T15:00:00.000Z';
const ROUTINE_BASE: CareRoutineRecord = {
  id: '55555555-5555-4555-8555-000000000001', seriesId: '55555555-5555-4555-8555-000000000001', petId: ARGOS.id, kind: 'MEAL', title: 'Desayuno', instructions: null, doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
  startDate: '2026-11-20', endDate: null, ongoing: true, active: true, effectiveFrom: '2026-11-20T05:00:00.000Z', effectiveTo: null, supersedesRoutineId: null, version: 1, createdByUserId: ANDRES, createdAt: NOW, updatedAt: NOW,
};
const ENTRY_BASE: CareLogRecord = {
  id: 'e0000000-0000-4000-8000-000000000001', petId: ARGOS.id, routineId: ROUTINE_BASE.id, seriesId: ROUTINE_BASE.id, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE', note: null, late: false, performedByUserId: MARIA, performedByLinkId: null, performedByLabel: null,
  revertedByLinkId: null, performedAt: NOW, doseAmountAtTime: null, doseUnitAtTime: null, revertedAt: null, revertedByUserId: null, revertReason: null,
};
const H = HOUSEHOLD.id;
function caregiverSetup() {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role: 'CAREGIVER' as const } : m));
  state.caregiverAccess = [{ petId: ARGOS.id, userId: MARIA, level: 'BASIC_LOG', careUntil: null, grantedByUserId: ANDRES, grantedAt: NOW, version: 1 }];
  state.careActionPhotos = [photo({ uploadedBy: 'ACCOUNT', careAccessRef: `user:${MARIA}`, uploadedByUserId: MARIA, uploadedByLinkId: null, petId: ARGOS.id, createdAt: NOW })];
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  const purgeAfter = (): string[] => h.uow.snapshot().careActionPhotos?.map((p) => p.purgeAfter) ?? [];
  return { h, purgeAfter };
}

describe('ALTA-2: el fin del acceso EFECTIVO de cuidador acota las fotos de la cuenta a ese instante', () => {
  it('sin cambios de acceso la foto conserva sus 90 dias', () => {
    expect(caregiverSetup().purgeAfter()).toEqual([FAR]);
  });
  it('expulsion de miembro: el dueno retira a la cuidadora y su foto cae a ahora', async () => {
    const { h, purgeAfter } = caregiverSetup();
    await new RemoveMemberUseCase(h.deps).execute(ANDRES, H, MARIA);
    expect(purgeAfter()).toEqual([NOW]);
  });
  it('salida voluntaria del hogar: la cuidadora sale y su foto cae a ahora', async () => {
    const { h, purgeAfter } = caregiverSetup();
    await new LeaveHouseholdUseCase(h.deps).execute(MARIA, H);
    expect(purgeAfter()).toEqual([NOW]);
  });
  it('desasignar la mascota del hogar: la cuidadora conserva su membresia pero pierde el acceso; su foto cae a ahora', async () => {
    const { h, purgeAfter } = caregiverSetup();
    await new UnassignPetFromHouseholdUseCase(h.deps).execute(ANDRES, ARGOS.id, H);
    expect(purgeAfter()).toEqual([NOW]);
  });
  it('cambio de rol de CAREGIVER a READER: pierde el acceso y su foto cae a ahora', async () => {
    const { h, purgeAfter } = caregiverSetup();
    await new ChangeMemberRoleUseCase(h.deps).execute(ANDRES, H, { userId: MARIA, role: 'READER' });
    expect(purgeAfter()).toEqual([NOW]);
  });
  it('baja de nivel a VIEW_ONLY: su foto cae a ahora; mantener BASIC_LOG no la toca', async () => {
    const { h, purgeAfter } = caregiverSetup();
    const set = new SetCaregiverAccessUseCase(h.deps);
    await set.execute(ANDRES, ARGOS.id, MARIA, { level: 'BASIC_LOG', expectedVersion: 1 });
    expect(purgeAfter()).toEqual([FAR]);
    await set.execute(ANDRES, ARGOS.id, MARIA, { level: 'VIEW_ONLY', expectedVersion: 2 });
    expect(purgeAfter()).toEqual([NOW]);
  });
  it('perdida de co-propiedad: la titular que sale deja de tener acceso y su foto cae a ahora', async () => {
    const state = canonicalState();
    state.coOwners = [{ id: 'd0000000-0000-4000-8000-000000000001', petId: ARGOS.id, userId: MARIA, userPseudonym: null, status: 'ACTIVE', invitedByUserId: ANDRES, invitedAt: NOW, expiresAt: FAR, joinedAt: NOW, leftAt: null, promotionKind: null, promotionNoticeAckAt: null, version: 1 }];
    state.careRoutines = [{ ...ROUTINE_BASE }];
    state.careLog = [{ ...ENTRY_BASE }];
    state.careActionPhotos = [photo({ uploadedBy: 'ACCOUNT', careAccessRef: `user:${MARIA}`, uploadedByUserId: MARIA, uploadedByLinkId: null, petId: ARGOS.id, createdAt: NOW, careLogEntryId: ENTRY_BASE.id })];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    await new LeavePetUseCase(h.deps).execute(MARIA, ARGOS.id, {});
    expect(h.uow.snapshot().careActionPhotos?.map((p) => p.purgeAfter)).toEqual([NOW]);
  });
});

describe('MEDIA-1: la foto del cuidador entra en la cola de borrado (mascota, baja de cuenta y reemplazo por copia)', () => {
  it('enqueueObjectsOfPet (baja de mascota, de cuenta y reemplazo por copia) incluye la clave de la foto de la mascota y no la de otra', async () => {
    const mine = photo({ id: 'p0000000-0000-4000-8000-0000000000a1', careLogEntryId: ENTRY_BASE.id, uploadedBy: 'ACCOUNT', careAccessRef: `user:${MARIA}`, uploadedByUserId: MARIA, uploadedByLinkId: null, petId: ARGOS.id, objectKey: `care/${ARGOS.id}/photo/p0000000-0000-4000-8000-0000000000a1` });
    const state = canonicalState();
    state.careRoutines = [{ ...ROUTINE_BASE }];
    state.careLog = [{ ...ENTRY_BASE }];
    state.careActionPhotos = [mine];
    const h = createHarness(state);
    const keys = await h.uow.runInTransaction((r) => r.mediaQueue.enqueueObjectsOfPet(ARGOS.id, NOW));
    expect(keys).toContain(mine.objectKey);
    expect(h.uow.snapshot().mediaQueue.find((e) => e.objectKey === mine.objectKey)?.reason).toBe('DELETE');
    expect(await h.uow.runInTransaction((r) => r.mediaQueue.enqueueObjectsOfPet('99999999-9999-4999-8999-999999999999', NOW))).toEqual([]);
  });

  it('baja de la cuenta cuidadora: sus fotos en mascotas ajenas entran en la cola de borrado en la misma transaccion', async () => {
    const state = identityState();
    const entry: CareLogRecord = { ...ENTRY_BASE, petId: ANA_PETS[0]!.id, performedByUserId: BRUNO };
    state.careRoutines = [{ ...ROUTINE_BASE, petId: ANA_PETS[0]!.id }];
    state.careLog = [entry];
    const mine = photo({ careLogEntryId: entry.id, uploadedBy: 'ACCOUNT', careAccessRef: `user:${BRUNO}`, uploadedByUserId: BRUNO, uploadedByLinkId: null, petId: ANA_PETS[0]!.id, objectKey: `care/${ANA_PETS[0]!.id}/photo/p0000000-0000-4000-8000-000000000001` });
    state.careActionPhotos = [mine];
    const h = createHarness(state);
    h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    await h.uow.runInTransaction((r) => r.sessions.save('ses-bruno', { userId: BRUNO, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null }));
    const token = (await h.uow.runInTransaction((r) => h.deps.backupTokens.issue(r, BRUNO, h.deps.clock.nowIsoTimestamp()))).token;
    expect(await new DeleteAccountUseCase(h.deps).execute(BRUNO, 'ses-bruno', { confirmationPhrase: CONFIRMATION_PHRASE, password: IDENTITY_PASSWORDS['bruno.admin'], backupConfirmationToken: token })).toBe(204);
    const after = h.uow.snapshot();
    expect(after.careActionPhotos ?? []).toEqual([]); // la FK ya borro la fila
    expect(after.mediaQueue.find((e) => e.objectKey === mine.objectKey)).toMatchObject({ reason: 'DELETE' });
  });
});

describe('B-3 (trinity): la cuota diaria por usuario no admite la carrera entre mascotas distintas', () => {
  it('con 9 fotos del dia, dos subidas simultaneas del mismo usuario en dos mascotas: una se acepta (10) y la otra es 429; nunca 11', async () => {
    const other = ANDRES_PETS.find((p) => p.id !== ARGOS.id)!;
    const state = canonicalState();
    const routine2: CareRoutineRecord = { ...ROUTINE_BASE, id: '55555555-5555-4555-8555-000000000002', seriesId: '55555555-5555-4555-8555-000000000002', petId: other.id };
    const entry1: CareLogRecord = { ...ENTRY_BASE, performedByUserId: ANDRES };
    const entry2: CareLogRecord = { ...ENTRY_BASE, id: 'e0000000-0000-4000-8000-000000000002', petId: other.id, routineId: routine2.id, seriesId: routine2.id, performedByUserId: ANDRES };
    state.careRoutines = [{ ...ROUTINE_BASE }, routine2];
    state.careLog = [entry1, entry2];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    const storage = new ControlledStorage(() => new Date(NOW));
    const deps = { ...h.deps, media: { storage, limits: DEFAULT_LIMITS }, carePhotoEnabled: true };
    for (let i = 0; i < 9; i += 1) await h.uow.runInTransaction((r) => r.careActionPhotos.bumpDay(`user:${ANDRES}`, '2026-11-26'));
    const attach = new AttachCareActionPhotoUseCase(deps);
    const outcomes = await Promise.allSettled([attach.execute(ANDRES, entry1.id, jpegWithExif()), attach.execute(ANDRES, entry2.id, jpegWithExif())]);
    expect(outcomes.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
    const rejected = outcomes.find((o) => o.status === 'rejected') as PromiseRejectedResult;
    expect((rejected.reason as { code?: string }).code).toBe('ERR-FOT23-DAILY-LIMIT');
    expect(await h.uow.runInTransaction((r) => r.careActionPhotos.uploadedOnDay(`user:${ANDRES}`, '2026-11-26'))).toBe(10);
    expect(h.uow.snapshot().careActionPhotos ?? []).toHaveLength(1);
    expect(await storage.keys('care/')).toHaveLength(1); // el objeto de la subida rechazada se compensa
  });

  it('carrera simulada (lectura de cupo desfasada, como dos transacciones con candados de mascota distintos): el incremento atomico con tope impide el undecimo y deja la fila y el objeto sin efecto', async () => {
    const state = canonicalState();
    state.careRoutines = [{ ...ROUTINE_BASE }];
    state.careLog = [{ ...ENTRY_BASE, performedByUserId: ANDRES }];
    const h = createHarness(state);
    h.clock.setClock('2026-11-26', NOW);
    const storage = new ControlledStorage(() => new Date(NOW));
    for (let i = 0; i < 10; i += 1) await h.uow.runInTransaction((r) => r.careActionPhotos.bumpDay(`user:${ANDRES}`, '2026-11-26'));
    const stale = {
      ...h.deps,
      media: { storage, limits: DEFAULT_LIMITS },
      carePhotoEnabled: true,
      uow: { ...h.deps.uow, runInTransaction: (work: Parameters<typeof h.deps.uow.runInTransaction>[0]) => h.deps.uow.runInTransaction((r) => work({ ...r, careActionPhotos: { ...r.careActionPhotos, uploadedOnDay: async () => 9 } } as typeof r)) } as typeof h.deps.uow,
    };
    await expect(new AttachCareActionPhotoUseCase(stale).execute(ANDRES, ENTRY_BASE.id, jpegWithExif())).rejects.toMatchObject({ code: 'ERR-FOT23-DAILY-LIMIT' });
    expect(await h.uow.runInTransaction((r) => r.careActionPhotos.uploadedOnDay(`user:${ANDRES}`, '2026-11-26'))).toBe(10);
    expect(h.uow.snapshot().careActionPhotos ?? []).toEqual([]);
    expect(await storage.keys('care/')).toEqual([]);
  });
});
