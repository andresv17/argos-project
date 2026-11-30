/**
 * T2011 (015, Bloque A, `[GH:#110]`): pruebas ROJAS de la sesión determinista de la SPA (sin zombies).
 * Fijan el comportamiento de /sati (E1..E5) y de la spec: el primer 401 de una acción con sesión AUTHENTICATED limpia y redirige a /login con
 * «Tu sesión venció. Vuelve a entrar.» una sola vez (estado de navegación, no query); el reinicio con cookie vencida es anónimo y sin aviso;
 * red/5xx en el arranque es «no verificada» con `retry()`; un 401 de una generación anterior se ignora; otra identidad en `GET /auth/me` limpia y avisa.
 *
 * Sin jsdom: la lógica vive en un núcleo puro `session-core.ts` (sin React) que `SessionProvider` envuelve; la API se dobla con `fetch` guionizado.
 * No hay temporizadores ni eventos de ventana: todo es reactivo a una petición de la persona (INV-AUTH2-002, INV-SES15-002).
 * Interfaz esperada de T2012/T2013 (propuesta de /keymaker, a confirmar por /architect si difiere): ver `CoreState` y `SessionCore` abajo.
 *
 * @implements REQ-SES15-001, REQ-SES15-002, REQ-SES15-003, REQ-SES15-004, INV-SES15-001, INV-SES15-002, EDGE-015-001, EDGE-015-003, EDGE-015-004, EDGE-015-042, EDGE-015-043
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWebApi, CSRF_PARAMS } from '../../../src/presentation/web/api.ts';
import { LoginPage } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { SessionProvider } from '../../../src/presentation/web/session.tsx';

type Status = 'LOADING' | 'ANONYMOUS' | 'AUTHENTICATED' | 'UNVERIFIED';
interface Navigation { readonly to: string; readonly replace: boolean; readonly state: { readonly reason: 'expired' | 'identity-changed' } }
interface CoreState {
  readonly status: Status;
  readonly user: { readonly id: string; readonly username: string } | null;
  /** Sube con cada sesión nueva (login) y con cada cambio de identidad (EDGE-015-042/043). */
  readonly generation: number;
  readonly notice: 'expired' | 'identity-changed' | null;
}
interface SessionCore {
  getState(): CoreState;
  /** Cliente con el middleware `onUnauthorized`: todas las acciones de la SPA pasan por él. */
  readonly api: ReturnType<typeof createWebApi>;
  start(): Promise<void>;
  retry(): Promise<void>;
  refresh(): Promise<void>;
  login(input: { readonly username: string; readonly password: string }): Promise<unknown>;
  /** Entrega la navegación pendiente UNA sola vez (`null` después): destino `/login` (replace) con estado `{ reason }`, nunca query. */
  consumeNavigation(): Navigation | null;
  subscribe(listener: () => void): () => void;
}
interface CoreModule { createSessionCore(api: ReturnType<typeof createWebApi>): SessionCore }

const CORE_PATH = '../../../src/presentation/web/session-core.ts';
const loadCore = async (): Promise<CoreModule> => (await import(/* @vite-ignore */ CORE_PATH)) as CoreModule;

const USER_A = { id: '11111111-1111-4111-8111-111111111111', username: 'andres', displayName: 'Andrés' };
const USER_B = { id: '22222222-2222-4222-8222-222222222222', username: 'maria.v', displayName: 'María' };
const session = (user: typeof USER_A): object => ({ user, idleExpiresAt: '2026-11-29T13:00:00.000Z', lastActivityAt: '2026-11-29T12:30:00.000Z' });
const unauthenticated = (): Response => new Response(JSON.stringify({ code: 'ERR-AUTH-UNAUTHENTICATED', title: 't', status: 401, detail: 'd', type: 'urn:argos:error:ERR-AUTH-UNAUTHENTICATED', invariantRef: 'INV-AUTH-001' }), { status: 401, headers: { 'content-type': 'application/problem+json' } });
const invalidCredentials = (): Response => new Response(JSON.stringify({ code: 'ERR-AUTH-INVALID-CREDENTIALS', title: 't', status: 401, detail: 'd', type: 'urn:argos:error:ERR-AUTH-INVALID-CREDENTIALS', invariantRef: 'INV-AUTH-002' }), { status: 401, headers: { 'content-type': 'application/problem+json' } });
const ok = (body: object): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const unavailable = (): Response => new Response('{}', { status: 503, headers: { 'content-type': 'application/problem+json' } });

