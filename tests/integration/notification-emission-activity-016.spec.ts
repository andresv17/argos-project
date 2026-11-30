import { afterEach, describe, expect, it } from 'vitest';
import type { NotificationRecord } from '../../src/application/ports/notification.port.ts';
import { LeaveHouseholdUseCase, InviteMemberUseCase, RespondInvitationUseCase } from '../../src/application/use-cases/household-use-cases.ts';
import { UploadMediaUseCase } from '../../src/application/use-cases/media-use-cases.ts';
import { AddVaccinationUseCase } from '../../src/application/use-cases/record-use-cases.ts';
import { RunSceneGenerationUseCase } from '../../src/application/use-cases/scene-run-use-case.ts';
import { RequestSceneGenerationUseCase, type SceneTarget } from '../../src/application/use-cases/scene-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { ANDRES, ENGINE_FACTORIES, LUCIA, MARIA, NOW, PET, cases, makeCoOwners, requestRows, usernameOf, type Engine012 } from '../fixtures/co-ownership-012.ts';
import { HOUSEHOLD, canonicalState, createHarness, ANDRES as H_ANDRES, MARIA as H_MARIA } from '../fixtures/application-harness.ts';
import { ControlledStorage, PNG } from '../fixtures/media-harness.ts';
import { sceneFixture, withScene } from '../fixtures/scene-services-fixtures.ts';
import { HOUSEHOLD_ID } from '../fixtures/share-harness.ts';

/**
 * T2241 (Feature 016, Bloque D, GH #95; PRUEBAS ROJAS hasta T2242; `/keymaker`): eventos de ACTIVIDAD (`REQ-EMI16-004`): `RECORD_CREATED`, `ALBUM_PHOTO_ADDED`, `SCENE_CHANGED`, `INVITE_ACCEPTED`,
 * `MEMBER_LEFT` y `OWNER_REQUEST_DECIDED` avisan a los demás destinatarios autorizados (una fila por destinatario) y NUNCA al autor, en la misma transacción que la mutación de origen.
 * Memoria y SQLite (PostgreSQL se omite sin `TEST_DATABASE_URL`, sin marcarse verde).
 *
 * @implements REQ-EMI16-004, REQ-EMI16-006, REQ-EMI16-011, INV-NOT16-004
 * Cubre SC-016-011
 */
let engine: Engine012 | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});

const all = (e: Engine012): Promise<NotificationRecord[]> => e.run((r) => r.notifications.listAll());
const ofType = (rows: readonly NotificationRecord[], type: string): NotificationRecord[] => rows.filter((n) => n.type === type);
const recipientsOf = (rows: readonly NotificationRecord[]): string[] => rows.map((n) => n.recipientUserId).sort();

