/**
 * Sesión de la SPA (STATE-AUTH-SESSION-001 visto desde el cliente): usuario actual de `GET /auth/me`,
 * registro, login y logout por la API. La cookie `argos_session` es HttpOnly; la SPA nunca la lee.
 *
 * Envuelve el núcleo puro `session-core.ts` (ADR-015-14): la lógica (401 determinista, generación, identidad, reintento) vive allí y este
 * proveedor solo la suscribe a React y ejecuta la navegación pendiente (`/login` con estado `{ reason: 'expired' }`, nunca query).
 * Al arrancar consulta `GET /auth/me` una sola vez (la recarga conserva la sesión mientras sea vigente). No hay sondeo,
 * temporizadores ni renovación al recuperar el foco: solo la acción de la persona produce peticiones autenticadas, y
 * cada una renueva la inactividad de 30 min en el servidor (INV-AUTH2-002).
 *
 * @implements REQ-UI-005, REQ-SSO8-003, REQ-AUTH2-001, REQ-AUTH2-002, REQ-AUTH-003, REQ-AUTH-004, REQ-SES15-001, REQ-SES15-002, REQ-SES15-004, INV-AUTH2-002, INV-ARCH-003, INV-SES15-001
 */
import { createContext, Fragment, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { useInRouterContext, useNavigate } from 'react-router-dom';
import type { ApiClient } from './api.ts';
import type { PendingAccountStatus } from './account-status.ts';
import { bindSessionToCache, sessionCache } from './swr-cache.ts';
import { createSessionCore, type SessionCore, type SessionNotice, type SessionStatus } from './session-core.ts';
import type { Schemas } from './view-model.ts';

export type UserSelfProfile = Schemas['UserSelfProfile'];
export type { SessionNotice, SessionStatus };

export interface SessionState {
  readonly status: SessionStatus;
  readonly user: UserSelfProfile | null;
  /** Instantes de la sesión que entrega el servidor (`SessionView`), para el aviso previo de expiración. */
  readonly idleExpiresAt: string | null;
  readonly lastActivityAt: string | null;
  readonly api: ApiClient;
  /** Aviso de cambio de cuenta (E5) pendiente de «Entendido»; el de sesión vencida (E3) viaja por estado de navegación y el Guard lo conserva en su redirección (T2013-F). */
  readonly notice?: SessionNotice | null;
  /** 023 (T3579): sesión restringida por clave temporal; la SPA solo muestra el cambio de clave. */
  readonly passwordChangeRequired?: boolean;
  /** 023 (T3579): la clave se cambió (204): la sesión deja de ser restringida. */
  completePasswordChange?(): void;
  /** Sustituye el perfil visible tras actualizarlo en `/account/profile`. */
  setUser(user: UserSelfProfile): void;
  /** Cierra la sesión local sin llamar a la API (la cuenta ya fue eliminada y la cookie expiró). */
  dropSession(): void;
  /** 009: devuelve `PENDING`/`REJECTED` (sin sesión, sin cookie) o `null` si la sesión quedó iniciada. */
  register(input: Schemas['RegisterUserInput']): Promise<PendingAccountStatus | null>;
  login(input: Schemas['LoginInput']): Promise<PendingAccountStatus | null>;
  /** Primer acceso con Google (008): crea la cuenta con el `username` elegido y deja la sesión iniciada. */
  chooseGoogleUsername(input: Schemas['GoogleChooseUsernameInput']): Promise<PendingAccountStatus | null>;
  logout(): Promise<void>;
  /** Reintento manual del estado UNVERIFIED (E4): una sola lectura de `GET /auth/me`. */
  retry?(): Promise<void>;
  /** Vuelve a leer `GET /auth/me` (p. ej. tras guardar el teléfono); compara la identidad (EDGE-015-043). */
  refresh?(): Promise<{ readonly ok: boolean }>;
  /** Oculta el aviso de cambio de cuenta. */
  dismissNotice?(): void;
}

export const SessionContext = createContext<SessionState | null>(null);

/** Ejecuta la navegación pendiente del núcleo (una sola vez) tras cada cambio de estado; solo existe dentro de un enrutador. */
function NavigationBridge({ core }: { readonly core: SessionCore }): null {
  const navigate = useNavigate();
  const state = useSyncExternalStore(core.subscribe, core.getState, core.getState);
  useEffect(() => {
    const pending = core.consumeNavigation();
    if (pending !== null) navigate(pending.to, { replace: pending.replace, state: pending.state });
  }, [core, navigate, state]);
  return null;
}

export function SessionProvider({ api, children }: { readonly api: ApiClient; readonly children: ReactNode }): JSX.Element {
  const core = useMemo(() => createSessionCore(api), [api]);
  const state = useSyncExternalStore(core.subscribe, core.getState, core.getState);
  const inRouter = useInRouterContext();

  useEffect(() => {
    // 021 (T3023, INV-021-004): la caché en memoria se vacía al cerrar sesión, al cambiar de cuenta y al desmontar el proveedor.
    const unbind = bindSessionToCache(core, sessionCache);
    void core.start();
    return () => {
      unbind();
      sessionCache.clear();
      core.dispose();
    };
  }, [core]);

  const value = useMemo<SessionState>(
    () => ({
      status: state.status,
      user: state.user,
      idleExpiresAt: state.idleExpiresAt,
      lastActivityAt: state.lastActivityAt,
      api: core.api,
      notice: state.notice,
      passwordChangeRequired: state.passwordChangeRequired,
      completePasswordChange: core.completePasswordChange,
      setUser: core.setUser,
      dropSession: core.dropSession,
      register: core.register,
      login: core.login,
      chooseGoogleUsername: core.chooseGoogleUsername,
      logout: core.logout,
      retry: core.retry,
      refresh: core.refresh,
      dismissNotice: core.dismissNotice,
    }),
    [state, core],
  );
  // Con otra identidad el subárbol se reinicia: hogar activo, mascota abierta y pestañas en memoria no sobreviven al cambio de cuenta (CC-A6).
  return (
    <SessionContext.Provider value={value}>
      <Fragment key={state.identityEpoch}>{children}</Fragment>
      {inRouter ? <NavigationBridge core={core} /> : null}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  const value = useContext(SessionContext);
  if (value === null) throw new Error('useSession fuera de SessionProvider');
  return value;
}
