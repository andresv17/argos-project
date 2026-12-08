/**
 * T3318 MEDIA-1 (022, revalidacion corta de /trinity): `signedPhotoUrl` solo necesita el MIME del objeto; no debe DESCARGAR el contenido (hasta 512 KiB por llamada, amplificacion de lectura en
 * `GET /api/suggestions/config` y en el listado admin). El puerto expone `contentTypeOf` (solo metadatos) y la URL firmada conserva TTL, `null` ante fallo o ausencia de foto.
 *
 * @implements REQ-SUG22-011, NFR-ALM-002
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Storage } from '@google-cloud/storage';
import { signedPhotoUrl } from '../../../src/application/use-cases/admin-suggestion-operators-use-cases.ts';
import { GcsMediaStorageAdapter } from '../../../src/infrastructure/adapters/gcs-media-storage.adapter.ts';
import { createMediaEngines, JPEG, type MediaEngine } from '../../fixtures/media-harness.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));

const KEY = 'suggestions/operators/66666666-6666-4666-8666-666666666601/66666666-6666-4666-8666-666666666602';

describe('T3318 MEDIA-1 signedPhotoUrl sin descargar el objeto', () => {
  it('no llama a get (descarga) y firma con el MIME guardado, TTL del limite y nombre neutro', async () => {
    const e = (await createMediaEngines(null, {}))[0]!;
    open.push(e);
    await e.storage.put(KEY, JPEG(64), 'image/png');
    e.storage.operations.length = 0;
    const url = await signedPhotoUrl(e.deps, KEY);
    expect(url).toMatch(/X-Goog-Expires=300/);
    expect(e.storage.operations.some((o) => o.startsWith('get:'))).toBe(false);
    expect(e.storage.readUrlRequests.at(-1)).toMatchObject({ key: KEY, contentType: 'image/png', filename: 'foto.png', ttlSeconds: 300 });
  });
  it('null sin foto, con objeto inexistente o con el almacenamiento caido', async () => {
    const e = (await createMediaEngines(null, {}))[0]!;
    open.push(e);
    expect(await signedPhotoUrl(e.deps, null)).toBeNull();
    expect(await signedPhotoUrl(e.deps, KEY)).toBeNull();
    await e.storage.put(KEY, JPEG(64), 'image/jpeg');
    e.storage.down = true;
    expect(await signedPhotoUrl(e.deps, KEY)).toBeNull();
  });
});

describe('T3318 MEDIA-1 adaptador GCS: contentTypeOf solo lee metadatos', () => {
  const adapter = (file: object): GcsMediaStorageAdapter =>
    new GcsMediaStorageAdapter({ storage: { bucket: () => ({ file: () => file }) } as unknown as Storage, bucket: 'argos-demo-media', now: () => new Date('2026-12-04T00:00:00.000Z') });
  it('getMetadata si, download nunca', async () => {
    let downloads = 0;
    const a = adapter({ getMetadata: async () => [{ contentType: 'image/webp' }], download: async () => { downloads += 1; return [Buffer.alloc(8)]; } });
    expect(await a.contentTypeOf(KEY)).toBe('image/webp');
    expect(downloads).toBe(0);
  });
  it('objeto inexistente (404) = null; otro fallo = MediaStorageUnavailableError', async () => {
    expect(await adapter({ getMetadata: async () => { throw { code: 404, message: 'x' }; } }).contentTypeOf(KEY)).toBeNull();
    await expect(adapter({ getMetadata: async () => { throw { code: 500, message: 'secreto' }; } }).contentTypeOf(KEY)).rejects.toMatchObject({ name: 'MediaStorageUnavailableError' });
  });
});
