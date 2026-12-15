/**
 * Marco de las pantallas autenticadas (T287, blueprint §3): un único marco con la cabecera dentro, navegación directa Mascotas,
 * Solicitudes, Tipis, Respaldo y Acerca de en `<nav aria-label="Principal">` (016, T2212: quinto enlace en el mismo `flex-wrap`, sin menú colapsable), menú de perfil con chevron (019, D19-01 = a: «Perfil» y «Cerrar sesión») y sin barra inferior (en < 768 px la navegación
 * va en el flujo superior, dentro del marco, para que el orden de foco coincida con el visual), contador de hogares, insignia única de pendientes (`countPendingRequests`, solo con n > 0, sin región live), barra flotante oscura midnight (019, T2613), menú de perfil (avatar + nombre + chevron, nombre accesible «Perfil de …») y aviso previo de expiración de sesión (REQ-UI-005).
 *
 * Foto de perfil de la cuenta (011, #78, REQ-PRF11-001): el marco consulta una vez `GET /account/avatar/meta` y la comparte con `/cuenta` (`useUserAvatar`); sin foto, con un fallo de la consulta
 * o si la imagen no carga, el encabezado muestra las iniciales sin error visible (EDGE-011-007).
 *
 * Centro de notificaciones (016, Bloque F, T2274, GH #87): `components/NotificationCenter.tsx` va como primer elemento del clúster derecho del encabezado.
 *
 * Barra superior (020, T2739, AD-20-16, REQ-RSP20-007, Q20-03 = 1): `relative` (se mueve con la página) en móvil y `lg:sticky lg:top-3` desde 1024 px (T2741: a 768 la barra es compacta y estática); la insignia Beta (T2715) sigue junto al logo en la primera fila.
 *
 * @implements REQ-RSP20-007, REQ-BRA19-002, REQ-VIS19-003, REQ-NOT16-007, REQ-NOT16-008, REQ-SOL16-001, REQ-SOL16-003, REQ-NAV14-002, REQ-NAV14-003, INV-NAV14-001, NFR-014-001, REQ-UI-004, REQ-UI-005, REQ-UI-006, REQ-UI2-001, REQ-UI2-008, REQ-PRF11-001, REQ-TIP13-001, REQ-TIP13-002, REQ-NAV13-001, INV-TIP13-001, SC-013-003, EDGE-020-011, REQ-RSP20-001, REQ-RSP20-002, REQ-RSP20-003, REQ-UXP23-008
 */
import { parseAvatarFocus, type AvatarFocusValue } from '../avatar-framing.ts';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { NotificationCenter } from '../components/NotificationCenter.tsx';
import { LegalFooter } from '../components/LegalFooter.tsx';
import { UserAvatar } from '../components/UserAvatar.tsx';
import { Icon } from '../components/icons.tsx';
import { createCoOwnershipApi, type CoOwnerInvitationView, type OwnerRequestItem } from '../co-ownership-api.ts';
import { createUserAvatarApi } from '../user-avatar-api.ts';
import { createSuggestionsApi, SUGGESTIONS_DISABLED_CODE, SuggestionsApiError } from '../suggestions-api.ts';
import { SUGGESTIONS_NAV_LABEL, SUGGESTIONS_ROUTE } from '../suggestions-view.ts';
import { unwrap } from '../api.ts';
import { useIdleNotice, WARNING_LEAD_MINUTES } from '../idle-notice.ts';
import { BRAND_NAME } from '../brand.ts';
import { BetaBadge } from '../components/BetaBadge.tsx';
import { useSession } from '../session.tsx';
import { countPendingRequests, pendingRequestsBadgeText, pendingRequestsSrLabel, tipisLabel } from '../view-model.ts';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { AiConsentBanner } from '../components/AiConsentBanner.tsx';
import { HOUSEHOLD_PHRASE as HP } from '../terms.ts';
import { reloadIfSameRoute } from '../reload-at-top.ts';

/** Pendientes de la persona (una sola cifra, `countPendingRequests`), número de Tipis y recarga tras una acción (`/solicitudes`, `/households`). */
interface PendingRequestsState {
  readonly count: number;
  readonly householdCount: number;
  refresh(): void;
}

const PendingRequestsContext = createContext<PendingRequestsState>({ count: 0, householdCount: 0, refresh: () => undefined });

