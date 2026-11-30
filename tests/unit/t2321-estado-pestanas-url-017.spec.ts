import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * T2321 (Feature 017, Bloque B, GH #121; PRUEBAS ROJAS hasta T2322; `/keymaker`): la pestana y la subseccion activas viven en la URL (`?tab=` / `?sub=`, Q17-01 = A) y se restauran al montar.
 * Diseno vinculante: `claude/sati-017-T2320-2026-11-30.md` (lista cerrada §2, push/replace §3, casos §5) y decisiones de Neo D-1 = A (`?pet` de un solo uso), D-2 (/admin migra a `?tab`, hash legado leido una vez),
 * D-3 (sin `ctx` en B), D-4 (el valor por defecto se omite de la URL). Sin jsdom: el modulo `src/presentation/web/use-url-tab-state.ts` (inexistente hasta T2322) expone una API PURA y un doble de `location`/`history`.
 * Contrato que fija esta prueba para T2322 (ver `UrlTabModule`): `parseTabState`, `buildTabUrl`, `petAllowance(flags)`, `createUrlTabController(...)` y el hook `useUrlTabState`.
 * Sin PII ni claves reales (UUID sintetico).
 *
 * @implements REQ-TAB17-001, REQ-TAB17-002, REQ-TAB17-003, EDGE-017-001, SC-017-004
 */
type Screen = 'pet' | 'households' | 'admin';
interface TabState { readonly tab: string; readonly sub: string | null; readonly pending: boolean }
interface Allowance { readonly tabs: readonly string[]; readonly subs: readonly string[] }
interface Flags { readonly showShare: boolean; readonly showOwners: boolean; readonly showCare: boolean; readonly showAlbum: boolean; readonly showHistory: boolean; readonly editing: boolean }
interface LocationLike { readonly pathname: string; readonly search: string; readonly hash: string }
interface HistoryLike { pushState(data: unknown, unused: string, url: string): void; replaceState(data: unknown, unused: string, url: string): void }
interface Controller {
  current(): TabState;
  restore(): TabState;
  onPopState(): TabState;
  selectTab(tab: string): void;
  selectSub(sub: string): void;
  reset(): void;
  setAllowance(allow: Allowance | null): void;
}
interface UrlTabModule {
  parseTabState(search: string, screen: Screen, allow: Allowance | null): TabState & { readonly canonical: string | null };
  buildTabUrl(location: LocationLike, screen: Screen, state: { readonly tab: string; readonly sub: string | null }): string;
  petAllowance(flags: Flags): Allowance;
  createUrlTabController(options: { screen: Screen; env: { location: LocationLike; history: HistoryLike }; allowance: Allowance | null }): Controller;
  useUrlTabState: unknown;
}

const MODULE_PATH = '../../src/presentation/web/use-url-tab-state.ts';
async function load(): Promise<UrlTabModule> {
  return (await import(/* @vite-ignore */ MODULE_PATH)) as UrlTabModule;
}

const BASE = 'http://argos.test';
const PET = '3f2b8c1e-9d4a-4b7c-8e21-5a6f7d8c9b0a';
interface Call { readonly kind: 'push' | 'replace'; readonly url: string }
function makeEnv(initial: string): { env: { location: LocationLike; history: HistoryLike }; calls: Call[]; go: (url: string) => void; url: () => string } {
  let current = new URL(initial, BASE);
  const calls: Call[] = [];
  const location: LocationLike = {
    get pathname() { return current.pathname; },
    get search() { return current.search; },
    get hash() { return current.hash; },
  };
  const history: HistoryLike = {
    pushState: (_d, _u, url) => { calls.push({ kind: 'push', url }); current = new URL(url, BASE); },
    replaceState: (_d, _u, url) => { calls.push({ kind: 'replace', url }); current = new URL(url, BASE); },
  };
  return { env: { location, history }, calls, go: (url) => { current = new URL(url, BASE); }, url: () => current.pathname + current.search + current.hash };
}
const pushes = (calls: Call[]): Call[] => calls.filter((c) => c.kind === 'push');
const replaces = (calls: Call[]): Call[] => calls.filter((c) => c.kind === 'replace');

const SUBS = ['peso', 'medidas', 'vacunas', 'desparasitacion', 'consultas', 'parametros'];
const OWNER_FLAGS: Flags = { showShare: true, showOwners: true, showCare: true, showAlbum: true, showHistory: true, editing: false };
const READER_FLAGS: Flags = { showShare: false, showOwners: false, showCare: false, showAlbum: true, showHistory: false, editing: false };
const NONE_FLAGS: Flags = { showShare: false, showOwners: false, showCare: false, showAlbum: false, showHistory: false, editing: false };
const FULL: Allowance = { tabs: ['registro', 'compartir', 'propietarios', 'cuidador', 'album'], subs: [...SUBS, 'historial'] };
const DEFAULT_PET = { tab: 'registro', sub: 'peso', pending: false };

describe('T2321 (1) escribir y leer de la URL; restaurar al montar (REQ-TAB17-001)', () => {
  it('el modulo use-url-tab-state existe y exporta el hook useUrlTabState (T2322)', async () => {
    const mod = await load();
    expect(typeof mod.useUrlTabState).toBe('function');
  });
  it('lee ?tab=album en la ficha', async () => {
    const mod = await load();
    expect(mod.parseTabState('?tab=album', 'pet', FULL)).toMatchObject({ tab: 'album', sub: null, pending: false, canonical: null });
  });
  it('lee ?sub=vacunas: pestana registro por defecto y esa subseccion', async () => {
    const mod = await load();
    expect(mod.parseTabState('?sub=vacunas', 'pet', FULL)).toMatchObject({ tab: 'registro', sub: 'vacunas', canonical: null });
  });
  it('sin parametros: defecto registro/peso sin reescritura', async () => {
    const mod = await load();
    expect(mod.parseTabState('', 'pet', FULL)).toMatchObject({ ...DEFAULT_PET, canonical: null });
  });
  it('restore() al montar aplica ?tab y ?sub de la URL sin push ni replace (URL ya canonica)', async () => {
    const mod = await load();
    const e = makeEnv('/?sub=consultas');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    expect(c.restore()).toMatchObject({ tab: 'registro', sub: 'consultas' });
    expect(e.calls).toEqual([]);
    const e2 = makeEnv('/?tab=cuidador');
    expect(mod.createUrlTabController({ screen: 'pet', env: e2.env, allowance: FULL }).restore()).toMatchObject({ tab: 'cuidador' });
    expect(e2.calls).toEqual([]);
  });
  it('buildTabUrl escribe tab y sub en minusculas ASCII y omite el defecto (D-4)', async () => {
    const mod = await load();
    const loc = { pathname: '/', search: '', hash: '' };
    expect(mod.buildTabUrl(loc, 'pet', { tab: 'album', sub: null })).toBe('/?tab=album');
    expect(mod.buildTabUrl(loc, 'pet', { tab: 'registro', sub: 'vacunas' })).toBe('/?sub=vacunas');
    expect(mod.buildTabUrl(loc, 'pet', { tab: 'registro', sub: 'peso' })).toBe('/');
    expect(mod.buildTabUrl({ ...loc, pathname: '/households' }, 'households', { tab: 'escena', sub: null })).toBe('/households?tab=escena');
    expect(mod.buildTabUrl({ ...loc, pathname: '/households' }, 'households', { tab: 'miembros', sub: null })).toBe('/households');
    expect(mod.buildTabUrl({ ...loc, pathname: '/admin' }, 'admin', { tab: 'acerca-de', sub: null })).toBe('/admin?tab=acerca-de');
    expect(mod.buildTabUrl({ ...loc, pathname: '/admin' }, 'admin', { tab: 'solicitudes', sub: null })).toBe('/admin');
  });
  it('Tipis: lee cada pestana de la lista cerrada y descarta ?sub (defecto miembros)', async () => {
    const mod = await load();
    const allow: Allowance = { tabs: ['resumen', 'miembros', 'mascotas', 'compartir', 'cuidador', 'album', 'escena'], subs: [] };
    for (const t of allow.tabs) expect(mod.parseTabState(`?tab=${t}`, 'households', allow).tab).toBe(t);
    expect(mod.parseTabState('', 'households', allow)).toMatchObject({ tab: 'miembros', sub: null });
    const withSub = mod.parseTabState('?tab=escena&sub=vacunas', 'households', allow);
    expect(withSub).toMatchObject({ tab: 'escena', sub: null, canonical: '?tab=escena' });
  });
  it('/admin: lee ?tab=acerca-de; por defecto solicitudes', async () => {
    const mod = await load();
    const allow: Allowance = { tabs: ['solicitudes', 'parametros', 'promocion', 'perfiles', 'sugerencias', 'legal', 'acerca-de'], subs: [] };
    expect(mod.parseTabState('?tab=acerca-de', 'admin', allow).tab).toBe('acerca-de');
    expect(mod.parseTabState('', 'admin', allow).tab).toBe('solicitudes');
  });
});

describe('T2321 (2) cambio de pestana = push; de subseccion = replace (REQ-TAB17-002, Q17-01)', () => {
  it('selectTab hace exactamente un pushState y ningun replaceState', async () => {
    const mod = await load();
    const e = makeEnv('/');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectTab('album');
    expect(e.calls).toEqual([{ kind: 'push', url: '/?tab=album' }]);
    expect(c.current()).toMatchObject({ tab: 'album', sub: null });
  });
  it('selectSub hace exactamente un replaceState y ningun pushState', async () => {
    const mod = await load();
    const e = makeEnv('/');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectSub('vacunas');
    expect(e.calls).toEqual([{ kind: 'replace', url: '/?sub=vacunas' }]);
    expect(c.current()).toMatchObject({ tab: 'registro', sub: 'vacunas' });
  });
  it('recorrer varias subsecciones no crea entradas de historial (0 push)', async () => {
    const mod = await load();
    const e = makeEnv('/');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    for (const s of ['vacunas', 'consultas', 'historial', 'peso']) c.selectSub(s);
    expect(pushes(e.calls)).toHaveLength(0);
    expect(replaces(e.calls)).toHaveLength(4);
    expect(e.url()).toBe('/');
  });
  it('reactivar la pestana ya activa no escribe nada', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectTab('album');
    expect(e.calls).toEqual([]);
    const e2 = makeEnv('/?sub=vacunas');
    const c2 = mod.createUrlTabController({ screen: 'pet', env: e2.env, allowance: FULL });
    c2.restore();
    c2.selectSub('vacunas');
    expect(e2.calls).toEqual([]);
  });
  it('cambiar de pestana reinicia sub; al volver a registro se restaura el ultimo sub visto con el mismo push', async () => {
    const mod = await load();
    const e = makeEnv('/');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectSub('vacunas');
    c.selectTab('album');
    expect(e.url()).toBe('/?tab=album');
    c.selectTab('registro');
    expect(e.url()).toBe('/?sub=vacunas');
    expect(pushes(e.calls).map((p) => p.url)).toEqual(['/?tab=album', '/?sub=vacunas']);
    expect(c.current()).toMatchObject({ tab: 'registro', sub: 'vacunas' });
  });
  it('volver a la pestana por defecto omite ?tab (D-4): push a /', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectTab('registro');
    expect(e.calls).toEqual([{ kind: 'push', url: '/' }]);
  });
  it('Tipis: cambio de pestana = push; ruta y defecto omitido (/households)', async () => {
    const mod = await load();
    const allow: Allowance = { tabs: ['resumen', 'miembros', 'mascotas', 'compartir', 'cuidador', 'album', 'escena'], subs: [] };
    const e = makeEnv('/households');
    const c = mod.createUrlTabController({ screen: 'households', env: e.env, allowance: allow });
    c.restore();
    c.selectTab('escena');
    c.selectTab('miembros');
    expect(e.calls).toEqual([{ kind: 'push', url: '/households?tab=escena' }, { kind: 'push', url: '/households' }]);
  });
  it('Atras/Adelante: onPopState relee la URL, no escribe y devuelve la pestana de esa entrada', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    e.go('/?sub=medidas');
    expect(c.onPopState()).toMatchObject({ tab: 'registro', sub: 'medidas' });
    e.go('/?tab=cuidador');
    expect(c.onPopState()).toMatchObject({ tab: 'cuidador' });
    expect(e.calls).toEqual([]);
  });
  it('Atras a una URL con valor ya no valido (perdio el rol) se normaliza con replace, nunca push', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: { tabs: ['registro', 'album'], subs: SUBS } });
    c.restore();
    e.go('/?tab=compartir');
    expect(c.onPopState()).toMatchObject(DEFAULT_PET);
    expect(e.calls).toEqual([{ kind: 'replace', url: '/' }]);
  });
});

