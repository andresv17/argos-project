/**
 * 024, HUM de Neo: hacer clic en la pestaña en la que ya estás NO recarga ni reinicia el estado. El controlador de pestañas por URL no empuja historial al reseleccionar la
 * activa; la pestaña de contexto de Mascotas no reinicia nada; las pestañas Iniciar sesión / Crear cuenta no navegan a su propia ruta.
 *
 * @implements REQ-NAV24-003
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createUrlTabController } from '../../src/presentation/web/use-url-tab-state.ts';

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

describe('clic en la pestaña activa (HUM 024)', () => {
  it('reseleccionar la pestaña activa no escribe en el historial ni cambia el estado', () => {
    const { env, calls } = makeEnv('/?tab=share');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    const before = ctrl.current();
    ctrl.selectTab('share');
    expect(calls).toEqual([]);
    expect(ctrl.current()).toEqual(before);
  });

  it('reseleccionar la subpestaña activa de Registro tampoco escribe', () => {
    const { env, calls } = makeEnv('/?tab=registro&sub=vacunas');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0; // restore() puede canonizar la URL; solo importa lo que escribe el clic
    ctrl.selectSub('vacunas');
    expect(calls).toEqual([]);
  });

  it('cambiar de pestaña sí empuja una entrada (control)', () => {
    const { env, calls } = makeEnv('/?tab=share');
    const ctrl = createUrlTabController({ screen: 'pet', env, allowance: ALLOW });
    ctrl.restore();
    calls.length = 0;
    ctrl.selectTab('owners');
    expect(calls.map((c) => c.kind)).toEqual(['push']);
  });

  it('PetsPage: el clic en el contexto activo sale antes de reiniciar modo, error y pestaña', () => {
    const page = readFileSync('src/presentation/web/pages/PetsPage.tsx', 'utf8');
    const body = /const onSelectContext = [\s\S]*?\n  };/.exec(page)?.[0] ?? '';
    expect(body).toMatch(/if \(id === contextId\) return;[\s\S]*urlTab\.reset\(\)/);
    expect(body.indexOf('if (id === contextId) return;')).toBeLessThan(body.indexOf('setMode'));
  });

  it('Iniciar sesión / Crear cuenta: la pestaña actual no navega (preventDefault)', () => {
    const auth = readFileSync('src/presentation/web/pages/AuthPages.tsx', 'utf8');
    expect(auth).toContain("tabs === key ? { 'aria-current': 'page' as const, onClick: (event: { preventDefault(): void }) => event.preventDefault() }");
  });
});
