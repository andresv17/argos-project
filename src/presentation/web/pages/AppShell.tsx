/**
 * Marco de las pantallas autenticadas (T287, blueprint §3): un único marco con la cabecera dentro, navegación directa Mascotas,
 * Tipis, Respaldo y Acerca de en `<nav aria-label="Principal">`, sin menú del avatar ni barra inferior (en < 768 px la navegación
 * va en el flujo superior, dentro del marco, para que el orden de foco coincida con el visual), contadores de hogares e
 * invitaciones, chip de usuario (avatar + nombre) como enlace a `/cuenta` con nombre accesible «Perfil de …» (014), botón de cierre de sesión siempre visible y aviso previo de expiración de sesión (REQ-UI-005).
 *
 * Foto de perfil de la cuenta (011, #78, REQ-PRF11-001): el marco consulta una vez `GET /account/avatar/meta` y la comparte con `/cuenta` (`useUserAvatar`); sin foto, con un fallo de la consulta
 * o si la imagen no carga, el encabezado muestra las iniciales sin error visible (EDGE-011-007).
 *
 * @implements REQ-NAV14-002, REQ-NAV14-003, INV-NAV14-001, NFR-014-001, REQ-UI-004, REQ-UI-005, REQ-UI-006, REQ-UI2-001, REQ-UI2-008, REQ-PRF11-001, REQ-TIP13-001, REQ-TIP13-002, REQ-NAV13-001, INV-TIP13-001, SC-013-003
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Button } from '../components/Field.tsx';
import { LegalFooter } from '../components/LegalFooter.tsx';
import { UserAvatar } from '../components/UserAvatar.tsx';
import { createUserAvatarApi } from '../user-avatar-api.ts';
import { unwrap } from '../api.ts';
import { useIdleNotice, WARNING_LEAD_MINUTES } from '../idle-notice.ts';
import { BRAND_NAME } from '../brand.ts';
import { useSession } from '../session.tsx';
import { invitationsLabel, invitationsShortLabel, tipisLabel } from '../view-model.ts';

interface InvitationsState {
  readonly count: number;
  readonly householdCount: number;
  refresh(): void;
}

const InvitationsContext = createContext<InvitationsState>({ count: 0, householdCount: 0, refresh: () => undefined });

export function useInvitations(): InvitationsState {
  return useContext(InvitationsContext);
}

/** Versión de la foto de perfil de la cuenta (`null` = sin foto) y su actualización tras subir, reemplazar o quitar (011, #78). */
interface UserAvatarState {
  readonly avatarVersion: number | null;
  setAvatarVersion(version: number | null): void;
}

const UserAvatarContext = createContext<UserAvatarState>({ avatarVersion: null, setAvatarVersion: () => undefined });

export function useUserAvatar(): UserAvatarState {
  return useContext(UserAvatarContext);
}

export function ShellHeader({ displayName, pendingInvitations, householdCount = 0, avatarVersion = null, onLogout }: {
  readonly displayName: string;
  readonly pendingInvitations: number;
  readonly householdCount?: number;
  /** Versión de la foto de perfil de la propia cuenta (011); ausente o `null` = iniciales. */
  readonly avatarVersion?: number | null;
  readonly onLogout: () => void;
}): JSX.Element {
  // Estado activo: relleno Crema oscura con texto Bosque y línea de 2 px oliva que evita depender solo del color (WCAG 1.4.11).
  const link = ({ isActive }: { isActive: boolean }): string =>
    `relative flex min-h-12 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-sm sm:px-4 text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
      isActive ? 'bg-accent font-semibold after:absolute after:inset-x-3 sm:after:inset-x-4 after:bottom-1.5 after:h-0.5 after:bg-primary' : 'font-medium underline-offset-4 hover:underline'
    }`;
  // Chip de usuario (014, acta /sati): avatar + nombre como enlace a /cuenta; objetivo de 44 px, nombre truncado y activo no solo por color.
  const chip = ({ isActive }: { isActive: boolean }): string =>
    `relative flex min-h-11 min-w-0 max-w-full flex-1 items-center gap-2 rounded-full pr-3 text-sm text-primary min-[480px]:flex-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
      isActive ? 'bg-accent font-semibold after:absolute after:inset-x-3 after:bottom-1 after:h-0.5 after:bg-primary' : 'font-medium underline-offset-4 hover:underline'
    }`;
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-4">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-full focus:bg-white focus:px-4 focus:py-3 focus:text-primary">
        Saltar al contenido
      </a>
      <p className="flex items-center font-display text-2xl font-extrabold tracking-tight text-primary">
        {/* Decisión de Neo (T1434): símbolo Tipi + texto «Tipi» en Tipi Display. */}
        <img src="/brand/tipi-simbolo.svg" alt="" aria-hidden="true" width={48} height={48} className="h-12 w-12" />
        <span className="ml-2">{BRAND_NAME.toLowerCase()}</span>
      </p>
      <nav aria-label="Principal" className="flex flex-wrap gap-1">
        <NavLink to="/" end className={link}>
          Mascotas
        </NavLink>
        <NavLink to="/households" className={link}>
          Tipis
          <span data-household-count={householdCount} className="rounded-full bg-primary px-2 text-xs font-bold tabular-nums text-cream">
            <span aria-hidden="true">{tipisLabel(householdCount)}</span>
            <span className="sr-only">{tipisLabel(householdCount)}</span>
          </span>
          <span data-pending-invitations={pendingInvitations} className="rounded-full bg-amber-300 px-2 text-xs font-bold tabular-nums text-slate-900">
            <span aria-hidden="true">{invitationsShortLabel(pendingInvitations)}</span>
            <span className="sr-only">{invitationsLabel(pendingInvitations)}</span>
          </span>
        </NavLink>
        <NavLink to="/backup" className={link}>
          Respaldo
        </NavLink>
        <NavLink to="/acerca-de" className={link}>
          Acerca de
        </NavLink>
      </nav>
      <div className="flex w-full min-w-0 flex-wrap items-center gap-3 min-[480px]:w-auto">
        <NavLink to="/cuenta" aria-label={`Perfil de ${displayName}`} className={chip}>
          <UserAvatar displayName={displayName} avatarVersion={avatarVersion} size={40} />
          <span className="min-w-0 max-w-[12rem] truncate min-[480px]:max-w-[16rem]">{displayName}</span>
        </NavLink>
        <span className="shrink-0">
          <Button variant="secondary" onClick={onLogout}>
            Cerrar sesión
          </Button>
        </span>
      </div>
    </header>
  );
}