describe('T2321 (3) valor invalido, no autorizado o inyectado cae al defecto sin error (EDGE-017-001, REQ-TAB17-003)', () => {
  const INJECTED: readonly string[] = [
    'zzz', 'javascript:alert(1)', '<script>', '<img src=x onerror=alert(1)>', '//evil', '//evil.test/x', 'https://evil.test', '/admin', '../admin', '..', '%00', 'REGISTRO', 'Album', ' album', 'album ',
    '', 'a'.repeat(33), 'a'.repeat(10000), 'registro\u0000', "album'--", '__proto__', 'constructor',
  ];
  for (const raw of INJECTED) {
    const shown = raw.length > 40 ? `${raw.slice(0, 12)}...(${raw.length} car.)` : JSON.stringify(raw);
    it(`?tab=${shown} -> defecto, un solo replace, cero push, sin lanzar`, async () => {
      const mod = await load();
      const search = raw === '%00' ? '?tab=%00' : `?tab=${encodeURIComponent(raw)}`;
      const e = makeEnv(`/${search}`);
      const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
      const s = c.restore();
      expect(s).toEqual(DEFAULT_PET);
      expect(c.current()).toEqual(DEFAULT_PET);
      expect(e.calls).toEqual([{ kind: 'replace', url: '/' }]);
      expect(e.url()).toBe('/');
    });
    it(`?sub=${shown} -> defecto peso, un solo replace, cero push`, async () => {
      const mod = await load();
      const search = raw === '%00' ? '?sub=%00' : `?sub=${encodeURIComponent(raw)}`;
      const e = makeEnv(`/${search}`);
      const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
      const s = c.restore();
      expect(s).toEqual(DEFAULT_PET);
      expect(c.current()).toEqual(DEFAULT_PET);
      expect(pushes(e.calls)).toHaveLength(0);
      expect(replaces(e.calls)).toEqual([{ kind: 'replace', url: '/' }]);
    });
  }
  it('el valor nunca se interpreta: el estado devuelto es siempre un elemento de la lista cerrada', async () => {
    const mod = await load();
    for (const raw of INJECTED) {
      const s = mod.parseTabState(`?tab=${encodeURIComponent(raw)}&sub=${encodeURIComponent(raw)}`, 'pet', FULL);
      expect(FULL.tabs).toContain(s.tab);
      expect(s.sub === null || FULL.subs.includes(s.sub)).toBe(true);
    }
  });
  it('parametros repetidos: gana el primero (valido -> se usa; invalido -> defecto, no el segundo)', async () => {
    const mod = await load();
    expect(mod.parseTabState('?tab=album&tab=compartir', 'pet', FULL).tab).toBe('album');
    expect(mod.parseTabState('?tab=zzz&tab=album', 'pet', FULL)).toMatchObject({ tab: 'registro' });
    expect(mod.parseTabState('?sub=vacunas&sub=medidas', 'pet', FULL).sub).toBe('vacunas');
  });
  it('valor de 32 caracteres no listado y de 33+ se descartan; ninguna clave de la lista llega a 33', async () => {
    const mod = await load();
    expect(mod.parseTabState(`?tab=${'a'.repeat(32)}`, 'pet', FULL).tab).toBe('registro');
    expect(mod.parseTabState(`?tab=${'a'.repeat(33)}`, 'pet', FULL).tab).toBe('registro');
    for (const v of [...FULL.tabs, ...FULL.subs]) expect(v.length).toBeLessThanOrEqual(32);
  });
  it('sub solo es valido con tab=registro: ?tab=album&sub=vacunas -> album, sub descartado, replace a ?tab=album', async () => {
    const mod = await load();
    const e = makeEnv('/?sub=vacunas&tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    expect(c.current()).toMatchObject({ tab: 'album', sub: null });
    expect(e.calls).toEqual([{ kind: 'replace', url: '/?tab=album' }]);
  });
  it('canonicalizacion (D-4): ?tab=registro&sub=vacunas -> replace a /?sub=vacunas; ?tab=registro&sub=peso -> /', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=registro&sub=vacunas');
    mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL }).restore();
    expect(e.calls).toEqual([{ kind: 'replace', url: '/?sub=vacunas' }]);
    const e2 = makeEnv('/?tab=registro&sub=peso');
    mod.createUrlTabController({ screen: 'pet', env: e2.env, allowance: FULL }).restore();
    expect(e2.calls).toEqual([{ kind: 'replace', url: '/' }]);
    const e3 = makeEnv('/households?tab=miembros');
    mod.createUrlTabController({ screen: 'households', env: e3.env, allowance: { tabs: ['miembros', 'escena'], subs: [] } }).restore();
    expect(e3.calls).toEqual([{ kind: 'replace', url: '/households' }]);
  });
  it('no revela existencia: «no existe» (zzz) y «no autorizado» (compartir sin permiso) son indistinguibles', async () => {
    const mod = await load();
    const allow: Allowance = { tabs: ['registro', 'album'], subs: SUBS };
    const run = (value: string): { state: TabState; calls: Call[]; url: string } => {
      const e = makeEnv(`/?tab=${value}`);
      const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: allow });
      c.restore();
      return { state: c.current(), calls: e.calls, url: e.url() };
    };
    expect(run('compartir')).toEqual(run('zzz'));
    expect(run('propietarios')).toEqual(run('zzz'));
    const a = mod.parseTabState('?tab=compartir', 'pet', allow);
    const b = mod.parseTabState('?tab=zzz', 'pet', allow);
    expect(a).toEqual(b);
  });
  it('estado pendiente (rol aun sin resolver): no reescribe ni muestra la pestana pedida', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=album');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: null });
    const s = c.restore();
    expect(s.pending).toBe(true);
    expect(s.tab).not.toBe('album');
    expect(e.calls).toEqual([]);
    expect(e.url()).toBe('/?tab=album');
    c.setAllowance(FULL);
    expect(c.restore()).toMatchObject({ tab: 'album', pending: false });
    expect(e.calls).toEqual([]);
  });
  it('estado pendiente con un valor no autorizado: tras resolver el rol se normaliza con un replace', async () => {
    const mod = await load();
    const e = makeEnv('/?tab=compartir');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: null });
    expect(c.restore().pending).toBe(true);
    expect(e.calls).toEqual([]);
    c.setAllowance({ tabs: ['registro', 'album'], subs: SUBS });
    expect(c.restore()).toMatchObject(DEFAULT_PET);
    expect(e.calls).toEqual([{ kind: 'replace', url: '/' }]);
  });
  it('Tipis: valor desconocido cae a miembros con replace; ?sub se descarta', async () => {
    const mod = await load();
    const allow: Allowance = { tabs: ['resumen', 'miembros', 'mascotas', 'compartir', 'cuidador', 'album', 'escena'], subs: [] };
    const e = makeEnv('/households?tab=javascript%3Aalert(1)&sub=peso');
    const c = mod.createUrlTabController({ screen: 'households', env: e.env, allowance: allow });
    c.restore();
    expect(c.current()).toMatchObject({ tab: 'miembros', sub: null });
    expect(e.calls).toEqual([{ kind: 'replace', url: '/households' }]);
  });
});

