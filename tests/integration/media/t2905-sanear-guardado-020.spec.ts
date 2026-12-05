/**
 * T2905 (020; ENM-004-AVA-SANEO §3, NFR-020-003, INV-020-003): `SanitizeStoredMediaUseCase` sobre lo ya guardado, en memoria y SQLite: foto de mascota y de perfil (objeto nuevo + versión +1 + cola DELETE de la vieja),
 * foto de hogar y de álbum PHOTO (misma clave, tamaño actualizado), idempotente por punto fijo, `dryRun` sin escribir, ilegibles listados sin borrar, PDF y archivos clínicos intactos, carrera con un PUT concurrente y
 * resultado sin valores EXIF.
 * @implements NFR-020-003, INV-020-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import { SanitizeStoredMediaUseCase, type StoredMediaTarget } from '../../../src/application/use-cases/sanitize-stored-media-use-cases.ts';
import { readOrientation } from '../../../src/domain/images/sanitize-keeping-orientation.ts';
import { ANDRES, HOUSEHOLD } from '../../fixtures/application-harness.ts';
import { ARGOS, PDF, createMediaEngines, type MediaEngine } from '../../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, contains, jpegWithExif, pngWithExif } from '../../fixtures/orientation-images-020.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));
async function eachEngine(run: (engine: MediaEngine) => Promise<void>): Promise<void> {
  for (const engine of await createMediaEngines(null, {})) {
    open.push(engine);
    await run(engine);
  }
}
const OBJ = '66666666-6666-4666-8666-666666666601';
const PHOTO_ID = '66666666-6666-4666-8666-666666666602';
const HOME_OBJ = '66666666-6666-4666-8666-666666666603';

/** Siembra una imagen LEGADA (original sin sanear) en cada alcance y devuelve los objetivos. */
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
const allBytes = async (e: MediaEngine): Promise<Uint8Array[]> => {
  const out: Uint8Array[] = [];
  for (const prefix of ['pets/', 'users/', 'households/']) for (const key of await e.storage.keys(prefix)) out.push((await e.storage.inner.get(key))!.bytes);
  return out;
};

