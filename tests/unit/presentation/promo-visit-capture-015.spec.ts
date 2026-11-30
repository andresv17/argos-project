import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../../src/presentation/web/App.tsx';
import type { ApiClient } from '../../../src/presentation/web/api.ts';

/**
 * T2091 (Feature 015, Bloque G, GH #111; PRUEBAS ROJAS hasta T2095; `/keymaker`): H-G1 (ALTA de `/sati`), criterio (e) de la adenda del architect (`claude/architect-015-blocG-D-G1-2026-11-29.md`): la landing NO tiene
 * ruta propia, `/` es la lista de mascotas con `Guard` y, sin sesión, `Guard` redirige a `/login` SIN conservar la query. Por eso `src` se captura durante el PRIMER RENDER de la raíz de rutas (`App`), por encima
 * de `Guard` y antes de cualquier efecto de `Navigate` (un efecto de un hijo corre antes que el de su padre: un efecto del padre llegaría tarde). Contrato de prueba: módulo
 * `src/presentation/web/promo-visit.ts` con `capturePromoVisit({ pathname, search, fetchImpl, replaceUrl })` y `resetPromoVisitCaptureForTests()`; `App` lo invoca en su render.
 *
 * @implements REQ-PUB15-003, INV-PUB15-001
 * Cubre SC-015-048, SC-015-050; EDGE-015-037..041
 */
interface CaptureModule {
  capturePromoVisit(env: { pathname: string; search: string; fetchImpl: typeof fetch; replaceUrl: (url: string) => void }): void;
  resetPromoVisitCaptureForTests(): void;
}
// Ruta por variable: el módulo lo crea T2095; mientras tanto `tsc` no debe fallar por un import estático inexistente (la prueba falla en ejecución, en rojo por diseño).
const MODULE = '../../../src/presentation/web/promo-visit.ts';
const load = (): Promise<CaptureModule> => import(/* @vite-ignore */ MODULE) as Promise<CaptureModule>;
const web = (p: string): string => readFileSync(new URL(`../../../src/presentation/web/${p}`, import.meta.url), 'utf8');

const fakeApi = {} as ApiClient;
let fetchSpy: ReturnType<typeof vi.fn>;
beforeEach(async () => {
  fetchSpy = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', fetchSpy);
  (await load()).resetPromoVisitCaptureForTests();
});
afterEach(() => vi.unstubAllGlobals());

describe('T2091 capturePromoVisit (REQ-PUB15-003)', () => {
  it('[SC-015-048] en "/" con ?src= envía UN POST { src } con credentials omit, referrerPolicy no-referrer y X-Argos-Request, y quita src de la URL visible', async () => {
    const { capturePromoVisit } = await load();
    const replaceUrl = vi.fn();
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    capturePromoVisit({ pathname: '/', search: '?src=instagram&utm=x', fetchImpl: f as unknown as typeof fetch, replaceUrl });
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/public/visits');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer' });
    expect(JSON.parse(String(init.body))).toEqual({ src: 'instagram' });
    expect(new Headers(init.headers).get('x-argos-request')).toBe('1');
    expect(replaceUrl).toHaveBeenCalledTimes(1);
    expect(String(replaceUrl.mock.calls[0]![0])).not.toContain('src=');
  });

  it('[SC-015-048, SC-015-050] no repite el POST (guarda en memoria: StrictMode y re-render no duplican), sin cookie, localStorage ni sessionStorage', async () => {
    const { capturePromoVisit } = await load();
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    const env = { pathname: '/', search: '?src=instagram', fetchImpl: f as unknown as typeof fetch, replaceUrl: vi.fn() };
    capturePromoVisit(env);
    capturePromoVisit(env);
    expect(f).toHaveBeenCalledTimes(1);
    const source = web('promo-visit.ts');
    expect(source).not.toMatch(/localStorage|sessionStorage|document\.cookie/);
  });

  it.each([
    ['otra ruta', '/login', '?src=instagram'],
    ['sin src', '/', ''],
    ['src vacío', '/', '?src='],
    ['src solo espacios', '/', '?src=%20%20'],
  ])('[EDGE-015-037] %s: no envía nada', async (_n, pathname, search) => {
    const { capturePromoVisit } = await load();
    const f = vi.fn(async () => new Response(null, { status: 204 }));
    capturePromoVisit({ pathname, search, fetchImpl: f as unknown as typeof fetch, replaceUrl: vi.fn() });
    expect(f).not.toHaveBeenCalled();
  });

  it('[REQ-PUB15-003] recorta src a 64 caracteres y cualquier fallo de red se ignora en silencio', async () => {
    const { capturePromoVisit } = await load();
    const f = vi.fn(async () => {
      throw new Error('red caída');
    });
    let thrown: unknown = null;
    try {
      capturePromoVisit({ pathname: '/', search: `?src=${'a'.repeat(100)}`, fetchImpl: f as unknown as typeof fetch, replaceUrl: vi.fn() });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeNull();
    expect(JSON.parse(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body)).src).toHaveLength(64);
    await new Promise((r) => setTimeout(r, 0));
  });
});

describe('T2091 H-G1: la captura ocurre en el primer render de App, por encima de Guard (criterio e)', () => {
  it('[H-G1][SC-015-048] al renderizar App en /?src=instagram SIN sesión (Guard todavía no resuelto) ya se envió exactamente un POST con la fuente', () => {
    renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/?src=instagram'] }, h(App, { api: fakeApi })));
    const posts = fetchSpy.mock.calls.filter((c) => c[0] === '/api/public/visits');
    expect(posts).toHaveLength(1);
    expect(JSON.parse(String((posts[0]![1] as RequestInit).body))).toEqual({ src: 'instagram' });
  });

  it('[H-G1] un segundo render de App no duplica el POST', () => {
    for (let i = 0; i < 2; i += 1) renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/?src=instagram'] }, h(App, { api: fakeApi })));
    expect(fetchSpy.mock.calls.filter((c) => c[0] === '/api/public/visits')).toHaveLength(1);
  });

  it('[H-G1] la captura NO vive en LoginPage ni en PetsPage (por debajo de Guard llegaría tarde o nunca)', () => {
    expect(web('App.tsx')).toMatch(/capturePromoVisit/);
    for (const page of ['pages/AuthPages.tsx', 'pages/PetsPage.tsx']) expect(web(page), page).not.toMatch(/capturePromoVisit|api\/public\/visits/);
  });

  it('[H-G1] en rutas distintas de "/" (p. ej. /login?src=x) App no envía nada', () => {
    renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/login?src=instagram'] }, h(App, { api: fakeApi })));
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