describe('T2321 READER, edicion, consulta y sin mediaSlot (petAllowance, REQ-TAB17-003)', () => {
  it('OWNER con todo: 5 pestanas y 7 subsecciones (incluye historial)', async () => {
    const mod = await load();
    const a = mod.petAllowance(OWNER_FLAGS);
    expect([...a.tabs].sort()).toEqual(['album', 'compartir', 'cuidador', 'propietarios', 'registro'].sort());
    expect([...a.subs].sort()).toEqual([...SUBS, 'historial'].sort());
  });
  it('READER sin compartir: tab=compartir no esta permitida; ?tab=compartir cae a registro, sin montar ni pedir datos', async () => {
    const mod = await load();
    const a = mod.petAllowance(READER_FLAGS);
    expect(a.tabs).not.toContain('compartir');
    expect(a.tabs).not.toContain('propietarios');
    expect(a.tabs).not.toContain('cuidador');
    const e = makeEnv('/?tab=compartir');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: a });
    c.restore();
    expect(c.current()).toEqual(DEFAULT_PET);
    expect(e.calls).toEqual([{ kind: 'replace', url: '/' }]);
    expect(mod.parseTabState('?tab=compartir', 'pet', a).tab).toBe('registro');
  });
  it('sin mediaSlot: historial no existe en la lista; ?sub=historial cae a peso por replace', async () => {
    const mod = await load();
    const a = mod.petAllowance({ ...OWNER_FLAGS, showHistory: false });
    expect(a.subs).not.toContain('historial');
    const e = makeEnv('/?sub=historial');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: a });
    c.restore();
    expect(c.current()).toEqual(DEFAULT_PET);
    expect(e.calls).toEqual([{ kind: 'replace', url: '/' }]);
  });
  it('edicion del perfil: solo registro y sus 6 modulos (historial cae a peso)', async () => {
    const mod = await load();
    const a = mod.petAllowance({ ...OWNER_FLAGS, editing: true });
    expect(a.tabs).toEqual(['registro']);
    expect([...a.subs].sort()).toEqual([...SUBS].sort());
  });
  it('modo consulta de Tipi (sin ranuras): solo registro; ?tab=album cae al defecto', async () => {
    const mod = await load();
    const a = mod.petAllowance(NONE_FLAGS);
    expect(a.tabs).toEqual(['registro']);
    expect(mod.parseTabState('?tab=album', 'pet', a)).toMatchObject({ tab: 'registro', canonical: '' });
  });
  it('la lista cerrada de la ficha son exactamente los valores del acta §2.1 (sin claves internas ni sintomas)', async () => {
    const mod = await load();
    const a = mod.petAllowance(OWNER_FLAGS);
    for (const internal of ['share', 'owners', 'care', 'weights', 'vaccinations', 'history', 'sintomas', 'symptoms']) {
      expect(a.tabs).not.toContain(internal);
      expect(a.subs).not.toContain(internal);
    }
  });
});

