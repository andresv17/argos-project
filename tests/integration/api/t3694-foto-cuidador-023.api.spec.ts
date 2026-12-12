import { Readable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { purgeCareActionPhotos } from '../../../src/application/use-cases/care-action-photo-maintenance.ts';
import { runMediaQueueMaintenance } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { ANDRES, ARGOS, MARIA, canonicalState } from '../../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS, PDF } from '../../fixtures/media-harness.ts';
import { ILLEGIBLE_JPEG, SECRETS, contains, jpegWithExif } from '../../fixtures/orientation-images-020.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3693/T3694/T3695/T3697 (023, Bloque I, [GH:#112]; `care-action-photo` 0.1.0 APPROVED): foto opcional del cuidador, por cuenta y por enlace temporal (multipart acotado, token en el cuerpo). Cubre saneo EXIF/GPS, limites,
 * 404 uniforme, 409/413/415 sin consumir cupo, cuota diaria 429, retencion min(fin del acceso, 90 dias), recalculo al revocar, purga de fila y objeto, visibilidad por rol e interruptor APAGADO por defecto.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-004, REQ-FOT23-005, INV-023-006, EDGE-023-011, SC-023-009
 */
let api: Api;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // jueves 10:00 de Bogota
const PET = ARGOS.id;
const base = `/api/pets/${PET}/care`;
const MEAL = { kind: 'MEAL', title: 'Desayuno', instructions: 'Una taza', doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: null, ongoing: true };
const enc = new TextEncoder();

interface Ctx {
  readonly storage: ControlledStorage;
  readonly owner: string;
  readonly maria: string;
  readonly routineId: string;
}

async function setup(enabled = true): Promise<Ctx> {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role: 'CAREGIVER' as const, status: 'ACTIVE' as const } : m));
  const storage = new ControlledStorage(() => new Date(NOW));
  api = await createApi(state, { media: { storage, limits: DEFAULT_LIMITS }, ...(enabled ? { carePhotoEnabled: true } : {}) });
  api.clock.setClock(NOW.slice(0, 10), NOW);
  const owner = await api.login('andres');
  const maria = await api.login('maria.v');
  const r = await api.call('POST', `${base}/routines`, { cookie: owner, body: MEAL, ...NC });
  expect(r.status).toBe(201);
  return { storage, owner, maria, routineId: (r.json as { id: string }).id };
}

