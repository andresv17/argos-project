import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * T3213 [TEST] (022, Bloque A, [GH:#157]; REQ-BUG22-001, REQ-BUG22-002, REQ-BUG22-003, SC-022-002): cada resultado real de la carga del perfil propio llega a su camino correcto en `ProfilePanel`
 * (contenedor real, sin jsdom: mini-runtime de hooks como t1842): 200 valido -> READY; 401, 404 de texto plano y 403 con ERR-ADM21-PASSWORD-CHANGE-REQUIRED -> `onSessionLost` (el portal los resuelve) y nunca
 * «PROFILE_LOAD_FAILED»; 403 sin cambio obligatorio, 404 problem+json, 5xx, red, ETag y cuerpo invalidos -> ERROR con codigo de causa estable sin datos personales; «Reintentar» vuelve a cargar y recupera.
 *
 * @implements REQ-BUG22-001, REQ-BUG22-002, REQ-BUG22-003
 */
type Effect = { fn: () => void | (() => void); deps: unknown[] | undefined; cleanup?: void | (() => void); pending?: boolean };
const rt = vi.hoisted(() => ({ states: [] as unknown[], refs: [] as { current: unknown }[], memos: [] as { f: unknown; deps: unknown[] }[], effects: [] as Effect[], cursor: { s: 0, r: 0, e: 0, m: 0 }, dirty: false }));

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: <T,>(init: T | (() => T)) => {
    const i = rt.cursor.s++;
    if (!(i in rt.states)) rt.states[i] = typeof init === 'function' ? (init as () => T)() : init;
    return [rt.states[i] as T, (v: T | ((c: T) => T)) => {
      const next = typeof v === 'function' ? (v as (c: T) => T)(rt.states[i] as T) : v;
      if (rt.states[i] !== next) { rt.states[i] = next; rt.dirty = true; }
    }] as const;
  },
  useRef: <T,>(init: T) => {
    const i = rt.cursor.r++;
    rt.refs[i] ??= { current: init };
    return rt.refs[i] as { current: T };
  },
  useCallback: <F,>(f: F, deps: unknown[]) => {
    const i = rt.cursor.m++;
    const prev = rt.memos[i];
    if (prev !== undefined && deps.every((d, k) => Object.is(d, prev.deps[k]))) return prev.f as F;
    rt.memos[i] = { f, deps };
    return f;
  },
  useEffect: (fn: Effect['fn'], deps?: unknown[]) => {
    const i = rt.cursor.e++;
    const prev = rt.effects[i];
    const changed = prev === undefined || deps === undefined || prev.deps === undefined || deps.some((d, k) => !Object.is(d, (prev.deps as unknown[])[k]));
    if (changed) rt.effects[i] = { fn, deps, cleanup: prev?.cleanup, pending: prev !== undefined };
    else (rt.effects[i] as Effect).fn = () => undefined;
  },
}));

const { ProfilePanel } = await import('../../../src/presentation/admin/ProfilePanel.tsx');

const wire = { displayName: 'Ana Perez', email: 'ana.privada@example.test', role: 'SUPPORT', isRoot: false, avatarVersion: null, preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true }, authMethods: { google: true, password: false } };
const ETAG = '"abcdefgh12345678abcdefgh12345678"';
const json = (body: unknown, status: number, headers: Record<string, string> = {}): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
const problem = (status: number, code?: string): Response => new Response(JSON.stringify({ code, detail: 'ana.privada@example.test' }), { status, headers: { 'content-type': 'application/problem+json' } });
const OK = (): Response => json(wire, 200, { etag: ETAG });