describe('T2321 (4) coexistencia con ?pet= de 016 y con hash, ctx y otros parametros (D-1 = A, D-3)', () => {
  it('selectTab conserva pet, ctx y hash, y solo toca tab/sub', async () => {
    const mod = await load();
    const e = makeEnv(`/?pet=${PET}&ctx=abc#seccion`);
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.selectTab('album');
    expect(e.calls).toEqual([{ kind: 'push', url: `/?pet=${PET}&ctx=abc&tab=album#seccion` }]);
  });
  it('selectSub conserva el resto de parametros y el hash', async () => {
    const mod = await load();
    const e = makeEnv(`/?pet=${PET}#x`);
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.selectSub('vacunas');
    expect(e.calls).toEqual([{ kind: 'replace', url: `/?pet=${PET}&sub=vacunas#x` }]);
  });
  it('normalizar un valor invalido conserva ?pet= (replace sin tab)', async () => {
    const mod = await load();
    const e = makeEnv(`/?pet=${PET}&tab=zzz`);
    mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL }).restore();
    expect(e.calls).toEqual([{ kind: 'replace', url: `/?pet=${PET}` }]);
  });
  it('?pet=<uuid>&tab=album&sub=... valido no se reescribe: el modulo no consume ni borra ?pet (lo hace 016)', async () => {
    const mod = await load();
    const e = makeEnv(`/?pet=${PET}&tab=album`);
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    expect(c.restore()).toMatchObject({ tab: 'album' });
    expect(e.calls).toEqual([]);
    expect(e.url()).toContain(`pet=${PET}`);
  });
  it('tras consumir ?pet (016, replace sin pet) tab/sub persisten: la restauracion tras F5 vuelve a la misma pestana', async () => {
    const mod = await load();
    const e = makeEnv(`/?tab=cuidador`);
    expect(mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL }).restore()).toMatchObject({ tab: 'cuidador' });
    expect(e.url()).toBe('/?tab=cuidador');
  });
  it('reset() (mascota ajena o cambio de mascota/Tipi) quita tab/sub con replace y conserva lo demas', async () => {
    const mod = await load();
    const e = makeEnv(`/?pet=${PET}&tab=album&ctx=q#h`);
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.reset();
    expect(e.calls).toEqual([{ kind: 'replace', url: `/?pet=${PET}&ctx=q#h` }]);
    expect(c.current()).toEqual(DEFAULT_PET);
    expect(pushes(e.calls)).toHaveLength(0);
  });
  it('reset() sobre una URL ya sin tab/sub no escribe nada', async () => {
    const mod = await load();
    const e = makeEnv('/');
    const c = mod.createUrlTabController({ screen: 'pet', env: e.env, allowance: FULL });
    c.restore();
    c.reset();
    expect(e.calls).toEqual([]);
  });
});

