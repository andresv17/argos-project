/**
 * Ruta `/acerca-de` (019, feedback de Neo): sigue siendo pública (EDGE-010-004: nunca redirige a login ni espera a la sesión; el primer render y el de «sin sesión» son la versión pública con `PublicHeader`),
 * pero con una sesión viva se muestra dentro de `AppShell` (mismo encabezado y navegación del portal). La sesión se detecta en el cliente con `GET /auth/me` (efecto de `SessionProvider`; un 401 inicial
 * deja el estado anónimo sin navegar) y no hay `Guard`: sin sesión, caducada o sin verificar, queda la versión pública.
 *
 * @implements EDGE-010-004, REQ-ACE10-001
 */
import type { ApiClient } from '../api.ts';
import { SessionProvider, useSession } from '../session.tsx';
import { AboutPage } from './AboutPage.tsx';
import { AppShell } from './AppShell.tsx';

function AboutBySession(): JSX.Element {
  const { status } = useSession();
  if (status === 'AUTHENTICATED') {
    return (
      <AppShell>
        <AboutPage variant="portal" />
      </AppShell>
    );
  }
  return <AboutPage />;
}

export function AboutRoute({ api }: { readonly api: ApiClient }): JSX.Element {
  return (
    <SessionProvider api={api}>
      <AboutBySession />
    </SessionProvider>
  );
}
