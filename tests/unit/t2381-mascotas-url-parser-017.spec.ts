import { describe, expect, it } from 'vitest';
import * as urlTab from '../../src/presentation/web/use-url-tab-state.ts';

/**
 * T2381 (Feature 017, Bloque H, GH #123; PRUEBAS ROJAS hasta T2383; `/keymaker`): parametro de URL `mascotas` del filtro multiseleccion de Tipis -> Modo cuidador.
 * Diseno vinculante: `claude/sati-017-T2380-2026-12-01.md` §2.2, `AD-17-37` y `AD-17-08` (contrato de URL nuevo), REQ-CUI17-002, REQ-TAB17-001, EDGE-017-001, SC-017-009.
 * Contrato fijado para T2383 en `src/presentation/web/use-url-tab-state.ts` (API PURA, como `account` en T2372):
 *  - `parsePetFilter(search, petIds)` -> `{ selected: string[] | null, canonical: string | null }`. `selected = null` significa «Todas». `canonical` = query a escribir con `replace`
 *    (`''` = sin query) o `null` si la URL ya es canonica. Solo es valido con `tab=cuidador`; la lista es CERRADA (igualdad exacta con `petIds`), sin repetidos, maximo 20 valores;
 *    vacio/ausente/invalido => «Todas»; si la seleccion equivale a todas se omite de la URL (D-4).
 *  - `buildPetFilterUrl(location, selected, petIds)` -> URL con `mascotas=a,b` (orden de `petIds`) o sin el parametro si `selected` es `null` o cubre todas; conserva el resto de parametros y el hash.
 *  - `buildTabUrl(location, 'households', ...)` ELIMINA `mascotas` al salir de `cuidador`.
 *  - `controller.selectPets(selected, petIds)` escribe con `replaceState` (nunca `pushState`) solo en `tab=cuidador`.
 * Sin jsdom; sin PII ni claves reales (UUID sinteticos).
 *
 * @implements REQ-CUI17-002, REQ-TAB17-001, EDGE-017-001, SC-017-009
 */
interface PetFilter { readonly selected: readonly string[] | null; readonly canonical: string | null }
interface LocationLike { readonly pathname: string; readonly search: string; readonly hash: string }
interface HistoryLike { pushState(d: unknown, u: string, url: string): void; replaceState(d: unknown, u: string, url: string): void }
interface Controller {
  restore(): unknown;
  selectTab(tab: string): void;
  selectPets(selected: readonly string[] | null, petIds: readonly string[]): void;
}
const fn = <T>(name: string): T => {
  const value = (urlTab as unknown as Record<string, unknown>)[name];
  if (typeof value !== 'function') throw new Error(`use-url-tab-state.ts debe exportar ${name} (contrato T2383)`);
  return value as T;
};
const parsePetFilter = (search: string, ids: readonly string[]): PetFilter => fn<(s: string, i: readonly string[]) => PetFilter>('parsePetFilter')(search, ids);
const buildPetFilterUrl = (loc: LocationLike, selected: readonly string[] | null, ids: readonly string[]): string =>
  fn<(l: LocationLike, s: readonly string[] | null, i: readonly string[]) => string>('buildPetFilterUrl')(loc, selected, ids);

const A = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9b01';
const B = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9b02';
const C = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9b03';
const D = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9b04';
const ALIEN = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9bff';
const IDS = [A, B, C, D] as const;
const BASE = 'http://argos.test';
const paramOf = (url: string): string | null => new URL(url, BASE).searchParams.get('mascotas');
const queryOf = (canonical: string | null): URLSearchParams => new URLSearchParams(canonical ?? '');

