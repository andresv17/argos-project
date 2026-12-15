/**
 * Portal /admin (T1235, diseño de /sati: `.specify/memory/audits/sati-009-T1235-admin-ui.md`). Una sola ruta, dos vistas según `GET /api/admin/session`:
 * pantalla de acceso con Google (sin sesión, sesión vencida o rechazado: idéntica, EDGE-009-008) y shell autenticado con «Cerrar sesión».
 * El shell (013, Bloque D) muestra una sola sección a la vez, elegida por `?tab=` (`admin-sections.ts`, `admin-url-tab-state.ts`): solicitudes de registro (T1250), parámetros (T1269), visitas y QR (015, T2095), perfiles y roles, sugerencias, términos y privacidad y Acerca de; más el aviso de caducidad a los 25 min (LCK-25).
 * Sin enlaces a la app de usuarios (salvo páginas legales públicas, `/terminos` y `/privacidad`, en «Términos y privacidad»); no pinta identificadores ni correo.
 *
 * @implements REQ-ADM9-001, REQ-APR9-005, NFR-009-001, EDGE-009-008, INV-ADM9-001, REQ-ADM13-001, REQ-ADM13-002, REQ-ADM13-003, REQ-ADM13-004, NFR-013-002, SC-013-005, EDGE-013-003, REQ-ADM19-001, REQ-VIS19-003, REQ-VIS19-004, REQ-PUL22-002, REQ-ADM23-003, SC-023-004, REQ-NAV24-001
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AboutPanel } from './AboutPanel.tsx';
import { AdministratorsPanel } from './AdministratorsPanel.tsx';
import { AdminLoginForm } from './AdminLoginForm.tsx';
import { ChangePasswordForm } from './ChangePasswordForm.tsx';
import { ProfilePanel } from './ProfilePanel.tsx';
import { PASSWORD_CHANGE_REQUIRED_CODE } from './admin-password-api.ts';
import { DisputesPanel } from './DisputesPanel.tsx';
import { fetchSelf } from './administrators-api.ts';
import { canSeeParameters, type SelfView } from './administrators-view.ts';
import { AdminNav } from './AdminNav.tsx';
import { navSections, sectionLabel, useAdminSection, type AdminSectionId } from './admin-sections.ts';
import { LegalReferencePanel } from './LegalReferencePanel.tsx';
import { SuggestionsPanel } from './SuggestionsPanel.tsx';
import { BRAND_NAME } from './brand.ts';
import { BetaBadge } from './BetaBadge.tsx';
import { ParametersPanel } from './ParametersPanel.tsx';
import { PromoPanel } from './PromoPanel.tsx';
import { UsageStatsPanel } from './UsageStatsPanel.tsx';
import { RegistrationsPanel } from './RegistrationsPanel.tsx';
import { UsersPanel } from './UsersPanel.tsx';
import { AcceptedHistory } from './AcceptedHistory.tsx';
import { SessionExpiryNotice } from './SessionExpiryNotice.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { NotificationBell } from './NotificationBell.tsx';
import { AdminProfileBadge } from './AdminProfileBadge.tsx';

const SESSION_PATH = '/api/admin/session';
const GOOGLE_START_PATH = '/api/admin/auth/google/start';

type View = 'checking' | 'anonymous' | 'must-change' | 'authenticated';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

interface SessionInfo {
  readonly viewerId: string | null;
  readonly expiresAt: string | null;
}

/** `null` = sin sesión; `'must-change'` = sesión por contraseña temporal (403 con el código del cambio obligatorio, INV-021-011). `viewerId` y `expiresAt` solo alimentan el editor de parámetros (autor «Tú») y el aviso de caducidad; nunca se pintan. */
async function readSession(): Promise<SessionInfo | 'must-change' | null> {
  try {
    const response = await fetch(SESSION_PATH, { method: 'GET', credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (response.status === 403) {
      const body = (await response.json().catch(() => null)) as { code?: unknown } | null;
      return body?.code === PASSWORD_CHANGE_REQUIRED_CODE ? 'must-change' : null;
    }
    if (response.status !== 200) return null;
    const body = (await response.json()) as { authenticated?: unknown; adminId?: unknown; expiresAt?: unknown };
    if (body.authenticated !== true) return null;
    return { viewerId: typeof body.adminId === 'string' ? body.adminId : null, expiresAt: typeof body.expiresAt === 'string' ? body.expiresAt : null };
  } catch {
    return null;
  }
}

function SkipLink(): JSX.Element {
  return (
    <a
      href="#main-content"
      className={`sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-10 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary ${FOCUS_RING}`}
    >
      Saltar al contenido
    </a>
  );
}

function AccessScreen({ headingRef, onEntered }: { readonly headingRef: React.RefObject<HTMLHeadingElement>; readonly onEntered: () => void }): JSX.Element {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_top_left,#FFFFFF_0%,#FCF8F3_100%)] px-4">
      <SkipLink />
      {/* Draft 11: dos manchas difusas de fondo (decorativas, sin imagen ni recurso externo). */}
      <div aria-hidden="true" className="absolute right-[-5%] top-[-10%] h-96 w-96 rounded-full bg-clay opacity-60 blur-[100px]" />
      <div aria-hidden="true" className="absolute bottom-[-10%] left-[-5%] h-80 w-80 rounded-full bg-admin-meadow opacity-60 blur-[100px]" />
      <main id="main-content" className="z-10 w-full max-w-[440px] py-8">
        <section className="flex flex-col items-center rounded-[32px] border border-white/80 bg-white/70 p-8 text-center shadow-[0_8px_32px_0_rgba(18,22,35,0.05)] backdrop-blur-md md:p-12">
          <h1 ref={headingRef} tabIndex={-1} className="mb-8 flex w-full justify-center font-display text-3xl font-extrabold text-primary focus:outline-none">
            {/* Guía de marca: pantalla de acceso con el logo completo (wordmark en curvas). */}
            <img src="/brand/tipi-logo-horizontal.svg" alt={BRAND_NAME} width={266} height={150} className="h-16 w-auto max-w-full" />
          </h1>
          <BetaBadge className="mb-3" />
          <p className="text-sm font-semibold tracking-wide text-forest">Administración</p>
          <p className="mt-6 text-base leading-relaxed text-text-primary">Este acceso es solo para el equipo administrador.</p>
          <div className="w-full">
            <AdminLoginForm onEntered={onEntered} />
          </div>
          <p aria-hidden="true" className="my-6 w-full border-t border-hairline pt-4 text-sm text-text-muted">o</p>
          <a
            href={GOOGLE_START_PATH}
            className={`inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full border border-midnight bg-white px-5 text-sm font-semibold text-midnight transition-colors hover:bg-admin-meadow motion-reduce:transition-none ${FOCUS_RING}`}
          >
            <img src="/ui/google.svg" alt="" aria-hidden="true" width={24} height={24} className="h-6 w-6 rounded-full bg-white p-1" />
            Entrar con Google
          </a>
          <p className="mt-6 text-sm text-text-muted">Si tu sesión terminó, vuelve a entrar.</p>
        </section>
      </main>
      <AdminFooter />
    </div>
  );
}

/** Cambio obligatorio de la contraseña temporal (021, REQ-ADM21-012, INV-021-011): mientras dure, el portal no se monta; solo se puede cambiar la contraseña o cerrar sesión. */
function MustChangeScreen({ headingRef, onDone, onSignOut, onSessionLost }: { readonly headingRef: React.RefObject<HTMLHeadingElement>; readonly onDone: () => void; readonly onSignOut: () => void; readonly onSessionLost: () => void }): JSX.Element {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-admin-cream px-4">
      <SkipLink />
      <main id="main-content" className="w-full max-w-[480px] py-8">
        <section className="rounded-[32px] border border-white/80 bg-white p-6 shadow-[0_8px_32px_0_rgba(18,22,35,0.05)] md:p-10">
          <h1 ref={headingRef} tabIndex={-1} className="mb-6 flex w-full justify-center focus:outline-none">
            <img src="/brand/tipi-logo-horizontal.svg" alt={BRAND_NAME} width={266} height={150} className="h-14 w-auto max-w-full" />
          </h1>
          <ChangePasswordForm mode="forced" onDone={onDone} onSignOut={onSignOut} onSessionLost={onSessionLost} />
        </section>
      </main>
      <AdminFooter />
    </div>
  );
}

