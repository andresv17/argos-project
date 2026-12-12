import { describe, expect, it } from 'vitest';
import type { CareLogRecord, CareRoutineRecord } from '../../src/application/ports/care.port.ts';
import type { CareActionPhotoRecord } from '../../src/application/ports/care-action-photo.port.ts';
import { DeleteAccountUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import { DeleteHouseholdUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { CONFIRMATION_PHRASE } from '../../src/domain/account/account-deletion-guards.ts';
import { ANDRES, ARGOS, HOUSEHOLD, MARIA, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ANA_PETS, BRUNO, IDENTITY_PASSWORDS, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../fixtures/identity-fixtures.ts';

/**
 * Cierre del Bloque I (023, [GH:#112]; 0.2.0): la baja de un hogar o de una cuenta NO purga ni recalcula las fotos de sus cuidadores; la foto sigue asociada a la accion.
 * @implements REQ-FOT23-003, INV-023-006
 */
const NOW = '2026-11-26T15:00:00.000Z';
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
  uploadedBy: 'ACCOUNT', careAccessRef: `user:${ANDRES}`, uploadedByUserId: ANDRES, uploadedByLinkId: null, createdAt: NOW, ...over,
});

function caregiverSetup() {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role: 'CAREGIVER' as const } : m));
  state.caregiverAccess = [{ petId: ARGOS.id, userId: MARIA, level: 'BASIC_LOG', careUntil: null, grantedByUserId: ANDRES, grantedAt: NOW, version: 1 }];
  state.careActionPhotos = [photo({ careAccessRef: `user:${MARIA}`, uploadedByUserId: MARIA })];
  const h = createHarness(state);
  h.clock.setClock('2026-11-26', NOW);
  return { h, photos: (): CareActionPhotoRecord[] => h.uow.snapshot().careActionPhotos ?? [], initial: [...(state.careActionPhotos ?? [])] };
}

describe('0.2.0: la baja de un hogar o de una cuenta conserva la foto de la accion', () => {
  it('DeleteHouseholdUseCase: la cuidadora pierde el acceso y su foto sigue intacta', async () => {
    const { h, photos, initial } = caregiverSetup();
    expect(await new DeleteHouseholdUseCase(h.deps).execute(ANDRES, HOUSEHOLD.id)).toBe(204);
    expect(photos()).toEqual(initial);
  });

  it('baja de cuenta con hogar en cascada: sigue en 204 y la foto subida por la cuenta que se va se CONSERVA, sin autor (FK SET NULL)', async () => {
    const state = identityState();
    const pet = ANA_PETS[0]!;
    state.careActionPhotos = [photo({ petId: pet.id, careLogEntryId: 'e0000000-0000-4000-8000-0000000000aa', careAccessRef: `user:${BRUNO}`, uploadedByUserId: BRUNO, uploadedBy: 'LINK', uploadedByLinkId: null, objectKey: `care/${pet.id}/photo/a0000000-0000-4000-8000-0000000000b1` })];
    const h = createHarness(state);
    h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    await h.uow.runInTransaction((r) => r.sessions.save('ses-bruno', { userId: BRUNO, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null }));
    const token = (await h.uow.runInTransaction((r) => h.deps.backupTokens.issue(r, BRUNO, h.deps.clock.nowIsoTimestamp()))).token;
    expect(await new DeleteAccountUseCase(h.deps).execute(BRUNO, 'ses-bruno', { confirmationPhrase: CONFIRMATION_PHRASE, password: IDENTITY_PASSWORDS['bruno.admin'], backupConfirmationToken: token })).toBe(204);
    expect(h.uow.snapshot().careActionPhotos?.map((p) => p.uploadedByUserId)).toEqual([null]);
  });
});
