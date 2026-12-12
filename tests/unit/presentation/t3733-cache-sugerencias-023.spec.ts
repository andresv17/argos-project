/**
 * T3733 [TEST] (023, Bloque K; REQ-SUG23-001..005, INV-023-008, EDGE-023-013, EDGE-023-016, SC-023-011): caché de sesión de «Deja tu sugerencia» solo en memoria del módulo.
 * Pinta lo guardado y refresca sin bloquear, un fallo del refresco no vacía lo pintado, descarte tras mutación, aislamiento entre cuentas, época que descarta lecturas en vuelo,
 * función apagada sin pintar desde la caché y prueba estática que prohíbe `localStorage`/`sessionStorage` en la vista y su caché.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SuggestionsApiError, SUGGESTIONS_DISABLED_CODE, SUGGESTIONS_UNEXPECTED_CODE, type MySuggestionData, type RoadmapItemData, type SuggestionsApi, type SuggestionsConfigData } from '../../../src/presentation/web/suggestions-api.ts';
import { SUGGESTIONS_RESOURCES, discardSuggestionsCache, loadSuggestionsScreen, readSuggestionsSnapshot, refreshMine } from '../../../src/presentation/web/suggestions-cache.ts';
import { bindSessionToCache, createSwrCache } from '../../../src/presentation/web/swr-cache.ts';

const CONFIG: SuggestionsConfigData = { headerText: 'Hola', headerPhotoUrl: null, textMaxChars: 1000, dailyLimit: 2, dailyRemaining: 2, pendingCap: 5, pendingRemaining: 5, resetsAt: '2026-12-12T05:00:00.000Z', noticeVersion: 'ai-1' };
const MINE: readonly MySuggestionData[] = [{ id: 's1', text: 'Mas fotos', createdAt: '2026-12-11T10:00:00.000Z', status: 'Pending' }];
const ROAD: readonly RoadmapItemData[] = [{ publicTitle: 'Recordatorios', category: 'Salud', status: 'Planned' }];
const deferred = <T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const fakeApi = (over: Partial<SuggestionsApi> = {}): SuggestionsApi => ({
  config: async () => CONFIG,
  send: async () => {
    throw new Error('no usado');
  },
  getConsent: async () => ({ purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: true, grantedAt: null }),
  grantConsent: async () => ({ purpose: 'SUGGESTIONS', noticeVersion: 'ai-1', granted: true, grantedAt: null }),
  deleteMine: async () => undefined,
  mine: async () => MINE,
  roadmap: async () => ROAD,
  ...over,
});
const handlers = () => {
  const seen = { config: [] as string[], granted: [] as boolean[], mine: [] as number[], roadmap: [] as number[] };
  return {
    seen,
    onConfig: (_v: SuggestionsConfigData, from: 'cache' | 'network') => void seen.config.push(from),
    onConsent: (g: boolean) => void seen.granted.push(g),
    onMine: (m: readonly MySuggestionData[]) => void seen.mine.push(m.length),
    onRoadmap: (r: readonly RoadmapItemData[]) => void seen.roadmap.push(r.length),
  };
};

describe('t3733 pinta desde caché y refresca [REQ-SUG23-001, REQ-SUG23-002]', () => {
  it('REQ-SUG23-001, REQ-SUG23-002, SC-023-011: primera visita: solo red, y guarda las cuatro lecturas', async () => {
    const cache = createSwrCache();
    const h = handlers();
    const r = await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...h });
    expect(r).toEqual({ ok: true });
    expect(h.seen.config).toEqual(['network']);
    expect(readSuggestionsSnapshot(cache, 'u1')).toEqual({ config: CONFIG, granted: true, mine: MINE, roadmap: ROAD });
  });
  it('al volver: entrega lo guardado ANTES de que responda la red y luego lo fresco, sin bloquear', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    const gate = deferred<SuggestionsConfigData>();
    const h = handlers();
    const pending = loadSuggestionsScreen({ api: fakeApi({ config: () => gate.promise }), cache, userId: 'u1', isCancelled: () => false, ...h });
    expect(h.seen.config).toEqual(['cache']);
    expect(h.seen.mine).toEqual([1]);
    expect(h.seen.roadmap).toEqual([1]);
    expect(h.seen.granted).toEqual([true]);
    gate.resolve({ ...CONFIG, dailyRemaining: 1 });
    await pending;
    expect(h.seen.config).toEqual(['cache', 'network']);
    expect(cache.get<SuggestionsConfigData>('u1', SUGGESTIONS_RESOURCES.config)?.dailyRemaining).toBe(1);
  });
  it('un fallo del refresco no vacía lo guardado ni lo pintado (se devuelve el error)', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    const boom = new SuggestionsApiError(SUGGESTIONS_UNEXPECTED_CODE, 0);
    const h = handlers();
    const r = await loadSuggestionsScreen({ api: fakeApi({ config: async () => { throw boom; }, mine: async () => { throw boom; } }), cache, userId: 'u1', isCancelled: () => false, ...h });
    expect(r).toEqual({ ok: false, error: boom });
    expect(h.seen.config).toEqual(['cache']);
    expect(readSuggestionsSnapshot(cache, 'u1').config).toEqual(CONFIG);
    expect(readSuggestionsSnapshot(cache, 'u1').mine).toEqual(MINE);
  });
  it('un fallo complementario (mine/roadmap) no tumba la configuración', async () => {
    const cache = createSwrCache();
    const r = await loadSuggestionsScreen({ api: fakeApi({ mine: async () => { throw new SuggestionsApiError(SUGGESTIONS_UNEXPECTED_CODE, 500); } }), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    expect(r).toEqual({ ok: true });
  });
  it('si el componente se desmonta (isCancelled) no pinta, pero la respuesta queda guardada para la próxima visita', async () => {
    const cache = createSwrCache();
    const h = handlers();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => true, ...h });
    expect(h.seen.config).toEqual([]);
    expect(cache.get('u1', SUGGESTIONS_RESOURCES.config)).toEqual(CONFIG);
  });
  it('sin usuario no hay caché', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: null, isCancelled: () => false, ...handlers() });
    expect(cache.size()).toBe(0);
    expect(readSuggestionsSnapshot(cache, null)).toEqual({});
  });
});

describe('t3733 descarte tras mutación [REQ-SUG23-003]', () => {
  it('REQ-SUG23-003: tras enviar/aceptar/borrar lo del usuario se descarta y «refreshMine» guarda solo lo fresco', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    discardSuggestionsCache(cache, 'u1');
    expect(readSuggestionsSnapshot(cache, 'u1')).toEqual({});
    const fresh: readonly MySuggestionData[] = [...MINE, { id: 's2', text: 'Otra', createdAt: '2026-12-11T11:00:00.000Z', status: 'Pending' }];
    const seen: number[] = [];
    await refreshMine({ api: fakeApi({ mine: async () => fresh }), cache, userId: 'u1', onMine: (m) => void seen.push(m.length) });
    expect(seen).toEqual([2]);
    expect(readSuggestionsSnapshot(cache, 'u1')).toEqual({ mine: fresh });
  });
  it('una lectura en vuelo anterior a la mutación no repinta lo viejo (época)', async () => {
    const cache = createSwrCache();
    const gate = deferred<readonly MySuggestionData[]>();
    const h = handlers();
    const pending = loadSuggestionsScreen({ api: fakeApi({ mine: () => gate.promise }), cache, userId: 'u1', isCancelled: () => false, ...h });
    discardSuggestionsCache(cache, 'u1'); // el usuario envía mientras la lectura vieja sigue en vuelo
    gate.resolve(MINE);
    await pending;
    expect(h.seen.mine).toEqual([]);
    expect(cache.get('u1', SUGGESTIONS_RESOURCES.mine)).toBeUndefined();
  });
});

describe('t3733 aislamiento entre cuentas [REQ-SUG23-003, EDGE-023-016]', () => {
  it('EDGE-023-016: otra cuenta nunca lee lo de la anterior (clave usuario + recurso)', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    expect(readSuggestionsSnapshot(cache, 'u2')).toEqual({});
    expect(readSuggestionsSnapshot(cache, 'u1').mine).toEqual(MINE);
    discardSuggestionsCache(cache, 'u2');
    expect(readSuggestionsSnapshot(cache, 'u1').mine).toEqual(MINE);
  });
  it('cerrar sesión o cambiar de cuenta vacía todo, y la respuesta en vuelo de la primera no se pinta', async () => {
    const cache = createSwrCache();
    let state = { status: 'AUTHENTICATED', identityEpoch: 1 };
    let listener: () => void = () => undefined;
    const unbind = bindSessionToCache({ getState: () => state, subscribe: (l) => { listener = l; return () => undefined; } }, cache);
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    const gate = deferred<SuggestionsConfigData>();
    const h = handlers();
    const pending = loadSuggestionsScreen({ api: fakeApi({ config: () => gate.promise }), cache, userId: 'u1', isCancelled: () => false, ...h });
    state = { status: 'AUTHENTICATED', identityEpoch: 2 }; // cambio de cuenta
    listener();
    expect(cache.size()).toBe(0);
    gate.resolve({ ...CONFIG, headerText: 'de la cuenta anterior' });
    await pending;
    expect(h.seen.config).toEqual(['cache']); // lo guardado se pintó antes del cambio; lo de la red ya no
    expect(readSuggestionsSnapshot(cache, 'u1').config).toBeUndefined(); // la respuesta en vuelo de antes del cambio tampoco se guardó
    unbind();
  });
});

describe('t3733 función apagada [REQ-SUG23-005, EDGE-023-013]', () => {
  it('EDGE-023-013, REQ-SUG23-005: un 404 uniforme descarta lo guardado del usuario y se devuelve para ocultar la sección', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    const off = new SuggestionsApiError(SUGGESTIONS_DISABLED_CODE, 404);
    const r = await loadSuggestionsScreen({ api: fakeApi({ config: async () => { throw off; } }), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    expect(r).toEqual({ ok: false, error: off });
    expect(readSuggestionsSnapshot(cache, 'u1')).toEqual({});
  });
  it('un 404 en una lectura complementaria también cuenta como apagada', async () => {
    const cache = createSwrCache();
    await loadSuggestionsScreen({ api: fakeApi(), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    const r = await loadSuggestionsScreen({ api: fakeApi({ roadmap: async () => { throw new SuggestionsApiError(SUGGESTIONS_DISABLED_CODE, 404); } }), cache, userId: 'u1', isCancelled: () => false, ...handlers() });
    expect(r.ok).toBe(false);
    expect(readSuggestionsSnapshot(cache, 'u1')).toEqual({});
  });
});

describe('t3733 sin almacenamiento del navegador [INV-023-008, REQ-SUG23-004]', () => {
  const FILES = ['src/presentation/web/suggestions-cache.ts', 'src/presentation/web/components/SuggestionsScreen.tsx', 'src/presentation/web/suggestions-api.ts', 'src/presentation/web/pages/SuggestionsPage.tsx'];
  const code = (p: string): string => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  it.each(FILES)('%s no usa localStorage, sessionStorage, IndexedDB, Cache API ni cookies', (p) => {
    expect(code(p)).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\.|document\.cookie/);
  });
  it('INV-023-008, REQ-SUG23-004: la pantalla usa la caché de sesión y NO guarda el borrador de la caja', () => {
    const screen = code(FILES[1]!);
    expect(screen).toContain('loadSuggestionsScreen');
    expect(screen).toContain('sessionCache');
    expect(code(FILES[0]!)).not.toMatch(/\btext\b/);
    expect(Object.keys(SUGGESTIONS_RESOURCES).sort()).toEqual(['config', 'consent', 'mine', 'roadmap']);
  });
});
