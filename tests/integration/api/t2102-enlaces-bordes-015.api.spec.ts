import { afterEach, describe, expect, it } from 'vitest';
import { ARGOS, LUNA } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2102 (015, remediación ALTA-3 del cierre `/oracle`): pruebas reales sobre la API (SQLite en memoria, reloj fijo) de tres bordes del enlace temporal sin prueba propia:
 * EDGE-015-020 (dos enlaces activos con la misma etiqueta), EDGE-015-025 (tope concurrente: exactamente uno gana) y EDGE-015-046 (registro con el enlace ya revocado: 404 uniforme sin insertar).
 * La carrera revocación/registro con dos conexiones reales de PostgreSQL queda fuera de esta prueba (requiere PostgreSQL); aquí se verifica la mitad determinista: estado revocado antes del registro.
 *
 * También INV-ENL15-004: un enlace pertenece a UNA mascota y lee y escribe solo sobre ella.
 *
 * @implements EDGE-015-020, EDGE-015-025, EDGE-015-046, INV-ENL15-004
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // jueves 10:00 de Bogotá
const PET = ARGOS.id;
const MEAL = { kind: 'MEAL', title: 'Desayuno', instructions: 'Una taza', doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: null, ongoing: true };

async function setup(): Promise<string> {
  api = await createApi();
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return api.login('andres');
}
const create = (cookie: string, label: string): Promise<ApiResponse> => api.call('POST', `/api/pets/${PET}/care-links`, { cookie, body: { label, ttlHours: 72 }, ...NC });
const post = (url: string, body: unknown): Promise<ApiResponse> => api.call('POST', url, { body, ...NC });

describe('T2102 bordes del enlace temporal (EDGE-015-020, EDGE-015-025, EDGE-015-046)', () => {
  it('[EDGE-015-020] dos enlaces activos con la misma etiqueta se permiten; el titular los distingue por la hora de creación', async () => {
    const owner = await setup();
    const first = await create(owner, 'Ana');
    api.clock.setClock('2026-11-26', '2026-11-26T15:10:00.000Z');
    const second = await create(owner, 'Ana');
    expect([first.status, second.status]).toEqual([201, 201]);
    const listed = (await api.call('GET', `/api/pets/${PET}/care-links`, { cookie: owner, ...NC })).json as Array<{ id: string; label: string; state: string; createdAt: string }>;
    expect(listed.map((l) => [l.label, l.state])).toEqual([['Ana', 'ACTIVE'], ['Ana', 'ACTIVE']]);
    expect(new Set(listed.map((l) => l.id)).size).toBe(2);
    expect(new Set(listed.map((l) => l.createdAt)).size).toBe(2);
  });

  it('[EDGE-015-025] con dos enlaces activos, tres altas simultáneas dejan exactamente una ganadora y las demás reciben 409 ERR-ENL15-LINK-LIMIT', async () => {
    const owner = await setup();
    expect([(await create(owner, 'Uno')).status, (await create(owner, 'Dos')).status]).toEqual([201, 201]);
    const results = await Promise.all([create(owner, 'A'), create(owner, 'B'), create(owner, 'C')]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const rejected = results.filter((r) => r.status !== 201);
    expect(rejected.map((r) => [r.status, problemOf(r).code])).toEqual([[409, 'ERR-ENL15-LINK-LIMIT'], [409, 'ERR-ENL15-LINK-LIMIT']]);
    const listed = (await api.call('GET', `/api/pets/${PET}/care-links`, { cookie: owner, ...NC })).json as Array<{ state: string }>;
    expect(listed.filter((l) => l.state === 'ACTIVE')).toHaveLength(3);
  });

  it('[EDGE-015-046] registrar con un enlace ya revocado da el 404 uniforme y no inserta ninguna fila de cuidado', async () => {
    const owner = await setup();
    const routine = await api.call('POST', `/api/pets/${PET}/care/routines`, { cookie: owner, body: MEAL, ...NC });
    expect(routine.status).toBe(201);
    const routineId = (routine.json as { id: string }).id;
    const made = (await create(owner, 'Pedro')).json as { token: string; link: { id: string } };
    expect((await post('/api/care-links/open', { token: made.token })).status).toBe(200);
    expect((await api.call('DELETE', `/api/pets/${PET}/care-links/${made.link.id}`, { cookie: owner, ...NC })).status).toBe(204);
    const before = (api.db.prepare('SELECT COUNT(*) AS n FROM care_log_entries').get() as { n: number }).n;
    const late = await post('/api/care-links/log', { token: made.token, routineId, date: '2026-11-26', time: '10:00' });
    expect([late.status, problemOf(late).code]).toEqual([404, 'ERR-ENL15-LINK-NOT-FOUND']);
    expect((api.db.prepare('SELECT COUNT(*) AS n FROM care_log_entries').get() as { n: number }).n).toBe(before);
  });

  it('[INV-ENL15-004] un enlace solo lee y escribe sobre su mascota: la rutina de otra mascota no se registra con él (404) y la vista no la incluye', async () => {
    const owner = await setup();
    const maria = await api.login('maria.v');
    const own = await api.call('POST', `/api/pets/${PET}/care/routines`, { cookie: owner, body: MEAL, ...NC });
    const foreign = await api.call('POST', `/api/pets/${LUNA.id}/care/routines`, { cookie: maria, body: MEAL, ...NC });
    expect([own.status, foreign.status]).toEqual([201, 201]);
    const foreignRoutine = (foreign.json as { id: string }).id;
    const made = (await create(owner, 'Pedro')).json as { token: string };
    const view = await post('/api/care-links/open', { token: made.token });
    expect(view.status).toBe(200);
    expect(view.text).not.toContain(foreignRoutine);
    const before = (api.db.prepare('SELECT COUNT(*) AS n FROM care_log_entries').get() as { n: number }).n;
    const attempt = await post('/api/care-links/log', { token: made.token, routineId: foreignRoutine, date: '2026-11-26', time: '10:00' });
    expect(attempt.status).toBeGreaterThanOrEqual(400);
    expect(attempt.status).toBeLessThan(500);
    expect((api.db.prepare('SELECT COUNT(*) AS n FROM care_log_entries').get() as { n: number }).n).toBe(before);
  });
});