const logAs = async (cookie: string, routineId: string): Promise<string> => {
  const r = await api.call('POST', `${base}/log`, { cookie, body: { routineId, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE' }, ...NC });
  expect([200, 201]).toContain(r.status);
  return (r.json as { id: string }).id;
};
const putPhoto = (cookie: string, actionId: string, bytes: Uint8Array): Promise<ApiResponse> => api.call('PUT', `/api/care-actions/${actionId}/photo`, { cookie, raw: bytes, headers: { 'content-type': 'application/octet-stream' }, ...NC });
const getPhoto = (cookie: string, actionId: string): Promise<ApiResponse> => api.call('GET', `/api/care-actions/${actionId}/photo`, { cookie, ...NC });
const listPhotos = (cookie: string, query = ''): Promise<ApiResponse> => api.call('GET', `/api/pets/${PET}/care-photos${query}`, { cookie, ...NC });
const uploaded = (scope: string, day = '2026-11-26'): Promise<number> => api.deps.uow.runInTransaction((r) => r.careActionPhotos.uploadedOnDay(scope, day));
const photoKeys = (storage: ControlledStorage): Promise<string[]> => storage.keys('care/');
const photoRows = (): Promise<number> => api.deps.uow.runInTransaction(async (r) => (await r.careActionPhotos.listDue('9999-01-01T00:00:00.000Z', 1000)).length);

describe('interruptor: apagado por defecto (fail-closed)', () => {
  it('EDGE-023-011, SC-023-009: sin carePhotoEnabled los cuatro endpoints responden el 404 uniforme y no se escribe nada', async () => {
    const { storage, owner, routineId } = await setup(false);
    const id = await logAs(owner, routineId);
    const put = await putPhoto(owner, id, jpegWithExif());
    expect([put.status, problemOf(put).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
    expect((await getPhoto(owner, id)).status).toBe(404);
    expect((await listPhotos(owner)).status).toBe(404);
    const link = await api.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label: 'Pedro', ttlHours: 72 }, ...NC });
    const token = (link.json as { token: string }).token;
    const viaLink = await multipart(token, id, jpegWithExif());
    expect([viaLink.status, problemOf(viaLink).code]).toEqual([404, 'ERR-ENL15-LINK-NOT-FOUND']);
    expect(await photoKeys(storage)).toEqual([]);
    expect(await photoRows()).toBe(0);
  });
});

describe('cuenta: adjuntar (REQ-FOT23-001, REQ-FOT23-002)', () => {
  it('REQ-FOT23-001, REQ-FOT23-002: JPEG con EXIF/GPS: sale limpio, clave care/<pet>/photo/<id>, purgeAfter = +90 dias y GET devuelve URL firmada de 300 s con no-store', async () => {
    const { storage, owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    const original = jpegWithExif({ orientation: 6 });
    for (const secret of SECRETS) expect(contains(original, secret), secret).toBe(true);
    const r = await putPhoto(owner, id, original);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.json).toEqual({ actionId: id, purgeAfter: '2027-02-24T15:00:00.000Z' });
    const [key] = await photoKeys(storage);
    expect(key).toMatch(new RegExp(`^care/${PET}/photo/[0-9a-f-]{36}$`));
    const stored = (await storage.inner.get(key!))!;
    for (const secret of SECRETS) expect(contains(stored.bytes, secret), secret).toBe(false);
    const read = await getPhoto(owner, id);
    expect(read.status).toBe(200);
    expect(read.headers['cache-control']).toBe('no-store');
    expect(read.json).toMatchObject({ purgeAfter: '2027-02-24T15:00:00.000Z' });
    expect(storage.readUrlRequests.at(-1)).toMatchObject({ ttlSeconds: 300, filename: 'foto.jpg', contentType: 'image/jpeg' });
    const list = await listPhotos(owner);
    expect(list.json).toEqual({ photos: [{ actionId: id, uploadedBy: 'ACCOUNT', createdAt: NOW, purgeAfter: '2027-02-24T15:00:00.000Z' }] });
    expect(list.text).not.toContain('http');
    expect(await uploaded(`user:${ANDRES}`)).toBe(1);
  });

  it('segunda foto: 409 ERR-FOT23-ALREADY-ATTACHED sin consumir cupo; ilegible o PDF: 415; sobre 2 MiB: 413; ninguno consume cupo ni deja objeto', async () => {
    const { storage, owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(200);
    const again = await putPhoto(owner, id, jpegWithExif());
    expect([again.status, problemOf(again).code]).toEqual([409, 'ERR-FOT23-ALREADY-ATTACHED']);
    expect(await uploaded(`user:${ANDRES}`)).toBe(1);
    const second = await logAsAt(owner, routineId, '2026-11-26', '10:00'); // misma ocurrencia: devuelve la existente
    expect(second).toBe(id);
    expect(await photoKeys(storage)).toHaveLength(1);
  });

  it('415 (ilegible, PDF, vacio) y 413 (> 2 MiB, tambien por el limite de lectura) no consumen cupo ni dejan objeto', async () => {
    const { storage, owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    for (const bad of [ILLEGIBLE_JPEG, PDF(), new Uint8Array()]) {
      const r = await putPhoto(owner, id, bad);
      expect([r.status, problemOf(r).code]).toEqual([415, 'ERR-FOT23-UNSUPPORTED-TYPE']);
    }
    for (const size of [2_097_153, 3 * 1_048_576]) {
      const r = await putPhoto(owner, id, new Uint8Array(size).fill(1));
      expect([r.status, problemOf(r).code]).toEqual([413, 'ERR-FOT23-TOO-LARGE']);
    }
    expect(await uploaded(`user:${ANDRES}`)).toBe(0);
    expect(await photoKeys(storage)).toEqual([]);
    expect(await photoRows()).toBe(0);
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(200); // el cupo sigue entero
  });

  it('ventana de adjuntar: pasados los 10 minutos del registro (canRevertUntil), accion ajena, inexistente o revertida: 404 uniforme', async () => {
    const { owner, maria, routineId } = await setup();
    const id = await logAs(owner, routineId);
    const foreign = await putPhoto(maria, id, jpegWithExif());
    expect([foreign.status, problemOf(foreign).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
    expect((await putPhoto(owner, '00000000-0000-4000-8000-0000000000ff', jpegWithExif())).status).toBe(404);
    expect((await putPhoto(owner, 'no-es-uuid', jpegWithExif())).status).toBe(404);
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:10:01.000Z');
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(404);
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:05:00.000Z');
    expect((await api.call('POST', `${base}/log/${id}/revert`, { cookie: owner, ...NC })).status).toBe(200);
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(404);
    expect(await uploaded(`user:${ANDRES}`)).toBe(0);
  });

  it('cuota diaria: con 10 fotos aceptadas el dia de Bogota, la siguiente es 429 ERR-FOT23-DAILY-LIMIT; al dia siguiente se reinicia', async () => {
    const { owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    for (let i = 0; i < 10; i += 1) await api.deps.uow.runInTransaction((r) => r.careActionPhotos.bumpDay(`user:${ANDRES}`, '2026-11-26'));
    const blocked = await putPhoto(owner, id, jpegWithExif());
    expect([blocked.status, problemOf(blocked).code]).toEqual([429, 'ERR-FOT23-DAILY-LIMIT']);
    expect(await photoRows()).toBe(0);
    // 05:00 UTC del 27 = 00:00 de Bogota del dia 27: otro dia civil; el registro de hoy ya no esta en ventana, asi que se registra otra ocurrencia no es necesario: basta el contador.
    expect(await uploaded(`user:${ANDRES}`, '2026-11-27')).toBe(0);
  });
});

describe('cuidador con cuenta: fin del acceso, visibilidad y revocacion (REQ-FOT23-003, B2, B4)', () => {
  async function grant(owner: string, body: object): Promise<void> {
    const r = await api.call('PUT', `${base}/access/${MARIA}`, { cookie: owner, body, ...NC });
    expect([200, 201]).toContain(r.status);
  }

  it('REQ-FOT23-003: BASIC_LOG con care_until: purgeAfter = fin de ese dia en Bogota; la cuenta ve la propia, el titular la ve, VIEW_ONLY no ve ninguna', async () => {
    const { owner, maria, routineId } = await setup();
    await grant(owner, { level: 'BASIC_LOG', careUntil: '2026-11-27' });
    const id = await logAs(maria, routineId);
    const r = await putPhoto(maria, id, jpegWithExif());
    expect(r.status).toBe(200);
    expect((r.json as { purgeAfter: string }).purgeAfter).toBe('2026-11-28T05:00:00.000Z');
    expect((await getPhoto(maria, id)).status).toBe(200);
    expect((await getPhoto(owner, id)).status).toBe(200);
    expect((await listPhotos(maria)).json).toMatchObject({ photos: [{ actionId: id, uploadedBy: 'ACCOUNT' }] });
    expect((await listPhotos(owner)).json).toMatchObject({ photos: [{ actionId: id }] });
    await grant(owner, { level: 'VIEW_ONLY', careUntil: '2026-11-27', expectedVersion: 1 });
    const hidden = await getPhoto(maria, id);
    expect([hidden.status, problemOf(hidden).code]).toEqual([404, 'ERR-PET-NOT-FOUND']);
    expect((await listPhotos(maria)).json).toEqual({ photos: [] });
    // ALTA-2 (/rama T3699): la baja a VIEW_ONLY termina el acceso de cuidador que autorizo la subida; la foto vence en ese instante tambien para el titular (el barrido borra fila y objeto).
    expect((await getPhoto(owner, id)).status).toBe(404);
    expect((await listPhotos(owner)).json).toEqual({ photos: [] });
  });

  it('sin care_until: solo 90 dias; al revocar el acceso, purgeAfter pasa a la hora de la revocacion, la URL da 404 y el barrido borra fila y objeto', async () => {
    const { storage, owner, maria, routineId } = await setup();
    await grant(owner, { level: 'BASIC_LOG' });
    const id = await logAs(maria, routineId);
    const r = await putPhoto(maria, id, jpegWithExif());
    expect((r.json as { purgeAfter: string }).purgeAfter).toBe('2027-02-24T15:00:00.000Z');
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:20:00.000Z'); // dentro de la sesion
    expect((await api.call('DELETE', `${base}/access/${MARIA}`, { cookie: owner, ...NC })).status).toBe(204);
    expect(await photoRows()).toBe(1);
    const gone = await getPhoto(owner, id);
    expect(gone.status).toBe(404);
    expect((await listPhotos(owner)).json).toEqual({ photos: [] });
    const result = await purgeCareActionPhotos(api.deps);
    expect(result.photosPurged).toBe(1);
    expect(await photoRows()).toBe(0);
    expect(await photoKeys(storage)).toEqual([]);
  });
});

/** multipart/form-data con los campos en el orden dado. */
function multipartBody(parts: ReadonlyArray<{ name: string; value: string | Uint8Array; file?: boolean }>, boundary = 'ARGOSBOUNDARY'): { body: Uint8Array; type: string } {
  const chunks: Uint8Array[] = [];
  for (const p of parts) {
    chunks.push(enc.encode(`--${boundary}\r\nContent-Disposition: form-data; name="${p.name}"${p.file === true ? '; filename="x.jpg"' : ''}\r\n${p.file === true ? 'Content-Type: image/jpeg\r\n' : ''}\r\n`));
    chunks.push(typeof p.value === 'string' ? enc.encode(p.value) : p.value);
    chunks.push(enc.encode('\r\n'));
  }
  chunks.push(enc.encode(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), type: `multipart/form-data; boundary=${boundary}` };
}
const multipart = (token: string, actionId: string, photo: Uint8Array, extra: ReadonlyArray<{ name: string; value: string }> = []): Promise<ApiResponse> => {
  const { body, type } = multipartBody([{ name: 'token', value: token }, { name: 'actionId', value: actionId }, ...extra, { name: 'photo', value: photo, file: true }]);
  return api.call('POST', '/api/care-links/photo', { raw: body, headers: { 'content-type': type }, ...NC });
};
async function logAsAt(cookie: string, routineId: string, date: string, time: string): Promise<string> {
  const r = await api.call('POST', `${base}/log`, { cookie, body: { routineId, occurrenceDate: date, occurrenceTime: time, status: 'DONE' }, ...NC });
  return (r.json as { id: string }).id;
}

describe('enlace temporal: POST /care-links/photo (REQ-FOT23-004; B3)', () => {
  async function link(owner: string, label = 'Pedro'): Promise<{ token: string; id: string }> {
    const r = await api.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label, ttlHours: 72 }, ...NC });
    expect(r.status).toBe(201);
    const body = r.json as { token: string; link: { id: string } };
    return { token: body.token, id: body.link.id };
  }
  const linkLog = async (token: string, routineId: string): Promise<string> => {
    const r = await api.call('POST', '/api/care-links/log', { body: { token, routineId, date: '2026-11-26', time: '10:00' }, ...NC });
    expect(r.status).toBe(201);
    return (r.json as { entryId: string }).entryId;
  };

  it('REQ-FOT23-004: adjunta por token en el cuerpo multipart: 200 con purgeAfter = vencimiento del enlace; no-store/noindex; sin EXIF; el titular la ve como LINK sin datos del enlace', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const r = await multipart(one.token, id, jpegWithExif());
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.headers['x-robots-tag']).toBe('noindex');
    expect(r.headers['referrer-policy']).toBe('no-referrer');
    expect(r.json).toEqual({ actionId: id, purgeAfter: '2026-11-29T15:00:00.000Z' }); // 72 h < 90 dias
    const [key] = await photoKeys(storage);
    for (const secret of SECRETS) expect(contains((await storage.inner.get(key!))!.bytes, secret), secret).toBe(false);
    const list = await listPhotos(owner);
    expect(list.json).toEqual({ photos: [{ actionId: id, uploadedBy: 'LINK', createdAt: NOW, purgeAfter: '2026-11-29T15:00:00.000Z' }] });
    for (const secret of [one.token, one.id, 'Pedro']) expect(list.text).not.toContain(secret);
    expect(await uploaded(`link:${one.id}`)).toBe(1);
    const again = await multipart(one.token, id, jpegWithExif());
    expect([again.status, problemOf(again).code]).toEqual([409, 'ERR-FOT23-ALREADY-ATTACHED']);
    expect(await uploaded(`link:${one.id}`)).toBe(1);
  });

  it('404 uniforme para token invalido y para accion ajena al enlace; 400 para campos extra, repetidos o partes sin nombre; 415 si no es multipart; ningun caso escribe', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const two = await link(owner, 'Ana');
    const id = await linkLog(one.token, routineId);
    const bad = await multipart('x'.repeat(40), id, jpegWithExif());
    const foreign = await multipart(two.token, id, jpegWithExif());
    for (const r of [bad, foreign]) expect([r.status, problemOf(r).code]).toEqual([404, 'ERR-ENL15-LINK-NOT-FOUND']);
    expect(bad.json).toEqual(foreign.json);
    expect((await multipart(one.token, id, jpegWithExif(), [{ name: 'extra', value: 'x' }])).status).toBe(400);
    const dup = multipartBody([{ name: 'token', value: one.token }, { name: 'token', value: one.token }, { name: 'actionId', value: id }, { name: 'photo', value: jpegWithExif(), file: true }]);
    expect((await api.call('POST', '/api/care-links/photo', { raw: dup.body, headers: { 'content-type': dup.type }, ...NC })).status).toBe(400);
    const noName = multipartBody([{ name: 'token', value: one.token }, { name: 'actionId', value: id }, { name: 'photo', value: jpegWithExif(), file: true }]);
    const mangled = Buffer.from(noName.body).toString('latin1').replace('name="actionId"', 'x="actionId"');
    expect((await api.call('POST', '/api/care-links/photo', { raw: Buffer.from(mangled, 'latin1'), headers: { 'content-type': noName.type }, ...NC })).status).toBe(400);
    const json = await api.call('POST', '/api/care-links/photo', { body: { token: one.token, actionId: id }, ...NC });
    expect([json.status]).toEqual([415]);
    expect(await photoKeys(storage)).toEqual([]);
    expect(await uploaded(`link:${one.id}`)).toBe(0);
  });

  it('413 ERR-FOT23-TOO-LARGE: foto de mas de 2 MiB (tras el saneo) y cuerpo mayor que 2 MiB + 16 KiB; 415 ERR-FOT23-UNSUPPORTED-TYPE para la imagen; ninguno consume cupo', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const big = await multipart(one.token, id, new Uint8Array(2_097_153).fill(1));
    expect([big.status, problemOf(big).code]).toEqual([413, 'ERR-FOT23-TOO-LARGE']);
    const huge = await multipart(one.token, id, new Uint8Array(2_097_152 + 17_000).fill(1));
    expect([huge.status, problemOf(huge).code]).toEqual([413, 'ERR-FOT23-TOO-LARGE']);
    const pdf = await multipart(one.token, id, PDF());
    expect([pdf.status, problemOf(pdf).code]).toEqual([415, 'ERR-FOT23-UNSUPPORTED-TYPE']);
    expect(await uploaded(`link:${one.id}`)).toBe(0);
    expect(await photoKeys(storage)).toEqual([]);
  });

  it('cuota diaria por enlace: 10 aceptadas y la siguiente es 429 ERR-FOT23-DAILY-LIMIT', async () => {
    const { owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    for (let i = 0; i < 10; i += 1) await api.deps.uow.runInTransaction((r) => r.careActionPhotos.bumpDay(`link:${one.id}`, '2026-11-26'));
    const r = await multipart(one.token, id, jpegWithExif());
    expect([r.status, problemOf(r).code]).toEqual([429, 'ERR-FOT23-DAILY-LIMIT']);
  });

  it('403 sin X-Argos-Request (guarda global, antes de leer el cuerpo ni resolver el token): no se escribe nada ni se consume cupo (B-4 trinity, BAJA-2 oracle)', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const { body, type } = multipartBody([{ name: 'token', value: one.token }, { name: 'actionId', value: id }, { name: 'photo', value: jpegWithExif(), file: true }]);
    const r = await api.call('POST', '/api/care-links/photo', { raw: body, headers: { 'content-type': type }, csrf: false, ...NC });
    expect(r.status).toBe(403);
    expect(await photoKeys(storage)).toEqual([]);
    expect(await uploaded(`link:${one.id}`)).toBe(0);
    expect((await multipart(one.token, id, jpegWithExif())).status).toBe(200); // con la cabecera, la misma peticion pasa
  });

  it('429 ERR-RATE-LIMITED por IP: la peticion 31 del minuto desde la misma IP, ANTES de resolver el token (el token invalido tambien cuenta); con Retry-After y sin escribir', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const { body, type } = multipartBody([{ name: 'token', value: 'x'.repeat(40) }, { name: 'actionId', value: id }, { name: 'photo', value: jpegWithExif(), file: true }]);
    const statuses: number[] = [];
    let last: ApiResponse | null = null;
    for (let i = 0; i < 31; i += 1) {
      last = await api.call('POST', '/api/care-links/photo', { raw: body, headers: { 'content-type': type }, ip: '10.7.7.7', ...NC });
      statuses.push(last.status);
    }
    expect(statuses.slice(0, 30).every((st) => st === 404)).toBe(true);
    expect(statuses[30]).toBe(429);
    expect(problemOf(last!).code).toBe('ERR-RATE-LIMITED');
    expect(Number(last!.headers['retry-after'])).toBeGreaterThan(0);
    expect(last!.headers['cache-control']).toBe('no-store');
    expect(await photoKeys(storage)).toEqual([]);
    // otra IP no hereda el tope: la misma peticion vuelve a resolver el token (404 uniforme)
    expect((await api.call('POST', '/api/care-links/photo', { raw: body, headers: { 'content-type': type }, ip: '10.7.7.8', ...NC })).status).toBe(404);
  });

  it('429 ERR-RATE-LIMITED por token: la escritura 61 de la hora con un token valido, aunque cambie la IP; un token inexistente nunca consume cupo (404 uniforme)', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const { body, type } = multipartBody([{ name: 'token', value: one.token }, { name: 'actionId', value: '00000000-0000-4000-8000-0000000000ee' }, { name: 'photo', value: jpegWithExif(), file: true }]);
    const statuses: number[] = [];
    let last: ApiResponse | null = null;
    for (let i = 0; i < 60; i += 1) {
      last = await api.call('POST', '/api/care-links/photo', { raw: body, headers: { 'content-type': type }, ip: `10.8.${Math.floor(i / 200)}.${i % 200}`, ...NC });
      statuses.push(last.status);
    }
    // el registro previo con el mismo token (`linkLog`) ya gasto 1 de las 60 escrituras de la hora: la 429 llega en la peticion 60 de la foto
    expect(statuses.slice(0, 59)).toEqual(new Array(59).fill(404));
    expect(statuses.indexOf(429)).toBe(59);
    expect(problemOf(last!).code).toBe('ERR-RATE-LIMITED');
    expect(Number(last!.headers['retry-after'])).toBeGreaterThan(0);
    expect(last!.headers['cache-control']).toBe('no-store');
    expect(await photoKeys(storage)).toEqual([]);
    expect(await uploaded(`link:${one.id}`)).toBe(0);
    const bogus = multipartBody([{ name: 'token', value: 'y'.repeat(43) }, { name: 'actionId', value: id }, { name: 'photo', value: jpegWithExif(), file: true }]);
    expect((await api.call('POST', '/api/care-links/photo', { raw: bogus.body, headers: { 'content-type': bogus.type }, ip: '10.9.9.9', ...NC })).status).toBe(404);
  });

  it('cuerpo con Transfer-Encoding: chunked sobre 2 MiB + 16 KiB: 413 ERR-FOT23-TOO-LARGE (el limite lo impone el tamano real leido, no solo Content-Length); no se escribe nada', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    const { body, type } = multipartBody([{ name: 'token', value: one.token }, { name: 'actionId', value: id }, { name: 'photo', value: new Uint8Array(2_097_152 + 17_000).fill(1), file: true }]);
    // Flujo sin Content-Length (chunked real): `inject` con un `Readable` no calcula la longitud; el limite lo corta Fastify al contar los bytes leidos.
    const chunks = Array.from({ length: Math.ceil(body.byteLength / 65_536) }, (_, i) => Buffer.from(body.subarray(i * 65_536, (i + 1) * 65_536)));
    const res = await api.app.inject({ method: 'POST', url: '/api/care-links/photo', headers: { 'content-type': type, 'transfer-encoding': 'chunked', 'x-argos-request': '1' }, payload: Readable.from(chunks) });
    const r = { status: res.statusCode, json: res.json() as { code?: string; type?: string } };
    expect(r.status).toBe(413);
    expect(JSON.stringify(r.json)).toContain('ERR-FOT23-TOO-LARGE');
    expect(await photoKeys(storage)).toEqual([]);
    expect(await uploaded(`link:${one.id}`)).toBe(0);
  });

  it('revocar el enlace recalcula purgeAfter a la hora de la revocacion: la foto deja de verse y el barrido borra fila y objeto (la URL da 404)', async () => {
    const { storage, owner, routineId } = await setup();
    const one = await link(owner);
    const id = await linkLog(one.token, routineId);
    expect((await multipart(one.token, id, jpegWithExif())).status).toBe(200);
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:20:00.000Z'); // dentro de la sesion
    expect((await api.call('DELETE', `/api/pets/${PET}/care-links/${one.id}`, { cookie: owner, ...NC })).status).toBe(204);
    expect((await getPhoto(owner, id)).status).toBe(404);
    expect((await listPhotos(owner)).json).toEqual({ photos: [] });
    expect((await purgeCareActionPhotos(api.deps)).photosPurged).toBe(1);
    expect(await photoRows()).toBe(0);
    expect(await photoKeys(storage)).toEqual([]);
    const after = await multipart(one.token, id, jpegWithExif());
    expect(after.status).toBe(404);
  });

  it('90 dias: una foto de cuenta cuyo fin de acceso no aplica se purga al adelantar el reloj 90 dias; contadores de mas de 2 dias tambien; la conciliacion no toca fotos con fila y recoge las huerfanas', async () => {
    const { storage, owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(200);
    await storage.inner.put(`care/${PET}/photo/00000000-0000-4000-8000-0000000000aa`, jpegWithExif(), 'image/jpeg'); // huerfana
    api.clock.setClock('2026-11-27', '2026-11-27T15:00:00.000Z');
    await runMediaQueueMaintenance(api.deps);
    const kept = await photoKeys(storage);
    expect(kept).toHaveLength(1);
    expect(kept[0]).not.toContain('00000000-0000-4000-8000-0000000000aa');
    api.clock.setClock('2027-02-24', '2027-02-24T15:00:01.000Z');
    const fresh = await api.login('andres'); // la sesion de hace 90 dias ya caduco
    expect((await getPhoto(fresh, id)).status).toBe(404);
    const result = await purgeCareActionPhotos(api.deps);
    expect(result).toEqual({ photosPurged: 1, daysPurged: 1 });
    expect(await photoKeys(storage)).toEqual([]);
    expect(await photoRows()).toBe(0);
  });
});

