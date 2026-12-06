/**
 * T2953 (021, Bloque C, D3; D-E 6) pruebas ROJAS del clasificador de `errores_de_almacenamiento` en `FORBIDDEN` u `OTRO` de `scripts/sanitize-stored-images.ts`, con almacenamiento falso y SIN tocar datos reales:
 *  - cada error de almacenamiento se clasifica solo en dos categorias y el desglose SUMA el total (EDGE-021-007); el adaptador GCS marca `FORBIDDEN` solo ante un 403 y descarta el resto del error;
 *  - ninguna salida (log, informe, acta Markdown) contiene mensaje del proveedor, ruta ni nombre de objeto, ni EXIF ni coordenadas (INV-021-003, EDGE-021-007, EDGE-021-010);
 *  - el dry-run no llama `put` ni `delete` (EDGE-021-008) y las ilegibles se listan por alcance + id sin tocarlas (EDGE-021-011);
 *  - el apply es reanudable e idempotente: tras una caida a mitad, relanzar converge y el segundo dry-run da `a_sanear = 0` (EDGE-021-013);
 *  - `--apply` exige `--confirm-irreversible` (EDGE-021-009).
 *
 * @implements REQ-FOT21-002, REQ-FOT21-004, REQ-SAN21-002, INV-021-003, EDGE-021-007, EDGE-021-008, EDGE-021-009, EDGE-021-010, EDGE-021-011, EDGE-021-013
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { Storage } from '@google-cloud/storage';
import { formatActa, formatReport, parseArgs, runSanitization, type SanitizeOptions, type StoredMediaCatalog } from '../../../scripts/sanitize-stored-images.ts';
import { MediaStorageUnavailableError } from '../../../src/application/ports/media-storage.port.ts';
import { SanitizeStoredMediaUseCase, type StoredMediaTarget } from '../../../src/application/use-cases/sanitize-stored-media-use-cases.ts';
import { GcsMediaStorageAdapter } from '../../../src/infrastructure/adapters/gcs-media-storage.adapter.ts';
import { ARGOS, createMediaEngines, type MediaEngine } from '../../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, jpegWithExif } from '../../fixtures/orientation-images-020.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));

const PHOTOS = [1, 2, 3, 4].map((n) => `66666666-6666-4666-8666-6666666666${String(20 + n)}`);
const ILLEGIBLE = '66666666-6666-4666-8666-666666666630';
const KEY = (id: string): string => `pets/${ARGOS.id}/photos/${id}`;

async function setup(): Promise<{ e: MediaEngine; catalog: StoredMediaCatalog; useCase: SanitizeStoredMediaUseCase }> {
  const e = (await createMediaEngines(null, {}))[0]!;
  open.push(e);
  const targets: StoredMediaTarget[] = [];
  for (const [id, bytes] of [...PHOTOS.map((p) => [p, jpegWithExif({ orientation: 6 })] as const), [ILLEGIBLE, ILLEGIBLE_JPEG] as const]) {
    await e.storage.put(KEY(id), bytes, 'image/jpeg');
    await e.run((r) => r.media.insert({ id, petId: ARGOS.id, kind: 'PHOTO', mime: 'image/jpeg', sizeBytes: bytes.length, originalName: 'f.jpg', createdAt: '2026-11-18T10:00:00.000Z' }));
    targets.push({ scope: 'ALBUM_PHOTO', ownerId: ARGOS.id, mediaId: id });
  }
  e.storage.operations.length = 0;
  const catalog: StoredMediaCatalog = {
    next: async (scope, after, limit) => (scope === 'ALBUM_PHOTO' ? targets.filter((t) => after === null || t.mediaId! > after).slice(0, limit).map((t) => ({ ...t, cursor: t.mediaId! })) : []),
  };
  return { e, catalog, useCase: new SanitizeStoredMediaUseCase(e.deps) };
}
const options = (over: Partial<SanitizeOptions> = {}): SanitizeOptions => ({ scopes: ['ALBUM_PHOTO'], dryRun: true, after: null, batch: 2, pauseMs: 0, ...over });
const quiet = (logs: string[] = []) => ({ sleep: async () => undefined, log: (line: string) => void logs.push(line) });

describe('T2953 adaptador GCS: el motivo FORBIDDEN sale solo de un 403 y el resto del error se descarta (C-7)', () => {
  const adapterThrowing = (error: unknown): GcsMediaStorageAdapter =>
    new GcsMediaStorageAdapter({
      storage: { bucket: () => ({ file: () => ({ getMetadata: async () => { throw error; }, save: async () => { throw error; } }) }) } as unknown as Storage,
      bucket: 'argos-demo-media',
      now: () => new Date('2026-12-04T00:00:00.000Z'),
    });
  const KEY_OK = 'pets/66666666-6666-4666-8666-666666666666/photos/66666666-6666-4666-8666-666666666611';
  it.each([
    [{ code: 403, message: 'Caller does not have storage.objects.get access to the bucket secreto' }, 'FORBIDDEN'],
    [{ code: '403', message: 'x' }, 'FORBIDDEN'],
    [{ response: { status: 403 }, message: 'x' }, 'FORBIDDEN'],
    [{ code: 500, message: 'x' }, 'OTRO'],
    [{ code: 'ECONNRESET', message: 'x' }, 'OTRO'],
    [new Error('sin codigo'), 'OTRO'],
  ])('error %# del SDK -> reason %s, sin mensaje', async (raw, reason) => {
    const failure = await adapterThrowing(raw).get(KEY_OK).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(MediaStorageUnavailableError);
    expect((failure as MediaStorageUnavailableError).reason).toBe(reason);
    expect(JSON.stringify(failure) + String((failure as Error).message)).not.toMatch(/secreto|storage\.objects|sin codigo/);
  });
});

describe('T2953 clasificador FORBIDDEN | OTRO en el script', () => {
  it('[EDGE-021-007] mezcla de errores: cada uno cae en FORBIDDEN u OTRO y el desglose suma errores_de_almacenamiento; un error no clasificable (sin codigo ERR) va a otros_errores sin imprimirse', async () => {
    const { e, catalog, useCase } = await setup();
    let call = 0;
    const original = e.storage.get.bind(e.storage);
    e.storage.get = async (key: string) => {
      call += 1;
      if (call === 1 || call === 3) throw new MediaStorageUnavailableError('get', 'FORBIDDEN');
      if (call === 2) throw new MediaStorageUnavailableError('get');
      if (call === 4) throw Object.assign(new Error(`fallo raro en ${key} SECRETO-PROVEEDOR`), { code: 'ERR-OTRA-COSA' });
      return original(key);
    };
    const logs: string[] = [];
    const report = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet(logs));
    const c = report.counters;
    expect(c.errores_de_almacenamiento).toBe(3);
    expect([c.almacenamiento_forbidden, c.almacenamiento_otro]).toEqual([2, 1]);
    expect(c.almacenamiento_forbidden + c.almacenamiento_otro).toBe(c.errores_de_almacenamiento);
    expect(c.otros_errores).toBe(1);
    const text = [...logs, ...formatReport(report, true), ...formatActa(report, true)].join('\n');
    expect(text).not.toMatch(/SECRETO-PROVEEDOR|pets\/|photos\/|\.jpg|Exif|GPS/);
    for (const secret of SECRETS) expect(text).not.toContain(secret);
  });

  it('[EDGE-021-007] almacenamiento caido por completo (sin motivo): todos van a OTRO y la suma coincide', async () => {
    const { e, catalog, useCase } = await setup();
    e.storage.down = true;
    const report = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet());
    expect(report.counters).toMatchObject({ procesadas: 5, errores_de_almacenamiento: 5, almacenamiento_forbidden: 0, almacenamiento_otro: 5 });
  });

  it('[EDGE-021-007] almacenamiento prohibido (403 simulado en todo): todos van a FORBIDDEN', async () => {
    const { e, catalog, useCase } = await setup();
    e.storage.down = true;
    e.storage.reason = 'FORBIDDEN';
    const report = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet());
    expect(report.counters).toMatchObject({ errores_de_almacenamiento: 5, almacenamiento_forbidden: 5, almacenamiento_otro: 0 });
  });

  it('[EDGE-021-008] el dry-run no llama put ni delete aunque ambos fallarian, y las ilegibles se listan por alcance + id sin tocarlas [EDGE-021-011]', async () => {
    const { e, catalog, useCase } = await setup();
    e.storage.failing = new Set(['put', 'delete']);
    const report = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet());
    expect(e.storage.operations.filter((o) => o.startsWith('put:') || o.startsWith('delete:'))).toEqual([]);
    expect(report.counters).toMatchObject({ procesadas: 5, a_sanear: 4, ilegibles: 1, errores_de_almacenamiento: 0, otros_errores: 0 });
    expect(report.unreadable).toEqual([{ scope: 'ALBUM_PHOTO', id: ILLEGIBLE }]);
    expect((await e.storage.inner.get(KEY(ILLEGIBLE)))!.bytes).toEqual(ILLEGIBLE_JPEG);
  });

  it('[EDGE-021-013][REQ-FOT21-004] apply interrumpido (la escritura falla desde la 3.a) y relanzado con --after converge; el segundo dry-run da a_sanear = 0 y las ilegibles quedan intactas', async () => {
    const { e, catalog, useCase } = await setup();
    let puts = 0;
    const originalPut = e.storage.put.bind(e.storage);
    e.storage.put = async (key: string, bytes: Uint8Array, mime: string) => {
      puts += 1;
      if (puts >= 3) throw new MediaStorageUnavailableError('put', 'FORBIDDEN');
      return originalPut(key, bytes, mime);
    };
    const first = await runSanitization(catalog, useCase, options({ dryRun: false, batch: 10 }), quiet());
    expect(first.counters).toMatchObject({ saneadas: 2, errores_de_almacenamiento: 2, almacenamiento_forbidden: 2, ilegibles: 1 });
    e.storage.put = originalPut;
    const resumed = await runSanitization(catalog, useCase, options({ dryRun: false, batch: 10, after: PHOTOS[1]! }), quiet());
    expect(resumed.counters).toMatchObject({ saneadas: 2, errores_de_almacenamiento: 0, ilegibles: 1 });
    const check = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet());
    expect(check.counters).toMatchObject({ procesadas: 5, a_sanear: 0, ya_saneadas: 4, ilegibles: 1, errores_de_almacenamiento: 0 });
    expect((await e.storage.inner.get(KEY(ILLEGIBLE)))!.bytes).toEqual(ILLEGIBLE_JPEG);
    for (const id of PHOTOS) for (const secret of SECRETS) expect(Buffer.from((await e.storage.inner.get(KEY(id)))!.bytes).includes(Buffer.from(secret)), secret).toBe(false);
  });

  it('[REQ-FOT21-002] el acta Markdown trae TODOS los contadores (incluidos otros_errores y el desglose) y solo contadores y UUID', async () => {
    const { catalog, useCase } = await setup();
    const report = await runSanitization(catalog, useCase, options({ batch: 10 }), quiet());
    const acta = formatActa(report, true).join('\n');
    for (const name of Object.keys(report.counters)) expect(acta, name).toContain(name);
    expect(acta).toMatch(/^# /m);
    expect(acta).toContain(ILLEGIBLE);
    expect(acta).not.toMatch(/pets\/|photos\/|\.jpg|https?:|Exif|GPS/i);
    expect(acta).toMatch(/dry-run/i);
  });

  it('[EDGE-021-009] --apply exige --confirm-irreversible; sin el, el script no inicia', () => {
    expect(parseArgs(['--apply']).ok).toBe(false);
    expect(parseArgs(['--apply', '--confirm-irreversible']).ok).toBe(true);
    expect(parseArgs([])).toMatchObject({ ok: true, options: { dryRun: true } });
  });
});
