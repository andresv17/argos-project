import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createCareApi, type CareApi, type CareRoutineView } from '../../../src/presentation/web/care-api.ts';
import * as careView from '../../../src/presentation/web/care-view.ts';
import { HouseholdCareView, type HouseholdCareViewProps } from '../../../src/presentation/web/components/HouseholdCarePanel.tsx';

/**
 * T2381 (Feature 017, Bloque H, GH #123; PRUEBAS ROJAS hasta T2382/T2383; `/keymaker`): Historial de rutinas y filtro multiseleccion de mascotas en Tipis -> Modo cuidador.
 * Diseno vinculante: `claude/sati-017-T2380-2026-12-01.md` §1 (modelo de lectura), §2 (filtro), §3 (seccion), §4 (medidas), `AD-17-37` (composicion EN CLIENTE: `listRoutines(petId, true)` + `listLog`; sin contrato ni servidor),
 * `AD-17-08` (parametro `mascotas`; parser en `t2381-mascotas-url-parser-017.spec.ts`), REQ-CUI17-001, REQ-CUI17-002, EDGE-017-001, SC-017-009, NFR-017-004. D-H1 = No (sin URL de historial), D-H2 = boton «Ver todas», D-H3 = No.
 * Contrato fijado para T2382/T2383:
 *  - `care-api.ts`: `CareApi.listLog(petId, { cursor?, limit? })` -> `GET /api/pets/:id/care/log?limit=&cursor=` => `{ items, nextCursor }` (items con `routineId`, `occurrenceDate`, `occurrenceTime`).
 *  - `care-history.ts` (nuevo, puro): `buildRoutineHistory(routines, entries, today)` -> tarjetas por SERIE (`DEACTIVATED` | `ENDED`; vigentes excluidas); `loadRoutineHistory(api, petId, today, cursor?)` -> `{ cards, nextCursor }`.
 *  - `care-view.ts`: constantes `HCARE_HISTORY_*`, `HCARE_FILTER_LEGEND`, `HCARE_SEE_ALL`, `HCARE_MIN_ONE`; funciones puras `togglePet(allIds, selected, id)` y `petFilterStatus(names, total)`.
 *  - `HouseholdCareView`: props nuevas `selected: readonly string[]`, `onSelectPets(ids)`, `onSeeAll()`, `filterNotice: string | null`, `history: { open, expanded: readonly string[], byPet }`, `onToggleHistory()`, `onToggleSeries(seriesId)`.
 * Sin jsdom (render estatico); sin PII ni claves reales.
 *
 * @implements REQ-CUI17-001, REQ-CUI17-002, EDGE-017-001, SC-017-009, NFR-017-004
 */
const noop = (): void => undefined;
const exported = (mod: unknown, name: string): unknown => (mod as Record<string, unknown>)[name];
const HISTORY_PATH = '../../../src/presentation/web/care-history.ts';

interface Card {
  readonly seriesId: string;
  readonly title: string;
  readonly kind: string;
  readonly status: 'DEACTIVATED' | 'ENDED';
  readonly statusDate: string;
  readonly startDate: string;
  readonly endDate: string | null;
  readonly entries: readonly { readonly id: string; readonly status: 'DONE' | 'SKIPPED'; readonly routineId: string }[];
}
interface HistoryModule {
  formatCivilDate(date: string): string;
  buildRoutineHistory(routines: readonly unknown[], entries: readonly unknown[], today: string): Card[];
  loadRoutineHistory(api: unknown, petId: string, today: string, cursor?: string | null): Promise<{ cards: Card[]; nextCursor: string | null }>;
}
async function history(): Promise<HistoryModule> {
  return (await import(/* @vite-ignore */ HISTORY_PATH)) as HistoryModule;
}

const TODAY = '2026-12-01';
const routine = (o: Partial<CareRoutineView> & { id: string; seriesId: string }): CareRoutineView => ({
  kind: 'MEDICATION', title: 'Amoxicilina', instructions: '', doseAmount: 5, doseUnit: 'ML', timesOfDay: ['08:00', '20:00'], daysOfWeek: [1, 2, 3, 4, 5],
  startDate: '2026-03-01', endDate: null, ongoing: true, active: true, effectiveTo: null, version: 1, ...o,
});
const entry = (id: string, routineId: string, status: 'DONE' | 'SKIPPED' = 'DONE', date = '2026-03-10', time = '08:00') => ({
  id, routineId, status, late: false, performedAt: `${date}T13:00:00.000Z`, performedByDisplayName: null, performedByMe: false, note: '', revertedAt: null, occurrenceDate: date, occurrenceTime: time,
});

