import { describe, expect, it } from 'vitest';
import { PutHouseholdPhotoUseCase } from '../../src/application/use-cases/scene-photo-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { readOrientation } from '../../src/domain/images/sanitize-keeping-orientation.ts';
import { DomainError as DomainErrorV31 } from '../../src/generated/v31/index.ts';
import { ANDRES, HOUSEHOLD, canonicalState, createHarness } from '../fixtures/application-harness.ts';
import { ControlledStorage } from '../fixtures/media-harness.ts';
import { sceneFixture, withScene } from '../fixtures/scene-services-fixtures.ts';
import { ILLEGIBLE_JPEG, SECRETS, contains, jpegWithExif, pngWithExif } from '../fixtures/orientation-images-020.ts';

/**
 * T2904 (020; ENM-004-AVA-SANEO, NFR-020-003): la foto del hogar se guarda saneada (solo la orientación sobrevive); lo no saneable es 415 sin objeto ni fila; el tamaño registrado es el del objeto guardado.
 * @implements NFR-020-003
 */
const NOW = '2026-11-05T12:00:00.000Z';
function setup() {
  const h = createHarness(canonicalState());
  const storage = new ControlledStorage(() => new Date(NOW));
  const deps: ApplicationDeps = { ...withScene(h.deps, sceneFixture({})), media: { storage, limits: { maxBytes: 10_485_760, maxBytesPerOwner: 1_073_741_824, maxConcurrentUploads: 4, signedUrlTtlSeconds: 300 } } };
  return { h, storage, put: new PutHouseholdPhotoUseCase(deps) };
}
const codeOf = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    if (error instanceof DomainErrorV31) return error.code;
    throw error;
  }
};

describe('T2904 foto del hogar saneada al guardar', () => {
  it('JPEG con GPS/serie/orientación 6 y PNG con eXIf: se guarda sin metadatos y con la orientación; sizeBytes = bytes guardados', async () => {
    for (const [original, mime, orientation] of [
      [jpegWithExif({ orientation: 6 }), 'image/jpeg', 6],
      [pngWithExif({ orientation: 2 }), 'image/png', 2],
    ] as const) {
      const t = setup();
      for (const secret of SECRETS) expect(contains(original, secret), secret).toBe(true);
      const view = await t.put.execute(ANDRES, HOUSEHOLD.id, original);
      const [key] = await t.storage.keys('households/');
      const stored = (await t.storage.inner.get(key!))!;
      for (const secret of SECRETS) expect(contains(stored.bytes, secret), `${mime} ${secret}`).toBe(false);
      expect(readOrientation(mime, stored.bytes)).toBe(orientation);
      expect([view.sizeBytes, t.h.uow.snapshot().householdPhotos?.[0]?.['sizeBytes']]).toEqual([stored.bytes.length, stored.bytes.length]);
    }
  });

  it('ilegible o animada: 415 ERR-MEDIA-TYPE-NOT-ALLOWED, sin objeto, sin fila y sin cola', async () => {
    const t = setup();
    for (const bad of [ILLEGIBLE_JPEG, pngWithExif({ animated: true })]) expect(await codeOf(t.put.execute(ANDRES, HOUSEHOLD.id, bad))).toBe('ERR-MEDIA-TYPE-NOT-ALLOWED');
    expect([await t.storage.keys('households/'), t.h.uow.snapshot().householdPhotos ?? [], t.h.uow.snapshot().mediaQueue]).toEqual([[], [], []]);
  });
});
