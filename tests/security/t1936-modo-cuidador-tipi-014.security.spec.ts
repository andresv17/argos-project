/**
 * T1936 (014, Bloque C, `[GH:#93]`; `/seraph`): seguridad del «Modo cuidador» en Tipis sobre la API real (Fastify `inject` sobre SQLite en memoria) y el panel (`renderToStaticMarkup`).
 * (1) VIEW_ONLY: 403 `ERR-ACC-FORBIDDEN` aunque fuerce registrar, omitir o deshacer, sin rastro en el servidor; el panel no ofrece botones (Q14-06 = A, `access/me`).
 * (2) ADMIN/MEMBER/READER no titulares: 200 con respuesta idéntica, byte a byte, exista o no una rutina en la mascota (EDGE-014-004).
 * (3) Ajeno al Tipi: 404 `ERR-HOUSE-NOT-FOUND` uniforme (existente, inexistente, malformado), con el mismo cuerpo.
 * (4) Cero correos, nombres de usuario ni ids de otros miembros en `householdToday`, en los errores y en el panel.
 * (5) 409 de doble toma y 429 sin datos ajenos.
 *
 * @implements REQ-CUI14-003, REQ-CUI14-005, INV-CUI14-001, EDGE-014-003, EDGE-014-004
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement as h } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { ANDRES, CARLOS, LUCIA, MARIA, canonicalState } from '../fixtures/application-harness.ts';
import { ARGOS_ID, H1 } from '../integration/api/api-fixtures.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './exploits/security-harness.ts';
import type { CareHouseholdTodayView, CareOccurrenceView, MyCareAccessView } from '../../src/presentation/web/care-api.ts';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../src/presentation/web/components/HouseholdCarePanel.tsx';

let api: Api;
afterEach(async () => api.close());

const X = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z';
const UNKNOWN = '99999999-9999-4999-8999-999999999999';
const base = `/api/pets/${ARGOS_ID}/care`;
const TODAY = `/api/households/${H1}/care/today`;
const MED = { kind: 'MEDICATION', title: 'Amoxicilina', instructions: 'Con comida', doseAmount: 250, doseUnit: 'MG', timesOfDay: ['08:00'], daysOfWeek: [1, 2, 3, 4, 5, 6, 7], startDate: '2026-11-20', endDate: '2026-12-04' };
const NOTE = 'nota-secreta-del-autor';
const USERNAMES = ['andres', 'maria.v', 'carlos_88', 'lucia.r'];

type Role = 'ADMIN' | 'MEMBER' | 'READER' | 'CAREGIVER';
async function setup(role: Role = 'CAREGIVER'): Promise<{ andres: string; maria: string }> {
  const state = canonicalState();
  state.memberships = state.memberships.map((m) => (m.userId === MARIA ? { ...m, role, status: 'ACTIVE' as const } : m));
  api = await createApi(state);
  api.clock.setClock(NOW.slice(0, 10), NOW);
  return { andres: await api.login('andres'), maria: await api.login('maria.v') };
}
const call = (method: string, url: string, cookie: string | null, body?: unknown): Promise<ApiResponse> => api.call(method, url, { cookie, csrf: true, ...(body === undefined ? {} : { body }), ...X });
const oracle = (r: ApiResponse): [number, string] => [r.status, problemOf(r).code ?? ''];
const stable = (r: ApiResponse): unknown => {
  const { instance: _i, traceId: _t, requestId: _r, ...rest } = r.json as Record<string, unknown>;
  return rest;
};
/** Ninguna cadena que identifique a otro miembro (id, usuario, correo) en un cuerpo. */
function expectNoMemberData(text: string, label: string): void {
  for (const leaked of [ANDRES, MARIA, CARLOS, LUCIA, ...USERNAMES]) expect(text, `${label}: ${leaked}`).not.toContain(leaked);
  expect(text, label).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+|mailto:/);
}