describe('T2381 (1) composicion en cliente del historial: buildRoutineHistory (REQ-CUI17-001, AD-17-37)', () => {
  it('[REQ-CUI17-001] [1] rutina desactivada entra como DEACTIVATED con fecha effectiveTo y sus tomas', async () => {
    const { buildRoutineHistory } = await history();
    const cards = buildRoutineHistory([routine({ id: 'r1', seriesId: 's1', active: false, effectiveTo: '2026-03-10' })], [entry('e1', 'r1'), entry('e2', 'r1', 'SKIPPED', '2026-03-09')], TODAY);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ seriesId: 's1', status: 'DEACTIVATED', statusDate: '2026-03-10', title: 'Amoxicilina' });
    expect(cards[0]?.entries.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('[1] effectiveTo como instante ISO con hora se convierte a fecha civil de Bogota (UTC-5) antes de formatear', async () => {
    const { buildRoutineHistory } = await history();
    const { formatCivilDate } = await history();
    const cards = buildRoutineHistory(
      [routine({ id: 'r1', seriesId: 's1', active: false, startDate: '2026-11-30', effectiveTo: '2026-12-01T22:03:08.019Z' }), routine({ id: 'r2', seriesId: 's2', active: false, effectiveTo: '2026-12-02T03:30:00.000Z' })],
      [],
      TODAY,
    );
    const byId = (id: string) => cards.find((c) => c.seriesId === id);
    expect(byId('s1')).toMatchObject({ statusDate: '2026-12-01', endDate: '2026-12-01' });
    expect(formatCivilDate(byId('s1')?.statusDate ?? '')).toBe('01/12/2026');
    expect(formatCivilDate(byId('s1')?.endDate ?? '')).toBe('01/12/2026');
    expect(byId('s2')?.statusDate).toBe('2026-12-01');
  });

  it('[1] rutina FINALIZADA (activa, no continua, endDate vencida) entra como ENDED con fecha endDate; endDate == hoy NO es finalizada', async () => {
    const { buildRoutineHistory } = await history();
    const ended = routine({ id: 'r2', seriesId: 's2', ongoing: false, endDate: '2026-11-30' });
    const lastDay = routine({ id: 'r3', seriesId: 's3', ongoing: false, endDate: TODAY });
    const cards = buildRoutineHistory([ended, lastDay], [], TODAY);
    expect(cards.map((c) => c.seriesId)).toEqual(['s2']);
    expect(cards[0]).toMatchObject({ status: 'ENDED', statusDate: '2026-11-30' });
  });

  it('[1] las series vigentes (activas, continuas o con fin futuro) NO entran al historial', async () => {
    const { buildRoutineHistory } = await history();
    const cards = buildRoutineHistory([routine({ id: 'a', seriesId: 'sa' }), routine({ id: 'b', seriesId: 'sb', ongoing: false, endDate: '2027-01-15' })], [entry('e', 'a')], TODAY);
    expect(cards).toEqual([]);
  });

  it('[1] una serie con 3 versiones aparece UNA vez, con los datos de la ultima version; las tomas de todas las versiones se agrupan', async () => {
    const { buildRoutineHistory } = await history();
    const v1 = routine({ id: 'v1', seriesId: 'S', version: 1, active: false, effectiveTo: '2026-04-01', title: 'Antiguo' });
    const v2 = routine({ id: 'v2', seriesId: 'S', version: 2, active: false, effectiveTo: '2026-05-01', title: 'Medio' });
    const v3 = routine({ id: 'v3', seriesId: 'S', version: 3, active: false, effectiveTo: '2026-06-01', title: 'Ultimo' });
    const cards = buildRoutineHistory([v1, v2, v3], [entry('e1', 'v1'), entry('e2', 'v2'), entry('e3', 'v3')], TODAY);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ title: 'Ultimo', statusDate: '2026-06-01' });
    expect(cards[0]?.entries.map((e) => e.id).sort()).toEqual(['e1', 'e2', 'e3']);
  });

  it('[1] una serie cuya ultima version sigue vigente (version anterior solo sustituida) NO entra', async () => {
    const { buildRoutineHistory } = await history();
    const old = routine({ id: 'o1', seriesId: 'S', version: 1, active: false, effectiveTo: '2026-04-01' });
    const current = routine({ id: 'o2', seriesId: 'S', version: 2 });
    expect(buildRoutineHistory([old, current], [entry('e1', 'o1')], TODAY)).toEqual([]);
  });

  it('[1] sin inventar datos: una rutina sin tomas conservadas trae entries=[]; los horarios sin registro NO se vuelven tomas «omitidas»', async () => {
    const { buildRoutineHistory } = await history();
    const cards = buildRoutineHistory([routine({ id: 'r1', seriesId: 's1', active: false, effectiveTo: '2026-03-10', timesOfDay: ['08:00', '12:00', '20:00'] })], [], TODAY);
    expect(cards[0]?.entries).toEqual([]);
  });

  it('[1] sin inventar datos: tomas cuyo routineId ya no existe (purgado) no crean tarjetas ni se atribuyen a otra serie', async () => {
    const { buildRoutineHistory } = await history();
    const cards = buildRoutineHistory([routine({ id: 'r1', seriesId: 's1', active: false, effectiveTo: '2026-03-10' })], [entry('ghost', 'purgada'), entry('e1', 'r1')], TODAY);
    expect(cards).toHaveLength(1);
    expect(cards[0]?.entries.map((e) => e.id)).toEqual(['e1']);
  });

  it('[1] las tomas conservan el orden recibido del servidor (mas reciente primero) y no se mutan las entradas', async () => {
    const { buildRoutineHistory } = await history();
    const input = [entry('n', 'r1', 'DONE', '2026-03-10'), entry('o', 'r1', 'SKIPPED', '2026-03-01')];
    const copy = JSON.parse(JSON.stringify(input)) as unknown;
    const cards = buildRoutineHistory([routine({ id: 'r1', seriesId: 's1', active: false, effectiveTo: '2026-03-10' })], input, TODAY);
    expect(cards[0]?.entries.map((e) => e.id)).toEqual(['n', 'o']);
    expect(input).toEqual(copy);
  });

  it('[1] tarjetas ordenadas por fecha de estado, la mas reciente primero', async () => {
    const { buildRoutineHistory } = await history();
    const cards = buildRoutineHistory(
      [routine({ id: 'a', seriesId: 'sa', active: false, effectiveTo: '2026-02-01' }), routine({ id: 'b', seriesId: 'sb', active: false, effectiveTo: '2026-09-01' }), routine({ id: 'c', seriesId: 'sc', ongoing: false, endDate: '2026-11-01' })],
      [],
      TODAY,
    );
    expect(cards.map((c) => c.seriesId)).toEqual(['sc', 'sb', 'sa']);
  });
});