export function usePendingRequests(): PendingRequestsState {
  return useContext(PendingRequestsContext);
}

/** Versión de la foto de perfil de la cuenta (`null` = sin foto) y su actualización tras subir, reemplazar o quitar (011, #78). */
interface UserAvatarState {
  readonly avatarVersion: number | null;
  /** 021 N: punto de encuadre de la foto (`null` = centrada). */
  readonly avatarFocus: AvatarFocusValue | null;
  setAvatarVersion(version: number | null): void;
  setAvatarFocus(focus: AvatarFocusValue | null): void;
}

const UserAvatarContext = createContext<UserAvatarState>({ avatarVersion: null, avatarFocus: null, setAvatarVersion: () => undefined, setAvatarFocus: () => undefined });

export function useUserAvatar(): UserAvatarState {
  return useContext(UserAvatarContext);
}

export function ShellHeader({ displayName, pendingRequests, householdCount = 0, avatarVersion = null, avatarFocus = null, suggestionsEnabled = false, onLogout }: {
  readonly displayName: string;
  /** Resultado de `countPendingRequests`: la insignia «Solicitudes» solo se pinta con n > 0. */
  readonly pendingRequests: number;
  readonly householdCount?: number;
  /** Versión de la foto de perfil de la propia cuenta (011); ausente o `null` = iniciales. */
  readonly avatarVersion?: number | null;
  readonly avatarFocus?: AvatarFocusValue | null;
  /** 022 (T3315, REQ-SUG22-010): «Sugerencias» entre «Respaldo» y «Acerca de» solo con la función encendida; apagada (404 uniforme) la entrada NO existe (sin gris). */
  readonly suggestionsEnabled?: boolean;
  readonly onLogout: () => void;
}): JSX.Element {
  // 024 (orden de Neo): el enlace de la página actual recarga y sube al inicio.
  const here = useLocation();
  const same = (to: string) => (event: { preventDefault(): void }): void => {
    reloadIfSameRoute(event, to, here);
  };
  // 019 (draft 1, D-C de Neo): barra flotante oscura con efecto vidrio; activo = fondo blanco/10, texto blanco y icono lima; inactivo blanco/70. Iconos locales (sin CDN).
  const link = ({ isActive }: { isActive: boolean }): string =>
    `relative flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm lg:gap-1 transition hover:bg-white/5 hover:text-white lg:px-2 lg:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight ${
      isActive ? 'bg-white/10 font-semibold text-white hover:bg-white/20' : 'font-medium text-white/70'
    }`;
  const iconClass = ({ isActive }: { isActive: boolean }): string => (isActive ? 'h-3.5 w-3.5 text-lime' : 'h-3.5 w-3.5');
  return (
    <header className="relative z-30 mx-auto mb-4 flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-2 gap-y-2 lg:gap-x-2 rounded-3xl border border-white/10 bg-midnight/95 px-4 py-2 shadow-2xl backdrop-blur-lg lg:sticky lg:top-3 lg:rounded-full lg:px-3 lg:py-3">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-full focus:bg-white focus:px-4 focus:py-3 focus:text-primary">
        Saltar al contenido
      </a>
      <div className="flex min-w-0 items-center gap-2 lg:mr-1">
        <Link to="/" onClick={same('/')} referrerPolicy="no-referrer" className="group flex min-h-11 shrink-0 items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight">
          {/* D-A de Neo (019): el logo Tipi es siempre la imagen SVG (crema sobre la barra oscura), sin «tipi» escrito como texto. */}
          <img src="/brand/tipi-logo-horizontal-crema.svg" alt={BRAND_NAME} width={266} height={150} className="h-9 w-auto min-w-[4rem] shrink-0 transition-transform group-hover:scale-105" />
        </Link>
        <BetaBadge tone="dark" />
      </div>
      {/* 020 (T2734): en móvil el clúster (campana + perfil) queda en la primera fila a la derecha y la navegación pasa a su propia fila (order); desde lg: una sola fila como antes. */}
      <nav aria-label="Principal" className="order-3 flex w-full flex-wrap gap-1 lg:order-none lg:w-auto lg:flex-1 lg:flex-nowrap lg:gap-0">
        <NavLink to="/" onClick={same('/')} end className={link}>
          {({ isActive }) => (
            <>
              <Icon name="heart-pulse" className={iconClass({ isActive })} />
              Mascotas
            </>
          )}
        </NavLink>
        <NavLink to="/solicitudes" onClick={same('/solicitudes')} className={link}>
          {({ isActive }) => (
            <>
              <Icon name="mailbox" className={iconClass({ isActive })} />
              Solicitudes
              {pendingRequests > 0 ? (
                <span data-pending-requests={pendingRequests} className="rounded-full bg-amber-300 px-2 text-xs font-bold tabular-nums text-slate-900">
                  <span aria-hidden="true">{pendingRequestsBadgeText(pendingRequests)}</span>
                  <span className="sr-only">{pendingRequestsSrLabel(pendingRequests)}</span>
                </span>
              ) : null}
            </>
          )}
        </NavLink>
        <NavLink to="/households" onClick={same('/households')} className={link}>
          {({ isActive }) => (
            <>
              <span className="grid justify-items-center gap-0.5 leading-tight">
                <span className="inline-flex items-center gap-2">
                  <Icon name="home-smile" className={iconClass({ isActive })} />
                  <span>Gestionar {HP.p}</span>
                </span>
                <span data-household-count={householdCount} className="rounded-full bg-lime px-2 text-xs font-bold tabular-nums text-midnight">
                  <span aria-hidden="true">{tipisLabel(householdCount)}</span>
                  <span className="sr-only">{tipisLabel(householdCount)}</span>
                </span>
              </span>
            </>
          )}
        </NavLink>
        <NavLink to="/backup" onClick={same('/backup')} className={link}>
          {({ isActive }) => (
            <>
              <Icon name="shield-check" className={iconClass({ isActive })} />
              Respaldo
            </>
          )}
        </NavLink>
        {suggestionsEnabled ? (
          <NavLink to={SUGGESTIONS_ROUTE} onClick={same(SUGGESTIONS_ROUTE)} className={link}>
            {({ isActive }) => (
              <>
                <Icon name="lightbulb" className={iconClass({ isActive })} />
                {SUGGESTIONS_NAV_LABEL}
              </>
            )}
          </NavLink>
        ) : null}
        <NavLink to="/acerca-de" onClick={same('/acerca-de')} className={link}>
          Acerca de
        </NavLink>
      </nav>
      <div className="order-2 ml-auto flex shrink-0 items-center gap-2 lg:order-none lg:gap-2">
        {/* 016 (T2274): centro de notificaciones, primer hijo del clúster derecho; el panel se ancla al <header>, que es contenedor de posición por `relative` en móvil y por `lg:sticky` desde lg (020, AD-20-16: sin `sticky` en móvil). */}
        <NotificationCenter />
        <span className="hidden h-8 w-px bg-white/10 min-[480px]:block" aria-hidden="true" />
        <ProfileMenu displayName={displayName} avatarVersion={avatarVersion} avatarFocus={avatarFocus} onLogout={onLogout} />
      </div>
    </header>
  );
}