describe('T1936 (1) VIEW_ONLY no escribe aunque fuerce la llamada (REQ-CUI14-003, INV-CUI14-001)', () => {
  for (const level of ['sin nivel (por defecto)', 'VIEW_ONLY explícito'] as const) {
    it(`CAREGIVER ${level}: ve sus pendientes, access/me dice canLogCare=false y registrar/omitir/deshacer son 403 ERR-ACC-FORBIDDEN sin rastro`, async () => {
      const { andres, maria } = await setup('CAREGIVER');
      if (level === 'VIEW_ONLY explícito') expect((await call('PUT', `${base}/access/${MARIA}`, andres, { level: 'VIEW_ONLY' })).status).toBe(201);
      const routine = (await call('POST', `${base}/routines`, andres, MED)).json as { id: string };
      const occurrence = { routineId: routine.id, occurrenceDate: '2026-11-26', occurrenceTime: '08:00' };
      const done = await call('POST', `${base}/log`, andres, { ...occurrence, status: 'DONE', note: NOTE });
      expect(done.status).toBe(201);
      const entryId = (done.json as { id: string }).id;
      // el «hoy» del Tipi sí lo ve (consulta), y el permiso por mascota llega con access/me
      const view = await call('GET', TODAY, maria);
      expect(view.status).toBe(200);
      expect(JSON.stringify(view.json)).toContain('Amoxicilina');
      expect((await call('GET', `${base}/access/me`, maria)).json).toMatchObject({ canViewRoutines: true, canLogCare: false, canManageRoutines: false });
      // forzando la llamada: todas las mutaciones del Modo cuidador son 403
      for (const status of ['DONE', 'SKIPPED']) {
        const r = await call('POST', `${base}/log`, maria, { ...occurrence, occurrenceTime: '20:00', status });
        expect(oracle(r), `log ${status}`).toEqual([403, 'ERR-ACC-FORBIDDEN']);
      }
      const revert = await call('POST', `${base}/log/${entryId}/revert`, maria, { reason: 'x' });
      expect(oracle(revert)).toEqual([403, 'ERR-ACC-FORBIDDEN']);
      expectNoMemberData(JSON.stringify(revert.json), 'revert 403');
      // el servidor no cambió: una sola entrada, la de Andrés, sin revertir
      const log = (await call('GET', `${base}/log`, andres)).json as { items: Array<{ id: string; revertedAt: string | null }> };
      expect(log.items).toHaveLength(1);
      expect(log.items[0]).toMatchObject({ id: entryId, revertedAt: null });
    });
  }
});

describe('T1936 (2) no titulares: respuesta idéntica y sin filtrar mascotas ajenas (EDGE-014-004, REQ-CUI14-005)', () => {
  it('ADMIN, MEMBER y READER reciben 200 con el MISMO cuerpo exista o no una rutina, sin datos de cuidado', async () => {
    const bodies: string[] = [];
    for (const role of ['ADMIN', 'MEMBER', 'READER'] as const) {
      const { andres, maria } = await setup(role);
      const empty = await call('GET', TODAY, maria);
      await call('POST', `${base}/routines`, andres, MED);
      const withRoutine = await call('GET', TODAY, maria);
      expect([empty.status, withRoutine.status], role).toEqual([200, 200]);
      expect(withRoutine.text, role).toBe(empty.text);
      const text = JSON.stringify(withRoutine.json);
      expect(text).not.toContain('Amoxicilina');
      expectNoMemberData(text, `${role} hoy`);
      bodies.push(withRoutine.text);
      await api.close();
    }
    expect(new Set(bodies).size).toBe(1);
    api = await createApi(canonicalState());
  });
});

