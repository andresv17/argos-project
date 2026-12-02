import { describe, expect, it } from 'vitest';
import * as admin from '../../src/presentation/admin/admin-url-tab-state.ts';
import * as web from '../../src/presentation/web/use-url-tab-state.ts';

/**
 * T2322 (Feature 017, Bloque B; enmienda ALTA-1 de `/oracle`, AD-17-08 opcion b): paridad entre el modulo canonico (`web/use-url-tab-state.ts`, pantalla `admin`)
 * y la copia recortada del portal (`admin/admin-url-tab-state.ts`). La misma matriz de casos de la pantalla de administracion debe dar resultados identicos;
 * una divergencia futura entre ambos falla aqui. Sin jsdom: doble de `location`/`history`. Sin PII.
 *
 * @implements REQ-TAB17-001, REQ-TAB17-003, EDGE-017-001
 */
interface Loc { readonly pathname: string; readonly search: string; readonly hash: string }
interface Call { readonly kind: 'push' | 'replace'; readonly url: string }
interface State { readonly tab: string; readonly sub: string | null; readonly pending: boolean }
interface Ctrl {
  current(): State;
  restore(): State;
  onPopState(): State;
  selectTab(tab: string): void;
  reset(): void;
  setAllowance(a: { tabs: readonly string[]; subs: readonly string[] } | null): void;
}
type Allow = { tabs: readonly string[]; subs: readonly string[] } | null;

const BASE = 'http://argos.test';
const ALL: Allow = { tabs: [...admin.ADMIN_TABS], subs: [] };
const ROLE_FREE: Allow = { tabs: ['solicitudes', 'promocion', 'sugerencias', 'legal'], subs: [] };

function makeEnv(initial: string): { env: { location: Loc; history: { pushState(d: unknown, u: string, url: string): void; replaceState(d: unknown, u: string, url: string): void } }; calls: Call[]; go: (u: string) => void; url: () => string } {
  let current = new URL(initial, BASE);
  const calls: Call[] = [];
  const location: Loc = {
    get pathname() { return current.pathname; },
    get search() { return current.search; },
    get hash() { return current.hash; },
  };
  return {
    env: {
      location,
      history: {
        pushState: (_d, _u, url) => { calls.push({ kind: 'push', url }); current = new URL(url, BASE); },
        replaceState: (_d, _u, url) => { calls.push({ kind: 'replace', url }); current = new URL(url, BASE); },
      },
    },
    calls,
    go: (u) => { current = new URL(u, BASE); },
    url: () => current.pathname + current.search + current.hash,
  };
}

function viaWeb(initial: string, allow: Allow): { ctrl: Ctrl; e: ReturnType<typeof makeEnv> } {
  const e = makeEnv(initial);
  return { ctrl: web.createUrlTabController({ screen: 'admin', env: e.env, allowance: allow }) as Ctrl, e };
}
function viaAdmin(initial: string, allow: Allow): { ctrl: Ctrl; e: ReturnType<typeof makeEnv> } {
  const e = makeEnv(initial);
  return { ctrl: admin.createUrlTabController({ env: e.env, allowance: allow }) as Ctrl, e };
}

const LONG = 'a'.repeat(33);
const SEARCHES = [
  '', '?tab=solicitudes', '?tab=parametros', '?tab=acerca-de', '?tab=perfiles', '?tab=desconocido', '?tab=PARAMETROS', '?tab=Solicitudes',
  '?tab=javascript:alert(1)', '?tab=%3Cscript%3E', '?tab=//evil', '?tab=..', '?tab=%00', '?tab=', '?tab=parametros&tab=legal', '?tab=legal&tab=parametros',
  '?tab=promocion&sub=peso', '?sub=peso', '?tab=legal&pet=abc', `?tab=${LONG}`, `?tab=${'legal'.padEnd(32, 'x')}`, '?tab=legal&tab=legal',
];

describe('T2322 paridad admin: parseTabState (web pantalla admin vs admin-url-tab-state)', () => {
  for (const allowName of ['ALL', 'ROLE_FREE', 'null'] as const) {
    const allow: Allow = allowName === 'ALL' ? ALL : allowName === 'ROLE_FREE' ? ROLE_FREE : null;
    for (const search of SEARCHES) {
      it(`[REQ-TAB17-001][EDGE-017-001] ${allowName} ${search || '(vacia)'}: mismo estado y canonica`, () => {
        const w = web.parseTabState(search, 'admin', allow);
        const a = admin.parseTabState(search, allow);
        expect(a).toEqual(w);
      });
    }
  }
  it('[EDGE-017-001] la lista cerrada de secciones es identica', () => {
    expect([...admin.ADMIN_TABS]).toEqual([...web.ADMIN_TABS]);
  });
});

describe('T2322 paridad admin: buildTabUrl', () => {
  const locs: Loc[] = [
    { pathname: '/admin', search: '', hash: '' },
    { pathname: '/admin', search: '?tab=legal', hash: '#main-content' },
    { pathname: '/admin', search: '?pet=abc&tab=legal&sub=peso', hash: '' },
  ];
  for (const loc of locs) {
    for (const tab of ['solicitudes', 'parametros', 'acerca-de']) {
      it(`[REQ-TAB17-001] ${loc.search || '(vacia)'}${loc.hash} -> ${tab}`, () => {
        expect(admin.buildTabUrl(loc, { tab })).toBe(web.buildTabUrl(loc, 'admin', { tab, sub: null }));
      });
    }
  }
});