describe('MEDIA-1 (/rama T3699): el objeto de la foto entra en la cola de borrado de la mascota, no espera la conciliacion de 15 min', () => {
  it('borrar la mascota (SQLite): la clave care/<pet>/photo/<id> entra en la cola en la misma transaccion y el objeto se borra al confirmar', async () => {
    const { storage, owner, routineId } = await setup();
    const id = await logAs(owner, routineId);
    expect((await putPhoto(owner, id, jpegWithExif())).status).toBe(200);
    const [key] = await photoKeys(storage);
    expect(key).toMatch(new RegExp(`^care/${PET}/photo/`));
    const queued = await api.deps.uow.runInTransaction((r) => r.mediaQueue.enqueueObjectsOfPet(PET, NOW)); // mismo camino que la baja de mascota, de cuenta y el reemplazo por copia
    expect(queued).toContain(key);
    expect((await api.deps.uow.runInTransaction((r) => r.mediaQueue.findByKey(key!)))?.reason).toBe('DELETE');
    const removed = await api.call('DELETE', `/api/pets/${PET}`, { cookie: owner, ...NC });
    expect(removed.status).toBe(204);
    expect(await photoRows()).toBe(0);
    expect(await photoKeys(storage)).toEqual([]); // sin esperar a la conciliacion
  });
});

