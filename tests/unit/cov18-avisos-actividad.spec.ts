import { afterEach, describe, expect, it } from 'vitest';
import {
  notifyAlbumPhotoAdded,
  notifyHouseholdMemberLeft,
  notifyInviteAccepted,
  notifyOwnerRequestDecided,
  notifyPetOwnerLeft,
  notifyRecordCreated,
  notifySceneChanged,
} from '../../src/application/use-cases/activity-notifications.ts';
import { ANDRES, ENGINE_FACTORIES, MARIA, PET, type Engine012 } from '../fixtures/co-ownership-012.ts';

/**
 * Cobertura de ramas de activity-notifications (Feature 018, Bloque C, T2582; REQ-COV18-001, REQ-COV18-003): sin autor o sin mascota no se persiste ningún aviso, y con ambos sí.
 * @implements REQ-COV18-001, REQ-COV18-003
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const NOW = '2026-11-26T10:00:00.000Z';
const GONE = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const HOUSEHOLD = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01';

describe('avisos de actividad: guardas de autor y mascota', () => {
  it('un autor inexistente o una mascota inexistente no producen avisos', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const e = engine;
    e.setNow(NOW);
    await e.run(async (r) => {
      await notifyRecordCreated(e.deps, r, { petId: GONE, recordId: 'x', actorUserId: ANDRES, now: NOW });
      await notifyRecordCreated(e.deps, r, { petId: PET, recordId: 'x', actorUserId: GONE, now: NOW });
      await notifyAlbumPhotoAdded(e.deps, r, { petId: GONE, mediaId: 'x', actorUserId: ANDRES, now: NOW });
      await notifyAlbumPhotoAdded(e.deps, r, { petId: PET, mediaId: 'x', actorUserId: GONE, now: NOW });
      await notifySceneChanged(e.deps, r, { householdId: HOUSEHOLD, attemptId: 'x', actorUserId: GONE, now: NOW });
      await notifyInviteAccepted(e.deps, r, { householdId: HOUSEHOLD, invitationId: 'x', memberIds: [ANDRES], actorUserId: GONE, now: NOW });
      await notifyHouseholdMemberLeft(e.deps, r, { householdId: HOUSEHOLD, membershipId: 'x', remainingIds: [ANDRES], actorUserId: GONE, now: NOW });
      await notifyPetOwnerLeft(e.deps, r, { petId: GONE, actorUserId: ANDRES, now: NOW });
      await notifyPetOwnerLeft(e.deps, r, { petId: PET, actorUserId: GONE, now: NOW });
      await notifyOwnerRequestDecided(e.deps, r, { id: 'x', petId: null, requesterUserId: ANDRES, approverSet: [] }, MARIA, NOW);
    });
    expect(await e.run((r) => r.notifications.listAll())).toEqual([]);
  });
});

describe('aviso de solicitud decidida sin solicitante', () => {
  it('avisa solo a los titulares vigentes del conjunto aprobador con el nombre de la mascota', async () => {
    engine = await ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make();
    const e = engine;
    e.setNow(NOW);
    await e.run((r) => notifyOwnerRequestDecided(e.deps, r, { id: 'e0000000-0000-4000-8000-000000000009', petId: PET, requesterUserId: null, approverSet: [ANDRES, MARIA] }, MARIA, NOW));
    const stored = await e.run((r) => r.notifications.listAll());
    expect(stored.map((n) => n.type)).toEqual(['OWNER_REQUEST_DECIDED']);
    expect(stored[0]!.params).toMatchObject({ petName: 'Argos' });
  });
});
