import { afterEach, describe, expect, it } from 'vitest';
import { ANDRES, MARIA } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2251 (Feature 016, Bloque E, GH #96; PRUEBAS ROJAS hasta T2252; `/keymaker`): `GET`/`PUT /api/notifications/preferences` sobre la API real y SQLite (`notifications.openapi.yaml` 0.1.2,
 * `notification-preferences.schema.json` 0.1.1): defecto todo activo (fila ausente), `PUT` completo, `actionRequired` siempre `true` y de solo lectura, `actionRequired=false` junto con otros cambios =
 * `422 ERR-PRE16-LOCKED-CATEGORY` SIN persistir nada, propiedad extra o tipo erróneo = `422 ERR-SCHEMA-VALIDATION-FAILED`, orden `403 -> 401 -> 429 -> 422`, `no-store`/`nosniff`, `429` también en `GET`
 * (cubos de lectura y de mutación del limitador, NFR-016-005) y cada persona ve y escribe solo lo suyo.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, INV-NOT16-005, NFR-016-005, ERR-PRE16-LOCKED-CATEGORY
 * Cubre SC-016-017
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-30T12:00:00.000Z';
const URL = '/api/notifications/preferences';
const ALL_ON = { caregiver: true, activity: true, healthQr: true, actionRequired: true };

async function boot(): Promise<string> {
  api = await createApi();
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return api.login('andres');
}
/** `contract: false`: el arnés OpenAPI solo carga los contratos 002/004 (como en las pruebas del Bloque B); la forma se verifica a mano aquí. */
const get = (cookie: string | null): Promise<ApiResponse> => api.call('GET', URL, { cookie, ...NC });
const put = (cookie: string | null, body: unknown, extra: { csrf?: boolean; contract?: boolean } = {}): Promise<ApiResponse> => api.call('PUT', URL, { cookie, body, ...NC, ...extra });
const stored = (userId: string): Promise<unknown> => api.deps.uow.runInTransaction((r) => (r.notifications as unknown as { getPreferences(u: string): Promise<unknown> }).getPreferences(userId));

