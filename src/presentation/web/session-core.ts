/** @implements EDGE-015-002, SC-015-001, SC-015-002, STATE-SES15-001 */
/**
 * Núcleo puro de la sesión de la SPA (ADR-015-14, CC-K1): máquina de estados sin React ni DOM que `SessionProvider` envuelve.
 * Estados: LOADING, ANONYMOUS, AUTHENTICATED y UNVERIFIED (red o 5xx al verificar: ni sesión ni anónimo, con `retry()` manual).
 *
 * Reglas (todas reactivas a una petición de la persona; sin sondeo, temporizadores ni eventos de ventana, INV-AUTH2-002, INV-SES15-002):
 * - Un `401` solo actúa con estado AUTHENTICATED y con la generación en que se emitió la petición (EDGE-015-042); el login fallido y las
 *   rutas públicas no cierran la sesión (REQ-SES15-003). Una ráfaga de `401` produce un solo aviso y una sola navegación (EDGE-015-003).
 * - El arranque con `GET /auth/me` 401 es anónimo y sin aviso (REQ-SES15-004): la cookie es HttpOnly y la SPA no sabe que existió.
 * - Cada lectura de `GET /auth/me` compara la identidad con la última conocida: otra cuenta limpia el estado derivado y avisa (EDGE-015-043).
 * - Tras el login no se reenvía ninguna mutación pendiente (EDGE-015-004).
 *
 * @implements REQ-SES15-001, REQ-SES15-002, REQ-SES15-003, REQ-SES15-004, INV-SES15-001, INV-SES15-002, EDGE-015-001, EDGE-015-003, EDGE-015-004, EDGE-015-042, EDGE-015-043, INV-AUTH2-002
 */
import { notifyActivity } from './activity.ts';
import { ApiProblem, CSRF_PARAMS, unwrap, type ApiClient } from './api.ts';
import { authOutcome, type PendingAccountStatus } from './account-status.ts';
import { submitGoogleUsername } from './google-login.ts';
import type { Schemas } from './view-model.ts';

export type UserSelfProfile = Schemas['UserSelfProfile'];
export type SessionStatus = 'LOADING' | 'ANONYMOUS' | 'AUTHENTICATED' | 'UNVERIFIED';
export type SessionNotice = 'expired' | 'identity-changed';

export interface RefreshResult {
  readonly ok: boolean;
}

export interface CoreState {
  readonly status: SessionStatus;
  readonly user: UserSelfProfile | null;
  readonly idleExpiresAt: string | null;
  readonly lastActivityAt: string | null;
  /** Sube con cada sesión nueva (arranque, login) y con cada cambio de identidad (EDGE-015-042/043). */
  readonly generation: number;
  /** Sube solo con un cambio de identidad: la interfaz reinicia con ella su estado derivado (hogar activo, mascota abierta). */
  readonly identityEpoch: number;
  readonly notice: SessionNotice | null;
  /** 023 (T3579): el login devolvió `passwordChangeRequired: true`; la sesión es restringida (solo cambiar la clave o cerrar sesión) hasta `completePasswordChange()`. */
  readonly passwordChangeRequired: boolean;
}

/** Navegación pendiente: estado de navegación, nunca query (CC-A2). */
export interface SessionNavigation {
  readonly to: '/login' | '/';
  readonly replace: true;
  readonly state: { readonly reason: SessionNotice };
}

export interface SessionCore {
  getState(): CoreState;
  readonly api: ApiClient;
  start(): Promise<void>;
  retry(): Promise<void>;
  /** Con sesión AUTHENTICATED, un fallo de red/5xx/cuerpo inválido la conserva y devuelve `{ ok: false }` (ADR-015-15, H-O2). */
  refresh(): Promise<RefreshResult>;
  register(input: Schemas['RegisterUserInput']): Promise<PendingAccountStatus | null>;
  login(input: Schemas['LoginInput']): Promise<PendingAccountStatus | null>;
  chooseGoogleUsername(input: Schemas['GoogleChooseUsernameInput']): Promise<PendingAccountStatus | null>;
  logout(): Promise<void>;
  /** Cierra la sesión local sin llamar a la API y sin aviso (cuenta eliminada). */
  dropSession(): void;
  setUser(user: UserSelfProfile): void;
  /** 023 (T3579): tras `POST /account/password/temporary` (204) la sesión deja de ser restringida. */
  completePasswordChange(): void;
  /** Oculta el aviso de cambio de cuenta («Entendido»). */
  dismissNotice(): void;
  /** Entrega la navegación pendiente UNA sola vez (`null` después). */
  consumeNavigation(): SessionNavigation | null;
  subscribe(listener: () => void): () => void;
  /** Retira el middleware del cliente (desmontaje del proveedor). */
  dispose(): void;
}

