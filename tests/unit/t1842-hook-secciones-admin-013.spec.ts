import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * T1841 (Feature 013, Bloque D, [GH:#84], H-1/H-3 del oracle): comportamiento real de `useAdminSection` sin jsdom ni dependencias nuevas.
 * Se sustituyen los hooks de `react` por un mini-runtime (estado, refs, efectos con deps) y `window` por un doble mínimo con eventos, `location` e `history`.
 *
 * @implements REQ-ADM13-004, EDGE-013-003
 */
type Effect = { fn: () => void | (() => void); deps: unknown[] | undefined; cleanup?: void | (() => void) };
const rt = vi.hoisted(() => ({ states: [] as unknown[], refs: [] as { current: unknown }[], effects: [] as Effect[], cursor: { s: 0, r: 0, e: 0 }, dirty: false }));

vi.mock('react', () => ({
  useState: <T,>(init: T | (() => T)) => {
    const i = rt.cursor.s++;
    if (!(i in rt.states)) rt.states[i] = typeof init === 'function' ? (init as () => T)() : init;
    return [rt.states[i] as T, (v: T) => { if (rt.states[i] !== v) { rt.states[i] = v; rt.dirty = true; } }] as const;
  },
  useRef: <T,>(init: T) => {
    const i = rt.cursor.r++;
    rt.refs[i] ??= { current: init };
    return rt.refs[i] as { current: T };
  },
  useCallback: <F,>(f: F) => f,
  useEffect: (fn: Effect['fn'], deps?: unknown[]) => {
    const i = rt.cursor.e++;
    const prev = rt.effects[i];
    const changed = prev === undefined || deps === undefined || prev.deps === undefined || deps.some((d, k) => !Object.is(d, (prev.deps as unknown[])[k]));
    if (changed) rt.effects[i] = { fn, deps, cleanup: prev?.cleanup, ...(prev ? { pendingCleanup: true } : {}) } as Effect;
    else (rt.effects[i] as Effect).fn = () => undefined;
  },
}));

const { useAdminSection } = await import('../../src/presentation/admin/admin-sections.ts');
type Self = Parameters<typeof useAdminSection>[0];
const SUPER = { role: 'SUPER_ADMIN', isRoot: false, delegateId: 'd1' } as Self;

let hash = '';
const listeners = new Map<string, Set<() => void>>();
let replaceCalls: string[] = [];
let last: ReturnType<typeof useAdminSection>;
let current: { self: Self; resolved: boolean };

function render(): void {
  do {
    rt.dirty = false;
    rt.cursor = { s: 0, r: 0, e: 0 };
    last = useAdminSection(current.self, current.resolved);
    for (const e of rt.effects) {
      if (e.cleanup !== undefined && typeof e.cleanup === 'function' && (e as Effect & { pendingCleanup?: boolean }).pendingCleanup) e.cleanup();
      const ran = e.fn;
      e.fn = () => undefined;
      e.cleanup = ran();
      (e as Effect & { pendingCleanup?: boolean }).pendingCleanup = false;
    }
  } while (rt.dirty);
}
const fireHashChange = (to: string): void => { hash = to; listeners.get('hashchange')?.forEach((l) => l()); render(); };

beforeEach(() => {
  rt.states = []; rt.refs = []; rt.effects = []; hash = ''; replaceCalls = []; listeners.clear();
  current = { self: SUPER, resolved: true };
  vi.stubGlobal('window', {
    location: { get hash() { return hash; }, pathname: '/admin', search: '' },
    history: { replaceState: (_s: unknown, _t: string, url: string) => { replaceCalls.push(url); hash = url.startsWith('#') ? url : ''; } },
    addEventListener: (n: string, l: () => void) => { (listeners.get(n) ?? listeners.set(n, new Set()).get(n))?.add(l); },
    removeEventListener: (n: string, l: () => void) => { listeners.get(n)?.delete(l); },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('useAdminSection: bandera de navegación iniciada por la persona (H-1, H-3)', () => {
  it('clic en el SkipLink (#main-content) no arma la bandera', () => {
    render();
    fireHashChange('#main-content');
    expect(last.consumeUserNav()).toBe(false);
  });
  it('tras #main-content, una corrección posterior no arrastra la bandera', () => {
    current = { self: null, resolved: false };
    render();
    fireHashChange('#main-content');
    hash = '#perfiles';
    fireHashChange('#perfiles');
    current = { self: null, resolved: true };
    render();
    expect(last.consumeUserNav()).toBe(true); // el cambio a #perfiles sí lo hizo la persona
    expect(last.consumeUserNav()).toBe(false); // y se consume una sola vez
  });
  it('hashchange válido a una sección arma la bandera', () => {
    render();
    fireHashChange('#sugerencias');
    expect(last.active).toBe('sugerencias');
    expect(last.consumeUserNav()).toBe(true);
  });
  it('hash inválido: replaceState corrige sin armar la bandera', () => {
    hash = '#nada';
    render();
    expect(replaceCalls).toEqual(['#solicitudes']);
    expect(last.active).toBe('solicitudes');
    expect(last.consumeUserNav()).toBe(false);
  });
});

describe('useAdminSection: no monta secciones dependientes de rol antes de resolver /me (H-D2)', () => {
  for (const target of ['#parametros', '#acerca-de', '#perfiles']) {
    it(`self=null sin resolver y ${target}: pending y ninguna sección montada`, () => {
      hash = target;
      current = { self: null, resolved: false };
      render();
      expect(last.pending).toBe(true);
      expect(last.active).toBeNull();
      expect(replaceCalls).toEqual([]);
    });
  }
  it('si /me falla (resuelto, self=null) conserva el fallback de T1528', () => {
    hash = '#parametros';
    current = { self: null, resolved: true };
    render();
    expect(last.pending).toBe(false);
    expect(last.active).toBe('parametros');
  });
});