describe('T2321 /admin: ?tab y migracion del hash legado (D-2, EDGE-017-001)', () => {
  const ALL_ADMIN: Allowance = { tabs: ['solicitudes', 'parametros', 'promocion', 'perfiles', 'sugerencias', 'legal', 'acerca-de'], subs: [] };
  const SUPPORT_ADMIN: Allowance = { tabs: ['solicitudes', 'promocion', 'sugerencias', 'legal'], subs: [] };
  it('hash legado #parametros sin ?tab se lee una vez y se reescribe a ?tab=parametros con replace (sin hash, sin push)', async () => {
    const mod = await load();
    const e = makeEnv('/admin#parametros');
    const c = mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: ALL_ADMIN });
    expect(c.restore()).toMatchObject({ tab: 'parametros' });
    expect(e.calls).toEqual([{ kind: 'replace', url: '/admin?tab=parametros' }]);
  });
  it('hash legado de la seccion por defecto (#solicitudes) -> replace a /admin', async () => {
    const mod = await load();
    const e = makeEnv('/admin#solicitudes');
    mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: ALL_ADMIN }).restore();
    expect(e.calls).toEqual([{ kind: 'replace', url: '/admin' }]);
  });
  it('hash legado no autorizado (#perfiles con SUPPORT) o desconocido -> primera visible, sin distinguir', async () => {
    const mod = await load();
    for (const hash of ['#perfiles', '#parametros', '#xyz']) {
      const e = makeEnv(`/admin${hash}`);
      const c = mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: SUPPORT_ADMIN });
      c.restore();
      expect(c.current().tab).toBe('solicitudes');
      expect(e.calls).toEqual([{ kind: 'replace', url: '/admin' }]);
    }
  });
  it('#main-content (SkipLink) se ignora: no cambia de seccion ni reescribe', async () => {
    const mod = await load();
    const e = makeEnv('/admin#main-content');
    const c = mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: ALL_ADMIN });
    expect(c.restore().tab).toBe('solicitudes');
    expect(e.calls).toEqual([]);
    expect(e.url()).toBe('/admin#main-content');
  });
  it('?tab manda sobre un hash legado distinto', async () => {
    const mod = await load();
    const e = makeEnv('/admin?tab=legal#parametros');
    const c = mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: ALL_ADMIN });
    expect(c.restore().tab).toBe('legal');
  });
  it('?tab no autorizado (perfiles con SUPPORT) y desconocido son indistinguibles', async () => {
    const mod = await load();
    const a = mod.parseTabState('?tab=perfiles', 'admin', SUPPORT_ADMIN);
    const b = mod.parseTabState('?tab=zzz', 'admin', SUPPORT_ADMIN);
    expect(a).toEqual(b);
    expect(a.tab).toBe('solicitudes');
  });
  it('cambio de seccion = push a /admin?tab=...; rol aun sin resolver = pendiente sin reescribir', async () => {
    const mod = await load();
    const e = makeEnv('/admin');
    const c = mod.createUrlTabController({ screen: 'admin', env: e.env, allowance: ALL_ADMIN });
    c.restore();
    c.selectTab('legal');
    expect(e.calls).toEqual([{ kind: 'push', url: '/admin?tab=legal' }]);
    const e2 = makeEnv('/admin#perfiles');
    const p = mod.createUrlTabController({ screen: 'admin', env: e2.env, allowance: null });
    expect(p.restore().pending).toBe(true);
    expect(e2.calls).toEqual([]);
  });
});

