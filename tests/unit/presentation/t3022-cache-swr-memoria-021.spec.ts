/**
 * T3022 [TEST] (GH:#138; REQ-PER21-001, REQ-PER21-002, INV-021-004, EDGE-021-017; DD-21-06): caché SWR solo en memoria del módulo JS.
 * Stale inmediato + revalidación en segundo plano, errores sin cachear, mutaciones que invalidan, clave por usuario y recurso, vaciada al cerrar sesión y al
 * cambiar de cuenta, una respuesta en vuelo de la cuenta anterior no se pinta, y sin ningún almacenamiento del navegador. Excluye /admin y enlaces de cuidador.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bindSessionToCache, createSwrCache, isSwrExcluded, swrRead } from '../../../src/presentation/web/swr-cache.ts';

const read = (p: string): string => readFileSync(p, 'utf8');
const deferred = <T>(): { promise: Promise<T>; resolve: (v: T) => void; reject: (e: unknown) => void } => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('t3022 SWR [REQ-PER21-001]', () => {
  it('primera carga: sin dato en memoria solo pinta el de la red, una vez', async () => {
    const cache = createSwrCache();
    const seen: Array<[string, string]> = [];
    const r = await swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: async () => 'A', onData: (v, from) => seen.push([v, from]) });
    expect(r).toEqual({ ok: true });
    expect(seen).toEqual([['A', 'network']]);
  });
  it('vuelta a un recurso visitado: pinta el stale al instante (antes de que responda la red) y luego revalida en segundo plano', async () => {
    const cache = createSwrCache();
    cache.set('u1', '/pets', 'viejo');
    const d = deferred<string>();
    const seen: Array<[string, string]> = [];
    const pending = swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: () => d.promise, onData: (v, from) => seen.push([v, from]) });
    expect(seen).toEqual([['viejo', 'cache']]);
    d.resolve('nuevo');
    await pending;
    expect(seen).toEqual([['viejo', 'cache'], ['nuevo', 'network']]);
    expect(cache.get('u1', '/pets')).toBe('nuevo');
  });
  it('un error no se cachea ni borra lo ya guardado, y se devuelve para que la vista lo muestre', async () => {
    const cache = createSwrCache();
    const failure = new Error('red');
    const r = await swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: async () => { throw failure; }, onData: () => undefined });
    expect(r).toEqual({ ok: false, error: failure });
    expect(cache.get('u1', '/pets')).toBeUndefined();
    cache.set('u1', '/pets', 'bueno');
    await swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: async () => { throw failure; }, onData: () => undefined });
    expect(cache.get('u1', '/pets')).toBe('bueno');
  });
  it('invalidar (mutaciones) vacía las entradas de ese usuario y descarta lecturas en vuelo anteriores', async () => {
    const cache = createSwrCache();
    cache.set('u1', '/pets', 1);
    cache.set('u2', '/pets', 2);
    const d = deferred<number>();
    const seen: number[] = [];
    const pending = swrRead({ cache, userId: 'u1', resource: '/pets/x/dashboard', fetcher: () => d.promise, onData: (v) => seen.push(v) });
    cache.invalidate('u1');
    d.resolve(99);
    await pending;
    expect([cache.get('u1', '/pets'), cache.get('u2', '/pets'), cache.get('u1', '/pets/x/dashboard'), seen]).toEqual([undefined, 2, undefined, []]);
  });
  it('la clave es por usuario y recurso: otra cuenta no lee los datos de la anterior', () => {
    const cache = createSwrCache();
    cache.set('u1', '/pets', 'de-u1');
    expect([cache.get('u2', '/pets'), cache.get('u1', '/households')]).toEqual([undefined, undefined]);
  });
});

describe('t3022 limpieza y aislamiento [REQ-PER21-002][EDGE-021-017][INV-021-004]', () => {
  it('clear() vacía todo y una respuesta en vuelo de la cuenta anterior no se pinta ni se guarda', async () => {
    const cache = createSwrCache();
    cache.set('u1', '/pets', 'a');
    const d = deferred<string>();
    const seen: string[] = [];
    const pending = swrRead({ cache, userId: 'u1', resource: '/households', fetcher: () => d.promise, onData: (v) => seen.push(v) });
    cache.clear();
    d.resolve('tardía');
    await pending;
    expect([cache.size(), seen, cache.get('u1', '/households')]).toEqual([0, [], undefined]);
  });
  it('bindSessionToCache vacía la caché al cerrar sesión y al cambiar la identidad, no al seguir autenticado', () => {
    const cache = createSwrCache();
    let state = { status: 'AUTHENTICATED', identityEpoch: 0 };
    const listeners = new Set<() => void>();
    const core = { getState: () => state, subscribe: (l: () => void) => (listeners.add(l), () => listeners.delete(l)) };
    const emit = (next: typeof state): void => {
      state = next;
      for (const l of [...listeners]) l();
    };
    const unbind = bindSessionToCache(core, cache);
    cache.set('u1', '/pets', 1);
    emit({ status: 'AUTHENTICATED', identityEpoch: 0 });
    expect(cache.size()).toBe(1);
    emit({ status: 'AUTHENTICATED', identityEpoch: 1 });
    expect(cache.size()).toBe(0);
    cache.set('u2', '/pets', 1);
    emit({ status: 'ANONYMOUS', identityEpoch: 1 });
    expect(cache.size()).toBe(0);
    unbind();
    expect(listeners.size).toBe(0);
  });
  it('SessionProvider enlaza el núcleo con la caché y la vacía al desmontarse', () => {
    const src = read('src/presentation/web/session.tsx');
    expect(src).toContain('bindSessionToCache(core, sessionCache)');
    expect(src).toMatch(/sessionCache\.clear\(\)/);
  });
});

describe('t3022 exclusiones y sin almacenamiento [INV-021-004][DD-21-06]', () => {
  it('/admin y los enlaces temporales de cuidador nunca se cachean', () => {
    const cache = createSwrCache();
    for (const resource of ['/admin/solicitudes', '/api/admin/registrations', '/c/', '/api/care-links/x', '/care-links']) {
      expect(isSwrExcluded(resource), resource).toBe(true);
      expect(cache.set('u1', resource, 'x'), resource).toBe(false);
      expect(cache.get('u1', resource), resource).toBeUndefined();
    }
    expect(isSwrExcluded('/pets')).toBe(false);
  });
  it('el módulo no toca localStorage, sessionStorage, IndexedDB, Cache API ni cookies', () => {
    const code = read('src/presentation/web/swr-cache.ts').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/localStorage|sessionStorage|indexedDB|\bcaches\b|document\.cookie|window\.name/i);
  });
  it('/admin y el cuidador público no importan la caché', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const f = join(dir, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
    const offenders = [...walk('src/presentation/admin'), 'src/presentation/web/pages/CareLinkPage.tsx', 'src/presentation/web/components/CareLinkPublic.tsx', 'src/presentation/web/care-link-public-api.ts', 'src/presentation/web/care-link-api.ts'].filter((f) => /swr-cache/.test(read(f)));
    expect(offenders).toEqual([]);
  });
  it('Mascotas y Tipis leen por la caché y las mutaciones releen sin ella (fresh)', () => {
    const pets = read('src/presentation/web/pages/PetsPage.tsx');
    const tipis = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(pets).toMatch(/swrRead[<(]/);
    expect(pets).toMatch(/sessionCache\.invalidate\(/);
    expect(tipis).toMatch(/swrRead[<(]/);
    expect(tipis).toMatch(/sessionCache\.invalidate\(/);
  });
});