/** Pie de /admin (015, T2092; REQ-PUB15-001): versión discreta; la constante `__APP_VERSION__` la inyecta el build desde `package.json` (única fuente). */
function AdminFooter(): JSX.Element {
  return (
    <footer className="mx-auto max-w-5xl px-4 pb-6 text-center sm:px-6">
      <p data-testid="app-version" className="text-xs text-text-muted">
        v{__APP_VERSION__}
      </p>
    </footer>
  );
}

/** `/admin → Solicitudes`: al aprobar una solicitud se refresca «Últimos aceptados» sin recargar la página (el panel hermano recibe una nueva `refreshKey`). */
export function SolicitudesSection({ onSessionLost, showDisputes, isRoot }: { readonly onSessionLost: () => void; readonly showDisputes: boolean; readonly isRoot: boolean }): JSX.Element {
  const [acceptedKey, setAcceptedKey] = useState(0);
  return (
    <>
      <RegistrationsPanel onSessionLost={onSessionLost} onApproved={() => setAcceptedKey((key) => key + 1)} />
      <AcceptedHistory onSessionLost={onSessionLost} refreshKey={acceptedKey} />
      {showDisputes ? <DisputesPanel onSessionLost={onSessionLost} isRoot={isRoot} /> : null}
    </>
  );
}