type Step = Response | Error | Promise<Response> | (() => Response | Promise<Response>);
/** `fetch` guionizado por «MÉTODO ruta»: cada petición consume el siguiente paso; una petición no prevista rompe la prueba. */
function script(plan: Record<string, Step[]>): { readonly calls: string[] } {
  const calls: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
    const request = input instanceof Request ? input : new Request(input, init);
    const key = `${request.method} ${new URL(request.url).pathname.replace(/^\/api/, '')}`;
    calls.push(key);
    const step = plan[key]?.shift();
    if (step === undefined) throw new Error(`petición no prevista: ${key}`);
    if (step instanceof Error) throw step;
    return typeof step === 'function' ? step() : step;
  });
  return { calls };
}
const newCore = async (): Promise<SessionCore> => (await loadCore()).createSessionCore(createWebApi('http://argos.test/api'));
const mutate = (core: SessionCore): Promise<unknown> => core.api.PATCH('/account/profile', { params: CSRF_PARAMS, body: { displayName: 'Nuevo' } });
const deferred = (): { readonly promise: Promise<Response>; resolve(response: Response): void } => {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((r) => { resolve = r; });
  return { promise, resolve };
};

afterEach(() => vi.unstubAllGlobals());

describe('T2011 (1) EDGE-015-001: el primer 401 con sesión AUTHENTICATED limpia y redirige (REQ-SES15-001, INV-SES15-001)', () => {
  it('[REQ-SES15-001] [INV-SES15-001] [EDGE-015-001] [STATE-SES15-001] GET /auth/me 200 y luego una mutación con 401: ya no queda AUTHENTICATED; usuario limpio, aviso «expired» y navegación a /login por estado', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A))], 'PATCH /account/profile': [unauthenticated()] });
    const core = await newCore();
    await core.start();
    expect([core.getState().status, core.getState().user?.id]).toEqual(['AUTHENTICATED', USER_A.id]);
    await mutate(core);
    expect([core.getState().status, core.getState().user, core.getState().notice]).toEqual(['ANONYMOUS', null, 'expired']);
    expect(core.consumeNavigation()).toEqual({ to: '/login', replace: true, state: { reason: 'expired' } });
  });

  it('un 401 de GET (no solo de mutación) también limpia; la primera 401 basta, sin segundo intento', async () => {
    const net = script({ 'GET /auth/me': [ok(session(USER_A))], 'GET /pets': [unauthenticated()] });
    const core = await newCore();
    await core.start();
    await core.api.GET('/pets');
    expect([core.getState().status, core.getState().notice, net.calls.filter((c) => c === 'GET /pets').length]).toEqual(['ANONYMOUS', 'expired', 1]);
  });
});

describe('T2011 (2) E2: reinicio con cookie vencida es anónimo y SIN aviso (REQ-SES15-004)', () => {
  it('[REQ-SES15-004] GET /auth/me 401 al arrancar: ANONYMOUS, sin aviso ni navegación pendiente; la pantalla /login no muestra «Tu sesión venció.»', async () => {
    script({ 'GET /auth/me': [unauthenticated()] });
    const core = await newCore();
    await core.start();
    expect([core.getState().status, core.getState().notice, core.consumeNavigation()]).toEqual(['ANONYMOUS', null, null]);
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/login'] }, h(SessionProvider, { api: createWebApi(), children: h(LoginPage) })));
    expect(html.includes('Tu sesión venció.')).toBe(false);
    // Contraste con E3 en la misma pantalla: con el estado de navegación el aviso sí existe (rojo hasta T2013).
    const withNotice = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [{ pathname: '/login', state: { reason: 'expired' } }] }, h(SessionProvider, { api: createWebApi(), children: h(LoginPage) })));
    expect(withNotice.includes('Tu sesión venció. Vuelve a entrar.')).toBe(true);
  });
});