describe('T2381 (3) parsePetFilter: valido solo con tab=cuidador y lista cerrada (REQ-CUI17-002, AD-17-37)', () => {
  it('[3] tab=cuidador + 2 ids validos => seleccion de 2 y URL ya canonica', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${A},${C}`, IDS);
    expect(r.selected).toEqual([A, C]);
    expect(r.canonical).toBeNull();
  });

  it('[3] 2 de 4 y 3 de 4 son subconjuntos validos (cualquier subconjunto, no solo pares)', () => {
    expect(parsePetFilter(`?tab=cuidador&mascotas=${B}`, IDS).selected).toEqual([B]);
    expect(parsePetFilter(`?tab=cuidador&mascotas=${A},${B},${D}`, IDS).selected).toEqual([A, B, D]);
  });

  it('[3] falta o vacio => «Todas» (null); un `mascotas=` vacio se normaliza quitandolo con replace', () => {
    const missing = parsePetFilter('?tab=cuidador', IDS);
    expect(missing.selected).toBeNull();
    expect(missing.canonical).toBeNull();
    const empty = parsePetFilter('?tab=cuidador&mascotas=', IDS);
    expect(empty.selected).toBeNull();
    expect(queryOf(empty.canonical).has('mascotas')).toBe(false);
    expect(queryOf(empty.canonical).get('tab')).toBe('cuidador');
  });

  it('[3] con todas las mascotas listadas equivale a «Todas» y el parametro se omite (D-4)', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${IDS.join(',')}`, IDS);
    expect(r.selected).toBeNull();
    expect(queryOf(r.canonical).has('mascotas')).toBe(false);
  });

  it('[3] ids fuera de la lista cerrada se descartan y la query se normaliza; si no queda ninguno => «Todas»', () => {
    const mixed = parsePetFilter(`?tab=cuidador&mascotas=${A},${ALIEN},${B}`, IDS);
    expect(mixed.selected).toEqual([A, B]);
    expect(queryOf(mixed.canonical).get('mascotas')).toBe(`${A},${B}`);
    const none = parsePetFilter(`?tab=cuidador&mascotas=${ALIEN}`, IDS);
    expect(none.selected).toBeNull();
    expect(queryOf(none.canonical).has('mascotas')).toBe(false);
  });

  it('[3] sin tab=cuidador el parametro NO es valido: «Todas» y se elimina con replace (otras pestanas, pantalla por defecto)', () => {
    for (const search of [`?mascotas=${A},${B}`, `?tab=miembros&mascotas=${A},${B}`, `?tab=album&mascotas=${A}`, `?tab=resumen&mascotas=${A}`]) {
      const r = parsePetFilter(search, IDS);
      expect(r.selected, search).toBeNull();
      expect(queryOf(r.canonical).has('mascotas'), search).toBe(false);
    }
  });

  it('[3] duplicados se colapsan sin romper el orden de la lista cerrada', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${B},${B},${A},${B}`, IDS);
    expect(r.selected).toHaveLength(2);
    expect([...(r.selected ?? [])].sort()).toEqual([A, B].sort());
    expect(typeof r.canonical).toBe('string');
  });

  it('[3] conserva `pet`, `tab` y demas parametros al normalizar', () => {
    const r = parsePetFilter(`?pet=${D}&tab=cuidador&mascotas=${ALIEN},${A}`, IDS);
    expect(r.selected).toEqual([A]);
    expect(queryOf(r.canonical).get('pet')).toBe(D);
    expect(queryOf(r.canonical).get('tab')).toBe('cuidador');
  });

  it('[3] sin mascotas visibles (lista vacia) => «Todas» sin error', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${A}`, []);
    expect(r.selected).toBeNull();
    expect(queryOf(r.canonical).has('mascotas')).toBe(false);
  });
});

