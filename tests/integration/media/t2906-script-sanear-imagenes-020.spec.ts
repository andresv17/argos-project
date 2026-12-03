/**
 * T2906 (020; NFR-020-003): `scripts/sanitize-stored-images.ts` con almacenamiento falso y SIN tocar datos reales: argumentos (dry-run por defecto; `--apply` exige confirmación), recorrido por lotes con cursor y pausa,
 * contadores sin valores EXIF, ilegibles listados sin borrar, idempotencia (segunda pasada = todo ya saneado), reanudación con `--after` y catálogo SQL de solo lectura.
 * @implements NFR-020-003, INV-020-003
 */
import { afterEach, describe, expect, it } from 'vitest';
import { CATALOG_SQL, formatReport, parseArgs, postgresCatalog, runSanitization, type SanitizeOptions, type StoredMediaCatalog } from '../../../scripts/sanitize-stored-images.ts';
import { SanitizeStoredMediaUseCase, type StoredMediaTarget } from '../../../src/application/use-cases/sanitize-stored-media-use-cases.ts';
import { ARGOS, createMediaEngines, type MediaEngine } from '../../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, contains, jpegWithExif } from '../../fixtures/orientation-images-020.ts';

const open: MediaEngine[] = [];
afterEach(() => open.splice(0).forEach((e) => e.close()));

describe('T2906 argumentos', () => {
  it('por defecto es dry-run, todos los alcances y lotes de 50; --apply exige --confirm-irreversible; --after exige un alcance', () => {
    const base = parseArgs([]);
    expect(base).toMatchObject({ ok: true, options: { dryRun: true, after: null, batch: 50, pauseMs: 500 } });
    expect(base.ok && base.options.scopes).toEqual(['PET_AVATAR', 'USER_AVATAR', 'HOUSEHOLD_PHOTO', 'ALBUM_PHOTO']);
    expect(parseArgs(['--apply']).ok).toBe(false);
    expect(parseArgs(['--apply', '--confirm-irreversible'])).toMatchObject({ ok: true, options: { dryRun: false } });
    expect(parseArgs(['--after', '11111111-1111-4111-8111-111111111111']).ok).toBe(false);
    expect(parseArgs(['--scope', 'album', '--after', '11111111-1111-4111-8111-111111111111', '--batch', '10', '--pause-ms', '0'])).toMatchObject({ ok: true, options: { scopes: ['ALBUM_PHOTO'], batch: 10, pauseMs: 0 } });
    for (const bad of [['--scope', 'x'], ['--batch', '0'], ['--batch', '9999'], ['--after', 'no-uuid'], ['--pause-ms', '-1'], ['--otra']]) expect(parseArgs(bad).ok, bad.join(' ')).toBe(false);
  });
});

describe('T2906 catálogo SQL (solo lectura)', () => {
  it('cuatro consultas SELECT con cursor y límite parametrizados; el catálogo mapea alcance, dueño y medio sin valores de imagen', async () => {
    for (const sql of Object.values(CATALOG_SQL)) expect(sql).toMatch(/^SELECT /);
    for (const sql of Object.values(CATALOG_SQL)) expect(sql).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b/i);
    const calls: Array<[string, unknown[] | undefined]> = [];
    const catalog = postgresCatalog({
      query: async (text, values) => {
        calls.push([text, values]);
        return { rows: [{ cursor: 'm1', owner: 'p1', media: 'm1' }] };
      },
    });
    expect(await catalog.next('ALBUM_PHOTO', null, 50)).toEqual([{ scope: 'ALBUM_PHOTO', ownerId: 'p1', mediaId: 'm1', cursor: 'm1' }]);
    expect(await catalog.next('PET_AVATAR', 'zz', 7)).toEqual([{ scope: 'PET_AVATAR', ownerId: 'p1', cursor: 'm1' }]);
    expect(calls.map(([, values]) => values)).toEqual([['', 50], ['zz', 7]]);
  });
});