/**
 * Menú de perfil (019, T2613, D19-01 = a, blueprint V5): chip con avatar, nombre y chevron como botón disparador (`aria-haspopup`, `aria-expanded`); el panel ofrece «Perfil» (`/cuenta`) y
 * «Cerrar sesión». `Esc` cierra y devuelve el foco, Tab fuera o un clic fuera cierran, flechas mueven entre ítems. Sin entradas nuevas.
 */
export function ProfileMenu({ displayName, avatarVersion = null, avatarFocus = null, onLogout, defaultOpen = false }: {
  readonly displayName: string;
  readonly avatarVersion?: number | null;
  readonly avatarFocus?: AvatarFocusValue | null;
  readonly onLogout: () => void;
  /** Solo para pruebas de render estático (el panel abierto); en uso real el menú arranca cerrado. */
  readonly defaultOpen?: boolean;
}): JSX.Element {
  const [open, setOpen] = useState(defaultOpen);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  const onAccount = location.pathname === '/cuenta' || location.pathname.startsWith('/cuenta/');
  const items = (): HTMLElement[] => Array.from(wrapperRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
  const close = (restoreFocus: boolean): void => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: MouseEvent): void => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointer);
    return () => document.removeEventListener('mousedown', onPointer);
  }, [open]);
  useEffect(() => {
    if (open) items()[0]?.focus();
  }, [open]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next = event.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[next]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };
  const itemClass =
    'flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-medium text-midnight hover:bg-admin-meadow hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota';
  return (
    <div ref={wrapperRef} className="relative shrink-0" onKeyDown={onKeyDown}>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="profile-menu"
        aria-label={`Perfil de ${displayName}`}
        onClick={() => setOpen((value) => !value)}
        className="relative flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/10 pl-1 pr-3 text-sm font-medium text-white hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
      >
        <UserAvatar displayName={displayName} avatarVersion={avatarVersion} avatarFocus={avatarFocus} size={32} initialsAsPseudo />
        <span className="hidden min-w-0 max-w-[14rem] truncate font-semibold tracking-tight sm:inline">{displayName}</span>
        <svg aria-hidden="true" viewBox="0 0 20 20" width="12" height="12" className={`shrink-0 text-white/50 transition-transform ${open ? 'rotate-180' : ''}`}>
          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div id="profile-menu" role="menu" aria-label="Menú de perfil" className="absolute right-0 top-full z-40 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-2xl border border-hairline bg-white p-2 shadow-glass">
          <Link to="/cuenta" role="menuitem" tabIndex={-1} aria-current={onAccount ? 'page' : undefined} onClick={(event) => {
            setOpen(false);
            reloadIfSameRoute(event, '/cuenta', location);
          }} className={`${itemClass} ${onAccount ? 'font-semibold' : ''}`}>
            Perfil
          </Link>
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            onClick={() => {
              setOpen(false);
              onLogout();
            }}
            className={itemClass}
          >
            Cerrar sesión
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  // Tres fuentes del conteo (los mismos endpoints que `/solicitudes`); un fallo conserva el último valor de esa fuente (acta sati §2.1).
  const coApi = useMemo(() => createCoOwnershipApi(), []);
  const [tipiInvitations, setTipiInvitations] = useState<readonly unknown[]>([]);
  const [coOwnerInvitations, setCoOwnerInvitations] = useState<readonly CoOwnerInvitationView[]>([]);
  const [ownerRequests, setOwnerRequests] = useState<readonly OwnerRequestItem[]>([]);
  const count = countPendingRequests({ tipiInvitations, coOwnerInvitations, ownerRequests });
  const [householdCount, setHouseholdCount] = useState(0);
  const [avatarVersion, setAvatarVersion] = useState<number | null>(null);
  const [avatarFocus, setAvatarFocus] = useState<AvatarFocusValue | null>(null);
  // T3559 (REQ-UXP23-008, EDGE-023-013): tres valores. `unknown` (aún no se sabe: la entrada no se pinta pero tampoco se da por apagada), `enabled` (200) y `disabled` (solo el 404 uniforme).
  const [suggestionsState, setSuggestionsState] = useState<'unknown' | 'enabled' | 'disabled'>('unknown');
  const suggestionsEnabled = suggestionsState === 'enabled';
  const { pathname, hash } = useLocation();
  const idleWarning = useIdleNotice(session.idleExpiresAt, session.lastActivityAt);
  const mainRef = useRef<HTMLElement>(null);
  const accountChanged = session.notice === 'identity-changed';
  // 024 (orden de Neo): al cambiar de página (pathname) la nueva se ve desde arriba; con #ancla se respeta el ancla; los cambios de `search`/pestaña no disparan (la dependencia es solo el pathname).
  const prevPathname = useRef(pathname);
  useEffect(() => {
    if (prevPathname.current === pathname) return;
    prevPathname.current = pathname;
    if (hash === '') window.scrollTo(0, 0);
  }, [pathname, hash]);
  // E5 (015, EDGE-015-043): al llegar el aviso el foco va al contenido principal de `/` (cambio de contexto); sin temporizadores.
  useEffect(() => {
    if (accountChanged) mainRef.current?.focus();
  }, [accountChanged]);
  const dismissAccountChanged = (): void => {
    session.dismissNotice?.();
    mainRef.current?.focus();
  };
  const refresh = useCallback(() => {
    unwrap(session.api.GET('/invitations'))
      .then((list) => setTipiInvitations(list))
      .catch(() => undefined);
    coApi
      .listInvitations()
      .then((list) => setCoOwnerInvitations(list))
      .catch(() => undefined);
    coApi
      .listRequests()
      .then((list) => setOwnerRequests(list))
      .catch(() => undefined);
    unwrap(session.api.GET('/households'))
      .then((list) => setHouseholdCount(list.length))
      .catch(() => setHouseholdCount(0));
  }, [session.api, coApi]);
  useEffect(refresh, [refresh]);
  // Foto de perfil (011): una sola consulta de la versión; cualquier fallo deja las iniciales sin error visible (EDGE-011-007).
  useEffect(() => {
    let cancelled = false;
    createUserAvatarApi()
      .meta()
      .then((meta) => {
        if (cancelled) return;
        setAvatarVersion(meta.avatarVersion);
        setAvatarFocus(parseAvatarFocus(meta.avatarFocus));
      })
      .catch(() => {
        if (cancelled) return;
        setAvatarVersion(null);
        setAvatarFocus(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  // 022 (T3315): la entrada «Sugerencias» existe solo si `GET /api/suggestions/config` responde 200. 023 (T3559): solo el 404 uniforme la da por apagada; cualquier otro fallo (401 transitorio, 5xx, red,
  // respuesta no válida) conserva el último valor conocido y se reintenta al navegar mientras siga `unknown` (sin temporizadores ni caché: la caché de la pestaña es de T3730). Con el layout compartido
  // de `App.tsx` este efecto corre una vez por sesión de portal, no en cada ruta.
  useEffect(() => {
    if (suggestionsState !== 'unknown') return;
    let cancelled = false;
    createSuggestionsApi()
      .config()
      .then(() => {
        if (!cancelled) setSuggestionsState('enabled');
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof SuggestionsApiError && error.code === SUGGESTIONS_DISABLED_CODE) setSuggestionsState('disabled');
      });
    return () => {
      cancelled = true;
    };
  }, [suggestionsState, pathname]);
  const pendingRequestsValue = useMemo(() => ({ count, householdCount, refresh }), [count, householdCount, refresh]);
  const userAvatarValue = useMemo(() => ({ avatarVersion, avatarFocus, setAvatarVersion, setAvatarFocus }), [avatarVersion, avatarFocus]);
  const onLogout = (): void => {
    void session.logout().then(() => navigate('/login', { replace: true }));
  };
  return (
    <PendingRequestsContext.Provider value={pendingRequestsValue}>
      <UserAvatarContext.Provider value={userAvatarValue}>
      <div className="min-h-screen px-4 pb-4 pt-3 text-text-primary sm:px-6 sm:pb-6">
        {/* Marco L1 único (blueprint §2.5): blur solo desde 640 px y con soporte; en móvil, blanco 90 % sin backdrop-filter. */}
        <ShellHeader displayName={session.user?.displayName ?? ''} pendingRequests={count} householdCount={householdCount} avatarVersion={avatarVersion} avatarFocus={avatarFocus} suggestionsEnabled={suggestionsEnabled} onLogout={onLogout} />
        {/* Drafts 1 y 3..8 (019): todo el portal va directo sobre el fondo crema, sin marco blanco (T2641..T2650). */}
        <div className="mx-auto max-w-7xl p-2 sm:p-4">
          {accountChanged ? (
            <div className="mb-4 grid gap-3">
              <StatusBubble variant="guide">Cambió la cuenta de esta sesión. Mostramos los datos de la cuenta actual.</StatusBubble>
              <button type="button" onClick={dismissAccountChanged} className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-admin-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 sm:w-fit">
                Entendido
              </button>
            </div>
          ) : null}
          {idleWarning ? (
            <div className="mb-4">
              <StatusBubble variant="warning">{`Tu sesión expira pronto por inactividad (en menos de ${WARNING_LEAD_MINUTES} minutos). Realiza cualquier acción para mantenerla abierta.`}</StatusBubble>
            </div>
          ) : null}
          <div className="mb-4 empty:hidden">
            <AiConsentBanner />
          </div>
          <main ref={mainRef} id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
            {children}
          </main>
          <LegalFooter />
        </div>
      </div>
      </UserAvatarContext.Provider>
    </PendingRequestsContext.Provider>
  );
}