for (const factory of ENGINE_FACTORIES) {
  describe.skipIf(!factory.enabled)(`T2241 emisión de Actividad (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (coOwner = true) => {
      engine = await factory.make();
      engine.setNow(NOW);
      if (coOwner) await makeCoOwners(engine, [MARIA]);
      return { e: engine, use: cases(engine.deps) };
    };
    const addVaccine = (deps: ApplicationDeps, actor: string) => new AddVaccinationUseCase(deps).execute(actor, PET, { vaccineName: 'Rabia', appliedAt: '2026-11-20', nextBoosterAt: '2027-11-20' }) as unknown as Promise<{ record: { id: string } }>;

    it('[SC-016-011][REQ-EMI16-004] un registro clínico avisa a los demás (una fila por destinatario, no al autor) con destino PET_RECORDS y clave por registro', async () => {
      const { e } = await boot();
      const view = await addVaccine(e.deps, ANDRES);
      const rows = ofType(await all(e), 'RECORD_CREATED');
      expect(recipientsOf(rows)).toEqual([MARIA]);
      expect(rows[0]).toMatchObject({ category: 'ACTIVITY', targetKind: 'PET_RECORDS', targetRef: PET, petId: PET, actorUserId: ANDRES, readAt: null, resolvedAt: null });
      expect(rows[0]?.dedupeKey).toBe(`RECORD_CREATED:${view.record.id}`);
      expect(rows[0]?.params).toMatchObject({ petName: expect.any(String), actorLabel: usernameOf(ANDRES) });
      await addVaccine(e.deps, MARIA); // y a la inversa: la autora no recibe el suyo, el principal sí
      const mine = ofType(await all(e), 'RECORD_CREATED').filter((n) => n.actorUserId === MARIA);
      expect(recipientsOf(mine)).toEqual([ANDRES]);
    });

    it('[SC-016-011] una foto del álbum avisa a los demás y no a quien la sube (PET_ALBUM)', async () => {
      const { e } = await boot();
      const item = await new UploadMediaUseCase(e.deps).execute(ANDRES, PET, { kind: 'PHOTO', filename: 'a.png', bytes: PNG() });
      const rows = ofType(await all(e), 'ALBUM_PHOTO_ADDED');
      expect(recipientsOf(rows)).toEqual([MARIA]);
      expect(rows[0]).toMatchObject({ category: 'ACTIVITY', targetKind: 'PET_ALBUM', targetRef: PET, petId: PET, actorUserId: ANDRES });
      expect(rows[0]?.dedupeKey).toBe(`ALBUM_PHOTO_ADDED:${item.id}`);
      expect(Object.keys(rows[0]!.params).sort()).toEqual(['actorLabel', 'petName']);
    });

    it('[SC-016-011] aceptar una invitación al hogar avisa a los miembros que ya estaban y no a quien acepta', async () => {
      const { e } = await boot(false);
      await new InviteMemberUseCase(e.deps).execute(ANDRES, HOUSEHOLD_ID, { username: usernameOf(LUCIA), roleOnJoin: 'READER' });
      await new RespondInvitationUseCase(e.deps).execute(LUCIA, HOUSEHOLD_ID, 'ACCEPT');
      const rows = ofType(await all(e), 'INVITE_ACCEPTED');
      expect(recipientsOf(rows)).toEqual([ANDRES, MARIA].sort());
      expect(rows.every((n) => n.category === 'ACTIVITY' && n.actorUserId === LUCIA && n.params['actorLabel'] === usernameOf(LUCIA))).toBe(true);
    });

    it('[SC-016-011] la salida de un miembro del hogar y la de un co-propietario avisan a los demás y no a quien sale', async () => {
      const { e, use } = await boot(true);
      await new LeaveHouseholdUseCase(e.deps).execute(MARIA, HOUSEHOLD_ID);
      let left = ofType(await all(e), 'MEMBER_LEFT');
      expect(recipientsOf(left)).toEqual([ANDRES]);
      expect(left[0]).toMatchObject({ category: 'ACTIVITY', actorUserId: MARIA });
      await use.leave(MARIA, PET);
      left = ofType(await all(e), 'MEMBER_LEFT');
      expect(left.every((n) => n.recipientUserId !== MARIA)).toBe(true);
      expect(left.length).toBeGreaterThanOrEqual(2);
    });

    it('[SC-016-011] decidir una solicitud de titulares avisa a los demás titulares y no a quien decide', async () => {
      const { e, use } = await boot(true);
      await use.request(MARIA, PET, { action: 'DELETE_PET' });
      const request = (await requestRows(e, PET)).find((x) => x['action'] === 'DELETE_PET' && x['status'] === 'PENDING')!;
      await use.reject(ANDRES, request['id'] as string);
      const rows = ofType(await all(e), 'OWNER_REQUEST_DECIDED');
      expect(recipientsOf(rows)).toEqual([MARIA]);
      expect(rows[0]).toMatchObject({ category: 'ACTIVITY', actorUserId: ANDRES, petId: PET });
    });

    it('[REQ-EMI16-006] una mutación que revierte no deja aviso de Actividad', async () => {
      const { e } = await boot();
      await expect(new AddVaccinationUseCase(e.deps).execute(ANDRES, PET, { vaccineName: '', appliedAt: 'no-es-fecha' })).rejects.toBeInstanceOf(Error);
      expect(ofType(await all(e), 'RECORD_CREATED')).toHaveLength(0);
      const before = (await all(e)).length;
      await addVaccine(e.deps, ANDRES);
      expect((await all(e)).length).toBeGreaterThan(before); // control: el éxito sí emite (rojo hoy: no hay emisión)
    });
  });
}

describe('T2241 emisión de SCENE_CHANGED (memoria, escena publicada por el worker)', () => {
  const HOUSE: SceneTarget = { kind: 'HOUSEHOLD', householdId: HOUSEHOLD.id };
  it('[SC-016-011][REQ-EMI16-004] publicar la escena del hogar avisa a los demás miembros y no a quien la pidió (HOUSEHOLD)', async () => {
    const h = createHarness(canonicalState());
    const fixture = sceneFixture();
    const storage = new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z'));
    const deps: ApplicationDeps = { ...withScene(h.deps, fixture), media: { storage, limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } } };
    await new RequestSceneGenerationUseCase(deps).execute(H_ANDRES, HOUSE, { action: 'UPDATE' }, 'b0000000-0000-4000-8000-000000000001');
    const attempt = h.uow.snapshot().sceneAttempts![0]!;
    expect(await new RunSceneGenerationUseCase(deps).execute({ sceneId: attempt.sceneId, attemptId: attempt.id }, new AbortController().signal)).toBe('PUBLISHED');
    const rows = (await deps.uow.runInTransaction((r) => r.notifications.listAll())).filter((n) => n.type === 'SCENE_CHANGED');
    expect(rows.map((n) => n.recipientUserId)).toEqual([H_MARIA]);
    expect(rows[0]).toMatchObject({ category: 'ACTIVITY', targetKind: 'HOUSEHOLD', targetRef: HOUSEHOLD.id, householdId: HOUSEHOLD.id, actorUserId: H_ANDRES });
  });
});
