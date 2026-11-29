import { afterEach, describe, expect, it } from 'vitest';
import { hashCareLinkToken } from '../../../src/application/use-cases/care-link-support.ts';
import { authorNameOf, reverterNameOf } from '../../../src/application/use-cases/care-support.ts';
import type { CareLogRecord } from '../../../src/application/ports/care.port.ts';
import { ARGOS } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * H-E4 (Feature 015, Bloque E, GH #90; `/keymaker`): la API de historial de 012 traduce la autoría por enlace para quien tiene sesión: «{etiqueta} (enlace temporal)» en el historial y en el 409,
 * «Deshecha por el enlace a las HH:MM» al titular, sin cambio para registros de cuenta y sin exponer token, hash ni ids de enlace.
 *
 * @implements REQ-ENL15-004, REQ-ENL15-009, INV-ENL15-009, SC-015-023, SC-015-025
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // jueves 10:00 de Bogotá
const PET = ARGOS.id;
const MEAL = { kind: 'MEAL', title: 'Desayuno', instructions: 'Una taza', doseAmount: null, doseUnit: null, timesOfDay: ['10:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: null, ongoing: true };
const base = `/api/pets/${PET}/care`;

async function setup(): Promise<{ owner: string; routineId: string }> {
  api = await createApi();
  api.clock.setClock(NOW.slice(0, 10), NOW);
  const owner = await api.login('andres');
  const r = await api.call('POST', `${base}/routines`, { cookie: owner, body: MEAL, ...NC });
  expect(r.status).toBe(201);
  return { owner, routineId: (r.json as { id: string }).id };
}
async function link(owner: string, label: string): Promise<{ token: string; id: string }> {
  const r = await api.call('POST', `/api/pets/${PET}/care-links`, { cookie: owner, body: { label, ttlHours: 72 }, ...NC });
  expect(r.status).toBe(201);
  const body = r.json as { token: string; link: { id: string } };
  return { token: body.token, id: body.link.id };
}
const post = (url: string, body: unknown): Promise<ApiResponse> => api.call('POST', url, { body, ...NC });
const linkLog = (token: string, routineId: string): Promise<ApiResponse> => post('/api/care-links/log', { token, routineId, date: '2026-11-26', time: '10:00' });
const history = (cookie: string): Promise<ApiResponse> => api.call('GET', `${base}/log?limit=10&includeReverted=true`, { cookie, ...NC });
type Item = { performedByDisplayName: string | null; performedByMe: boolean; revertedAt: string | null; revertedByDisplayName?: string | null };

describe('autoría por enlace en el historial de 012 (REQ-ENL15-004, H-E4)', () => {
  it('un registro del enlace aparece al titular como «{etiqueta} (enlace temporal)», no «Usuario eliminado», y la respuesta no trae token, hash ni ids de enlace', async () => {
    const { owner, routineId } = await setup();
    const one = await link(owner, 'María — fin de semana');
    expect((await linkLog(one.token, routineId)).status).toBe(201);
    const page = await history(owner);
    expect(page.status).toBe(200);
    const items = (page.json as { items: Item[] }).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ performedByDisplayName: 'María — fin de semana (enlace temporal)', performedByMe: false });
    expect(page.text).not.toContain('Usuario eliminado');
    for (const secret of [one.token, hashCareLinkToken(one.token), one.id]) expect(page.text).not.toContain(secret);
    expect(page.text).not.toMatch(/performedByLinkId|performedByLabel|revertedByLinkId|linkId/);
  });

  it('el enlace deshace lo propio: el titular ve «Deshecha por el enlace a las HH:MM» (hora de Bogotá de revertedAt) sin datos del enlace', async () => {
    const { owner, routineId } = await setup();
    const one = await link(owner, 'Pedro');
    const entryId = ((await linkLog(one.token, routineId)).json as { entryId: string }).entryId;
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:07:00.000Z');
    expect((await post('/api/care-links/log/revert', { token: one.token, entryId })).status).toBe(204);
    const page = await history(owner);
    const item = (page.json as { items: Item[] }).items[0]!;
    expect(item).toMatchObject({ performedByDisplayName: 'Pedro (enlace temporal)', revertedByDisplayName: 'Deshecha por el enlace a las 10:07' });
    expect(item.revertedAt).toBe('2026-11-26T15:07:00.000Z');
    for (const secret of [one.token, hashCareLinkToken(one.token), one.id]) expect(page.text).not.toContain(secret);
  });

  it('un registro de cuenta no cambia: nombre de la cuenta y, al deshacer, el nombre de quien deshizo', async () => {
    const { owner, routineId } = await setup();
    const logged = await api.call('POST', `${base}/log`, { cookie: owner, body: { routineId, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE' }, ...NC });
    expect([201, 200]).toContain(logged.status);
    const id = (logged.json as { id: string }).id;
    const live = ((await history(owner)).json as { items: Item[] }).items[0]!;
    expect(live.performedByDisplayName).not.toContain('enlace temporal');
    expect(live.performedByDisplayName).not.toBe('Usuario eliminado');
    expect(live.performedByMe).toBe(true);
    expect((await api.call('POST', `${base}/log/${id}/revert`, { cookie: owner, ...NC })).status).toBe(200);
    const undone = ((await history(owner)).json as { items: Item[] }).items[0]!;
    expect(undone.revertedByDisplayName).toBe(live.performedByDisplayName);
  });

  it('el 409 para quien tiene sesión nombra «{etiqueta} (enlace temporal)» cuando la toma la hizo un enlace', async () => {
    const { owner, routineId } = await setup();
    const one = await link(owner, 'María');
    await linkLog(one.token, routineId);
    const conflict = await api.call('POST', `${base}/log`, { cookie: owner, body: { routineId, occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE' }, ...NC });
    expect([conflict.status, problemOf(conflict).code]).toEqual([409, 'ERR-CAR12-ALREADY-LOGGED']);
    expect(conflict.json).toMatchObject({ existing: { performedByDisplayName: 'María (enlace temporal)', status: 'DONE' } });
    expect(Object.keys((conflict.json as { existing: object }).existing).sort()).toEqual(['performedAt', 'performedByDisplayName', 'status']);
    for (const secret of [one.token, hashCareLinkToken(one.token), one.id]) expect(conflict.text).not.toContain(secret);
  });
});

describe('purga del enlace tras deshacer (B-5)', () => {
  const entry = (over: Partial<CareLogRecord>): CareLogRecord => ({ id: 'e1', petId: PET, routineId: 'r1', seriesId: 's1', occurrenceDate: '2026-11-26', occurrenceTime: '10:00', status: 'DONE', late: false, performedAt: NOW, performedByUserId: null, doseAmountAtTime: null, doseUnitAtTime: null, note: null, revertedAt: NOW, revertedByUserId: null, revertReason: null, performedByLinkId: null, performedByLabel: 'Cuidador temporal', revertedByLinkId: null, ...over });
  it('enlace purgado tras deshacer (sin cuenta ni enlace que lo deshizo) dice «Revertido por otra persona», no «Usuario eliminado»', () => {
    expect(reverterNameOf(entry({}), new Map())).toBe('Revertido por otra persona');
  });
  it('la rama del autor eliminado (A-1) no cambia: sigue «Usuario eliminado» desde la etiqueta, y sin deshacer no hay revertidor', () => {
    expect(authorNameOf(entry({ performedByLabel: 'Usuario eliminado', revertedAt: null }), new Map())).toBe('Usuario eliminado');
    expect(authorNameOf(entry({ performedByLabel: null }), new Map())).toBe('Usuario eliminado');
    expect(reverterNameOf(entry({ revertedAt: null }), new Map())).toBeNull();
  });
});

