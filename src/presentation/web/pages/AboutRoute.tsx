/**
 * Contenido de la ruta `/acerca-de` (019, feedback de Neo; 021, T3032): sigue siendo pública (EDGE-010-004: nunca redirige a login ni espera a la sesión; el primer render y el de «sin sesión» son la versión pública con `PublicHeader`),
 * pero con una sesión viva se muestra dentro de `AppShell` vía `PortalLayout` (mismo encabezado y navegación del portal). La sesión es la ÚNICA de la app (ruta de diseño `SessionLayout` de `App.tsx`, sin remontar al ir y volver);
 * un 401 inicial deja el estado anónimo sin navegar y no hay `Guard`: sin sesión, caducada o sin verificar, queda la versión pública.
 *
 * @implements EDGE-010-004, REQ-ACE10-001
 */
import { useSession } from '../session.tsx';
import { AboutPage } from './AboutPage.tsx';

export function AboutBySession(): JSX.Element {
  const { status } = useSession();
  if (status === 'AUTHENTICATED') {
    // T3559: el marco lo pone `PortalLayout` (App.tsx), compartido con el resto del portal.
    return <AboutPage variant="portal" />;
  }
  return <AboutPage />;
}