/** Monta solo la sección activa; cada panel conserva su lógica y su autorización en el servidor. */
export function ActiveSection(props: { readonly active: AdminSectionId; readonly self: SelfView | null; readonly viewerId: string | null; readonly selfResolved?: boolean; readonly onSessionLost: () => void; readonly onProfileChanged?: () => void }): JSX.Element | null {
  const { active, self, viewerId, onSessionLost, onProfileChanged, selfResolved = true } = props;
  switch (active) {
    case 'solicitudes':
      return (
        <SolicitudesSection onSessionLost={onSessionLost} showDisputes={selfResolved && canSeeParameters(self)} isRoot={self !== null && self.isRoot} />
      );
    case 'usuarios':
      return selfResolved && canSeeParameters(self) ? <UsersPanel self={self} onSessionLost={onSessionLost} /> : null;
    case 'parametros':
      return canSeeParameters(self) ? <ParametersPanel viewerId={viewerId} onSessionLost={onSessionLost} self={self} /> : null;
    case 'promocion':
      return <PromoPanel self={self} onSessionLost={onSessionLost} />;
    case 'estadisticas':
      return canSeeParameters(self) ? <UsageStatsPanel onSessionLost={onSessionLost} /> : null;
    case 'perfiles':
      return <AdministratorsPanel self={self} onSessionLost={onSessionLost} />;
    case 'sugerencias':
      return <SuggestionsPanel onSessionLost={onSessionLost} />;
    case 'legal':
      return <LegalReferencePanel />;
    case 'acerca-de':
      return canSeeParameters(self) ? <AboutPanel onSessionLost={onSessionLost} /> : null;
    case 'mi-perfil':
      return <ProfilePanel onSessionLost={onSessionLost} {...(onProfileChanged === undefined ? {} : { onProfileChanged })} />;
  }
}