describe('T2011 (3) E3: una sola vez, sin reaparecer al recargar, estado de navegación y no query (EDGE-015-003, CC-A2, CC-A3)', () => {
  it('[EDGE-015-003] ráfaga de 3 mutaciones con 401: un solo aviso y una sola navegación; consumir la navegación la vacía', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A))], 'PATCH /account/profile': [unauthenticated(), unauthenticated(), unauthenticated()] });
    const core = await newCore();
    await core.start();
    let notified = 0;
    core.subscribe(() => { if (core.getState().notice === 'expired') notified += 1; });
    await Promise.all([mutate(core), mutate(core), mutate(core)]);
    const first = core.consumeNavigation();
    expect([first, core.consumeNavigation(), core.getState().notice]).toEqual([{ to: '/login', replace: true, state: { reason: 'expired' } }, null, 'expired']);
    expect(notified).toBe(1);
    expect(first?.to.includes('?')).toBe(false);
  });

  it('recargar la página (núcleo nuevo, cookie ya inválida) NO repite el aviso: es E2', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A)), unauthenticated()], 'PATCH /account/profile': [unauthenticated()] });
    const before = await newCore();
    await before.start();
    await mutate(before);
    expect(before.getState().notice).toBe('expired');
    const reloaded = await newCore();
    await reloaded.start();
    expect([reloaded.getState().status, reloaded.getState().notice, reloaded.consumeNavigation()]).toEqual(['ANONYMOUS', null, null]);
  });

  it('el aviso se transporta por estado de navegación: ninguna fuente de la SPA usa «reason=expired» en una URL', () => {
    const files = (dir: string): string[] => readdirSync(dir).flatMap((e) => (statSync(join(dir, e)).isDirectory() ? files(join(dir, e)) : /\.(?:ts|tsx)$/.test(e) ? [join(dir, e)] : []));
    const text = files('src/presentation/web').map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(text.includes('reason=expired')).toBe(false);
    expect(text.includes('Tu sesión venció. Vuelve a entrar.')).toBe(true);
  });
});

describe('T2011 (4) E4: red o 5xx en el arranque es «no verificada», con reintento manual (REQ-SES15-004, INV-SES15-001)', () => {
  it('[INV-SES15-001] error de red en GET /auth/me: UNVERIFIED (no ANONYMOUS), sin usuario ni aviso; sin reintento automático', async () => {
    const net = script({ 'GET /auth/me': [new Error('network down')] });
    const core = await newCore();
    await core.start();
    expect([core.getState().status, core.getState().user, core.getState().notice, net.calls]).toEqual(['UNVERIFIED', null, null, ['GET /auth/me']]);
  });

  it('503 en el arranque: UNVERIFIED; retry() con 200 inicia sesión sin aviso; retry() con 401 es ANONYMOUS sin aviso', async () => {
    script({ 'GET /auth/me': [unavailable(), ok(session(USER_A))] });
    const core = await newCore();
    await core.start();
    expect(core.getState().status).toBe('UNVERIFIED');
    await core.retry();
    expect([core.getState().status, core.getState().notice]).toEqual(['AUTHENTICATED', null]);

    script({ 'GET /auth/me': [unavailable(), unauthenticated()] });
    const other = await newCore();
    await other.start();
    await other.retry();
    expect([other.getState().status, other.getState().notice, other.consumeNavigation()]).toEqual(['ANONYMOUS', null, null]);
  });

  it('un segundo fallo deja UNVERIFIED y cada retry() es una sola petición (sin temporizador)', async () => {
    const net = script({ 'GET /auth/me': [unavailable(), unavailable()] });
    const core = await newCore();
    await core.start();
    await core.retry();
    expect([core.getState().status, net.calls.length]).toEqual(['UNVERIFIED', 2]);
  });
});

describe('T2011 (5) 401 de login fallido o de rutas públicas no limpia ni avisa (REQ-SES15-003)', () => {
  it('[REQ-SES15-003] login con credenciales inválidas (401) sin sesión: sigue ANONYMOUS, sin aviso ni navegación', async () => {
    script({ 'GET /auth/me': [unauthenticated()], 'POST /auth/login': [invalidCredentials()] });
    const core = await newCore();
    await core.start();
    await core.login({ username: 'andres', password: 'mala' }).catch(() => undefined);
    expect([core.getState().status, core.getState().notice, core.consumeNavigation()]).toEqual(['ANONYMOUS', null, null]);
  });

  it('login fallido con la sesión viva en memoria no la cierra ni dispara «venció»', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A))], 'POST /auth/login': [invalidCredentials()] });
    const core = await newCore();
    await core.start();
    await core.login({ username: 'andres', password: 'mala' }).catch(() => undefined);
    expect([core.getState().status, core.getState().notice, core.consumeNavigation()]).toEqual(['AUTHENTICATED', null, null]);
  });
});

describe('T2011 (6) sesión cerrada en otra pestaña: el 401 de la acción es el único disparo (REQ-SES15-001)', () => {
  it('[EDGE-015-002] sin sondeo ni foco: mientras no haya acción no se hace ninguna petición; la primera acción con 401 limpia', async () => {
    const net = script({ 'GET /auth/me': [ok(session(USER_A))], 'PATCH /account/profile': [unauthenticated()] });
    const core = await newCore();
    await core.start();
    expect(net.calls).toEqual(['GET /auth/me']);
    await mutate(core);
    expect([core.getState().status, net.calls]).toEqual(['ANONYMOUS', ['GET /auth/me', 'PATCH /account/profile']]);
  });
});

