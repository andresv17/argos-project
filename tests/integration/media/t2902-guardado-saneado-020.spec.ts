/**
 * T2902 / T2904 (020; ENM-004-AVA-SANEO, INV-020-003, NFR-020-003): las fotos se guardan SANEADAS (solo la orientación sobrevive) y lo no saneable es 415 sin dejar objeto, fila ni cola. Foto de la mascota (PUT avatar)
 * y álbum (solo kind PHOTO; PDF y archivos clínicos quedan intactos), sobre memoria y SQLite. La foto de hogar y la de perfil se prueban en t2904-foto-hogar-saneada-020 y t2901.
 * @implements INV-020-003, NFR-020-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import { PutAvatarUseCase } from '../../../src/application/use-cases/avatar-use-cases.ts';
import { UploadMediaUseCase } from '../../../src/application/use-cases/media-use-cases.ts';
import { readOrientation } from '../../../src/domain/images/sanitize-keeping-orientation.ts';
import { ANDRES } from '../../fixtures/application-harness.ts';
import { ARGOS, PDF, codeOf, createMediaEngines, type MediaEngine } from '../../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, contains, jpegWithExif, pngWithExif, webpWithExif } from '../../fixtures/orientation-images-020.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));
async function eachEngine(run: (engine: MediaEngine) => Promise<void>): Promise<void> {
  for (const engine of await createMediaEngines(null, {})) {
    open.push(engine);
    await run(engine);
  }
}
const storedBytes = async (e: MediaEngine): Promise<Uint8Array[]> => {
  const out: Uint8Array[] = [];
  for (const key of await e.storage.keys()) out.push((await e.storage.inner.get(key))!.bytes);
  return out;
};

describe('T2902 PutAvatar guarda SOLO bytes saneados', () => {
  it('[INV-020-003] un JPEG con GPS, serie, modelo y orientación 6 llega al almacenamiento sin metadatos y con la orientación 6; PNG con eXIf igual; WebP sin orientación', async () => {
    await eachEngine(async (e) => {
      const put = new PutAvatarUseCase(e.deps);
      for (const [original, mime, orientation] of [
        [jpegWithExif({ orientation: 6 }), 'image/jpeg', 6],
        [pngWithExif({ orientation: 3 }), 'image/png', 3],
        [webpWithExif(), 'image/webp', null],
      ] as const) {
        for (const secret of ['ZZMARCAZZ', 'ZZMODELOZZ', 'ZZSERIE123ZZ', 'ZZXMPZZ']) expect(contains(original, secret), `${e.name} fixture ${secret}`).toBe(true);
        await put.execute(ANDRES, ARGOS.id, original);
        const keys = await e.storage.keys();
        const newest = (await e.storage.inner.get(keys[keys.length - 1]!))!;
        for (const secret of SECRETS) expect(contains(newest.bytes, secret), `${e.name} ${mime} ${secret}`).toBe(false);
        expect(readOrientation(mime, newest.bytes), `${e.name} ${mime}`).toBe(orientation);
        expect(newest.contentType).toBe(mime);
      }
      expect(await e.queue()).toEqual([]);
    });
  });

  it('[INV-020-003] animado = 415 ERR-MEDIA-TYPE-NOT-ALLOWED (sin cambio); ilegible o truncado = 422 ERR-PRF21-AVATAR-IMAGE-INVALID (021 N, cabecera corrupta); el original no llega al almacenamiento ni queda fila de cola', async () => {
    await eachEngine(async (e) => {
      const put = new PutAvatarUseCase(e.deps);
      const before = await e.avatar();
      for (const bad of [pngWithExif({ animated: true }), webpWithExif(true)]) {
        expect(await codeOf(put.execute(ANDRES, ARGOS.id, bad)), e.name).toBe('ERR-MEDIA-TYPE-NOT-ALLOWED');
      }
      for (const bad of [ILLEGIBLE_JPEG, jpegWithExif().subarray(0, 40)]) {
        await expect(put.execute(ANDRES, ARGOS.id, bad), e.name).rejects.toMatchObject({ code: 'ERR-PRF21-AVATAR-IMAGE-INVALID', status: 422 });
      }
      expect([await e.storage.keys(), await e.queue(), await e.avatar()]).toEqual([[], [], before]);
      expect(e.storage.operations.filter((o) => o.startsWith('put:'))).toEqual([]);
    });
  });
});

describe('T2904 álbum: solo PHOTO se sanea; PDF y archivos clínicos quedan intactos', () => {
  it('[NFR-020-003] la foto del álbum se guarda saneada (con orientación) y su tamaño registrado es el del objeto guardado', async () => {
    await eachEngine(async (e) => {
      const original = jpegWithExif({ orientation: 8 });
      const item = await new UploadMediaUseCase(e.deps).execute(ANDRES, ARGOS.id, { kind: 'PHOTO', filename: 'p.jpg', bytes: original });
      const [stored] = await storedBytes(e);
      for (const secret of SECRETS) expect(contains(stored!, secret), `${e.name} ${secret}`).toBe(false);
      expect(readOrientation('image/jpeg', stored!)).toBe(8);
      expect([item.sizeBytes, (await e.mediaRows())[0]!.sizeBytes]).toEqual([stored!.length, stored!.length]);
      expect(stored!.length).toBeLessThan(original.length);
    });
  });

  it('[NFR-020-003] una foto ilegible o animada en el álbum = 415, sin objeto, fila ni cola', async () => {
    await eachEngine(async (e) => {
      for (const bad of [ILLEGIBLE_JPEG, pngWithExif({ animated: true })]) {
        expect(await codeOf(new UploadMediaUseCase(e.deps).execute(ANDRES, ARGOS.id, { kind: 'PHOTO', filename: 'x.jpg', bytes: bad })), e.name).toBe('ERR-MEDIA-TYPE-NOT-ALLOWED');
      }
      expect([await e.mediaRows(), await e.queue(), await e.storage.keys()]).toEqual([[], [], []]);
    });
  });

  it('[NFR-020-003] los archivos clínicos (FILE) y el PDF no se tocan: los bytes guardados son EXACTAMENTE los subidos', async () => {
    await eachEngine(async (e) => {
      const withGps = jpegWithExif({ orientation: 6 });
      const pdf = PDF(200);
      await new UploadMediaUseCase(e.deps).execute(ANDRES, ARGOS.id, { kind: 'FILE', filename: 'a.jpg', bytes: withGps });
      await new UploadMediaUseCase(e.deps).execute(ANDRES, ARGOS.id, { kind: 'FILE', filename: 'a.pdf', bytes: pdf });
      const stored = await storedBytes(e);
      expect(stored.map((b) => [...b])).toEqual(expect.arrayContaining([[...withGps], [...pdf]]));
      expect(stored).toHaveLength(2);
    });
  });
});