describe('T1936 (3) ajeno al Tipi: 404 uniforme ERR-HOUSE-NOT-FOUND (REQ-CUI14-005)', () => {
  it('Tipi existente ajeno, inexistente y malformado dan el mismo 404 y el mismo cuerpo; sin sesión es 401', async () => {
    await setup();
    for (const user of ['lucia.r', 'carlos_88']) {
      const cookie = await api.login(user);
      const answers = [] as ApiResponse[];
      for (const id of [H1, UNKNOWN, 'no-es-un-uuid', `${H1}%00`]) {
        const r = await call('GET', `/api/households/${id}/care/today`, cookie);
        expect(oracle(r), `${user} ${id}`).toEqual([404, 'ERR-HOUSE-NOT-FOUND']);
        expect(r.headers['cache-control']).toBe('private, no-store');
        answers.push(r);
      }
      for (const r of answers) expect(stable(r)).toEqual(stable(answers[0]!));
      expectNoMemberData(JSON.stringify(answers[0]!.json), `${user} 404`);
    }
    expect(oracle(await call('GET', TODAY, null))).toEqual([401, 'ERR-AUTH-UNAUTHENTICATED']);
  });
});

describe('T1936 (4) sin correos ni datos personales en householdToday (REQ-CUI14-005)', () => {
  it('el «hoy» del Tipi del titular y de un cuidador BASIC_LOG no contiene ids, usuarios ni correos de miembros; la entrada solo trae nombre visible', async () => {
    const { andres, maria } = await setup('CAREGIVER');
    expect((await call('PUT', `${base}/access/${MARIA}`, andres, { level: 'BASIC_LOG' })).status).toBe(201);
    const routine = (await call('POST', `${base}/routines`, andres, MED)).json as { id: string };
    const entry = { routineId: routine.id, occurrenceDate: '2026-11-26', occurrenceTime: '08:00', status: 'DONE', note: NOTE };
    expect((await call('POST', `${base}/log`, maria, entry)).status).toBe(201);
    for (const [who, cookie] of [['titular', andres], ['cuidador', maria]] as const) {
      const r = await call('GET', TODAY, cookie);
      expect(r.status, who).toBe(200);
      const group = (r.json as { pets: Array<{ items: Array<{ logEntry: Record<string, unknown> | null }> }> }).pets[0]!;
      const logEntry = group.items[0]!.logEntry!;
      expect(Object.keys(logEntry).sort(), who).not.toEqual(expect.arrayContaining(['userId', 'performedByUserId', 'email']));
      // el único dato de persona permitido es el nombre visible del autor del registro (EDGE-014-003: «quién y cuándo»)
      expectNoMemberData(JSON.stringify(r.json).replace(/"performedByDisplayName":"[^"]*"/g, ''), `hoy ${who}`);
      expect(logEntry['performedByDisplayName'], who).toEqual(expect.any(String));
    }
  });
});

describe('T1936 (5) 409 de doble toma y 429 no revelan datos ajenos (EDGE-014-003)', () => {
  it('409: solo displayName, hora y estado; 429: solo código, sin ids ni usuarios', async () => {
    const { andres, maria } = await setup('CAREGIVER');
    expect((await call('PUT', `${base}/access/${MARIA}`, andres, { level: 'BASIC_LOG' })).status).toBe(201);
    const routine = (await call('POST', `${base}/routines`, andres, MED)).json as { id: string };
    const entry = { routineId: routine.id, occurrenceDate: '2026-11-26', occurrenceTime: '08:00', status: 'DONE' };
    const first = await call('POST', `${base}/log`, andres, { ...entry, note: NOTE });
    expect(first.status).toBe(201);
    const conflict = await call('POST', `${base}/log`, maria, entry);
    expect(oracle(conflict)).toEqual([409, 'ERR-CAR12-ALREADY-LOGGED']);
    expect(Object.keys((conflict.json as { existing: object }).existing).sort()).toEqual(['performedAt', 'performedByDisplayName', 'status']);
    const text = JSON.stringify(conflict.json);
    expect(text).not.toContain(NOTE);
    expect(text).not.toContain((first.json as { id: string }).id);
    expectNoMemberData(text.replace(/"performedByDisplayName":"[^"]*"/, ''), '409');
    let limited: ApiResponse | null = null;
    for (let i = 0; i < 35 && limited === null; i += 1) {
      const r = await call('POST', `${base}/log/${UNKNOWN}/revert`, andres, {});
      if (r.status === 429) limited = r;
    }
    expect(limited?.status).toBe(429);
    expect(oracle(limited!)).toEqual([429, 'ERR-RATE-LIMITED']);
    // `instance` repite la ruta de la propia petición del llamante; el resto del problema no lleva ids ni usuarios
    const { instance: _instance, ...problem } = limited!.json as Record<string, unknown>;
    expectNoMemberData(JSON.stringify(problem), '429');
    expect(JSON.stringify(problem)).not.toContain(ARGOS_ID);
  });
});

/* ---------- Panel (UI) ---------- */
const PET = '44444444-4444-4444-8444-444444444401';
const occ: CareOccurrenceView = { routineId: '55555555-5555-4555-8555-555555555501', kind: 'MEDICATION', title: 'Antibiótico', doseAmount: 5, doseUnit: 'ML', instructions: 'Con comida', occurrenceDate: '2026-11-28', occurrenceTime: '08:00', state: 'PENDING', logEntry: null };
const done = { ...occ, state: 'DONE' as const, logEntry: { id: 'e1', status: 'DONE' as const, late: false, performedAt: '2026-11-28T10:00:00.000Z', performedByDisplayName: 'Ana', performedByMe: false, note: '', revertedAt: null } };
const accessOf = (over: Partial<MyCareAccessView>): MyCareAccessView => ({ petId: PET, caregiver: true, level: 'VIEW_ONLY', defaultedToViewOnly: false, careUntil: null, canViewRoutines: true, canLogCare: false, canManageRoutines: false, clinicalPermissionsUnchanged: true, ...over });
const noop = (): void => undefined;
const panel = (items: CareOccurrenceView[], access: HouseholdCareViewProps['access']): string =>
  renderToStaticMarkup(
    h(HouseholdCareView, {
      householdId: H1, petCount: 1, status: 'ready', today: { date: '2026-11-28', timezone: 'America/Bogota', pets: [{ petId: PET, petName: 'Atenea', criticalAllergies: null, items }] } satisfies CareHouseholdTodayView, error: null, notice: null, busy: false,
      pending: null, actionError: null, access, routines: {}, selected: [PET], onSelectPets: noop, onSeeAll: noop, filterNotice: null, history: { open: false, expanded: [], byPet: {} }, onToggleHistory: noop, onToggleSeries: noop, onRefresh: noop, onPending: noop, onLog: async () => 'ok', onRevert: async () => 'ok',
    } as unknown as HouseholdCareViewProps),
  );

describe('T1936 (6) panel: el cliente no habilita escritura por ver la pestaña (INV-CUI14-001)', () => {
  it('VIEW_ONLY, sin acceso cargado o fallido y READER-sin-canLogCare: ningún botón de registrar, omitir ni deshacer; sin correos ni identificadores en aria-label', () => {
    const cases: Array<[string, HouseholdCareViewProps['access']]> = [
      ['VIEW_ONLY', { [PET]: accessOf({}) }],
      ['cargando', {}],
      ['fallido', { [PET]: 'failed' }],
      ['sin ver rutinas', { [PET]: accessOf({ caregiver: false, level: null, canViewRoutines: false }) }],
    ];
    for (const [name, access] of cases) {
      for (const items of [[occ], [done]]) {
        const markup = panel(items, access);
        expect(markup, name).not.toMatch(/Marcar como hecho|Omitir|Deshacer/);
        expect(markup, name).not.toMatch(/@|mailto:/);
        const labels = [...markup.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1]!);
        for (const label of labels) {
          expectNoMemberData(label, `${name} aria-label`);
          expect(label, name).not.toMatch(new RegExp(PET));
        }
      }
    }
  });
  it('contraste: BASIC_LOG sí ofrece las acciones (la ausencia anterior no es un panel roto)', () => {
    expect(panel([occ], { [PET]: accessOf({ level: 'BASIC_LOG', canLogCare: true }) })).toMatch(/Marcar como hecho/);
  });
});