function Shell(props: {
  readonly signingOut: boolean;
  readonly error: boolean;
  readonly onSignOut: () => void;
  readonly onSessionLost: () => void;
  readonly session: SessionInfo;
  readonly buttonRef: React.RefObject<HTMLButtonElement>;
}): JSX.Element {
  const { signingOut, error, onSignOut, onSessionLost, session, buttonRef } = props;
  // T1528: rol efectivo solo para ocultar lo no autorizado (comodidad); el servidor autoriza cada operación. Sin respuesta, no se oculta nada salvo el panel de delegados.
  const [self, setSelf] = useState<SelfView | null>(null);
  const [selfResolved, setSelfResolved] = useState(false);
  const { active, pending, select } = useAdminSection(self, selfResolved);
  const sectionRef = useRef<HTMLDivElement>(null);
  // 022 (MEDIA-1 T3237, WCAG 4.1.3): anuncio de la sección en región live sin mover el foco.
  const [announce, setAnnounce] = useState('');
  const seenActive = useRef<AdminSectionId | null>(null);
  useEffect(() => {
    if (active === null) return;
    // Solo cambios posteriores al primero (no carga inicial ni corrección de URL); cubre clic, teclado y Atrás/Adelante.
    if (seenActive.current !== null && seenActive.current !== active) setAnnounce(`Sección ${sectionLabel(active)}`);
    seenActive.current = active;
  }, [active]);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  useEffect(() => {
    let alive = true;
    void fetchSelf().then((result) => {
      if (!alive) return;
      if (result.kind === 'OK') setSelf(result.value);
      else if (result.kind === 'SESSION_LOST') lostRef.current();
      if (result.kind !== 'SESSION_LOST') setSelfResolved(true);
    });
    return () => {
      alive = false;
    };
  }, []);
  // 021 I-bis: tras guardar el nombre o cambiar la foto en «Mi perfil», la cabecera relee `/me` (avatar y nombre); sin tocar `selfResolved`.
  const refreshSelf = useCallback((): void => {
    void fetchSelf().then((result) => {
      if (result.kind === 'OK') setSelf(result.value);
      else if (result.kind === 'SESSION_LOST') lostRef.current();
    });
  }, []);
  // 022 (T3233, REQ-PUL22-002): sin foco programático en el h2 de la sección (dejaba un cuadro azul tras el clic); el anillo del h2 queda solo con `:focus-visible` (teclado).
  const goTo = (id: AdminSectionId): void => {
    if (id !== active) select(id);
  };
  // 024 (T4095, REQ-NAV24-004): activar un aviso del centro lleva la sección a la vista justo bajo la cabecera fija (`scroll-mt-28` del contenedor), también si ya era la activa.
  const [noticeScroll, setNoticeScroll] = useState(0);
  const goToFromNotice = (id: AdminSectionId): void => {
    goTo(id);
    setNoticeScroll((n) => n + 1);
  };
  useEffect(() => {
    if (noticeScroll > 0) sectionRef.current?.scrollIntoView?.({ block: 'start' });
  }, [noticeScroll, active]);
  return (
    <div className="min-h-screen bg-admin-cream">
      <SkipLink />
      {/* 019 (draft 12, D-A y D-C de Neo): ADM-BARRAS (a), de Neo: DOS barras midnight. Esta cabecera (puede ser sticky) lleva el logo Tipi (imagen crema), el avatar y «Cerrar sesión»; la barra de secciones (NAV-STICKY (a): NO sticky) va dentro de main. */}
      <header className="sticky top-4 z-30 mx-auto mt-4 w-[calc(100%-2rem)] max-w-7xl rounded-2xl bg-midnight shadow-2xl md:w-[calc(100%-4rem)]">
        {/* 021 (H1 de /sati): a 320 px la cabecera se compacta (márgenes, separaciones, logo y avatar menores) y, si aun así no cabe, la fila envuelve; desde `sm` vuelve a la medida de escritorio. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-2 px-2.5 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-6 lg:min-h-20">
          {/* 024 (T4091, REQ-NAV24-001): el logo enlaza al inicio del propio portal (`/admin`, sin parámetros ni `Referer`); el portal no enlaza a la app de usuarios. */}
          <a href="/admin" referrerPolicy="no-referrer" className="shrink-0 rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight">
            <img src="/brand/tipi-logo-horizontal-crema.svg" alt={BRAND_NAME} width={266} height={150} className="h-6 w-auto sm:h-8" />
          </a>
          <BetaBadge tone="dark" />
          <span className="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">
            {/* 021 (T3043, REQ-ADM21-003): centro de notificaciones derivado de /api/admin/registrations y /api/admin/disputes; sin sondeo. */}
            <NotificationBell canSeeDisputes={selfResolved && canSeeParameters(self)} onNavigate={goToFromNotice} onSessionLost={onSessionLost} />
            {/* 021 (#139, decisión de Neo 2026-12-04): perfil del administrador conectado: foto o iniciales de su nombre, nombre real y rol debajo. Sin subida de imagen. */}
            <AdminProfileBadge self={self} active={active === 'mi-perfil'} onOpen={() => goTo('mi-perfil')} />
          </span>
          <button
            ref={buttonRef}
            type="button"
            aria-disabled={signingOut ? 'true' : undefined}
            onClick={onSignOut}
            className={`ml-auto inline-flex min-h-12 shrink-0 items-center sm:ml-0 justify-center rounded-full border border-white/30 bg-white/10 px-2.5 text-sm sm:px-5 font-semibold text-white hover:bg-white/20 ${signingOut ? 'opacity-70' : ''} focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight`}
          >
            {signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}
          </button>
        </div>
      </header>
      <main id="main-content" className="mx-auto max-w-7xl px-4 pb-24 pt-8 sm:px-8">
        {/* Barra de secciones (sin «Mi perfil», que se abre desde la cabecera): midnight, NO sticky. */}
        <div className="mb-8 rounded-2xl bg-midnight px-2 shadow-2xl sm:px-4">
          <AdminNav sections={navSections(self)} active={active} onNavigate={goTo} />
        </div>
        <h1 className="mb-4 break-words text-2xl font-bold text-text-primary">Administración</h1>
        <SessionExpiryNotice expiresAt={session.expiresAt} />
        <div aria-live="polite" aria-atomic="true" className="sr-only" data-testid="admin-section-announcer">{announce}</div>
        <div id={active === null ? undefined : `admin-section-${active}`} ref={sectionRef} className="scroll-mt-28">
          {pending ? <p role="status" className="mt-6 text-sm text-text-muted">Cargando…</p> : null}
          {active !== null ? <ActiveSection active={active} self={self} viewerId={session.viewerId} selfResolved={selfResolved} onSessionLost={onSessionLost} onProfileChanged={refreshSelf} /> : null}
        </div>
        <p className="mt-4 max-w-3xl text-sm text-text-muted">Tu sesión dura 30 minutos como máximo y se cierra sola tras 10 minutos sin actividad.</p>
        {error ? (
          <div className="mt-4 max-w-3xl">
            <StatusBubble variant="error">No se pudo cerrar la sesión. Inténtalo de nuevo.</StatusBubble>
          </div>
        ) : null}
      </main>
      <AdminFooter />
    </div>
  );
}

