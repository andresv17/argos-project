import { afterEach, describe, expect, it } from 'vitest';
import { CreateCareLinkUseCase, LogViaCareLinkUseCase } from '../../../src/application/use-cases/care-link-use-cases.ts';
import { AttachCareActionPhotoByLinkUseCase, AttachCareActionPhotoUseCase, GetCareActionPhotoUseCase, ListCareActionPhotosUseCase } from '../../../src/application/use-cases/care-action-photo-use-cases.ts';
import type { CareLogRecord } from '../../../src/application/ports/care.port.ts';
import type { RepositorySet } from '../../../src/application/ports/repositories.port.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { ANDRES, CARE_ENGINE_FACTORIES, MARIA, MEAL, NOW, PET, careCases, codeOf, type CareEngine } from '../../fixtures/care-012.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { jpegWithExif } from '../../fixtures/orientation-images-020.ts';

/**
 * COV23 (Feature 023, cierre de cobertura de ramas, `/keymaker`): ramas de `care-action-photo-use-cases.ts` que las suites 023 de la foto del cuidador no ejercen: ventana y titularidad de la cuenta,
 * el flujo completo por enlace (token, accion ajena, id mal formado, interruptor), fallos del almacenamiento, colision unica en la fila final y validacion de `entryIds` del listado.
 * Memoria con el arnes de cuidado de 012; los oraculos son codigos de error exactos, filas y objetos persistidos.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-004, REQ-FOT23-005, INV-023-006, SC-023-009
 */
let engine: CareEngine | null = null;
afterEach(async () => {
  await engine?.dispose();
  engine = null;
});
const OTHER_UUID = '00000000-0000-4000-8000-000000000000';

interface Fixture {
  readonly e: CareEngine;
  readonly deps: ApplicationDeps;
  readonly storage: ControlledStorage;
  readonly entryId: string;
  readonly mealId: string;
}

async function setup(options: { enabled?: boolean; role?: 'CAREGIVER' | 'READER' } = {}): Promise<Fixture> {
  engine = await CARE_ENGINE_FACTORIES.find((f) => f.name === 'memoria')!.make(options.role ?? 'CAREGIVER');
  engine.setNow(NOW);
  const storage = new ControlledStorage(() => new Date(NOW));
  const deps: ApplicationDeps = { ...engine.deps, media: { storage, limits: DEFAULT_LIMITS }, ...(options.enabled === false ? {} : { carePhotoEnabled: true }) };
  const use = careCases(deps);
  const meal = (await use.createRoutine(ANDRES, PET, { ...MEAL })) as { id: string };
  const logged = await use.log(ANDRES, PET, { routineId: meal.id, occurrenceDate: '2026-11-26', occurrenceTime: '09:00', status: 'DONE' });
  return { e: engine, deps, storage, entryId: (logged.entry as { id: string }).id, mealId: meal.id };
}

/** Envuelve `careActionPhotos` para sustituir o espiar metodos concretos en el repositorio de la transaccion. */
function withPhotoRepo(deps: ApplicationDeps, override: (original: RepositorySet['careActionPhotos']) => Partial<RepositorySet['careActionPhotos']>): ApplicationDeps {
  const wrap = (r: RepositorySet): RepositorySet => ({ ...r, careActionPhotos: { ...r.careActionPhotos, ...override(r.careActionPhotos) } as RepositorySet['careActionPhotos'] });
  return { ...deps, uow: { ...deps.uow, runInTransaction: (work, options) => deps.uow.runInTransaction((r) => work(wrap(r)), options) } };
}

