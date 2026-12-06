/**
 * 021 (cobertura de ramas reales de `SanitizeStoredMediaUseCase`): almacenamiento sin configurar, objeto ausente, bytes no saneables (PDF/texto) en una ranura de imagen, propietarios inexistentes, fallo de `put` con motivo
 * saneado (`storageReason`), carreras de foto de hogar, de álbum y de foto de perfil (gana el usuario: CHANGED y el objeto subido no sobrevive) y restauración fallida tras un fallo de transacción (H-02, reintentable).
 * @implements NFR-020-003, INV-020-003, REQ-FOT21-002, INV-GCS-002
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SanitizeStoredMediaUseCase, type StoredMediaTarget } from '../../../src/application/use-cases/sanitize-stored-media-use-cases.ts';
import { ANDRES, HOUSEHOLD } from '../../fixtures/application-harness.ts';
import { ARGOS, PDF, createMediaEngines, text, type MediaEngine } from '../../fixtures/media-harness.ts';
import { jpegWithExif } from '../../fixtures/orientation-images-020.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));
async function eachEngine(run: (engine: MediaEngine) => Promise<void>): Promise<void> {
  for (const engine of await createMediaEngines(null, {})) {
    open.push(engine);
    await run(engine);
  }
}
const OBJ = '66666666-6666-4666-8666-666666666701';
const PHOTO_ID = '66666666-6666-4666-8666-666666666702';
const HOME_OBJ = '66666666-6666-4666-8666-666666666703';
const NEW_OBJ = '66666666-6666-4666-8666-666666666750';
const UNKNOWN = '99999999-9999-4999-8999-999999999999';

async function seed(e: MediaEngine, bytes: Uint8Array): Promise<Record<'pet' | 'user' | 'home' | 'album', StoredMediaTarget>> {
  await e.storage.put(`pets/${ARGOS.id}/avatar/${OBJ}`, bytes, 'image/jpeg');
  await e.run((r) => r.pets.replaceAvatar(ARGOS.id, OBJ, null));
  await e.storage.put(`users/${ANDRES}/avatar/${OBJ}`, bytes, 'image/jpeg');
  await e.run((r) => r.users.replaceAvatar(ANDRES, OBJ, null));
  await e.storage.put(`households/${HOUSEHOLD.id}/photo/${HOME_OBJ}`, bytes, 'image/jpeg');
  e.seedHouseholdPhoto({ householdId: HOUSEHOLD.id, objectId: HOME_OBJ, sizeBytes: bytes.length, uploadedByUserId: ANDRES });
  await e.storage.put(`pets/${ARGOS.id}/photos/${PHOTO_ID}`, bytes, 'image/jpeg');
  await e.run((r) => r.media.insert({ id: PHOTO_ID, petId: ARGOS.id, kind: 'PHOTO', mime: 'image/jpeg', sizeBytes: bytes.length, originalName: 'foto.jpg', createdAt: '2026-11-18T10:00:00.000Z' }));
  return {
    pet: { scope: 'PET_AVATAR', ownerId: ARGOS.id },
    user: { scope: 'USER_AVATAR', ownerId: ANDRES },
    home: { scope: 'HOUSEHOLD_PHOTO', ownerId: HOUSEHOLD.id },
    album: { scope: 'ALBUM_PHOTO', ownerId: ARGOS.id, mediaId: PHOTO_ID },
  };
}

describe('SanitizeStoredMediaUseCase: ramas de error y bordes (021)', () => {
  it('sin almacenamiento de medios configurado lanza un error explícito y no toca nada', async () => {
    await eachEngine(async (e) => {
      const deps = { ...e.deps, media: undefined } as unknown as typeof e.deps;
      await expect(new SanitizeStoredMediaUseCase(deps).execute({ scope: 'PET_AVATAR', ownerId: ARGOS.id }, { dryRun: false })).rejects.toThrow('El almacenamiento de medios no está configurado.');
      expect(e.storage.operations).toEqual([]);
    });
  });

  it('la fila apunta a un objeto que ya no existe en el almacenamiento: MISSING, sin escribir ni encolar', async () => {
    await eachEngine(async (e) => {
      await e.run((r) => r.pets.replaceAvatar(ARGOS.id, OBJ, null));
      const result = await new SanitizeStoredMediaUseCase(e.deps).execute({ scope: 'PET_AVATAR', ownerId: ARGOS.id }, { dryRun: false });
      expect(result).toEqual({ outcome: 'MISSING', savedBytes: 0 });
      expect(e.storage.operations.filter((o) => o.startsWith('put:'))).toEqual([]);
      expect(await e.queue()).toEqual([]);
    });
  });

  it('bytes que no son imagen (PDF o texto) en una ranura de imagen: UNREADABLE y el objeto queda idéntico', async () => {
    await eachEngine(async (e) => {
      await seed(e, jpegWithExif({ orientation: 6 }));
      for (const bytes of [PDF(), text('no soy una imagen')]) {
        await e.storage.inner.put(`pets/${ARGOS.id}/avatar/${OBJ}`, bytes, 'image/jpeg');
        const key = `pets/${ARGOS.id}/avatar/${OBJ}`;
        const result = await new SanitizeStoredMediaUseCase(e.deps).execute({ scope: 'PET_AVATAR', ownerId: ARGOS.id }, { dryRun: false });
        expect([e.name, result]).toEqual([e.name, { outcome: 'UNREADABLE', savedBytes: 0 }]);
        expect(Array.from((await e.storage.inner.get(key))!.bytes)).toEqual(Array.from(bytes));
      }
    });
  });

  it('propietarios inexistentes o álbum sin mediaId: MISSING en cada alcance', async () => {
    await eachEngine(async (e) => {
      const useCase = new SanitizeStoredMediaUseCase(e.deps);
      const targets: StoredMediaTarget[] = [
        { scope: 'USER_AVATAR', ownerId: UNKNOWN },
        { scope: 'HOUSEHOLD_PHOTO', ownerId: UNKNOWN },
        { scope: 'ALBUM_PHOTO', ownerId: ARGOS.id },
        { scope: 'ALBUM_PHOTO', ownerId: ARGOS.id, mediaId: UNKNOWN },
      ];
      for (const target of targets) expect([target.scope, await useCase.execute(target, { dryRun: false })]).toEqual([target.scope, { outcome: 'MISSING', savedBytes: 0 }]);
    });
  });

  it('fallo de put en los cuatro alcances: el error conserva solo el motivo saneado (storageReason no enumerable) y el original no cambia', async () => {
    await eachEngine(async (e) => {
      const original = jpegWithExif({ orientation: 6 });
      const targets = await seed(e, original);
      for (const reason of ['FORBIDDEN', 'OTRO'] as const) {
        e.storage.reason = reason;
        e.storage.failing = new Set(['put']);
        for (const [name, target] of Object.entries(targets)) {
          const error = await new SanitizeStoredMediaUseCase(e.deps).execute(target, { dryRun: false }).then(
            () => null,
            (caught: unknown) => caught as object,
          );
          expect([e.name, name, error !== null]).toEqual([e.name, name, true]);
          const descriptor = Object.getOwnPropertyDescriptor(error!, 'storageReason');
          expect([e.name, name, descriptor?.value, descriptor?.enumerable]).toEqual([e.name, name, reason, false]);
          expect(JSON.stringify(error)).not.toContain(reason);
        }
      }
      e.storage.failing = new Set();
      expect(Array.from((await e.storage.inner.get(`households/${HOUSEHOLD.id}/photo/${HOME_OBJ}`))!.bytes)).toEqual(Array.from(original));
      expect(Array.from((await e.storage.inner.get(`pets/${ARGOS.id}/photos/${PHOTO_ID}`))!.bytes)).toEqual(Array.from(original));
    });
  });

  it('carrera en foto de hogar: otra foto la reemplaza durante el saneo, CHANGED y la fila nueva no se pisa', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, jpegWithExif({ orientation: 6 }));
      e.storage.beforePut = async () => {
        e.storage.beforePut = null;
        const photo = (await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!;
        await e.run((r) => r.scenes.putHouseholdPhoto({ ...photo, objectId: NEW_OBJ }));
      };
      const result = await new SanitizeStoredMediaUseCase(e.deps).execute(targets.home, { dryRun: false });
      expect([e.name, result]).toEqual([e.name, { outcome: 'CHANGED', savedBytes: 0 }]);
      expect((await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!.objectId).toBe(NEW_OBJ);
    });
  });

  it('carrera en álbum: la foto se borra durante el saneo, CHANGED y el objeto reescrito se descarta (no queda huérfano)', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, jpegWithExif({ orientation: 6 }));
      e.storage.beforePut = async () => {
        e.storage.beforePut = null;
        await e.run((r) => r.media.remove(ARGOS.id, PHOTO_ID));
      };
      const result = await new SanitizeStoredMediaUseCase(e.deps).execute(targets.album, { dryRun: false });
      expect([e.name, result]).toEqual([e.name, { outcome: 'CHANGED', savedBytes: 0 }]);
      expect(await e.mediaRows(ARGOS.id)).toEqual([]);
      expect(await e.storage.keys(`pets/${ARGOS.id}/photos/`)).toEqual([]);
      expect(await e.queue()).toEqual([]);
    });
  });

  it('carrera en foto de perfil: un PUT nuevo gana, CHANGED y el objeto subido por el saneo se descarta', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, jpegWithExif({ orientation: 6 }));
      e.storage.beforePut = async () => {
        e.storage.beforePut = null;
        await e.run((r) => r.users.replaceAvatar(ANDRES, NEW_OBJ, null));
      };
      const result = await new SanitizeStoredMediaUseCase(e.deps).execute(targets.user, { dryRun: false });
      expect([e.name, result]).toEqual([e.name, { outcome: 'CHANGED', savedBytes: 0 }]);
      expect((await e.run((r) => r.users.findAvatar(ANDRES)))!.objectId).toBe(NEW_OBJ);
      expect((await e.storage.keys(`users/${ANDRES}/avatar/`)).filter((k) => !k.endsWith(OBJ))).toEqual([]);
      expect(await e.queue()).toEqual([]);
    });
  });

  it('H-02: si falla la transacción y tampoco se puede restaurar el original, el error original se propaga igual (reintentable) y no se pierde la fila', async () => {
    await eachEngine(async (e) => {
      const original = jpegWithExif({ orientation: 6 });
      const targets = await seed(e, original);
      const real = e.deps.uow;
      let calls = 0;
      const flaky = {
        ...e.deps,
        uow: {
          ...real,
          runInTransaction: (fn: never) => {
            if (++calls === 2) {
              e.storage.failing = new Set(['put']);
              return Promise.reject(new Error('fallo simulado de transaccion'));
            }
            return real.runInTransaction(fn);
          },
        },
      } as unknown as typeof e.deps;
      await expect(new SanitizeStoredMediaUseCase(flaky).execute(targets.home, { dryRun: false })).rejects.toThrow('fallo simulado de transaccion');
      e.storage.failing = new Set();
      const row = (await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!;
      expect([row.objectId, row.sizeBytes]).toEqual([HOME_OBJ, original.length]);
      const retry = await new SanitizeStoredMediaUseCase(e.deps).execute(targets.home, { dryRun: false });
      expect(retry.outcome).toBe('CLEAN');
    });
  });
});
