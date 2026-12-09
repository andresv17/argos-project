/**
 * T3231 [TEST] (GH:#155; REQ-PUL22-004, EDGE-022-002, INV-021-004): «Acerca de» con SWR en memoria.
 * Segunda apertura: pinta el texto en caché al instante y revalida; un cambio del servidor se refleja tras la revalidación; el cierre de sesión vacía la caché;
 * un error no se cachea; sin almacenamiento persistente.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSwrCache } from '../../../src/presentation/web/swr-cache.ts';

const MODULE = 'src/presentation/web/about-cache.ts';
const load = async () => {
  expect(existsSync(MODULE), 'falta src/presentation/web/about-cache.ts').toBe(true);
  return (await import('../../../src/presentation/web/about-cache.ts')) as typeof import('../../../src/presentation/web/about-cache.ts');
};
const A = { bodyMarkdown: 'viejo', photoUrl: null, photoAlt: '' };
const B = { bodyMarkdown: 'nuevo', photoUrl: null, photoAlt: '' };

describe('t3231b about-cache [REQ-PUL22-004]', () => {
  it('[SC-022-004] primera apertura: solo red; segunda: caché inmediato ANTES de que responda la red, y luego el dato fresco (EDGE-022-002)', async () => {
    const { readAboutSwr } = await load();
    const cache = createSwrCache();
    const seen: Array<[string, string]> = [];
    await readAboutSwr({ cache, fetcher: async () => A, onData: (v, from) => seen.push([v.bodyMarkdown, from]) });
    expect(seen).toEqual([['viejo', 'network']]);
    seen.length = 0;
    let release!: (v: typeof B) => void;
    const pending = readAboutSwr({ cache, fetcher: () => new Promise<typeof B>((r) => (release = r)), onData: (v, from) => seen.push([v.bodyMarkdown, from]) });
    expect(seen).toEqual([['viejo', 'cache']]);
    release(B);
    await pending;
    expect(seen).toEqual([['viejo', 'cache'], ['nuevo', 'network']]);
  });
  it('el cierre de sesión (cache.clear) elimina el texto guardado', async () => {
    const { readAboutSwr } = await load();
    const cache = createSwrCache();
    await readAboutSwr({ cache, fetcher: async () => A, onData: () => undefined });
    cache.clear();
    const seen: string[] = [];
    await readAboutSwr({ cache, fetcher: async () => B, onData: (_v, from) => seen.push(from) });
    expect(seen).toEqual(['network']);
  });
  it('un error no se cachea', async () => {
    const { readAboutSwr } = await load();
    const cache = createSwrCache();
    const r = await readAboutSwr({ cache, fetcher: async () => { throw new Error('x'); }, onData: () => undefined });
    expect(r.ok).toBe(false);
    expect(cache.size()).toBe(0);
  });
});

describe('t3231b AboutPage usa la caché [REQ-PUL22-004]', () => {
  const src = readFileSync('src/presentation/web/pages/AboutPage.tsx', 'utf8');
  it('lee por readAboutSwr con sessionCache, no con un fetch directo en el efecto', () => {
    expect(src).toMatch(/readAboutSwr\(/);
    expect(src).toMatch(/sessionCache/);
    expect(src).not.toMatch(/useEffect\(\(\) => \{\s*let active = true;\s*fetch\(/);
  });
  it('sin almacenamiento persistente (INV-021-004)', () => {
    expect(src + (existsSync(MODULE) ? readFileSync(MODULE, 'utf8') : '')).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\./);
  });
});