export function AdminPortal(): JSX.Element {
  const [view, setView] = useState<View>('checking');
  const [session, setSession] = useState<SessionInfo>({ viewerId: null, expiresAt: null });
  const [signingOut, setSigningOut] = useState(false);
  const [closeError, setCloseError] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusHeadingNext = useRef(false);
  const focusButtonNext = useRef(false);

  const refresh = useCallback(async (): Promise<void> => {
    const info = await readSession();
    if (info === 'must-change') {
      setView('must-change');
      return;
    }
    if (info !== null) setSession((current) => (current.viewerId === info.viewerId && current.expiresAt === info.expiresAt ? current : info));
    setView(info !== null ? 'authenticated' : 'anonymous');
  }, []);

  useEffect(() => {
    void refresh();
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refresh]);

  useEffect(() => {
    if (view === 'anonymous' && focusHeadingNext.current) {
      focusHeadingNext.current = false;
      headingRef.current?.focus();
    }
  }, [view]);

  useEffect(() => {
    if (!signingOut && closeError && focusButtonNext.current) {
      focusButtonNext.current = false;
      buttonRef.current?.focus();
    }
  }, [signingOut, closeError]);

  const signOut = async (): Promise<void> => {
    if (signingOut) return;
    setSigningOut(true);
    setCloseError(false);
    let closed = false;
    try {
      const response = await fetch(SESSION_PATH, { method: 'DELETE', credentials: 'same-origin', headers: { 'X-Argos-Request': '1' } });
      closed = response.status === 204 || response.status === 404;
    } catch {
      closed = false;
    }
    setSigningOut(false);
    if (closed) {
      focusHeadingNext.current = true;
      setAnnouncement('Sesión cerrada.');
      setView('anonymous');
    } else {
      focusButtonNext.current = true;
      setCloseError(true);
    }
  };

  return (
    <>
      <div role="status" className="sr-only">
        {view === 'checking' ? 'Comprobando sesión…' : announcement}
      </div>
      {view === 'checking' ? <main aria-busy="true" className="min-h-screen bg-admin-cream" /> : null}
      {view === 'anonymous' ? <AccessScreen headingRef={headingRef} onEntered={() => void refresh()} /> : null}
      {view === 'must-change' ? <MustChangeScreen headingRef={headingRef} onDone={() => void refresh()} onSignOut={() => void signOut()} onSessionLost={() => void refresh()} /> : null}
      {view === 'authenticated' ? <Shell signingOut={signingOut} error={closeError} onSignOut={() => void signOut()} onSessionLost={() => void refresh()} session={session} buttonRef={buttonRef} /> : null}
    </>
  );
}