describe('T2011 (7) EDGE-015-004: tras el login no se reenvía la mutación que falló', () => {
  it('[EDGE-015-004] 401 durante un guardado, luego login 200: la mutación se envió una sola vez y no se reintenta', async () => {
    const net = script({
      'GET /auth/me': [ok(session(USER_A))],
      'PATCH /account/profile': [unauthenticated()],
      'POST /auth/login': [ok(session(USER_A))],
    });
    const core = await newCore();
    await core.start();
    await mutate(core);
    await core.login({ username: 'andres', password: 'Clave2026x!' });
    expect([core.getState().status, net.calls.filter((c) => c === 'PATCH /account/profile').length, net.calls.at(-1)]).toEqual(['AUTHENTICATED', 1, 'POST /auth/login']);
  });
});

describe('T2011 (8) EDGE-015-042: un 401 de una generación anterior se ignora tras el re-login', () => {
  it('[EDGE-015-042] la petición lenta de la sesión vieja recibe 401 después del login nuevo: la sesión nueva sigue viva, sin aviso', async () => {
    const slow = deferred();
    script({
      'GET /auth/me': [ok(session(USER_A))],
      'PATCH /account/profile': [unauthenticated(), () => slow.promise as unknown as Response],
      'POST /auth/login': [ok(session(USER_A))],
    });
    const core = await newCore();
    await core.start();
    const stale = mutate(core); // consume el primer paso (401) y expira la sesión; la segunda es la lenta
    await stale;
    const lagging = mutate(core);
    await core.login({ username: 'andres', password: 'Clave2026x!' });
    core.consumeNavigation();
    const generation = core.getState().generation;
    slow.resolve(unauthenticated());
    await lagging;
    expect([core.getState().status, core.getState().generation, core.consumeNavigation()]).toEqual(['AUTHENTICATED', generation, null]);
  });
});

describe('T2011 (9) EDGE-015-043: otra identidad en GET /auth/me limpia el estado derivado y avisa (E5)', () => {
  it('[EDGE-015-043] refresh() con otra identidad: usuario nuevo, generación mayor, aviso «identity-changed» y navegación a / (replace) con estado', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A)), ok(session(USER_B))] });
    const core = await newCore();
    await core.start();
    const before = core.getState().generation;
    await core.refresh();
    expect([core.getState().user?.id, core.getState().notice, core.getState().generation > before]).toEqual([USER_B.id, 'identity-changed', true]);
    expect(core.consumeNavigation()).toEqual({ to: '/', replace: true, state: { reason: 'identity-changed' } });
  });

  it('refresh() con la misma identidad no avisa ni navega', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A)), ok(session(USER_A))] });
    const core = await newCore();
    await core.start();
    await core.refresh();
    expect([core.getState().notice, core.consumeNavigation()]).toEqual([null, null]);
  });

  it('un refresh() fallido conserva la sesión (ADR-015-15); el siguiente retry() compara con la identidad anterior: si ahora es otra, avisa', async () => {
    script({ 'GET /auth/me': [ok(session(USER_A)), new Error('network down'), ok(session(USER_B))] });
    const core = await newCore();
    await core.start();
    await core.refresh();
    expect(core.getState().status).toBe('AUTHENTICATED');
    await core.retry();
    expect([core.getState().user?.id, core.getState().notice]).toEqual([USER_B.id, 'identity-changed']);
  });
});

describe('T2011 (10) E4 y E5: textos literales de /sati en la SPA y sin disparadores de ventana (EDGE-015-044, INV-SES15-002)', () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((e) => (statSync(join(dir, e)).isDirectory() ? files(join(dir, e)) : /\.(?:ts|tsx)$/.test(e) ? [join(dir, e)] : []));
  const text = files('src/presentation/web').map((f) => readFileSync(f, 'utf8')).join('\n');

  it('la pantalla «No se pudo verificar» y el banner de cambio de cuenta usan los textos literales del acta', () => {
    for (const literal of ['No pudimos verificar tu sesión', 'Revisa tu conexión y vuelve a intentarlo.', 'Reintentar', 'Reintentando…', 'Sigue sin conexión. Inténtalo de nuevo en un momento.', 'Cambió la cuenta de esta sesión. Mostramos los datos de la cuenta actual.', 'Entendido']) {
      expect(text.includes(literal), literal).toBe(true);
    }
  });

  it('[INV-SES15-002] la SPA no registra eventos de ventana ni temporizadores nuevos para la sesión: session-core.ts existe y no los usa', () => {
    const core = readFileSync('src/presentation/web/session-core.ts', 'utf8');
    expect(/addEventListener|setTimeout|setInterval|\bonline\b|pageshow|visibilitychange/.test(core)).toBe(false);
  });
});