describe('T2381 (5) EDGE-017-001: entradas hostiles al parametro `mascotas` (cae a «Todas», nunca se refleja ni se usa como selector)', () => {
  const hostile: readonly string[] = [
    '<script>alert(1)</script>',
    'javascript:alert(1)',
    '//evil.test',
    '../admin',
    '%00',
    '%3Cscript%3E',
    ' ',
    ',',
    ',,,',
    `${A.toUpperCase()}`,
    `${A} `,
    `${A.slice(0, -1)}`,
    '__proto__',
    'constructor',
    'null',
    '[object Object]',
    "'; DROP TABLE pets;--",
    '*',
    '#main-content',
    'a'.repeat(10_000),
  ];

  it.each(hostile.map((v) => [v.length > 40 ? `${v.slice(0, 20)}…(${v.length})` : v, v] as const))('[5] %s => «Todas», query sin el valor y sin error', (_label, value) => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${encodeURIComponent(value)}`, IDS);
    expect(r.selected).toBeNull();
    expect(queryOf(r.canonical).has('mascotas')).toBe(false);
    expect(JSON.stringify(r)).not.toContain('script');
  });

  it('[5] el valor hostil no pasa a `selected` ni por mezcla con ids validos (solo el id exacto sobrevive)', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${encodeURIComponent(`<b>,${A},javascript:x,${A.toUpperCase()}`)}`, IDS);
    expect(r.selected).toEqual([A]);
    expect(typeof r.canonical).toBe('string');
    expect(r.canonical ?? '').not.toContain('javascript');
    expect(r.canonical ?? '').not.toContain('%3Cb');
  });

  it('[5] mas de 20 valores: tope acotado, nunca devuelve algo fuera de la lista cerrada ni lanza', () => {
    const many = Array.from({ length: 60 }, (_v, i) => `x${i}`).join(',');
    const r = parsePetFilter(`?tab=cuidador&mascotas=${A},${many}`, IDS);
    expect(r.selected).toEqual([A]);
    const r2 = parsePetFilter(`?tab=cuidador&mascotas=${many}`, IDS);
    expect(r2.selected).toBeNull();
  });

  it('[5] parametro repetido (`mascotas=a&mascotas=b`) no es canonico: se normaliza a UN solo `mascotas` valido o se quita', () => {
    const r = parsePetFilter(`?tab=cuidador&mascotas=${A}&mascotas=${B}`, IDS);
    expect(typeof r.canonical).toBe('string');
    expect(queryOf(r.canonical).getAll('mascotas').length).toBeLessThanOrEqual(1);
    for (const id of r.selected ?? []) expect(IDS).toContain(id);
  });

  it('[5] sin distinguir «no existe» de «no autorizado»: el mismo resultado para un id ajeno que para uno inexistente', () => {
    const alien = parsePetFilter(`?tab=cuidador&mascotas=${ALIEN}`, IDS);
    const ghost = parsePetFilter('?tab=cuidador&mascotas=00000000-0000-4000-8000-000000000000', IDS);
    expect(alien).toEqual(ghost);
  });
});

describe('T2381 (3) escritura: buildPetFilterUrl, salida de cuidador y replace (REQ-CUI17-002, REQ-TAB17-001)', () => {
  it('[3] 2 de 4 => `mascotas=<a>,<b>` en la URL, conservando pet/tab/hash', () => {
    const url = buildPetFilterUrl({ pathname: '/', search: `?pet=${D}&tab=cuidador`, hash: '#main-content' }, [A, C], IDS);
    expect(paramOf(url)).toBe(`${A},${C}`);
    expect(new URL(url, BASE).searchParams.get('tab')).toBe('cuidador');
    expect(new URL(url, BASE).searchParams.get('pet')).toBe(D);
    expect(new URL(url, BASE).hash).toBe('#main-content');
  });

  it('[3] todas (o null) => sin parametro `mascotas` (D-4)', () => {
    expect(paramOf(buildPetFilterUrl({ pathname: '/', search: `?tab=cuidador&mascotas=${A}`, hash: '' }, null, IDS))).toBeNull();
    expect(paramOf(buildPetFilterUrl({ pathname: '/', search: `?tab=cuidador&mascotas=${A}`, hash: '' }, [...IDS], IDS))).toBeNull();
  });

  it('[3] el orden de la URL sigue el de la lista cerrada, no el orden de marcado', () => {
    expect(paramOf(buildPetFilterUrl({ pathname: '/', search: '?tab=cuidador', hash: '' }, [C, A], IDS))).toBe(`${A},${C}`);
  });

  it('[3] buildTabUrl ELIMINA `mascotas` al salir de cuidador (Tipis) y lo conserva al quedarse', () => {
    const build = urlTab.buildTabUrl;
    const loc = { pathname: '/', search: `?tab=cuidador&mascotas=${A},${B}`, hash: '' };
    expect(paramOf(build(loc, 'households', { tab: 'resumen', sub: null }))).toBeNull();
    expect(paramOf(build(loc, 'households', { tab: 'album', sub: null }))).toBeNull();
    expect(paramOf(build(loc, 'households', { tab: 'miembros', sub: null }))).toBeNull();
  });
});

