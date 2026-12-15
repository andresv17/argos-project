/**
 * 024, orden de Neo (aclaración vigente): SOLO las pestañas SUPERIORES (barra de la app, ver t4201; portal /admin) recargan y suben al inicio.
 * Las pestañas INTERNAS (ficha de mascota, subpestañas de Gestionar Manadas y de Cuenta, contexto Mis mascotas/Tipis, Iniciar sesión/Crear cuenta) NO recargan
 * ni suben al inicio: clic en la activa no hace nada y cambiar de pestaña conserva el scroll (T2814).
 *
 * @implements REQ-NAV24-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createUrlTabController } from '../../src/presentation/web/use-url-tab-state.ts';
import { reloadAtTop, withoutFragment } from '../../src/presentation/web/reload-at-top.ts';

interface Call { readonly kind: 'push' | 'replace'; readonly url: string }
function makeEnv(initial: string): { env: Parameters<typeof createUrlTabController>[0]['env']; calls: Call[] } {
  let current = new URL(initial, 'http://argos.test');
  const calls: Call[] = [];
  const apply = (kind: Call['kind'], url: string): void => {
    calls.push({ kind, url });
    current = new URL(url, 'http://argos.test');
  };
  const location = { get pathname() { return current.pathname; }, get search() { return current.search; }, get hash() { return current.hash; } };
  return { env: { location, history: { pushState: (_d: unknown, _u: string, url: string) => apply('push', url), replaceState: (_d: unknown, _u: string, url: string) => apply('replace', url) } } as never, calls };
}
const ALLOW = { tabs: ['registro', 'share', 'owners'], subs: ['peso', 'vacunas'] };
const read = (f: string): string => readFileSync(f, 'utf8');

describe('pestañas internas: clic en la activa NO recarga (024)', () => {
  it('reseleccionar la pestaña o la subpestaña activa no escribe historial ni cambia el estado', () => {
    const { env, calls } = makeEnv('/?tab=registro&sub=vacunas');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    const before = ctrl.current();
    ctrl.selectTab('registro');
    ctrl.selectSub('vacunas');
    expect(calls).toEqual([]);
    expect(ctrl.current()).toEqual(before);
  });

  it('cambiar de pestaña sigue empujando una entrada (control)', () => {
    const { env, calls } = makeEnv('/?tab=share');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    ctrl.selectTab('owners');
    expect(calls.map((c) => c.kind)).toEqual(['push']);
  });

  it('el controlador web no tiene ruta de recarga ni sube al inicio', () => {
    const hook = read('src/presentation/web/use-url-tab-state.ts');
    expect(hook).not.toContain('reloadAtTop');
    expect(hook).not.toContain('navigate');
    expect(hook).not.toContain('window.scrollTo');
  });

  it('PetsPage (contexto activo), AuthPages (Iniciar sesión / Crear cuenta) y PetDashboard no recargan ni suben al inicio', () => {
    const page = read('src/presentation/web/pages/PetsPage.tsx');
    const body = /const onSelectContext = [\s\S]*?\n  };/.exec(page)?.[0] ?? '';
    expect(body).toContain('if (id === contextId) return;');
    expect(page).not.toContain('reloadAtTop');
    expect(read('src/presentation/web/pages/AuthPages.tsx')).not.toContain('reloadAtTop');
    const dash = read('src/presentation/web/components/PetDashboard.tsx');
    expect(dash).not.toContain('window.scrollTo(0, 0)');
    expect(dash).toContain('planTabScroll');
  });

  it('withoutFragment quita el ancla (la recarga de las pestañas superiores navega sin #fragmento)', () => {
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

describe('pestañas superiores: recarga y subida al inicio (024)', () => {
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

  it('el portal /admin (pestañas de sección, tratadas como superiores) conserva la recarga y la subida al inicio', () => {
    const src = read('src/presentation/admin/admin-url-tab-state.ts');
    expect(src).toMatch(/const before = ctrl\.current\(\)\.tab;[\s\S]*?window\.scrollTo\(0, 0\)/);
  });
});