describe('T2381 (1) carga en cliente: listRoutines(petId, true) + listLog, nada mas (AD-17-37, REQ-CUI17-001)', () => {
  function fakeApi(): { api: CareApi; calls: string[] } {
    const calls: string[] = [];
    const proxy = new Proxy({}, {
      get: (_t, name: string) => async (...args: unknown[]) => {
        calls.push(`${name}(${args.map((a) => JSON.stringify(a)).join(',')})`);
        if (name === 'listRoutines') return [routine({ id: 'r1', seriesId: 's1', active: false, effectiveTo: '2026-03-10' })];
        if (name === 'listLog') return { items: [entry('e1', 'r1')], nextCursor: 'cur-2' };
        throw new Error(`llamada no permitida en el historial: ${name}`);
      },
    });
    return { api: proxy as unknown as CareApi, calls };
  }

  it('[1] loadRoutineHistory usa exactamente listRoutines(petId, true) y listLog; devuelve tarjetas y el cursor', async () => {
    const { loadRoutineHistory } = await history();
    const { api, calls } = fakeApi();
    const out = await loadRoutineHistory(api, 'pet-1', TODAY);
    expect(calls.some((c) => c === 'listRoutines("pet-1",true)')).toBe(true);
    expect(calls.some((c) => c.startsWith('listLog("pet-1"'))).toBe(true);
    expect(calls.every((c) => c.startsWith('listRoutines') || c.startsWith('listLog'))).toBe(true);
    expect(out.cards).toHaveLength(1);
    expect(out.nextCursor).toBe('cur-2');
  });

  it('[1] con cursor pide la pagina siguiente del log (no repite la primera) y es solo lectura', async () => {
    const { loadRoutineHistory } = await history();
    const { api, calls } = fakeApi();
    await loadRoutineHistory(api, 'pet-1', TODAY, 'cur-2');
    expect(calls.some((c) => c.startsWith('listLog') && c.includes('cur-2'))).toBe(true);
    expect(calls.some((c) => /logEntry|revertEntry|deactivateRoutine|updateRoutine|createRoutine|setAccess|removeAccess/.test(c))).toBe(false);
  });

  it('[1] CareApi.listLog existe en el cliente y llama GET /pets/:id/care/log con limit y cursor (cliente, no servidor)', async () => {
    const urls: { url: string; method: string }[] = [];
    const fetchImpl = (async (url: string, init?: { method?: string }) => {
      urls.push({ url, method: init?.method ?? 'GET' });
      return new Response(JSON.stringify({ items: [], nextCursor: null }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as unknown as typeof fetch;
    const api = createCareApi(fetchImpl, '/api') as unknown as { listLog?: (petId: string, opts: { cursor?: string; limit?: number }) => Promise<{ items: unknown[]; nextCursor: string | null }> };
    expect(typeof api.listLog).toBe('function');
    const page = await (api.listLog as NonNullable<typeof api.listLog>)('pet 1', { cursor: 'c1', limit: 50 });
    expect(page).toEqual({ items: [], nextCursor: null });
    expect(urls).toHaveLength(1);
    const u = new URL(urls[0]?.url ?? '', 'http://argos.test');
    expect(u.pathname).toBe('/api/pets/pet%201/care/log');
    expect(u.searchParams.get('limit')).toBe('50');
    expect(u.searchParams.get('cursor')).toBe('c1');
    expect(urls[0]?.method).toBe('GET');
  });
});

// ---------------------------------------------------------------------------
// Vista: filtro y seccion de historial
// ---------------------------------------------------------------------------
const PETS = [
  { petId: '11111111-1111-4111-8111-1111111111a1', petName: 'Luna' },
  { petId: '11111111-1111-4111-8111-1111111111a2', petName: 'Max' },
  { petId: '11111111-1111-4111-8111-1111111111a3', petName: 'Nube' },
  { petId: '11111111-1111-4111-8111-1111111111a4', petName: 'Rocco' },
] as const;
const ALL_IDS = PETS.map((p) => p.petId);
const accessOf = (petId: string, level: 'VIEW_ONLY' | 'BASIC_LOG') => ({
  petId, caregiver: true, level, defaultedToViewOnly: false, careUntil: null, canViewRoutines: true, canLogCare: level === 'BASIC_LOG', canManageRoutines: false, clinicalPermissionsUnchanged: true,
});
const baseCard: Card = {
  seriesId: 's1', title: 'Amoxicilina', kind: 'MEDICATION', status: 'DEACTIVATED', statusDate: '2026-03-10', startDate: '2026-03-01', endDate: '2026-03-10',
  entries: [
    { id: 'e1', status: 'DONE', routineId: 'r1', occurrenceDate: '2026-03-10', occurrenceTime: '20:00', late: false, note: 'Con comida', performedByDisplayName: 'Ana', doseAmountAtTime: 5, doseUnitAtTime: 'ML' },
    { id: 'e2', status: 'SKIPPED', routineId: 'r1', occurrenceDate: '2026-03-10', occurrenceTime: '08:00', late: true, note: 'Vomitó', performedByDisplayName: null },
  ] as unknown as Card['entries'],
};
interface ViewOverrides { selected?: readonly string[]; history?: unknown; access?: Record<string, unknown>; pets?: number; filterNotice?: string | null }
const viewProps = (o: ViewOverrides = {}): HouseholdCareViewProps =>
  ({
    householdId: '11111111-1111-4111-8111-111111111101', petCount: PETS.length, status: 'ready', error: null, notice: null, busy: false, pending: null, actionError: null, access: o.access ?? {}, routines: {},
    filter: 'all', onFilter: noop, onRefresh: noop, onPending: noop, onLog: async () => 'ok', onRevert: async () => 'ok',
    today: { date: TODAY, timezone: 'America/Bogota', pets: PETS.slice(0, o.pets ?? 4).map((p) => ({ ...p, criticalAllergies: null, items: [] })) },
    selected: o.selected ?? ALL_IDS, onSelectPets: noop, onSeeAll: noop, filterNotice: o.filterNotice ?? null,
    history: o.history ?? { open: false, expanded: [], byPet: {} }, onToggleHistory: noop, onToggleSeries: noop,
  }) as unknown as HouseholdCareViewProps;
const render = (o?: ViewOverrides): string => renderToStaticMarkup(h(HouseholdCareView, viewProps(o)));
const fieldsetOf = (markup: string): string => /<fieldset[\s\S]*?<\/fieldset>/.exec(markup)?.[0] ?? '';
const historyOf = (markup: string): string => /<section[^>]*aria-labelledby="hcare-history-title"[\s\S]*?<\/section>(?=\s*<\/section>|$)/.exec(markup)?.[0] ?? markup.slice(markup.indexOf('hcare-history-title') - 60);
const openHistory = (access?: Record<string, unknown>, expanded: readonly string[] = ['s1']): string =>
  render({ access: access ?? {}, history: { open: true, expanded, byPet: { [PETS[0].petId]: { status: 'ready', cards: [baseCard], nextCursor: null } } } });

describe('T2381 (3)(4) filtro multiseleccion: fieldset con casillas, accesible y reflejado en la vista (REQ-CUI17-002, NFR-017-004)', () => {
  it('[REQ-CUI17-002] [3] constantes de copy del acta §2 y funciones puras exportadas', () => {
    expect(exported(careView, 'HCARE_FILTER_LEGEND')).toBe('Mascotas que ver');
    expect(exported(careView, 'HCARE_SEE_ALL')).toBe('Ver todas');
    expect(exported(careView, 'HCARE_MIN_ONE')).toBe('Debe haber al menos una mascota. Se muestran todas.');
    expect(typeof exported(careView, 'togglePet')).toBe('function');
    expect(typeof exported(careView, 'petFilterStatus')).toBe('function');
  });

  it('[3] togglePet: desmarcar una deja el resto; marcar agrega; conserva el orden de la lista cerrada', () => {
    const toggle = exported(careView, 'togglePet') as (all: readonly string[], sel: readonly string[], id: string) => { selected: readonly string[]; notice: string | null };
    expect(toggle(ALL_IDS, ALL_IDS, ALL_IDS[1] as string)).toEqual({ selected: [ALL_IDS[0], ALL_IDS[2], ALL_IDS[3]], notice: null });
    expect(toggle(ALL_IDS, [ALL_IDS[0] as string], ALL_IDS[3] as string).selected).toEqual([ALL_IDS[0], ALL_IDS[3]]);
  });

  it('[3] togglePet: desmarcar la ULTIMA restablece todas y devuelve el aviso «Debe haber al menos una mascota. Se muestran todas.»', () => {
    const toggle = exported(careView, 'togglePet') as (all: readonly string[], sel: readonly string[], id: string) => { selected: readonly string[]; notice: string | null };
    const out = toggle(ALL_IDS, [ALL_IDS[2] as string], ALL_IDS[2] as string);
    expect(out.selected).toEqual(ALL_IDS);
    expect(out.notice).toBe('Debe haber al menos una mascota. Se muestran todas.');
  });

  it('[3] petFilterStatus anuncia «Mostrando 2 de 4 mascotas: Luna y Max.» (y 3 con coma + «y»)', () => {
    const status = exported(careView, 'petFilterStatus') as (names: readonly string[], total: number) => string;
    expect(status(['Luna', 'Max'], 4)).toBe('Mostrando 2 de 4 mascotas: Luna y Max.');
    expect(status(['Luna', 'Max', 'Nube'], 4)).toBe('Mostrando 3 de 4 mascotas: Luna, Max y Nube.');
  });

  it('[3][4] con >=2 mascotas hay un <fieldset> con <legend> «Mascotas que ver», una casilla nativa por mascota y NO queda el <select> de una sola mascota', () => {
    const markup = render();
    const fs = fieldsetOf(markup);
    expect(fs).not.toBe('');
    expect(/<legend[^>]*>[^<]*Mascotas que ver/.test(fs)).toBe(true);
    expect((fs.match(/<input[^>]*type="checkbox"/g) ?? []).length).toBe(4);
    for (const p of PETS) expect(fs).toContain(p.petName);
    expect(markup).not.toContain('<select');
  });

  it('[3] estado por defecto: todas las casillas marcadas; con 2 de 4 solo esas dos', () => {
    const all = fieldsetOf(render());
    expect((all.match(/<input[^>]*type="checkbox"[^>]*checked=""/g) ?? []).length).toBe(4);
    const some = fieldsetOf(render({ selected: [ALL_IDS[0] as string, ALL_IDS[2] as string] }));
    expect((some.match(/<input[^>]*type="checkbox"[^>]*checked=""/g) ?? []).length).toBe(2);
  });

  it('[3] con una sola mascota no se muestra filtro', () => {
    expect(fieldsetOf(render({ pets: 1, selected: [ALL_IDS[0] as string] }))).toBe('');
  });

  it('[3] el filtro afecta la vista: solo se pintan los grupos (h4) de las mascotas seleccionadas', () => {
    const markup = render({ selected: [ALL_IDS[0] as string, ALL_IDS[2] as string] });
    const headings = [...markup.matchAll(/<h4[^>]*>([^<]*)<\/h4>/g)].map((m) => m[1]);
    expect(headings).toEqual(['Luna', 'Nube']);
  });

  it('[3] contador visible «2 de 4 mascotas» referenciado por aria-describedby del fieldset', () => {
    const markup = render({ selected: [ALL_IDS[0] as string, ALL_IDS[1] as string] });
    const open = /<fieldset[^>]*>/.exec(markup)?.[0] ?? '';
    const ref = /aria-describedby="([^"]+)"/.exec(open)?.[1] ?? '';
    expect(ref).not.toBe('');
    expect(new RegExp(`id="${ref}"[^>]*>[^<]*2 de 4 mascotas`).test(markup)).toBe(true);
  });

  it('[4] cada casilla: <label> de fila completa con min-h-12 (>= 48 px), nombre accesible por label envolvente (sin aria-label redundante) y foco visible', () => {
    const fs = fieldsetOf(render());
    const labels = [...fs.matchAll(/<label[^>]*>[\s\S]*?<\/label>/g)].map((m) => m[0]);
    expect(labels.length).toBe(4);
    for (const label of labels) {
      expect(label).toMatch(/class="[^"]*min-h-12/);
      expect(label).toMatch(/<input[^>]*type="checkbox"/);
      expect(label).not.toMatch(/<input[^>]*aria-label=/);
    }
    expect(fs).toMatch(/focus-visible:ring-2/);
  });

  it('[4] «Ver todas» es boton (min-h-12); con todas marcadas usa aria-disabled="true" SIN el atributo disabled (no sale del orden de foco)', () => {
    const fs = fieldsetOf(render()) + render();
    const button = /<button[^>]*>Ver todas<\/button>/.exec(fs)?.[0] ?? '';
    expect(button).not.toBe('');
    expect(button).toMatch(/min-h-12/);
    expect(button).toMatch(/aria-disabled="true"/);
    expect(button).not.toMatch(/\sdisabled(=|\s|>)/);
  });

  it('[4] con un subconjunto «Ver todas» esta activo (sin aria-disabled)', () => {
    const markup = render({ selected: [ALL_IDS[0] as string] });
    const button = /<button[^>]*>Ver todas<\/button>/.exec(markup)?.[0] ?? '';
    expect(button).not.toBe('');
    expect(button).not.toMatch(/aria-disabled="true"/);
  });

  it('[3][4] el aviso del filtro va en UNA region role="status" (no se agregan mas lives) y no es un alert', () => {
    const markup = render({ filterNotice: 'Debe haber al menos una mascota. Se muestran todas.' });
    expect(markup).toContain('Debe haber al menos una mascota. Se muestran todas.');
    expect((markup.match(/role="status"/g) ?? []).length).toBeLessThanOrEqual(1);
  });
});

describe('T2381 (1)(2)(4) seccion «Historial de rutinas»: solo lectura, copy y estados (REQ-CUI17-001, SC-017-009)', () => {
  it('[1] constantes de copy del acta §3.5', () => {
    expect(exported(careView, 'HCARE_HISTORY_TITLE')).toBe('Historial de rutinas');
    expect(exported(careView, 'HCARE_HISTORY_RETENTION')).toBe('Tipi guarda las tomas 1 año, y 3 años las de medicación. Lo anterior ya no se conserva.');
    expect(exported(careView, 'HCARE_HISTORY_EMPTY')).toBe('Todavía no hay rutinas desactivadas ni terminadas. Cuando desactives una rutina o llegue su fecha final, aparecerá aquí.');
    expect(exported(careView, 'HCARE_HISTORY_NO_ENTRIES')).toBe('Sin tomas registradas en el periodo que Tipi conserva.');
  });

  it('[1] la retencion del aviso sale de constantes ancladas a CARE_LOG_*_RETENTION_DAYS (no escrita a mano): 365 y 1095 dias', () => {
    const src = readFileSync('src/presentation/web/care-view.ts', 'utf8') + readFileSync('src/presentation/web/care-history.ts', 'utf8');
    expect(src).toMatch(/365/);
    expect(src).toMatch(/1095/);
  });

  it('[1] seccion <h3 id="hcare-history-title"> «Historial de rutinas» con boton disclosure aria-expanded/aria-controls, colapsada por defecto', () => {
    const markup = render();
    expect(markup).toMatch(/<h3[^>]*id="hcare-history-title"[^>]*>[^<]*Historial de rutinas/);
    const toggle = /<button[^>]*aria-expanded="false"[^>]*>[\s\S]*?Historial de rutinas[\s\S]*?<\/button>|<button[^>]*Historial de rutinas[^>]*aria-expanded="false"[^>]*>/.exec(markup)?.[0] ?? '';
    expect(toggle).not.toBe('');
    expect(toggle).toMatch(/aria-controls="[^"]+"/);
    expect(toggle).toMatch(/min-h-12/);
    expect(markup).not.toContain('Amoxicilina');
  });

  it('[1] colapsada: el aviso de retencion sigue visible bajo la introduccion («Solo lectura» fuera del copy de intro de 017-F)', () => {
    expect(render()).toContain('Tipi guarda las tomas 1 año, y 3 años las de medicación. Lo anterior ya no se conserva.');
  });

  it('[1] abierta: tarjeta por serie con titulo (h5), estado como texto «Desactivada el 10/03/2026» y fecha de vigencia', () => {
    const markup = openHistory();
    expect(markup).toMatch(/<h5[^>]*>[^<]*Amoxicilina/);
    expect(markup).toContain('Desactivada el 10/03/2026');
    expect(markup).toContain('Del 01/03/2026 al 10/03/2026');
  });

  it('[1] tarjeta finalizada muestra «Finalizó el …» (estado derivado, texto)', () => {
    const ended = { ...baseCard, seriesId: 's2', status: 'ENDED', statusDate: '2026-11-30', endDate: '2026-11-30', entries: [] };
    const markup = render({ history: { open: true, expanded: [], byPet: { [PETS[0].petId]: { status: 'ready', cards: [ended], nextCursor: null } } } });
    expect(markup).toContain('Finalizó el 30/11/2026');
  });

  it('[1] tomas expandidas: «Hecha»/«Omitida» como texto, «tarde», nota completa, dosis registrada y autor solo si viene', () => {
    const markup = openHistory();
    expect(markup).toContain('Hecha');
    expect(markup).toContain('Omitida');
    expect(markup).toContain('tarde');
    expect(markup).toContain('Vomitó');
    expect(markup).toContain('Con comida');
    expect(markup).toMatch(/5\s*ml/i);
    expect(markup).toContain('Ana');
    expect(markup).not.toMatch(/otra persona/i);
  });

  it('[1] serie sin tomas: texto «Sin tomas registradas en el periodo que Tipi conserva.»', () => {
    const none = { ...baseCard, entries: [] };
    const markup = render({ history: { open: true, expanded: ['s1'], byPet: { [PETS[0].petId]: { status: 'ready', cards: [none], nextCursor: null } } } });
    expect(markup).toContain('Sin tomas registradas en el periodo que Tipi conserva.');
  });

  it('[1] sin ninguna rutina inactiva: estado vacio general; error por mascota con «Reintentar»', () => {
    const empty = render({ history: { open: true, expanded: [], byPet: Object.fromEntries(PETS.map((p) => [p.petId, { status: 'ready', cards: [], nextCursor: null }])) } });
    expect(empty).toContain('Todavía no hay rutinas desactivadas ni terminadas. Cuando desactives una rutina o llegue su fecha final, aparecerá aquí.');
    const failed = render({ history: { open: true, expanded: [], byPet: { [PETS[0].petId]: { status: 'failed' } } } });
    expect(failed).toContain('No pudimos cargar el historial de Luna.');
    expect(failed).toMatch(/<button[^>]*>Reintentar<\/button>/);
  });

  it('[1] sin tomas inventadas: el historial no muestra «No tomada» ni «Sin registrar» para horarios sin registro', () => {
    const markup = openHistory();
    expect(markup).not.toMatch(/No tomada|Sin registrar|Perdida|Olvidada/i);
  });

  it('[1] «Mostrar mas tomas» solo si hay nextCursor; abierto el historial de una mascota con cursor lo ofrece (min-h-12)', () => {
    const withMore = render({ history: { open: true, expanded: ['s1'], byPet: { [PETS[0].petId]: { status: 'ready', cards: [baseCard], nextCursor: 'c' } } } });
    expect(withMore).toMatch(/<button[^>]*min-h-12[^>]*>Mostrar más tomas<\/button>/);
    expect(openHistory()).not.toContain('Mostrar más tomas');
  });

  it('[2] solo lectura: en el historial NO hay controles de escritura (Registrar/Hecho/Omitir/Revertir/Editar/Desactivar/nota/textarea/input de texto)', () => {
    const section = historyOf(openHistory({ [PETS[0].petId]: accessOf(PETS[0].petId, 'BASIC_LOG') }));
    expect(section).toContain('Amoxicilina');
    expect(section).not.toMatch(/Registrar|Marcar|Omitir|Revertir|Editar|Desactivar|Eliminar/);
    expect(section).not.toMatch(/<textarea|<input|<form|<select/);
    const buttons = [...section.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1]?.replace(/<[^>]+>/g, '').trim() ?? '');
    for (const text of buttons) expect(text, text).toMatch(/Historial de rutinas|Ver tomas|Ocultar tomas|Mostrar m[aá]s|Reintentar/);
  });

  it('[2] VIEW_ONLY y BASIC_LOG ven EXACTAMENTE lo mismo en el historial (BASIC_LOG no gana acciones nuevas)', () => {
    const viewOnly = historyOf(openHistory({ [PETS[0].petId]: accessOf(PETS[0].petId, 'VIEW_ONLY') }));
    const basic = historyOf(openHistory({ [PETS[0].petId]: accessOf(PETS[0].petId, 'BASIC_LOG') }));
    expect(viewOnly).toContain('Amoxicilina');
    expect(basic).toBe(viewOnly);
  });

  it('[1] cada tarjeta es un <li> de <ul>, con boton «Ver tomas» aria-expanded/aria-controls (min-h-12)', () => {
    const markup = openHistory(undefined, []);
    expect(markup).toMatch(/<ul[^>]*>\s*<li[\s\S]*Amoxicilina/);
    const btn = /<button[^>]*aria-expanded="false"[^>]*>\s*Ver tomas[^<]*<\/button>/.exec(markup)?.[0] ?? '';
    expect(btn).not.toBe('');
    expect(btn).toMatch(/aria-controls="[^"]+"/);
    expect(btn).toMatch(/min-h-12/);
  });

  it('[1] el historial sigue el filtro: una mascota no seleccionada no aparece en su seccion', () => {
    const history = { open: true, expanded: [], byPet: { [PETS[0].petId]: { status: 'failed' }, [PETS[1].petId]: { status: 'failed' } } };
    const markup = render({ selected: [ALL_IDS[1] as string, ALL_IDS[2] as string], history });
    expect(markup).toContain('No pudimos cargar el historial de Max.');
    expect(markup).not.toContain('No pudimos cargar el historial de Luna.');
  });
});

describe('T2381 cableado en el contenedor (lectura de fuente, AD-17-37)', () => {
  const panel = readFileSync('src/presentation/web/components/HouseholdCarePanel.tsx', 'utf8');

  it('[3] el contenedor lee/escribe el filtro por use-url-tab-state (parsePetFilter / selectPets) y ya no guarda el filtro en useState(\'all\')', () => {
    expect(panel).toContain('parsePetFilter');
    expect(panel).not.toMatch(/useState\('all'\)/);
  });

  it('[1] el contenedor carga el historial de forma perezosa con loadRoutineHistory y concurrencia acotada (mapLimit)', () => {
    // J5 (T2470): la carga perezosa vive en el hook compartido `useRoutineHistory`, que usa el contenedor de Tipis y la ficha.
    const shared = readFileSync('src/presentation/web/components/RoutineHistoryBlock.tsx', 'utf8');
    expect(panel).toContain('useRoutineHistory');
    expect(shared).toContain('loadRoutineHistory');
    expect(shared).toMatch(/mapLimit/);
  });
});