describe('T2905 SanitizeStoredMediaUseCase', () => {
  it('[NFR-020-003] sanea los cuatro alcances: sin GPS/serie y con la orientación 6; mascota y perfil con objeto nuevo y versión +1, hogar y álbum en la misma clave con tamaño actualizado; la clave vieja se borra', async () => {
    await eachEngine(async (e) => {
      const original = jpegWithExif({ orientation: 6 });
      const targets = await seed(e, original);
      const useCase = new SanitizeStoredMediaUseCase(e.deps);
      const petVersionBefore = (await e.avatar())!.version;
      for (const [name, target] of Object.entries(targets)) {
        const result = await useCase.execute(target, { dryRun: false });
        expect([e.name, name, result.outcome]).toEqual([e.name, name, 'SANITIZED']);
        expect(result.savedBytes).toBeGreaterThan(0);
        expect(Object.keys(result).sort()).toEqual(['outcome', 'savedBytes']);
      }
      for (const bytes of await allBytes(e)) {
        for (const secret of SECRETS) expect(contains(bytes, secret), `${e.name} ${secret}`).toBe(false);
        expect(readOrientation('image/jpeg', bytes)).toBe(6);
      }
      const after = await e.avatar();
      expect([after!.version, after!.objectId === OBJ]).toEqual([petVersionBefore + 1, false]);
      expect(await e.storage.keys('pets/' + ARGOS.id + '/avatar/')).toHaveLength(1);
      expect(await e.storage.keys('users/')).toHaveLength(1);
      const sizes = [(await e.mediaRows(ARGOS.id))[0]!.sizeBytes, (await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!.sizeBytes];
      expect(sizes.every((s) => s < original.length)).toBe(true);
      expect((await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!.objectId).toBe(HOME_OBJ);
      expect(await e.queue()).toEqual([]);
    });
  });

  it('[NFR-020-003] idempotente: una segunda pasada deja todo CLEAN y no escribe ni cambia la versión', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, jpegWithExif({ orientation: 3 }));
      const useCase = new SanitizeStoredMediaUseCase(e.deps);
      for (const target of Object.values(targets)) await useCase.execute(target, { dryRun: false });
      const version = (await e.avatar())!.version;
      const puts = e.storage.operations.filter((o) => o.startsWith('put:')).length;
      for (const target of Object.values(targets)) expect((await useCase.execute(target, { dryRun: false })).outcome).toBe('CLEAN');
      expect([(await e.avatar())!.version, e.storage.operations.filter((o) => o.startsWith('put:')).length]).toEqual([version, puts]);
    });
  });

  it('[NFR-020-003] dryRun informa WOULD_SANITIZE y no escribe nada (ni objeto, ni fila, ni cola, ni versión)', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, jpegWithExif({ orientation: 6 }));
      const before = [(await e.avatar())!.version, e.storage.operations.filter((o) => o.startsWith('put:')).length, JSON.stringify(await e.mediaRows())];
      const useCase = new SanitizeStoredMediaUseCase(e.deps);
      for (const target of Object.values(targets)) expect((await useCase.execute(target, { dryRun: true })).outcome).toBe('WOULD_SANITIZE');
      expect([(await e.avatar())!.version, e.storage.operations.filter((o) => o.startsWith('put:')).length, JSON.stringify(await e.mediaRows())]).toEqual(before);
      expect(await e.queue()).toEqual([]);
    });
  });

  it('[NFR-020-003] ilegible o animada: UNREADABLE y NO se borra ni se sustituye; sin imagen: MISSING; el PDF/FILE del álbum no es objetivo (MISSING)', async () => {
    await eachEngine(async (e) => {
      const targets = await seed(e, ILLEGIBLE_JPEG);
      const useCase = new SanitizeStoredMediaUseCase(e.deps);
      const keysBefore = await e.storage.keys('pets/');
      for (const target of Object.values(targets)) expect((await useCase.execute(target, { dryRun: false })).outcome).toBe('UNREADABLE');
      expect(await e.storage.keys('pets/')).toEqual(keysBefore);
      await e.storage.put(`pets/${ARGOS.id}/files/${PHOTO_ID}`, PDF(), 'application/pdf');
      await e.run((r) => r.media.insert({ id: '66666666-6666-4666-8666-666666666699', petId: ARGOS.id, kind: 'FILE', mime: 'application/pdf', sizeBytes: 64, originalName: 'a.pdf', createdAt: '2026-11-18T10:00:00.000Z' }));
      expect((await useCase.execute({ scope: 'ALBUM_PHOTO', ownerId: ARGOS.id, mediaId: '66666666-6666-4666-8666-666666666699' }, { dryRun: false })).outcome).toBe('MISSING');
      expect((await useCase.execute({ scope: 'PET_AVATAR', ownerId: '99999999-9999-4999-8999-999999999999' }, { dryRun: false })).outcome).toBe('MISSING');
    });
  });

  it('[NFR-020-003] carrera: si la mascota recibe un PUT nuevo mientras se sanea, gana el PUT: CHANGED, el objeto subido se descarta y no queda huérfano', async () => {
    await eachEngine(async (e) => {
      await seed(e, pngWithExif({ orientation: 6 }));
      const NEW = '66666666-6666-4666-8666-666666666650';
      e.storage.beforePut = async () => {
        e.storage.beforePut = null;
        await e.run((r) => r.pets.replaceAvatar(ARGOS.id, NEW, null));
      };
      const result = await new SanitizeStoredMediaUseCase(e.deps).execute({ scope: 'PET_AVATAR', ownerId: ARGOS.id }, { dryRun: false });
      expect(result.outcome).toBe('CHANGED');
      expect((await e.avatar())!.objectId).toBe(NEW);
      expect((await e.storage.keys('pets/' + ARGOS.id + '/avatar/')).filter((k) => !k.endsWith(OBJ))).toEqual([]);
      expect(await e.queue()).toEqual([]);
    });
  });
  it('[NFR-020-003] H-02: si la transaccion falla tras el put (hogar y album), el objeto vuelve al original, size_bytes no se desfasa, el error es reintentable y el reintento sanea bien', async () => {
    await eachEngine(async (e) => {
      const original = jpegWithExif({ orientation: 6 });
      const targets = await seed(e, original);
      const real = e.deps.uow;
      for (const name of ['home', 'album'] as const) {
        let calls = 0;
        const flaky = { ...e.deps, uow: { ...real, runInTransaction: (fn: never) => (++calls === 2 ? Promise.reject(new Error('fallo simulado de transaccion')) : real.runInTransaction(fn)) } } as unknown as typeof e.deps;
        await expect(new SanitizeStoredMediaUseCase(flaky).execute(targets[name], { dryRun: false })).rejects.toThrow('fallo simulado');
        const size = name === 'home' ? (await e.run((r) => r.scenes.findHouseholdPhoto(HOUSEHOLD.id)))!.sizeBytes : (await e.mediaRows(ARGOS.id))[0]!.sizeBytes;
        const key = name === 'home' ? `households/${HOUSEHOLD.id}/photo/${HOME_OBJ}` : `pets/${ARGOS.id}/photos/${PHOTO_ID}`;
        expect([e.name, name, (await e.storage.inner.get(key))!.bytes.length]).toEqual([e.name, name, size]);
        const retry = await new SanitizeStoredMediaUseCase(e.deps).execute(targets[name], { dryRun: false });
        expect([name, retry.outcome]).toEqual([name, 'SANITIZED']);
      }
    });
  });
});
