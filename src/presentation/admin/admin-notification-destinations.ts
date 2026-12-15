/**
 * Matriz de destinos de las notificaciones del centro del portal de administración (024, T4093/T4095; REQ-NAV24-004). Dato puro: todas las notificaciones (solicitud de registro y disputa)
 * llevan a la sección `solicitudes`, que se alinea bajo la cabecera fija (`scroll-mt-28`). Ninguna es meramente informativa. Vive en `presentation/admin` para que el portal de usuarios no la contenga.
 *
 * @implements REQ-NAV24-004
 */
import type { AdminSectionId } from './admin-sections.ts';

export const ADMIN_NOTIFICATION_DESTINATIONS: readonly { readonly kind: 'REGISTRATION' | 'DISPUTE'; readonly section: AdminSectionId }[] = [
  { kind: 'REGISTRATION', section: 'solicitudes' },
  { kind: 'DISPUTE', section: 'solicitudes' },
];