describe('T2381 (3) controlador: selectPets con replace, selectTab quita el filtro (REQ-TAB17-001)', () => {
  function makeEnv(initial: string): { env: { location: LocationLike; history: HistoryLike }; calls: { kind: 'push' | 'replace'; url: string }[]; url: () => string } {
    let current = new URL(initial, BASE);
    const calls: { kind: 'push' | 'replace'; url: string }[] = [];
    const location: LocationLike = { get pathname() { return current.pathname; }, get search() { return current.search; }, get hash() { return current.hash; } };
    const history: HistoryLike = {
      pushState: (_d, _u, url) => { calls.push({ kind: 'push', url }); current = new URL(url, BASE); },
      replaceState: (_d, _u, url) => { calls.push({ kind: 'replace', url }); current = new URL(url, BASE); },
    };
    return { env: { location, history }, calls, url: () => current.pathname + current.search + current.hash };
  }
  const allow = { tabs: urlTab.HOUSEHOLD_TABS as readonly string[], subs: [] as readonly string[] };
  const make = (initial: string): { ctrl: Controller; calls: { kind: 'push' | 'replace'; url: string }[]; url: () => string } => {
    const { env, calls, url } = makeEnv(initial);
    const ctrl = urlTab.createUrlTabController({ screen: 'households', env, allowance: allow }) as unknown as Controller;
    return { ctrl, calls, url };
  };

  it('[3] selectPets(2 de 4) escribe `mascotas` con UN replaceState y cero pushState', () => {
    const { ctrl, calls, url } = make('/?tab=cuidador');
    ctrl.selectPets([A, B], IDS);
    expect(calls.filter((c) => c.kind === 'push')).toHaveLength(0);
    expect(calls.filter((c) => c.kind === 'replace')).toHaveLength(1);
    expect(paramOf(url())).toBe(`${A},${B}`);
  });

  it('[3] selectPets(null) («Ver todas») quita el parametro con replace', () => {
    const { ctrl, calls, url } = make(`/?tab=cuidador&mascotas=${A},${B}`);
    ctrl.selectPets(null, IDS);
    expect(calls.map((c) => c.kind)).toEqual(['replace']);
    expect(paramOf(url())).toBeNull();
  });

  it('[3] selectPets fuera de tab=cuidador no escribe nada', () => {
    const { ctrl, calls } = make('/?tab=album');
    ctrl.selectPets([A], IDS);
    expect(calls).toHaveLength(0);
  });

  it('[3] selectTab (push) fuera de cuidador elimina `mascotas`; la URL nueva no lo contiene', () => {
    const { ctrl, calls, url } = make(`/?tab=cuidador&mascotas=${A},${B}`);
    ctrl.selectTab('resumen');
    expect(calls.filter((c) => c.kind === 'push')).toHaveLength(1);
    expect(paramOf(url())).toBeNull();
  });

  it('[5] restore() con `mascotas` hostil en cuidador no lanza y no escribe push', () => {
    const { ctrl, calls } = make('/?tab=cuidador&mascotas=%3Cscript%3E');
    expect(ctrl.restore()).toMatchObject({ tab: 'cuidador' });
    expect(calls.filter((c) => c.kind === 'push')).toHaveLength(0);
  });
});