export function AppShell({ children }: { readonly children: ReactNode }): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const [count, setCount] = useState(0);
  const [householdCount, setHouseholdCount] = useState(0);
  const [avatarVersion, setAvatarVersion] = useState<number | null>(null);
  const idleWarning = useIdleNotice(session.idleExpiresAt, session.lastActivityAt);
  const mainRef = useRef<HTMLElement>(null);
  const accountChanged = session.notice === 'identity-changed';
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
      .then((list) => setCount(list.length))
      .catch(() => setCount(0));
    unwrap(session.api.GET('/households'))
      .then((list) => setHouseholdCount(list.length))
      .catch(() => setHouseholdCount(0));
  }, [session.api]);
  useEffect(refresh, [refresh]);
  // Foto de perfil (011): una sola consulta de la versión; cualquier fallo deja las iniciales sin error visible (EDGE-011-007).
  useEffect(() => {
    let cancelled = false;
    createUserAvatarApi()
      .meta()
      .then((meta) => {
        if (!cancelled) setAvatarVersion(meta.avatarVersion);
      })
      .catch(() => {
        if (!cancelled) setAvatarVersion(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const onLogout = (): void => {
    void session.logout().then(() => navigate('/login', { replace: true }));
  };
  return (
    <InvitationsContext.Provider value={{ count, householdCount, refresh }}>
      <UserAvatarContext.Provider value={{ avatarVersion, setAvatarVersion }}>
      <div className="min-h-screen px-4 py-4 text-text-primary sm:px-6 sm:py-6">
        {/* Marco L1 único (blueprint §2.5): blur solo desde 640 px y con soporte; en móvil, blanco 90 % sin backdrop-filter. */}
        <div className="mx-auto max-w-7xl rounded-3xl border border-white/40 bg-white/90 p-4 shadow-glass sm:bg-white/70 sm:p-6 sm:supports-[backdrop-filter]:backdrop-blur-md">
          <ShellHeader displayName={session.user?.displayName ?? ''} pendingInvitations={count} householdCount={householdCount} avatarVersion={avatarVersion} onLogout={onLogout} />
          {accountChanged ? (
            <div role="status" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border-l-4 border-terracota bg-meadow px-4 py-3 text-base font-medium text-text-primary">
              <p className="min-w-0 flex-1">Cambió la cuenta de esta sesión. Mostramos los datos de la cuenta actual.</p>
              <button type="button" onClick={dismissAccountChanged} className="inline-flex min-h-12 w-full items-center justify-center rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 sm:w-auto">
                Entendido
              </button>
            </div>
          ) : null}
          {idleWarning ? (
            <p role="status" className="mb-4 rounded-2xl border border-amber-700 bg-amber-100 px-4 py-3 text-sm text-amber-900">
              {`Tu sesión expira pronto por inactividad (en menos de ${WARNING_LEAD_MINUTES} minutos). Realiza cualquier acción para mantenerla abierta.`}
            </p>
          ) : null}
          <main ref={mainRef} id="main-content" tabIndex={-1} className="min-w-0 focus:outline-none">
            {children}
          </main>
          <LegalFooter />
        </div>
      </div>
      </UserAvatarContext.Provider>
    </InvitationsContext.Provider>
  );
}
