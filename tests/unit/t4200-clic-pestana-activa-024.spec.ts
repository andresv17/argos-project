/**
 * 024, HUM de Neo (respuesta «b»): hacer clic en la pestaña en la que ya estás RECARGA la página, como una página web normal (navegación al mismo URL). Las pestañas inactivas no cambian (pushState).
 * El controlador de pestañas por URL navega al mismo URL al reseleccionar la activa (sin escribir historial); PetsPage recarga en el contexto activo; Iniciar sesión / Crear cuenta navegan a su propia ruta.
 *
 * @implements REQ-NAV24-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createUrlTabController } from '../../src/presentation/web/use-url-tab-state.ts';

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
    expect(body).toMatch(/if \(id === contextId\) \{\s*window\.location\.assign\(window\.location\.href\);\s*return;\s*\}/);
    expect(body.indexOf('window.location.assign')).toBeLessThan(body.indexOf('setMode'));
  });

  it('Iniciar sesión / Crear cuenta: la pestaña actual navega a su propia ruta (recarga)', () => {
    const auth = readFileSync('src/presentation/web/pages/AuthPages.tsx', 'utf8');
    expect(auth).toContain("tabs === key ? { 'aria-current': 'page' as const, onClick: (event: { preventDefault(): void }) => { event.preventDefault(); window.location.assign(to); } }");
  });
});
