/**
 * Raíz de la SPA: sesión, rutas y guardia. Las rutas protegidas redirigen a `/login` sin sesión, y las
 * públicas a `/` con sesión. Navegación sin recarga (react-router-dom).
 *
 * @implements REQ-SOL16-001, REQ-SES15-004, REQ-UI-001, REQ-UI-005, REQ-UI-006, REQ-UI2-001, REQ-UI2-004, REQ-SSO8-003, REQ-LEG10-001, INV-ARCH-004, REQ-UXP23-001, REQ-UXP23-005, SC-023-005
 */
import type { ReactNode } from 'react';
import { VerifyEmailPage } from './pages/VerifyEmailPage.tsx';
import { PasswordResetPage } from './pages/PasswordResetPage.tsx';
import { UnsubscribePage } from './pages/UnsubscribePage.tsx';
import { matchPath, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { capturePromoVisit } from './promo-visit.ts';
import type { ApiClient } from './api.ts';
import { ACCOUNT_STATUS_ROUTE } from './account-status.ts';
import { TEMPORARY_PASSWORD_ROUTE } from './temporary-password.ts';
import { ChangeTemporaryPasswordPage } from './pages/ChangeTemporaryPasswordPage.tsx';
import { AccountStatusPage } from './pages/AccountStatusPage.tsx';
import { AboutBySession } from './pages/AboutRoute.tsx';
import { NovedadesPage } from './pages/NovedadesPage.tsx';
import { AlbumPage } from './pages/AlbumPage.tsx';
import { CareLinkPage } from './pages/CareLinkPage.tsx';
import { EmergencyPublicPage } from './pages/EmergencyPublicPage.tsx';
import { AccountPage } from './pages/AccountPage.tsx';
import { AppShell } from './pages/AppShell.tsx';
import { LoginPage, RegisterPage } from './pages/AuthPages.tsx';
import { ChooseUsernamePage } from './pages/ChooseUsernamePage.tsx';
import { BackupPage } from './pages/BackupPage.tsx';
import { SuggestionsPage } from './pages/SuggestionsPage.tsx';
import { HouseholdsPage } from './pages/HouseholdsPage.tsx';
import { SessionUnverifiedPage } from './pages/SessionUnverifiedPage.tsx';
import { PetsPage } from './pages/PetsPage.tsx';
import { SolicitudesPage } from './pages/SolicitudesPage.tsx';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage.tsx';
import { SharedPage } from './pages/SharedPage.tsx';
import { SummaryPreviewPage } from './pages/SummaryPreviewPage.tsx';
import { TermsPage } from './pages/TermsPage.tsx';
import { SessionProvider, useSession } from './session.tsx';
import { routeRedirect } from './view-model.ts';

export function Guard({ children }: { readonly children: ReactNode }): JSX.Element {
  const { status, notice, passwordChangeRequired } = useSession();
  const location = useLocation();
  if (status === 'LOADING') {
    return (
      <p role="status" className="p-4 text-slate-800">
        Cargando…
      </p>
    );
  }
  // E4 (015): sin sesión verificada no se muestra ni la app ni /login (no se sabe si hay sesión).
  if (status === 'UNVERIFIED') return <SessionUnverifiedPage />;
  // 023 (T3579): con sesión restringida por clave temporal solo existe la pantalla de cambio de clave; sin restricción esa pantalla vuelve a `/`.
  if (status === 'AUTHENTICATED' && passwordChangeRequired === true && location.pathname !== TEMPORARY_PASSWORD_ROUTE) return <Navigate to={TEMPORARY_PASSWORD_ROUTE} replace />;
  if (location.pathname === TEMPORARY_PASSWORD_ROUTE && status !== 'AUTHENTICATED') return <Navigate to="/login" replace />;
  if (location.pathname === TEMPORARY_PASSWORD_ROUTE) return <>{children}</>;
  const redirect = routeRedirect(status === 'AUTHENTICATED', location.pathname);
  if (redirect === null) return <>{children}</>;
  // REQ-SES15-002: tras un 401 el Guard gana la carrera a NavigationBridge; la redirección conserva el motivo para que /login muestre E3.
  return <Navigate to={redirect} replace {...(redirect === '/login' && notice === 'expired' ? { state: { reason: 'expired' } } : {})} />;
}

export function AppRoutes(): JSX.Element {
  return (
    <Routes>
      <Route path="/login" element={<Guard><LoginPage /></Guard>} />
      <Route path="/register" element={<Guard><RegisterPage /></Guard>} />
      <Route path="/verificar-correo" element={<VerifyEmailPage />} />
      <Route path="/restablecer-clave" element={<PasswordResetPage />} />
      <Route path="/baja-correo" element={<UnsubscribePage />} />
      <Route path={TEMPORARY_PASSWORD_ROUTE} element={<Guard><ChangeTemporaryPasswordPage /></Guard>} />
      <Route path="/elige-usuario" element={<Guard><ChooseUsernamePage /></Guard>} />
      <Route path={ACCOUNT_STATUS_ROUTE.PENDING} element={<Guard><AccountStatusPage status="PENDING" /></Guard>} />
      <Route path={ACCOUNT_STATUS_ROUTE.REJECTED} element={<Guard><AccountStatusPage status="REJECTED" /></Guard>} />
      <Route path="/" element={<Guard><PetsPage /></Guard>} />
      <Route path="/mascotas/:petId/album" element={<Guard><AlbumPage /></Guard>} />
      <Route path="/mascotas/:petId/resumen" element={<Guard><SummaryPreviewPage /></Guard>} />
      <Route path="/households/:householdId/resumen" element={<Guard><SummaryPreviewPage /></Guard>} />
      <Route path="/households" element={<Guard><HouseholdsPage /></Guard>} />
      <Route path="/solicitudes" element={<Guard><SolicitudesPage /></Guard>} />
      <Route path="/backup" element={<Guard><BackupPage /></Guard>} />
      <Route path="/sugerencias" element={<Guard><SuggestionsPage /></Guard>} />
      <Route path="/cuenta" element={<Guard><AccountPage /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App({ api }: { readonly api: ApiClient }): JSX.Element {
  // 015 (T2095, H-G1): la fuente `?src=` se captura en el PRIMER RENDER de la raíz (por encima de `Guard`), antes de que `Navigate` a /login descarte la query; una sola vez, sin almacenamiento.
  const location = useLocation();
  capturePromoVisit({
    pathname: location.pathname,
    search: location.search,
    fetchImpl: (input, init) => globalThis.fetch(input, init),
    replaceUrl: (url) => {
      if (typeof window !== 'undefined') window.history.replaceState(window.history.state, '', `${url}${window.location.hash}`);
    },
  });
  // La página pública `/shared/{token}` va FUERA de la sesión: no consulta `/auth/me`, no lee ni envía la cookie (REQ-VET-006, INV-005-002). Igual `/privacidad`, `/terminos` (T1413) y `/acerca-de` (T1431), EDGE-010-004.
  return (
    <Routes>
      <Route path="/shared/:token" element={<SharedPage />} />
      {/* Ficha QR de emergencia (012, T1676): pública, fuera de la sesión; el token solo viaja a `GET /api/emergency/{token}` (REQ-QR12-004). */}
      <Route path="/e/:token" element={<EmergencyPublicPage />} />
      {/* Enlace temporal de cuidador (015, T2058): público, fuera de la sesión; el token va en el FRAGMENTO `/c/#<token>` y solo viaja en el cuerpo de `POST /api/care-links/*` (INV-ENL15-010). */}
      <Route path="/c/*" element={<CareLinkPage />} />
      <Route path="/privacidad" element={<PrivacyPolicyPage />} />
      <Route path="/terminos" element={<TermsPage />} />
      {/* 021 (T3032, REQ-PER21-006): `/acerca-de` y el resto de la app comparten UNA sola sesión (ruta de diseño): ir y volver no remonta el proveedor ni repite la lectura de la sesión, así la cabecera persiste.
          `/acerca-de` sigue pública: sin sesión, caducada o sin verificar muestra la versión pública (EDGE-010-004), sin `Guard`. */}
      <Route element={<SessionLayout api={api} />}>
        {/* 023 (T3559): el marco `AppShell` es el layout COMPARTIDO de `/acerca-de` y del portal: ir y volver no lo remonta ni reinicia su estado (entrada «Deja tu sugerencia», avatar, contador). */}
        <Route element={<PortalLayout />}>
          <Route path="/acerca-de" element={<AboutBySession />} />
          {/* 023 (T3713, Bloque J, REQ-NOV23-001): `/novedades` y `/novedades/v1-4-0` publicas, sin `Guard`; con sesion viva van dentro del marco como `/acerca-de`. */}
          <Route path="/novedades" element={<NovedadesPage />} />
          <Route path="/novedades/:slug" element={<NovedadesPage />} />
          <Route path="*" element={<AppRoutes />} />
        </Route>
      </Route>
    </Routes>
  );
}

function SessionLayout({ api }: { readonly api: ApiClient }): JSX.Element {
  return (
    <SessionProvider api={api}>
      <Outlet />
    </SessionProvider>
  );
}

/** Rutas del portal que se muestran dentro del marco `AppShell` (las mismas que antes envolvía cada ruta de `AppRoutes`, más `/acerca-de`). */
const PORTAL_PATHS: readonly string[] = ['/', '/mascotas/:petId/album', '/mascotas/:petId/resumen', '/households/:householdId/resumen', '/households', '/solicitudes', '/backup', '/sugerencias', '/cuenta', '/acerca-de', '/novedades', '/novedades/:slug'];

/** Layout del portal (T3559): UNA instancia de `AppShell` con sesión viva en una ruta del portal; sin sesión (o con clave temporal pendiente) solo pasa el contenido, como antes de la `Guard`. */
export function PortalLayout(): JSX.Element {
  const { status, passwordChangeRequired } = useSession();
  const { pathname } = useLocation();
  const inShell = status === 'AUTHENTICATED' && passwordChangeRequired !== true && PORTAL_PATHS.some((path) => matchPath({ path, end: true }, pathname) !== null);
  return inShell ? (
    <AppShell>
      <Outlet />
    </AppShell>
  ) : (
    <Outlet />
  );
}