describe('COV23 foto del cuidador por cuenta: titularidad y ventana', () => {
  it('[REQ-FOT23-001] una cuenta sin permiso de registrar cuidado (lectora) recibe 404 uniforme aunque la accion lleve su id, y no se escribe objeto ni fila', async () => {
    const f = await setup({ role: 'READER' });
    const own: CareLogRecord = { id: '88888888-8888-4888-8888-000000000001', petId: PET, routineId: f.mealId, seriesId: f.mealId, occurrenceDate: '2026-11-26', occurrenceTime: '09:30', status: 'DONE', note: null, late: false, performedByUserId: MARIA, performedByLinkId: null, performedByLabel: null, revertedByLinkId: null, performedAt: NOW, doseAmountAtTime: null, doseUnitAtTime: null, revertedAt: null, revertedByUserId: null, revertReason: null } as unknown as CareLogRecord;
    await f.e.run((r) => r.careLog.insert(own));
    expect(await codeOf(new AttachCareActionPhotoUseCase(f.deps).execute(MARIA, own.id, jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    expect(await f.storage.keys('care/')).toEqual([]);
    expect(await f.e.run((r) => r.careActionPhotos.findByAction(own.id))).toBeNull();
  });

  it('[REQ-FOT23-001] un id que no es UUID y una accion fuera de la ventana de adjuntar son el mismo 404 uniforme', async () => {
    const f = await setup();
    const attach = new AttachCareActionPhotoUseCase(f.deps);
    expect(await codeOf(attach.execute(ANDRES, 'no-es-uuid', jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(attach.execute(ANDRES, OTHER_UUID, jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    f.e.setNow('2026-11-26T15:30:00.000Z'); // 30 minutos despues: vencida la ventana de deshacer
    expect(await codeOf(attach.execute(ANDRES, f.entryId, jpegWithExif()))).toBe('ERR-PET-NOT-FOUND');
    expect(await f.storage.keys('care/')).toEqual([]);
  });

  it('[REQ-FOT23-005] si el almacenamiento falla al guardar la foto responde ERR-MEDIA-STORAGE-UNAVAILABLE y no queda fila ni cupo consumido', async () => {
    const f = await setup();
    f.storage.failing.add('put');
    expect(await codeOf(new AttachCareActionPhotoUseCase(f.deps).execute(ANDRES, f.entryId, jpegWithExif()))).toBe('ERR-MEDIA-STORAGE-UNAVAILABLE');
    expect(await f.e.run((r) => r.careActionPhotos.findByAction(f.entryId))).toBeNull();
    expect(await f.e.run((r) => r.careActionPhotos.uploadedOnDay(`user:${ANDRES}`, '2026-11-26'))).toBe(0);
  });

  it('[REQ-FOT23-005] una colision unica de la fila final (otra subida de la misma accion) es ERR-FOT23-ALREADY-ATTACHED y el objeto huerfano se borra; otros errores se propagan tal cual', async () => {
    const f = await setup();
    const collide = (error: unknown) => withPhotoRepo(f.deps, () => ({ insert: () => Promise.reject(error) }));
    const sqlite = Object.assign(new Error('UNIQUE constraint failed: care_action_photos.care_log_entry_id'), { code: 'SQLITE_CONSTRAINT_UNIQUE' });
    expect(await codeOf(new AttachCareActionPhotoUseCase(collide(sqlite)).execute(ANDRES, f.entryId, jpegWithExif()))).toBe('ERR-FOT23-ALREADY-ATTACHED');
    expect(await f.storage.keys('care/')).toEqual([]);
    const pg = Object.assign(new Error('duplicate key value violates unique constraint "care_action_photos_care_log_entry_id_key"'), { code: '23505' });
    expect(await codeOf(new AttachCareActionPhotoUseCase(collide(pg)).execute(ANDRES, f.entryId, jpegWithExif()))).toBe('ERR-FOT23-ALREADY-ATTACHED');
    // No es la restriccion de la foto (otra tabla) o no tiene forma de error de base de datos: se propaga sin traducir.
    const other = Object.assign(new Error('violates constraint users_pkey'), { code: '23505' });
    await expect(new AttachCareActionPhotoUseCase(collide(other)).execute(ANDRES, f.entryId, jpegWithExif())).rejects.toBe(other);
    await expect(new AttachCareActionPhotoUseCase(collide('texto plano')).execute(ANDRES, f.entryId, jpegWithExif())).rejects.toBe('texto plano');
    const noCode = new Error('care_action_photos');
    await expect(new AttachCareActionPhotoUseCase(collide(noCode)).execute(ANDRES, f.entryId, jpegWithExif())).rejects.toBe(noCode);
    const noMessage = { code: '23505' };
    await expect(new AttachCareActionPhotoUseCase(collide(noMessage)).execute(ANDRES, f.entryId, jpegWithExif())).rejects.toBe(noMessage);
    expect(await f.storage.keys('care/')).toEqual([]);
  });

  it('[REQ-FOT23-005] si el contador diario ya no admite la subida en la transaccion final, ERR-FOT23-DAILY-LIMIT y no queda foto', async () => {
    const f = await setup();
    const full = withPhotoRepo(f.deps, () => ({ bumpDay: () => Promise.resolve(false) }));
    expect(await codeOf(new AttachCareActionPhotoUseCase(full).execute(ANDRES, f.entryId, jpegWithExif()))).toBe('ERR-FOT23-DAILY-LIMIT');
    expect(await f.e.run((r) => r.careActionPhotos.findByAction(f.entryId))).toBeNull();
    expect(await f.storage.keys('care/')).toEqual([]);
  });
});

describe('COV23 foto del cuidador por enlace temporal', () => {
  async function withLink(options: { enabled?: boolean } = {}) {
    const f = await setup(options);
    const link = await new CreateCareLinkUseCase(f.deps).execute(ANDRES, PET, { label: 'Paseador', ttlHours: 24 });
    const logged = await new LogViaCareLinkUseCase(f.deps).execute(link.token, { token: link.token, routineId: f.mealId, date: '2026-11-26', time: '09:30' });
    const linkEntryId = (logged.entry as { entryId: string }).entryId;
    return { ...f, token: link.token, linkEntryId };
  }
  const attach = (deps: ApplicationDeps, token: unknown, actionId: string, bytes = jpegWithExif()) => new AttachCareActionPhotoByLinkUseCase(deps).execute(token, actionId, bytes);

  it('[REQ-FOT23-004] el enlace adjunta la foto de SU accion: queda guardada con ambito link, la segunda vez es 409 y la cuenta titular la ve en el listado', async () => {
    const f = await withLink();
    expect(await attach(f.deps, f.token, f.linkEntryId)).toEqual({ actionId: f.linkEntryId });
    expect(await codeOf(attach(f.deps, f.token, f.linkEntryId))).toBe('ERR-FOT23-ALREADY-ATTACHED');
    expect(await f.storage.keys('care/')).toHaveLength(1);
    const listed = await new ListCareActionPhotosUseCase(f.deps).execute(ANDRES, PET, undefined);
    expect(listed.photos).toMatchObject([{ actionId: f.linkEntryId, uploadedBy: 'LINK' }]);
    const stored = await f.e.run((r) => r.careActionPhotos.findByAction(f.linkEntryId));
    expect(stored).toMatchObject({ uploadedBy: 'LINK', uploadedByUserId: null, careAccessRef: expect.stringMatching(/^link:/) });
  });

  it('[REQ-FOT23-004] id mal formado, accion inexistente o accion registrada por la cuenta (no por este enlace): 404 uniforme del enlace y nada se escribe', async () => {
    const f = await withLink();
    for (const actionId of ['no-es-uuid', OTHER_UUID, f.entryId]) expect(await codeOf(attach(f.deps, f.token, actionId))).toBe('ERR-ENL15-LINK-NOT-FOUND');
    expect(await f.storage.keys('care/')).toEqual([]);
  });

  it('[REQ-FOT23-004] un token desconocido, el interruptor apagado y una accion vencida de ventana son el mismo 404 del enlace', async () => {
    const f = await withLink();
    expect(await codeOf(attach(f.deps, 'token-inexistente', f.linkEntryId))).toBe('ERR-ENL15-LINK-NOT-FOUND');
    expect(await codeOf(attach({ ...f.deps, carePhotoEnabled: false }, f.token, f.linkEntryId))).toBe('ERR-ENL15-LINK-NOT-FOUND');
    f.e.setNow('2026-11-26T16:00:00.000Z');
    expect(await codeOf(attach(f.deps, f.token, f.linkEntryId))).toBe('ERR-ENL15-LINK-NOT-FOUND');
    expect(await f.storage.keys('care/')).toEqual([]);
  });

  it('[REQ-FOT23-004] la validacion de la foto del enlace es la misma: 413 por tamano y 415 por tipo, sin consumir cupo', async () => {
    const f = await withLink();
    expect(await codeOf(attach(f.deps, f.token, f.linkEntryId, new Uint8Array(2_097_153)))).toBe('ERR-FOT23-TOO-LARGE');
    expect(await codeOf(attach(f.deps, f.token, f.linkEntryId, new Uint8Array([1, 2, 3])))).toBe('ERR-FOT23-UNSUPPORTED-TYPE');
    expect(await f.e.run((r) => r.careActionPhotos.findByAction(f.linkEntryId))).toBeNull();
  });

  it('[REQ-FOT23-004] el gancho afterToken recibe el hash del token resuelto antes de validar la accion', async () => {
    const f = await withLink();
    const seen: string[] = [];
    await new AttachCareActionPhotoByLinkUseCase(f.deps).execute(f.token, f.linkEntryId, jpegWithExif(), (hash) => seen.push(hash));
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('COV23 lectura y listado de fotos del cuidador', () => {
  it('[REQ-FOT23-002] un id que no es UUID, una accion sin foto o el interruptor apagado dan 404 uniforme en la lectura', async () => {
    const f = await setup();
    const read = new GetCareActionPhotoUseCase(f.deps);
    expect(await codeOf(read.execute(ANDRES, 'no-es-uuid'))).toBe('ERR-PET-NOT-FOUND');
    expect(await codeOf(read.execute(ANDRES, f.entryId))).toBe('ERR-PET-NOT-FOUND');
    await new AttachCareActionPhotoUseCase(f.deps).execute(ANDRES, f.entryId, jpegWithExif());
    expect(await codeOf(new GetCareActionPhotoUseCase({ ...f.deps, carePhotoEnabled: false }).execute(ANDRES, f.entryId))).toBe('ERR-PET-NOT-FOUND');
    expect(await read.execute(ANDRES, f.entryId)).toMatchObject({ url: expect.any(String), expiresAt: expect.any(String) });
  });

  it('[REQ-FOT23-002] si el proveedor no puede firmar la URL de lectura: ERR-MEDIA-STORAGE-UNAVAILABLE', async () => {
    const f = await setup();
    await new AttachCareActionPhotoUseCase(f.deps).execute(ANDRES, f.entryId, jpegWithExif());
    f.storage.failing.add('createReadUrl');
    expect(await codeOf(new GetCareActionPhotoUseCase(f.deps).execute(ANDRES, f.entryId))).toBe('ERR-MEDIA-STORAGE-UNAVAILABLE');
  });

  it('[REQ-FOT23-002] entryIds: un valor no textual, vacio, demasiado largo, con mas de 100 ids o con un id mal formado es ERR-SCHEMA-VALIDATION-FAILED en entryIds', async () => {
    const f = await setup();
    const list = (raw: unknown) => new ListCareActionPhotosUseCase(f.deps).execute(ANDRES, PET, raw);
    const field = async (raw: unknown): Promise<string> => {
      try {
        await list(raw);
        return 'OK';
      } catch (error) {
        const e = error as { code?: string; field?: string | null };
        return `${e.code}:${e.field ?? ''}`;
      }
    };
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    expect(await field(5)).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryIds');
    expect(await field('')).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryIds');
    expect(await field('a'.repeat(100 * 37 + 1))).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryIds');
    expect(await field(Array.from({ length: 101 }, (_v, i) => id(i)).join(','))).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryIds');
    expect(await field(`${id(1)},no-es-uuid`)).toBe('ERR-SCHEMA-VALIDATION-FAILED:entryIds');
    await new AttachCareActionPhotoUseCase(f.deps).execute(ANDRES, f.entryId, jpegWithExif());
    expect((await list(f.entryId)).photos.map((p) => p.actionId)).toEqual([f.entryId]);
    expect((await list(OTHER_UUID)).photos).toEqual([]);
    expect(() => new ListCareActionPhotosUseCase({ ...f.deps, carePhotoEnabled: false }).execute(ANDRES, PET, undefined)).toThrow(expect.objectContaining({ code: 'ERR-PET-NOT-FOUND' })); // el interruptor se evalua de forma sincrona
  });
});