describe('T2322 paridad admin: controlador (restore, hash legado, push/replace, popstate, reset)', () => {
  const INITIALS = [
    '/admin', '/admin?tab=parametros', '/admin?tab=desconocido', '/admin?tab=PARAMETROS', '/admin?tab=legal&tab=parametros', `/admin?tab=${LONG}`,
    '/admin?tab=solicitudes', '/admin#parametros', '/admin#perfiles', '/admin#main-content', '/admin#', '/admin#desconocido', '/admin?tab=legal#parametros',
    '/admin?tab=javascript:alert(1)', '/admin?x=1#legal',
  ];
  for (const allowName of ['ALL', 'ROLE_FREE', 'null'] as const) {
    const allow: Allow = allowName === 'ALL' ? ALL : allowName === 'ROLE_FREE' ? ROLE_FREE : null;
    for (const initial of INITIALS) {
      it(`[REQ-TAB17-003][EDGE-017-001] ${allowName} ${initial}: restore, seleccion y reset iguales`, () => {
        const w = viaWeb(initial, allow);
        const a = viaAdmin(initial, allow);
        expect(a.ctrl.current()).toEqual(w.ctrl.current());
        expect(a.ctrl.restore()).toEqual(w.ctrl.restore());
        expect(a.e.calls).toEqual(w.e.calls);
        expect(a.e.url()).toBe(w.e.url());
        for (const tab of ['legal', 'parametros', 'solicitudes', 'legal', 'inexistente', 'PARAMETROS']) {
          a.ctrl.selectTab(tab);
          w.ctrl.selectTab(tab);
          expect(a.ctrl.current()).toEqual(w.ctrl.current());
          expect(a.e.calls).toEqual(w.e.calls);
          expect(a.e.url()).toBe(w.e.url());
        }
        a.ctrl.reset();
        w.ctrl.reset();
        expect(a.ctrl.current()).toEqual(w.ctrl.current());
        expect(a.e.calls).toEqual(w.e.calls);
        expect(a.e.url()).toBe(w.e.url());
      });
    }
  }

  it('[REQ-TAB17-003] rol sin resolver: pendiente, sin reescribir ni empujar; al resolver se normaliza igual', () => {
    const w = viaWeb('/admin?tab=desconocido', null);
    const a = viaAdmin('/admin?tab=desconocido', null);
    expect(a.ctrl.current()).toEqual(w.ctrl.current());
    a.ctrl.selectTab('legal');
    w.ctrl.selectTab('legal');
    expect(a.e.calls).toEqual(w.e.calls);
    expect(a.e.calls).toEqual([]);
    a.ctrl.setAllowance(ALL);
    w.ctrl.setAllowance(ALL);
    expect(a.ctrl.restore()).toEqual(w.ctrl.restore());
    expect(a.e.calls).toEqual(w.e.calls);
    expect(a.e.url()).toBe('/admin');
  });

  it('[REQ-TAB17-003] hash legado: se lee una vez, replace sin hash; #main-content se ignora; defecto omitido', () => {
    for (const [initial, expected] of [['/admin#parametros', '/admin?tab=parametros'], ['/admin#main-content', '/admin#main-content'], ['/admin#solicitudes', '/admin']] as const) {
      const w = viaWeb(initial, ALL);
      const a = viaAdmin(initial, ALL);
      expect(a.ctrl.restore()).toEqual(w.ctrl.restore());
      expect(a.e.url()).toBe(w.e.url());
      expect(a.e.url()).toBe(expected);
    }
  });

  it('[REQ-TAB17-001] popstate: Atras/Adelante restaura igual y normaliza con replace', () => {
    const w = viaWeb('/admin', ALL);
    const a = viaAdmin('/admin', ALL);
    for (const ctrl of [a, w]) ctrl.ctrl.selectTab('legal');
    for (const target of ['/admin', '/admin?tab=legal', '/admin?tab=desconocido', '/admin?tab=parametros&tab=legal', '/admin#main-content']) {
      a.e.go(target);
      w.e.go(target);
      expect(a.ctrl.onPopState()).toEqual(w.ctrl.onPopState());
      expect(a.e.calls).toEqual(w.e.calls);
      expect(a.e.url()).toBe(w.e.url());
    }
  });

  it('[REQ-TAB17-001] push para cambio de pestana, replace para normalizar; reactivar la activa no hace nada', () => {
    const w = viaWeb('/admin', ALL);
    const a = viaAdmin('/admin', ALL);
    for (const c of [a, w]) {
      c.ctrl.selectTab('legal');
      c.ctrl.selectTab('legal');
    }
    expect(a.e.calls).toEqual(w.e.calls);
    expect(a.e.calls).toEqual([{ kind: 'push', url: '/admin?tab=legal' }]);
  });
});