interface ViewProps { state: string; loadDiagnostic: string | null; onRetry: () => void; profile: unknown }
let lost = 0;
let fetches = 0;
let queue: Array<() => Response | Error>;
let view: ViewProps;
const flush = async (): Promise<void> => { for (let i = 0; i < 12; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const render = (): void => {
  do {
    rt.dirty = false;
    rt.cursor = { s: 0, r: 0, e: 0, m: 0 };
    view = (ProfilePanel({ onSessionLost: () => { lost += 1; } }) as unknown as { props: ViewProps }).props;
    for (const e of rt.effects) {
      if (e.pending && typeof e.cleanup === 'function') e.cleanup();
      const run = e.fn;
      e.fn = () => undefined;
      e.pending = false;
      e.cleanup = run();
    }
  } while (rt.dirty);
};
const settle = async (): Promise<void> => { render(); await flush(); render(); };
const mount = async (...responses: Array<() => Response | Error>): Promise<void> => { queue = responses; await settle(); };

beforeEach(() => {
  rt.states = []; rt.refs = []; rt.memos = []; rt.effects = []; lost = 0; fetches = 0;
  vi.stubGlobal('document', { getElementById: () => null });
  vi.stubGlobal('fetch', async () => {
    fetches += 1;
    const next = (queue.length > 1 ? queue.shift() : queue[0])!();
    if (next instanceof Error) throw next;
    return next;
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('T3213 ProfilePanel: carga exitosa', () => {
  it('[REQ-BUG22-002][SC-022-001] 200 valido -> READY con el perfil, sin sesion perdida ni diagnostico', async () => {
    await mount(OK);
    expect(view.state).toBe('READY');
    expect(view.profile).toMatchObject({ displayName: 'Ana Perez', role: 'SUPPORT' });
    expect(view.loadDiagnostic).toBeNull();
    expect(lost).toBe(0);
    expect(fetches).toBe(1);
  });
});

describe('T3213 ProfilePanel: sesion perdida y cambio obligatorio se resuelven en el portal (no es PROFILE_LOAD_FAILED)', () => {
  const routed: ReadonlyArray<readonly [string, () => Response]> = [
    ['401', () => new Response(null, { status: 401 })],
    ['404 de texto plano', () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })],
    ['403 ERR-ADM21-PASSWORD-CHANGE-REQUIRED', () => problem(403, 'ERR-ADM21-PASSWORD-CHANGE-REQUIRED')],
  ];
  for (const [name, make] of routed) {
    it(`[REQ-BUG22-003] ${name}: llama onSessionLost una vez y no muestra el error de carga`, async () => {
      await mount(make);
      expect(lost).toBe(1);
      expect(view.state).toBe('LOADING');
      expect(view.loadDiagnostic).toBeNull();
      expect(fetches).toBe(1);
    });
  }
});

describe('T3213 ProfilePanel: fallos genuinos -> ERROR con causa estable, sin PII', () => {
  const genuine: ReadonlyArray<readonly [string, () => Response | Error, string]> = [
    ['403 sin cambio obligatorio (otro codigo)', () => problem(403, 'ERR-ADM11-ROLE-NOT-AUTHORIZED'), 'FORBIDDEN'],
    ['403 problem+json sin codigo', () => problem(403), 'FORBIDDEN'],
    ['403 de texto plano', () => new Response('no', { status: 403, headers: { 'content-type': 'text/plain' } }), 'FORBIDDEN'],
    ['404 problem+json', () => problem(404, 'ERR-X'), 'NOT_FOUND_PROBLEM 404'],
    ['500', () => new Response('boom ana.privada@example.test', { status: 500, headers: { 'content-type': 'text/plain' } }), 'SERVER_ERROR 500'],
    ['503', () => new Response(null, { status: 503 }), 'SERVER_ERROR 503'],
    ['error de red', () => new TypeError('Failed to fetch'), 'NETWORK'],
    ['200 sin ETag', () => json(wire, 200), 'ETAG_INVALID 200'],
    ['200 con cuerpo invalido', () => json({ ...wire, role: 'ROOT' }, 200, { etag: ETAG }), 'BODY_INVALID 200'],
  ];
  for (const [name, make, diag] of genuine) {
    it(`[SC-022-002] ${name}: ERROR (${diag}), sin onSessionLost`, async () => {
      await mount(make);
      expect(view.state).toBe('ERROR');
      expect(view.loadDiagnostic).toBe(diag);
      expect(lost).toBe(0);
      expect(JSON.stringify(view.loadDiagnostic)).not.toMatch(/ana\.privada|example\.test|boom/);
    });
  }
});

describe('T3213 ProfilePanel: «Reintentar»', () => {
  it('tras un 500 el reintento pasa por LOADING, vuelve a pedir y, con 200 valido, llega a READY sin perder sesion', async () => {
    await mount(() => new Response(null, { status: 500 }), OK);
    expect(view.state).toBe('ERROR');
    expect(fetches).toBe(1);
    view.onRetry();
    render();
    expect(view.state).toBe('LOADING');
    await settle();
    expect(fetches).toBe(2);
    expect(view.state).toBe('READY');
    expect(view.profile).toMatchObject({ displayName: 'Ana Perez' });
    expect(lost).toBe(0);
  });
  it('si el reintento vuelve a fallar muestra el nuevo diagnostico (red tras 500)', async () => {
    await mount(() => new Response(null, { status: 500 }), () => new TypeError('Failed to fetch'));
    view.onRetry();
    await settle();
    expect(fetches).toBe(2);
    expect(view.state).toBe('ERROR');
    expect(view.loadDiagnostic).toBe('NETWORK');
  });
  it('si en el reintento la sesion ya no es valida (401) delega en el portal en vez de repetir el error', async () => {
    await mount(() => new Response(null, { status: 503 }), () => new Response(null, { status: 401 }));
    view.onRetry();
    await settle();
    expect(lost).toBe(1);
    expect(fetches).toBe(2);
  });
});

describe('T3213 ProfilePanelView: estado ERROR', () => {
  it('muestra el texto base, el codigo de causa y el boton «Reintentar»; sin diagnostico solo el texto base', async () => {
    const { ProfilePanelView } = await import('../../../src/presentation/admin/ProfilePanel.tsx');
    const props = { state: 'ERROR', profile: null, draft: { displayName: '', timeZone: '', notifyPendingRegistrations: true, notifyOpenDisputes: true }, fieldErrors: {}, busy: false, notice: null, revokeBusy: false, revokeNotice: null, photo: null, password: null, onDraft: () => undefined, onSave: () => undefined, onRetry: () => undefined, onRevoke: () => undefined };
    const withCode = renderToStaticMarkup(h(ProfilePanelView, { ...props, loadDiagnostic: 'SERVER_ERROR 500' } as never));
    expect(withCode).toContain('No se pudo cargar tu perfil. Inténtalo de nuevo. (SERVER_ERROR 500)');
    expect(withCode).toMatch(/<button[^>]*type="button"[^>]*>Reintentar<\/button>/);
    const plain = renderToStaticMarkup(h(ProfilePanelView, props as never));
    expect(plain).toContain('No se pudo cargar tu perfil. Inténtalo de nuevo.</');
    expect(plain).not.toContain('(');
  });
});
