/**
 * 024, HUM de Neo (respuesta «b»): hacer clic en la pestaña en la que ya estás RECARGA la página, como una página web normal (navegación al mismo URL). Las pestañas inactivas no cambian (pushState).
 * El controlador de pestañas por URL navega al mismo URL al reseleccionar la activa (sin escribir historial); PetsPage recarga en el contexto activo; Iniciar sesión / Crear cuenta navegan a su propia ruta.
 *
 * @implements REQ-NAV24-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createUrlTabController } from '../../src/presentation/web/use-url-tab-state.ts';
import { reloadAtTop, withoutFragment } from '../../src/presentation/web/reload-at-top.ts';

interface Call { readonly kind: 'push' | 'replace'; readonly url: string }
function makeEnv(initial: string): { env: Parameters<typeof createUrlTabController>[0]['env']; calls: Call[]; navigations: string[] } {
  const navigations: string[] = [];
  let current = new URL(initial, 'http://argos.test');
  const calls: Call[] = [];
  const apply = (kind: Call['kind'], url: string): void => {
    calls.push({ kind, url });
    current = new URL(url, 'http://argos.test');
  };
  const location = { get pathname() { return current.pathname; }, get search() { return current.search; }, get hash() { return current.hash; } };
  return { env: { location, history: { pushState: (_d: unknown, _u: string, url: string) => apply('push', url), replaceState: (_d: unknown, _u: string, url: string) => apply('replace', url) }, navigate: (url: string) => navigations.push(url) } as never, calls, navigations };
}
const ALLOW = { tabs: ['registro', 'share', 'owners'], subs: ['peso', 'vacunas'] };

describe('clic en la pestaña activa recarga (HUM 024)', () => {
  it('reseleccionar la pestaña activa navega al mismo URL sin escribir en el historial', () => {
    const { env, calls, navigations } = makeEnv('/?tab=share');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    const before = ctrl.current();
    ctrl.selectTab('share');
    expect(navigations).toEqual(['/?tab=share']);
    expect(calls).toEqual([]);
    expect(ctrl.current()).toEqual(before);
  });

  it('reseleccionar la subpestaña activa de Registro también navega al mismo URL', () => {
    const { env, calls, navigations } = makeEnv('/?tab=registro&sub=vacunas');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    ctrl.selectSub('vacunas');
    expect(navigations).toEqual(['/?sub=vacunas']);
    expect(calls).toEqual([]);
  });

  it('cambiar de pestaña sigue empujando una entrada y no recarga (control)', () => {
    const { env, calls, navigations } = makeEnv('/?tab=share');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    ctrl.selectTab('owners');
    expect(calls.map((c) => c.kind)).toEqual(['push']);
    expect(navigations).toEqual([]);
  });

  it('PetsPage: el clic en el contexto activo recarga (navegación al mismo URL) antes de reiniciar nada', () => {
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    const body = /const onSelectContext = [\s\S]*?\n  };/.exec(page)?.[0] ?? '';
    expect(body).toMatch(/if \(id === contextId\) \{\s*reloadAtTop\(window\.location\.href\);\s*return;\s*\}/);
    expect(body.indexOf('reloadAtTop(')).toBeLessThan(body.indexOf('setMode'));
  });

  it('Iniciar sesión / Crear cuenta: la pestaña actual navega a su propia ruta (recarga)', () => {
    const auth = readFileSync('src/presentation/web/pages/AuthPages.tsx', 'utf8');
    expect(auth).toContain("tabs === key ? { 'aria-current': 'page' as const, onClick: (event: { preventDefault(): void }) => { event.preventDefault(); reloadAtTop(to); } }");
  });

  it('con #fragmento en la URL la recarga navega SIN el fragmento (con ancla no recargaría, solo se movería al ancla)', () => {
    const { env, navigations } = makeEnv('/?pet=p1&tab=share#cuidados');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    ctrl.selectTab('share');
    expect(navigations).toEqual(['/?pet=p1&tab=share']);
    ctrl.selectSub('vacunas');
    expect(withoutFragment('/x?a=1#ancla')).toBe('/x?a=1');
    expect(withoutFragment('/x')).toBe('/x');
  });

  it('el administrador navega sin fragmento y sin restaurar el scroll', () => {
    const src = readFileSync('src/presentation/admin/admin-url-tab-state.ts', 'utf8');
    expect(src).toContain("window.history.scrollRestoration = 'manual'");
    expect(src).toContain('window.scrollTo(0, 0)');
    expect(src).toContain("url.indexOf('#')");
  });
});

describe('recarga y cambio de pestaña dejan la página arriba del todo (024)', () => {
  it('reloadAtTop: scrollRestoration manual, scrollTo(0,0) y asignación sin fragmento', () => {
    const g = globalThis as unknown as Record<string, unknown>;
    const had = 'window' in g;
    const assigned: string[] = [];
    const scrolls: Array<[number, number]> = [];
    const history = { scrollRestoration: 'auto' };
    g.window = { history, scrollTo: (x: number, y: number) => scrolls.push([x, y]), location: { assign: (u: string) => assigned.push(u) } };
    try {
      reloadAtTop('http://argos.test/?tab=cuidador#cuidados');
    } finally {
      if (!had) delete g.window;
    }
    expect(history.scrollRestoration).toBe('manual');
    expect(scrolls).toEqual([[0, 0]]);
    expect(assigned).toEqual(['http://argos.test/?tab=cuidador']);
  });

  it('el hook sube al inicio solo si la pestaña cambió, en la ficha y en administración', () => {
    for (const f of ['src/presentation/web/use-url-tab-state.ts', 'src/presentation/admin/admin-url-tab-state.ts']) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).toMatch(/const before = ctrl\.current\(\)\.tab;[\s\S]*?if \(ctrl\.current\(\)\.tab !== before && typeof window\.scrollTo === 'function'\) window\.scrollTo\(0, 0\)/);
    }
  });

  it('la ficha (PetDashboard) sube al inicio al cambiar de pestaña y PetsPage reaplica el ancla explícita después', () => {
    const dash = readFileSync('src/presentation/web/components/PetDashboard.tsx', 'utf8');
    expect(dash).toMatch(/if \(!changed\) return;[\s\S]*?window\.scrollTo\(0, 0\);/);
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    expect(page).toContain("location.hash === '#cuidados'");
    expect(page).toContain('target.scrollIntoView?.({ block:');
  });
});