const INITIAL: CoreState = { status: 'LOADING', user: null, idleExpiresAt: null, lastActivityAt: null, generation: 0, identityEpoch: 0, notice: null, passwordChangeRequired: false };

/** Rutas bajo `/auth/` (salvo `/auth/me`) y públicas: su `401` no es una sesión vencida (REQ-SES15-003). */
function isPublicPath(pathname: string): boolean {
  const path = pathname.replace(/^\/api(?=\/)/, '');
  if (path.startsWith('/auth/')) return path !== '/auth/me';
  return path.startsWith('/shared/') || path.startsWith('/emergency/');
}

/** Identidad de la cuenta: el `id` de `UserSelfProfile` (contrato); sin él el cambio de cuenta no se detecta (EDGE-015-043). */
function identityOf(user: UserSelfProfile): string | null {
  return user.id;
}

export function createSessionCore(api: ApiClient): SessionCore {
  let state: CoreState = INITIAL;
  let navigation: SessionNavigation | null = null;
  let lastUserId: string | null = null;
  let started: Promise<void> | null = null;
  let attached = false;
  const listeners = new Set<() => void>();
  const generationOf = new Map<string, number>();

  const emit = (): void => {
    for (const listener of [...listeners]) listener();
  };
  const set = (next: Partial<CoreState>): void => {
    state = { ...state, ...next };
    emit();
  };

  const clearedSession = { user: null, idleExpiresAt: null, lastActivityAt: null } as const;

  const toAnonymous = (): void => {
    lastUserId = null;
    set({ status: 'ANONYMOUS', ...clearedSession });
  };

  /** Primer `401` con sesión viva en esta generación: limpia, avisa y deja UNA navegación a /login. */
  const expire = (): void => {
    lastUserId = null;
    navigation = { to: '/login', replace: true, state: { reason: 'expired' } };
    set({ status: 'ANONYMOUS', ...clearedSession, notice: 'expired' });
  };

  const middleware = {
    onRequest({ id }: { readonly id: string }): undefined {
      generationOf.set(id, state.generation);
      return undefined;
    },
    onResponse({ id, request, response }: { readonly id: string; readonly request: Request; readonly response: Response }): undefined {
      const issued = generationOf.get(id);
      generationOf.delete(id);
      if (response.status !== 401) return undefined;
      if (state.status !== 'AUTHENTICATED' || issued !== state.generation) return undefined;
      if (isPublicPath(new URL(request.url).pathname)) return undefined;
      expire();
      return undefined;
    },
    onError({ id }: { readonly id: string }): undefined {
      generationOf.delete(id);
      return undefined;
    },
  };

  const attach = (): void => {
    if (attached) return;
    api.use(middleware);
    attached = true;
  };
  // El middleware se registra en `start()` (el montaje del proveedor), no al crear el núcleo: el renderizado en servidor no toca el cliente.

  /** Aplica una sesión vigente: login, arranque, reintento o refresco. */
  const applySession = (session: Schemas['SessionView'], source: 'login' | 'me'): void => {
    const restricted = source === 'login' && (session as { readonly passwordChangeRequired?: unknown }).passwordChangeRequired === true;
    const times = { idleExpiresAt: session.idleExpiresAt, lastActivityAt: session.lastActivityAt };
    const identity = identityOf(session.user);
    const changed = source === 'me' && lastUserId !== null && lastUserId !== identity;
    const wasAuthenticated = state.status === 'AUTHENTICATED';
    lastUserId = identity;
    if (changed) {
      navigation = { to: '/', replace: true, state: { reason: 'identity-changed' } };
      set({ status: 'AUTHENTICATED', user: session.user, ...times, generation: state.generation + 1, identityEpoch: state.identityEpoch + 1, notice: 'identity-changed', passwordChangeRequired: false });
      return;
    }
    if (source === 'login') navigation = null;
    set({
      status: 'AUTHENTICATED',
      user: session.user,
      ...times,
      generation: source === 'login' || !wasAuthenticated ? state.generation + 1 : state.generation,
      notice: source === 'login' ? null : state.notice,
      passwordChangeRequired: source === 'login' ? restricted : state.passwordChangeRequired,
    });
  };

  /**
   * Lee `GET /auth/me` e interpreta el resultado según el estado previo (ADR-015-15, H-O2): con AUTHENTICATED, red/5xx/cuerpo inválido conserva la
   * sesión (solo un `401` es evidencia de sesión inválida); con LOADING o UNVERIFIED sigue en UNVERIFIED (E4, REQ-SES15-004).
   */
  const readMe = async (): Promise<RefreshResult> => {
    const unreadable = (): RefreshResult => {
      if (state.status !== 'AUTHENTICATED') set({ status: 'UNVERIFIED', ...clearedSession });
      return { ok: false };
    };
    let result: Awaited<ReturnType<ApiClient['GET']>>;
    try {
      result = await api.GET('/auth/me');
    } catch {
      return unreadable();
    }
    if (result.response.status === 401) {
      if (state.status === 'AUTHENTICATED') expire();
      else if (state.status !== 'ANONYMOUS') toAnonymous();
      return { ok: false };
    }
    // 023 (T3579): con una sesión restringida `GET /auth/me` responde 403 (ERR-ACC-FORBIDDEN). Sin sesión restringida conocida (p. ej. recarga) se vuelve a /login: la clave temporal sigue valiendo 24 h.
    if (result.response.status === 403 && !state.passwordChangeRequired) {
      if (state.status !== 'AUTHENTICATED') toAnonymous();
      return { ok: false };
    }
    if (result.error !== undefined || !result.response.ok || result.data === undefined) return unreadable();
    notifyActivity();
    applySession(result.data as Schemas['SessionView'], 'me');
    return { ok: true };
  };

  /** Solo una `SessionView` inicia sesión; `{ accountStatus }` (009) deja la SPA anónima. */
  const settle = (body: Schemas['SessionView'] | { readonly accountStatus: PendingAccountStatus }): PendingAccountStatus | null => {
    const outcome = authOutcome<Schemas['SessionView']>(body);
    if (outcome.kind === 'ACCOUNT_STATUS') return outcome.accountStatus;
    applySession(outcome.session, 'login');
    return null;
  };

  return {
    getState: () => state,
    api,
    start() {
      attach();
      started ??= state.status === 'LOADING' ? readMe().then(() => undefined) : Promise.resolve();
      return started;
    },
    async retry() {
      await readMe();
    },
    refresh: readMe,
    async register(input) {
      return settle(await unwrap(api.POST('/auth/register', { params: CSRF_PARAMS, body: input })));
    },
    async login(input) {
      return settle(await unwrap(api.POST('/auth/login', { params: CSRF_PARAMS, body: input })));
    },
    async chooseGoogleUsername(input) {
      return settle(await submitGoogleUsername(api, input));
    },
    async logout() {
      try {
        await unwrap(api.POST('/auth/logout', { params: CSRF_PARAMS }));
      } catch (error) {
        if (!(error instanceof ApiProblem)) throw error;
      }
      navigation = null;
      toAnonymous();
    },
    dropSession() {
      navigation = null;
      toAnonymous();
    },
    setUser(user) {
      set({ user });
    },
    completePasswordChange() {
      set({ passwordChangeRequired: false });
    },
    dismissNotice() {
      if (state.notice === 'identity-changed') set({ notice: null });
    },
    consumeNavigation() {
      const pending = navigation;
      navigation = null;
      return pending;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      if (attached) api.eject(middleware);
      attached = false;
      started = null;
    },
  };
}
