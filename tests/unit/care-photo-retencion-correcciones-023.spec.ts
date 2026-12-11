import { describe, expect, it } from 'vitest';
import type { CareActionPhotoRecord } from '../../src/application/ports/care-action-photo.port.ts';
import { DeleteAccountUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import { CONFIRMATION_PHRASE } from '../../src/domain/account/account-deletion-guards.ts';
import { createHarness } from '../fixtures/application-harness.ts';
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
  it('el enlace activo del creador se revoca con ACCOUNT_DELETED y la foto del enlace queda con purgeAfter = ahora (no el vencimiento original)', async () => {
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