describe('T2906 recorrido con almacenamiento falso', () => {
  const PHOTO_A = '66666666-6666-4666-8666-666666666611';
  const PHOTO_B = '66666666-6666-4666-8666-666666666612';
  const PHOTO_C = '66666666-6666-4666-8666-666666666613';

  async function setup(): Promise<{ e: MediaEngine; catalog: StoredMediaCatalog; useCase: SanitizeStoredMediaUseCase; targets: StoredMediaTarget[] }> {
    const e = (await createMediaEngines(null, {}))[0]!;
    open.push(e);
    const targets: StoredMediaTarget[] = [];
    for (const [id, bytes] of [[PHOTO_A, jpegWithExif({ orientation: 6 })], [PHOTO_B, jpegWithExif({ orientation: 1 })], [PHOTO_C, ILLEGIBLE_JPEG]] as const) {
      await e.storage.put(`pets/${ARGOS.id}/photos/${id}`, bytes, 'image/jpeg');
      await e.run((r) => r.media.insert({ id, petId: ARGOS.id, kind: 'PHOTO', mime: 'image/jpeg', sizeBytes: bytes.length, originalName: 'f.jpg', createdAt: '2026-11-18T10:00:00.000Z' }));
      targets.push({ scope: 'ALBUM_PHOTO', ownerId: ARGOS.id, mediaId: id });
    }
    const catalog: StoredMediaCatalog = {
      next: async (scope, after, limit) => (scope === 'ALBUM_PHOTO' ? targets.filter((t) => after === null || t.mediaId! > after).slice(0, limit).map((t) => ({ ...t, cursor: t.mediaId! })) : []),
    };
    return { e, catalog, useCase: new SanitizeStoredMediaUseCase(e.deps), targets };
  }
  const options = (over: Partial<SanitizeOptions> = {}): SanitizeOptions => ({ scopes: ['PET_AVATAR', 'USER_AVATAR', 'HOUSEHOLD_PHOTO', 'ALBUM_PHOTO'], dryRun: true, after: null, batch: 2, pauseMs: 5, ...over });
  const quiet = (sleeps: number[] = [], logs: string[] = []) => ({ sleep: async (ms: number) => void sleeps.push(ms), log: (line: string) => void logs.push(line) });

  it('dry-run: cuenta lo que necesitaría saneo y lo ilegible, no escribe nada y pausa entre lotes', async () => {
    const { e, catalog, useCase } = await setup();
    const sleeps: number[] = [];
    const before = [e.storage.operations.filter((o) => o.startsWith('put:')).length, JSON.stringify(await e.mediaRows())];
    const report = await runSanitization(catalog, useCase, options(), quiet(sleeps));
    expect(report.counters).toMatchObject({ procesadas: 3, a_sanear: 2, saneadas: 0, ya_saneadas: 0, ilegibles: 1, otros_errores: 0 });
    expect(report.unreadable).toEqual([{ scope: 'ALBUM_PHOTO', id: PHOTO_C }]);
    expect(sleeps).toEqual([5]);
    expect([e.storage.operations.filter((o) => o.startsWith('put:')).length, JSON.stringify(await e.mediaRows())]).toEqual(before);
  });

  it('apply: sanea y deja la ilegible intacta; la segunda pasada no cambia nada (todo ya saneado); el informe no lleva valores EXIF', async () => {
    const { e, catalog, useCase } = await setup();
    const logs: string[] = [];
    const first = await runSanitization(catalog, useCase, options({ dryRun: false }), quiet([], logs));
    expect(first.counters).toMatchObject({ procesadas: 3, saneadas: 2, ilegibles: 1 });
    const putsAfterFirst = e.storage.operations.filter((o) => o.startsWith('put:')).length;
    const second = await runSanitization(catalog, useCase, options({ dryRun: false }), quiet());
    expect(second.counters).toMatchObject({ procesadas: 3, saneadas: 0, ya_saneadas: 2, ilegibles: 1 });
    expect(e.storage.operations.filter((o) => o.startsWith('put:')).length).toBe(putsAfterFirst);
    for (const id of [PHOTO_A, PHOTO_B]) for (const secret of SECRETS) expect(contains((await e.storage.inner.get(`pets/${ARGOS.id}/photos/${id}`))!.bytes, secret), secret).toBe(false);
    expect((await e.storage.inner.get(`pets/${ARGOS.id}/photos/${PHOTO_C}`))!.bytes).toEqual(ILLEGIBLE_JPEG);
    const text = [...logs, ...formatReport(first, false)].join('\n');
    for (const secret of SECRETS) expect(text).not.toContain(secret);
    expect(text).not.toMatch(/GPS|\.jpg|Exif/i);
  });

  it('reanudación: con --after sigue desde el último id procesado y un fallo del almacenamiento solo suma un contador', async () => {
    const { e, catalog, useCase } = await setup();
    const partial = await runSanitization(catalog, useCase, options({ scopes: ['ALBUM_PHOTO'], after: PHOTO_A, dryRun: false, batch: 10 }), quiet());
    expect(partial.counters).toMatchObject({ procesadas: 2, saneadas: 1, ilegibles: 1 });
    expect(partial.lastIds).toEqual({ ALBUM_PHOTO: PHOTO_C });
    e.storage.down = true;
    const down = await runSanitization(catalog, useCase, options({ scopes: ['ALBUM_PHOTO'], dryRun: false, batch: 10 }), quiet());
    expect(down.counters).toMatchObject({ procesadas: 3, errores_de_almacenamiento: 3, saneadas: 0 });
  });
});