describe('T2321 adopcion y restricciones de eventos (INV-AUTH2-002, REQ-TAB17-001)', () => {
  const src = (p: string): string => readFileSync(p, 'utf8');
  it('el modulo no usa pageshow, visibilitychange ni focus; solo popstate', () => {
    const code = src('src/presentation/web/use-url-tab-state.ts');
    expect(code).not.toMatch(/pageshow|visibilitychange|['"]focus['"]/);
    expect(code).toMatch(/popstate/);
  });
  it('PetsPage, HouseholdsPage y el portal /admin adoptan use-url-tab-state', () => {
    expect(src('src/presentation/web/pages/PetsPage.tsx')).toMatch(/use-url-tab-state/);
    expect(src('src/presentation/web/pages/HouseholdsPage.tsx')).toMatch(/use-url-tab-state/);
    expect(src('src/presentation/admin/admin-sections.ts') + src('src/presentation/admin/AdminPortal.tsx')).toMatch(/use-url-tab-state/);
  });
  it('AdminNav ya no enlaza por ancla #id: usa ?tab=', () => {
    const nav = src('src/presentation/admin/AdminNav.tsx');
    expect(nav).toMatch(/\?tab=/);
    expect(nav).not.toMatch(/href=\{`#\$\{/);
  });
});
