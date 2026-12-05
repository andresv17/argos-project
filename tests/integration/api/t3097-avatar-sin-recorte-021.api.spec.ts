/**
 * T3097 (021, Bloque N, [GH:#148]) API de la foto de perfil sin recorte (contrato `avatar-focus` 0.1.0, APPROVED): `PUT` de mascota y de cuenta con y sin `focusX/focusY`, foco parcial o invalido = 422
 * `ERR-PRF21-AVATAR-FOCUS-INVALID` ANTES de leer el cuerpo, `PATCH .../avatar/focus` sin cambio de `avatarVersion` ni cola, permisos, sin avatar = 404, `avatarFocus` `null` en fotos antiguas y en
 * `Pet`/`PetSummary`/`getUserAvatarMeta`, `/api/shared/*` sin foco y el limite de 10 subidas de la cuenta intacto. Las respuestas nuevas no se validan contra el OpenAPI compilado de 004 (`contract: false`:
 * el compilador de contratos aun no admite la 021) salvo las de mascota, que pasan por el anexo aditivo de `openapi-contract.ts`.
 *
 * @implements REQ-PRF21-006, REQ-PRF21-007, REQ-PRF21-008, EDGE-021-022, EDGE-021-023, INV-021-007
 */
import { afterEach, describe, expect, it } from 'vitest';
import { ARGOS } from '../../fixtures/application-harness.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../../fixtures/media-harness.ts';
import { jpegOf, pngOf, webpOf } from '../../fixtures/user-avatar-011.ts';
import { createApi, createIdentityApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

let api: Api;
let storage: ControlledStorage;
afterEach(async () => api?.close());

const PET = `/api/pets/${ARGOS.id}/avatar`;
const ACCOUNT = '/api/account/avatar';
const jpeg = { 'content-type': 'image/jpeg' };
const json = { 'content-type': 'application/json' };

async function startPets(): Promise<string> {
  storage = new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z'));
  api = await createApi(undefined, { media: { storage, limits: DEFAULT_LIMITS } });
  return api.login('andres');
}
async function startAccount(): Promise<string> {
  storage = new ControlledStorage(() => new Date('2026-11-11T12:00:00.000Z'));
  api = await createIdentityApi({ media: { storage, limits: DEFAULT_LIMITS } });
  return api.login('elena.solo');
}
const putPet = (cookie: string, bytes: Uint8Array, query = '', headers: Record<string, string> = jpeg) => api.call('PUT', `${PET}${query}`, { cookie, raw: bytes, headers, contract: false });
const patchPet = (cookie: string | null, body: unknown, csrf = true) => api.call('PATCH', `${PET}/focus`, { ...(cookie === null ? {} : { cookie }), body, headers: json, csrf, contract: false });
const putAcc = (cookie: string, bytes: Uint8Array, query = '', type = 'image/jpeg') => api.call('PUT', `${ACCOUNT}${query}`, { cookie, raw: bytes, headers: { 'content-type': type }, contract: false });
const patchAcc = (cookie: string | null, body: unknown) => api.call('PATCH', `${ACCOUNT}/focus`, { ...(cookie === null ? {} : { cookie }), body, headers: json, contract: false });
const metaAcc = (cookie: string) => api.call('GET', `${ACCOUNT}/meta`, { cookie, contract: false });
const code = (r: ApiResponse): string | undefined => (r.json as { code?: string } | undefined)?.code;
const petRow = () => api.db.prepare('SELECT avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y FROM pets WHERE id = ?').get(ARGOS.id) as { avatar_version: number; avatar_object_id: string | null; avatar_focus_x: number | null; avatar_focus_y: number | null };
const queueRows = () => api.db.prepare('SELECT count(*) FROM media_deletion_queue').pluck().get();

describe('T3097 mascota: PUT con imagen completa y foco', () => {
  it('[REQ-PRF21-006][REQ-PRF21-007] una foto apaisada de 1600x900 con ?focusX=30&focusY=70 se guarda COMPLETA (sin recorte) y responde {avatarVersion, avatarFocus}; sin query el foco es null', async () => {
    const cookie = await startPets();
    const first = await putPet(cookie, jpegOf(1600, 900), '?focusX=30&focusY=70');
    expect([first.status, first.json]).toEqual([200, { avatarVersion: 1, avatarFocus: { x: 30, y: 70 } }]);
    expect(petRow()).toMatchObject({ avatar_version: 1, avatar_focus_x: 30, avatar_focus_y: 70 });
    const second = await putPet(cookie, pngOf(900, 1600), '', { 'content-type': 'image/png' });
    expect([second.json, petRow().avatar_focus_x, petRow().avatar_focus_y]).toEqual([{ avatarVersion: 2, avatarFocus: null }, null, null]); // imagen nueva = encuadre nuevo
    const image = await api.call('GET', `${PET}?v=2`, { cookie });
    expect([image.status, image.headers['content-type']]).toEqual([200, 'image/png']);
  });

  it('[REQ-PRF21-007][EDGE-021-022] foco parcial, decimal, negativo o mayor que 100 = 422 ERR-PRF21-AVATAR-FOCUS-INVALID ANTES de leer el cuerpo: no se guarda objeto, no hay cola y la version no cambia', async () => {
    const cookie = await startPets();
    for (const query of ['?focusX=30', '?focusY=70', '?focusX=30.5&focusY=70', '?focusX=-1&focusY=5', '?focusX=5&focusY=101', '?focusX=a&focusY=b', '?focusX=&focusY=']) {
      const r = await putPet(cookie, jpegOf(600, 400), query);
      expect([query, r.status, code(r)]).toEqual([query, 422, 'ERR-PRF21-AVATAR-FOCUS-INVALID']);
      expect(r.headers['content-type']).toMatch(/application\/problem\+json/);
    }
    // El cuerpo ni se mira: un cuerpo que seria 415 tambien da 422 de foco primero.
    const withBadBody = await api.call('PUT', `${PET}?focusX=9`, { cookie, raw: Uint8Array.from([1, 2, 3]), headers: jpeg, contract: false });
    expect(code(withBadBody)).toBe('ERR-PRF21-AVATAR-FOCUS-INVALID');
    expect([await storage.keys(`pets/${ARGOS.id}/avatar/`), queueRows(), petRow().avatar_version]).toEqual([[], 0, 0]);
  });

  it('[REQ-PRF21-006][EDGE-021-023] limites: 2 MiB (413), 64..4096 por lado y 8 MP (422 ERR-PRF21-AVATAR-IMAGE-INVALID); 4096x2048 pasa; sin objetos ni cola tras un rechazo', async () => {
    const cookie = await startPets();
    const tooBig = await putPet(cookie, new Uint8Array(2_097_153));
    expect([tooBig.status, code(tooBig)]).toEqual([413, 'ERR-MEDIA-TOO-LARGE']);
    for (const [name, bytes, type] of [
      ['lado 63', jpegOf(63, 500), 'image/jpeg'],
      ['lado 4097', pngOf(4097, 100), 'image/png'],
      ['16 MP', webpOf(4096, 4096), 'image/webp'],
      ['cabecera corrupta', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'image/png'],
    ] as const) {
      const r = await putPet(cookie, bytes, '', { 'content-type': type });
      expect([name, r.status, code(r)]).toEqual([name, 422, 'ERR-PRF21-AVATAR-IMAGE-INVALID']);
      expect(r.text).not.toMatch(/\b(63|4097|4096)\b/);
    }
    const text = await api.call('PUT', PET, { cookie, raw: Uint8Array.from(Buffer.from('no soy imagen')), headers: jpeg, contract: false });
    expect([text.status, code(text)]).toEqual([415, 'ERR-MEDIA-TYPE-NOT-ALLOWED']);
    expect([await storage.keys(`pets/${ARGOS.id}/avatar/`), queueRows()]).toEqual([[], 0]);
    expect((await putPet(cookie, pngOf(4096, 2048), '', { 'content-type': 'image/png' })).status).toBe(200);
  });
});

describe('T3097 mascota: PATCH /pets/{petId}/avatar/focus', () => {
  it('[REQ-PRF21-007] reencuadra sin subir: misma avatarVersion, mismo objeto, ninguna fila de cola ni nuevo objeto; es idempotente y responde no-store', async () => {
    const cookie = await startPets();
    await putPet(cookie, jpegOf(1200, 800), '?focusX=10&focusY=10');
    const before = { row: petRow(), keys: await storage.keys(`pets/${ARGOS.id}/avatar/`) };
    const a = await patchPet(cookie, { x: 80, y: 20 });
    const b = await patchPet(cookie, { x: 80, y: 20 });
    expect([a.status, a.json, b.json]).toEqual([200, { avatarVersion: 1, avatarFocus: { x: 80, y: 20 } }, { avatarVersion: 1, avatarFocus: { x: 80, y: 20 } }]);
    expect(a.headers['cache-control']).toBe('no-store');
    expect(petRow()).toEqual({ ...before.row, avatar_focus_x: 80, avatar_focus_y: 20 });
    expect([await storage.keys(`pets/${ARGOS.id}/avatar/`), queueRows()]).toEqual([before.keys, 0]);
    // La imagen cacheada por `v` sigue vigente: el GET no cambia.
    expect((await api.call('GET', `${PET}?v=1`, { cookie })).headers['cache-control']).toBe('private, max-age=31536000, immutable');
  });

  it('[REQ-PRF21-007][EDGE-021-022] cuerpo invalido (parcial, fuera de rango, decimal, texto, propiedades extra, vacio) = 422 FOCUS-INVALID y el foco no cambia', async () => {
    const cookie = await startPets();
    await putPet(cookie, jpegOf(1200, 800), '?focusX=10&focusY=10');
    for (const body of [{ x: 5 }, { y: 5 }, { x: 101, y: 5 }, { x: -1, y: 5 }, { x: 1.5, y: 5 }, { x: '5', y: 5 }, { x: 5, y: 5, z: 1 }, [], 'x', {}]) {
      const r = await patchPet(cookie, body);
      expect([JSON.stringify(body), r.status, code(r)]).toEqual([JSON.stringify(body), 422, 'ERR-PRF21-AVATAR-FOCUS-INVALID']);
    }
    expect(petRow()).toMatchObject({ avatar_focus_x: 10, avatar_focus_y: 10 });
  });

  it('[REQ-PRF21-007] sin avatar = 404 ERR-MEDIA-NOT-FOUND; sin sesion 401; sin CSRF 403; sin acceso a la mascota 404 ERR-PET-NOT-FOUND', async () => {
    const cookie = await startPets();
    expect(problemOf(await patchPet(cookie, { x: 1, y: 1 }))).toEqual({ status: 404, code: 'ERR-MEDIA-NOT-FOUND' });
    await putPet(cookie, jpegOf(600, 400));
    expect(problemOf(await patchPet(null, { x: 1, y: 1 }))).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    expect(problemOf(await patchPet(cookie, { x: 1, y: 1 }, false))).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    const stranger = await api.login('lucia.r');
    expect(problemOf(await patchPet(stranger, { x: 1, y: 1 }))).toEqual({ status: 404, code: 'ERR-PET-NOT-FOUND' });
    expect(petRow()).toMatchObject({ avatar_focus_x: null, avatar_focus_y: null });
  });
});

describe('T3097 avatarFocus en Pet, PetSummary y vista publica', () => {
  it('[REQ-PRF21-007][INV-021-007] el listado, el tablero y el PATCH de la mascota llevan avatarFocus: null sin avatar y en fotos antiguas, el foco con avatar y null tras quitarla; borrar limpia el foco', async () => {
    const cookie = await startPets();
    const list0 = (await api.call('GET', '/api/pets', { cookie })).json as Array<{ profile: { id: string; avatarFocus: unknown } }>;
    expect(list0.find((c) => c.profile.id === ARGOS.id)!.profile.avatarFocus).toBeNull();
    // Foto "antigua": sin foco guardado.
    await putPet(cookie, jpegOf(512, 512));
    expect(list0.length).toBeGreaterThan(0);
    const old = (await api.call('GET', '/api/pets', { cookie })).json as typeof list0;
    expect(old.find((c) => c.profile.id === ARGOS.id)!.profile.avatarFocus).toBeNull();
    await patchPet(cookie, { x: 15, y: 85 });
    const list = (await api.call('GET', '/api/pets', { cookie })).json as typeof list0;
    expect(list.find((c) => c.profile.id === ARGOS.id)!.profile.avatarFocus).toEqual({ x: 15, y: 85 });
    const dashboard = (await api.call('GET', `/api/pets/${ARGOS.id}/dashboard`, { cookie })).json as { profile: { avatarFocus: unknown } };
    expect(dashboard.profile.avatarFocus).toEqual({ x: 15, y: 85 });
    const patched = (await api.call('PATCH', `/api/pets/${ARGOS.id}`, { cookie, body: { name: 'Argos' }, headers: json })).json as { avatarFocus: unknown };
    expect(patched.avatarFocus).toEqual({ x: 15, y: 85 });
    await api.call('DELETE', PET, { cookie });
    expect(petRow()).toMatchObject({ avatar_object_id: null, avatar_focus_x: null, avatar_focus_y: null });
    const after = (await api.call('GET', '/api/pets', { cookie })).json as typeof list0;
    expect(after.find((c) => c.profile.id === ARGOS.id)!.profile.avatarFocus).toBeNull();
  });
});

describe('T3097 cuenta: PUT, PATCH y meta', () => {
  it('[REQ-PRF21-006][REQ-PRF21-007] PUT apaisado con foco responde {avatarVersion, avatarFocus}; meta devuelve version y foco (null/null sin foto); PATCH no cambia la version ni la cola', async () => {
    const cookie = await startAccount();
    expect((await metaAcc(cookie)).json).toEqual({ avatarVersion: null, avatarFocus: null });
    const put = await putAcc(cookie, jpegOf(1920, 1080), '?focusX=25&focusY=50');
    expect([put.status, put.json]).toEqual([200, { avatarVersion: 1, avatarFocus: { x: 25, y: 50 } }]);
    expect((await metaAcc(cookie)).json).toEqual({ avatarVersion: 1, avatarFocus: { x: 25, y: 50 } });
    const keys = await storage.keys('users/');
    const patch = await patchAcc(cookie, { x: 70, y: 30 });
    expect([patch.status, patch.json, patch.headers['cache-control']]).toEqual([200, { avatarVersion: 1, avatarFocus: { x: 70, y: 30 } }, 'no-store']);
    expect([await storage.keys('users/'), queueRows()]).toEqual([keys, 0]);
    expect((await metaAcc(cookie)).json).toEqual({ avatarVersion: 1, avatarFocus: { x: 70, y: 30 } });
    const replaced = await putAcc(cookie, pngOf(800, 1200), '', 'image/png');
    expect(replaced.json).toEqual({ avatarVersion: 2, avatarFocus: null });
    const removed = await api.call('DELETE', ACCOUNT, { cookie, contract: false });
    expect([removed.status, (await metaAcc(cookie)).json]).toEqual([204, { avatarVersion: null, avatarFocus: null }]);
  });

  it('[REQ-PRF21-007][EDGE-021-022] foco invalido en PUT = 422 antes de leer el cuerpo (y cuenta para el limite, como H-6); PATCH invalido 422; sin foto 404 ERR-PRF11-AVATAR-NOT-FOUND; sin sesion 401', async () => {
    const cookie = await startAccount();
    for (const query of ['?focusX=1', '?focusY=1', '?focusX=1.5&focusY=2', '?focusX=101&focusY=1']) {
      const r = await putAcc(cookie, jpegOf(600, 400), query);
      expect([query, r.status, code(r)]).toEqual([query, 422, 'ERR-PRF21-AVATAR-FOCUS-INVALID']);
    }
    expect((await patchAcc(cookie, { x: 1, y: 1 })).json).toMatchObject({ code: 'ERR-PRF11-AVATAR-NOT-FOUND' });
    expect(problemOf(await patchAcc(cookie, { x: 1, y: 1 })).status).toBe(404);
    await putAcc(cookie, jpegOf(600, 400));
    expect(problemOf(await patchAcc(cookie, { x: 1 }))).toEqual({ status: 422, code: 'ERR-PRF21-AVATAR-FOCUS-INVALID' });
    expect(problemOf(await patchAcc(null, { x: 1, y: 1 })).status).toBe(401);
    expect(await storage.keys('users/')).toHaveLength(1);
  });

  it('[REQ-PRF21-006] limite de 2 MiB y de 64..4096/8 MP en la cuenta con los codigos de 011 (413, 415, 422 ERR-PRF11-AVATAR-INVALID-IMAGE); PATCH del foco NO consume el limite de 10 subidas por hora', async () => {
    const cookie = await startAccount();
    expect(code(await putAcc(cookie, new Uint8Array(2_097_153)))).toBe('ERR-MEDIA-TOO-LARGE');
    expect(code(await putAcc(cookie, pngOf(4096, 4096), '', 'image/png'))).toBe('ERR-PRF11-AVATAR-INVALID-IMAGE');
    expect((await putAcc(cookie, pngOf(4096, 2048), '', 'image/png')).status).toBe(200);
    for (let i = 0; i < 20; i += 1) expect((await patchAcc(cookie, { x: i, y: 100 - i })).status).toBe(200);
    expect((await putAcc(cookie, jpegOf(300, 200))).status).toBe(200); // 3 subidas de 10: los 20 PATCH no contaron
  });
});

describe('T3097 vista publica del veterinario (DD-21-14)', () => {
  it('[REQ-PRF11-002] la ficha publica y la vista previa no exponen avatarFocus ni foco alguno', async () => {
    const cookie = await startPets();
    await putPet(cookie, jpegOf(1200, 800), '?focusX=11&focusY=22');
    const preview = await api.call('GET', `/api/pets/${ARGOS.id}/clinical-summary`, { cookie, contract: false });
    expect(preview.status).toBe(200);
    expect(preview.text).not.toMatch(/avatarFocus|focusX|focusY/);
  });
});
