/**
 * Contenido de las rutas `/novedades` y `/novedades/:slug` (023, Bloque J, T3713; REQ-NOV23-001): publicas como `/acerca-de` (nunca redirigen a login ni esperan la sesion); con una sesion viva se muestran dentro de `AppShell` vía `PortalLayout`.
 *
 * @implements REQ-NOV23-001
 */
import { useSession } from '../session.tsx';
import { NovedadesPage } from './NovedadesPage.tsx';

export function NovedadesBySession(): JSX.Element {
  const { status } = useSession();
  return status === 'AUTHENTICATED' ? <NovedadesPage variant="portal" /> : <NovedadesPage />;
}