describe('T2251 GET /api/notifications/preferences (REQ-PRE16-001)', () => {
  it('[REQ-PRE16-001][SC-016-016] sin fila guardada responde 200 con las tres categorías activas y actionRequired = true, con solo las cuatro claves del contrato', async () => {
    const cookie = await boot();
    const r = await get(cookie);
    expect(r.status).toBe(200);
    expect(r.json).toEqual(ALL_ON);
    expect(Object.keys(r.json as object).sort()).toEqual(['actionRequired', 'activity', 'caregiver', 'healthQr']);
  });

  it('[REQ-PRE16-001] tras un PUT, GET devuelve lo guardado; cada cuenta ve solo lo suyo', async () => {
    const cookie = await boot();
    const maria = await api.login('maria.v');
    expect((await put(cookie, { caregiver: false, activity: true, healthQr: false })).status).toBe(200);
    expect((await get(cookie)).json).toEqual({ caregiver: false, activity: true, healthQr: false, actionRequired: true });
    expect((await get(maria)).json).toEqual(ALL_ON);
  });

  it('[INV-NOT16-002] 200, 401 y 429 llevan Cache-Control private, no-store y nosniff, sin ETag ni Last-Modified; sin sesión = 401 uniforme', async () => {
    const cookie = await boot();
    const ok = await get(cookie);
    const anon = await get(null);
    expect(problemOf(anon)).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    for (const r of [ok, anon]) {
      expect(r.headers['cache-control']).toBe('private, no-store');
      expect(r.headers['x-content-type-options']).toBe('nosniff');
      expect(r.headers['etag']).toBeUndefined();
      expect(r.headers['last-modified']).toBeUndefined();
    }
  });

  it('[NFR-016-005] la lectura 121 del minuto responde 429 ERR-RATE-LIMITED también en GET preferences, con Retry-After y las mismas cabeceras; comparte cubo con list y summary', async () => {
    const cookie = await boot();
    for (let i = 0; i < 100; i += 1) expect((await api.call('GET', '/api/notifications/summary', { cookie, ...NC })).status).toBe(200);
    for (let i = 0; i < 20; i += 1) expect((await get(cookie)).status).toBe(200);
    const limited = await get(cookie);
    expect(problemOf(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(limited.headers['cache-control']).toBe('private, no-store');
    expect(limited.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('T2251 PUT /api/notifications/preferences (REQ-PRE16-001, REQ-PRE16-002, INV-NOT16-005)', () => {
  it('[REQ-PRE16-001] reemplaza las tres claves y responde 200 con actionRequired = true; omitir actionRequired es válido; el cambio persiste', async () => {
    const cookie = await boot();
    const r = await put(cookie, { caregiver: false, activity: false, healthQr: true });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ caregiver: false, activity: false, healthQr: true, actionRequired: true });
    expect(await stored(ANDRES)).toMatchObject({ caregiver: false, activity: false, healthQr: true });
    expect((await put(cookie, { caregiver: true, activity: true, healthQr: true, actionRequired: true })).json).toEqual(ALL_ON); // actionRequired = true se acepta
  });

  it('[SC-016-017][INV-NOT16-005] actionRequired = false junto con otros cambios = 422 ERR-PRE16-LOCKED-CATEGORY y NO persiste NADA (ni los otros cambios)', async () => {
    const cookie = await boot();
    await put(cookie, { caregiver: true, activity: true, healthQr: true });
    const r = await put(cookie, { caregiver: false, activity: false, healthQr: false, actionRequired: false });
    expect(problemOf(r)).toEqual({ status: 422, code: 'ERR-PRE16-LOCKED-CATEGORY' });
    expect((await get(cookie)).json).toEqual(ALL_ON);
    expect(await stored(ANDRES)).toMatchObject({ caregiver: true, activity: true, healthQr: true });
  });

  it('[SC-016-017] actionRequired = false sin ningún otro cambio también es 422 ERR-PRE16-LOCKED-CATEGORY y no escribe una fila', async () => {
    const cookie = await boot();
    expect(problemOf(await put(cookie, { caregiver: true, activity: true, healthQr: true, actionRequired: false }))).toEqual({ status: 422, code: 'ERR-PRE16-LOCKED-CATEGORY' });
    const rows = await api.deps.uow.runInTransaction(async (r) => [...(await r.notifications.listAll())]);
    expect(rows).toEqual([]);
    expect((await get(cookie)).json).toEqual(ALL_ON);
  });

  it('[REQ-PRE16-001] cuerpo inválido = 422 ERR-SCHEMA-VALIDATION-FAILED: falta una clave, no booleano, propiedad extra (incluida una categoría inventada) y cuerpo vacío; nada se persiste', async () => {
    const cookie = await boot();
    const bad: unknown[] = [
      { caregiver: true, activity: true },
      { caregiver: 'si', activity: true, healthQr: true },
      { caregiver: true, activity: true, healthQr: true, mute: true },
      { caregiver: true, activity: true, healthQr: true, actionRequired: 'true' },
      {},
    ];
    for (const body of bad) expect(problemOf(await put(cookie, body, NC)), JSON.stringify(body)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect((await get(cookie)).json).toEqual(ALL_ON);
  });

  it('[INV-AUTH-007][orden 403 -> 401 -> 429 -> 422] sin X-Argos-Request = 403 ERR-AUTH-CSRF-REJECTED (antes que 401); sin sesión = 401; sesión válida con cuerpo inválido = 422', async () => {
    const cookie = await boot();
    expect(problemOf(await put(null, ALL_ON, { csrf: false, ...NC }))).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    expect(problemOf(await put(cookie, ALL_ON, { csrf: false, ...NC }))).toEqual({ status: 403, code: 'ERR-AUTH-CSRF-REJECTED' });
    expect(problemOf(await put(null, ALL_ON))).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
    expect(problemOf(await put(cookie, { caregiver: 1 }, NC))).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
  });

  it('[NFR-016-005][orden 429 -> 422] la mutación 61 del minuto responde 429 ERR-RATE-LIMITED ANTES de validar el cuerpo; las lecturas tienen su propio cubo', async () => {
    const cookie = await boot();
    for (let i = 0; i < 100; i += 1) await get(cookie);
    for (let i = 0; i < 60; i += 1) expect((await put(cookie, { caregiver: i % 2 === 0, activity: true, healthQr: true })).status, `PUT #${i + 1}`).toBe(200);
    const limited = await put(cookie, { caregiver: 1 }, NC); // cuerpo inválido: gana el 429
    expect(problemOf(limited)).toEqual({ status: 429, code: 'ERR-RATE-LIMITED' });
    expect(Number(limited.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(limited.headers['cache-control']).toBe('private, no-store');
  });

  it('[REQ-PRE16-001] el PUT de una cuenta no toca las preferencias de otra', async () => {
    const cookie = await boot();
    await put(cookie, { caregiver: false, activity: false, healthQr: false });
    expect(await stored(MARIA)).toMatchObject({ caregiver: true, activity: true, healthQr: true });
  });
});
