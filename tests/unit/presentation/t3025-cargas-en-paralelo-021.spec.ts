/**
 * T3025 [TEST] (GH:#138; REQ-PER21-003; diagnóstico T3021 en claude/diag-021-H-rendimiento.md): las peticiones independientes de las vistas principales se lanzan en paralelo
 * (sin cascada) y el orden de pintado/resultado no cambia. Incluye las dos observaciones BAJA de la revisión (HouseholdsPage con fallo de la primera lectura y evicción de la caché ante 403/404).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { locatePetContext } from '../../../src/presentation/web/pet-deep-link.ts';
import { showListSkeleton } from '../../../src/presentation/web/pets-load.ts';
import { createSwrCache, swrRead } from '../../../src/presentation/web/swr-cache.ts';
import type { ContextOption } from '../../../src/presentation/web/view-model.ts';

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
const opt = (id: string): ContextOption => ({ id, label: id, context: id === 'mine' ? { kind: 'MINE' } : { kind: 'HOUSEHOLD', householdId: id } }) as ContextOption;
const card = (id: string): { profile: { id: string } } => ({ profile: { id } });

describe('t3025 búsqueda de la mascota del enlace: Mis mascotas primero y los Tipis a la vez [REQ-PER21-003]', () => {
  it('tras Mis mascotas lanza la lectura de todos los Tipis antes de que ninguna responda (sin cascada)', async () => {
    const started: string[] = [];
    const gates = new Map<string, ReturnType<typeof deferred<readonly { profile: { id: string } }[]>>>();
    const options = [opt('mine'), opt('h1'), opt('h2')];
    const pending = locatePetContext('p9', options, (context) => {
      const key = context.kind === 'MINE' ? 'mine' : context.householdId;
      started.push(key);
      const d = deferred<readonly { profile: { id: string } }[]>();
      gates.set(key, d);
      return d.promise;
    });
    expect(started).toEqual(['mine']);
    gates.get('mine')!.resolve([]);
    await new Promise((r) => setTimeout(r, 0));
    expect(started).toEqual(['mine', 'h1', 'h2']);
    gates.get('h1')!.resolve([]);
    gates.get('h2')!.resolve([card('p9')]);
    expect(await pending).toBe('h2');
  });
  it('el resultado sigue siendo el primer contexto, en el orden de las opciones, que contiene la mascota (aunque otro responda antes)', async () => {
    const options = [opt('mine'), opt('h1'), opt('h2')];
    const gates = new Map<string, ReturnType<typeof deferred<readonly { profile: { id: string } }[]>>>();
    const pending = locatePetContext('p1', options, (context) => {
      const d = deferred<readonly { profile: { id: string } }[]>();
      gates.set(context.kind === 'MINE' ? 'mine' : context.householdId, d);
      return d.promise;
    });
    gates.get('mine')!.resolve([]);
    await new Promise((r) => setTimeout(r, 0));
    gates.get('h2')!.resolve([card('p1')]);
    gates.get('h1')!.resolve([card('p1')]);
    expect(await pending).toBe('h1');
  });
  it('si está en Mis mascotas no se consulta ningún Tipi', async () => {
    const calls: string[] = [];
    const found = await locatePetContext('p1', [opt('mine'), opt('h1')], async (c) => {
      calls.push(c.kind === 'MINE' ? 'mine' : c.householdId);
      return [card('p1')];
    });
    expect([found, calls]).toEqual(['mine', ['mine']]);
  });
  it('un contexto que falla no impide hallar la mascota en otro; sin coincidencia devuelve null', async () => {
    const options = [opt('mine'), opt('h1')];
    expect(await locatePetContext('p1', options, async (c) => (c.kind === 'MINE' ? Promise.reject(new Error('x')) : [card('p1')]))).toBe('h1');
    expect(await locatePetContext('zz', options, async () => [card('p1')])).toBeNull();
  });
});

describe('t3025 Mascotas no repite la lectura de tarjetas al llegar la lista de Tipis [REQ-PER21-003]', () => {
  const pets = read('src/presentation/web/pages/PetsPage.tsx');
  it('loadCards no depende de la identidad de `options` (cambia al cargar /households y relanzaba GET /pets)', () => {
    const start = pets.indexOf('const loadCards = useCallback');
    const deps = /\}, \[([^\]]*)\]\);/.exec(pets.slice(start, start + 2500))?.[1] ?? '';
    expect(deps).not.toMatch(/\boptions\b/);
    expect(deps).toMatch(/\bcontextId\b/);
  });
});

describe('t3025 Tipis: «Mis mascotas» propias comparten la caché con Mascotas [REQ-PER21-001][REQ-PER21-003]', () => {
  const tipis = read('src/presentation/web/pages/HouseholdsPage.tsx');
  it('useOwnedPets lee por swrRead con el mismo recurso que las tarjetas de Mascotas', () => {
    const body = tipis.slice(tipis.indexOf('function useOwnedPets'), tipis.indexOf('function useOwnedPets') + 1200);
    expect(body).toMatch(/swrRead/);
    expect(body).toMatch(/'\/pets\?'/);
  });
});

describe('t3025 observación BAJA (a): si falla la primera lectura de Tipis no queda el esqueleto junto al error [REQ-PER21-004]', () => {
  it('showListSkeleton: visible solo mientras ni hay datos ni hay fallo', () => {
    expect([showListSkeleton(false, false), showListSkeleton(true, false), showListSkeleton(false, true), showListSkeleton(true, true)]).toEqual([true, false, false, false]);
  });
  it('HouseholdsPage marca el fallo de la primera lectura y lo usa para ocultar el esqueleto', () => {
    const tipis = read('src/presentation/web/pages/HouseholdsPage.tsx');
    expect(tipis).toMatch(/setLoadFailed\(true\)/);
    expect(tipis).toMatch(/showListSkeleton\(loaded, loadFailed\)/);
  });
});

describe('t3025 observación BAJA (b, H-T3022-1): un 403/404 en una lectura cacheada evicta esa entrada [REQ-PER21-001][INV-021-004]', () => {
  const problem = (status: number): { problem: { status: number } } => ({ problem: { status } });
  it.each([403, 404])('con %i se borra la entrada y se devuelve el error', async (status) => {
    const cache = createSwrCache();
    cache.set('u1', '/pets/p1/dashboard', 'viejo');
    cache.set('u1', '/pets', 'otra');
    const r = await swrRead({ cache, userId: 'u1', resource: '/pets/p1/dashboard', fetcher: async () => { throw problem(status); }, onData: () => undefined });
    expect(r.ok).toBe(false);
    expect([cache.get('u1', '/pets/p1/dashboard'), cache.get('u1', '/pets')]).toEqual([undefined, 'otra']);
  });
  it.each([401, 409, 500, 503])('con %i (o un fallo de red) la entrada previa se conserva', async (status) => {
    const cache = createSwrCache();
    cache.set('u1', '/pets', 'bueno');
    await swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: async () => { throw problem(status); }, onData: () => undefined });
    await swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: async () => { throw new Error('red'); }, onData: () => undefined });
    expect(cache.get('u1', '/pets')).toBe('bueno');
  });
  it('una evicción de una respuesta de una época anterior no toca la caché nueva', async () => {
    const cache = createSwrCache();
    const d = deferred<string>();
    const pending = swrRead({ cache, userId: 'u1', resource: '/pets', fetcher: () => d.promise, onData: () => undefined });
    cache.clear();
    cache.set('u1', '/pets', 'nuevo');
    d.reject(problem(404));
    await pending;
    expect(cache.get('u1', '/pets')).toBe('nuevo');
  });
});
