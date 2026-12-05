/**
 * Eventos del centro de notificaciones de /admin (021, T3043; GH:#139; REQ-ADM21-003, DD-21-09, INV-021-005). Se DERIVAN de dos lecturas que ya existen —`GET /api/admin/registrations`
 * (primera página de pendientes) y `GET /api/admin/disputes` (cola)—, sin endpoint, tabla ni contrato nuevo. Solo cuentan filas: los textos no llevan nombres de usuario, ids ni dígitos de
 * chip. La cola de disputas no trae estado «nueva» ni «leída», así que no se inventa: el contador es de pendientes, no de no leídas. Módulo puro, sin red ni almacenamiento.
 *
 * @implements REQ-ADM21-003, INV-021-005, EDGE-021-018
 */
import type { AdminSectionId } from './admin-sections.ts';
import type { QueueItem } from './disputes-api.ts';
import type { RegistrationPage } from './registrations-api.ts';

export interface NotificationInput {
  /** Primera página de `GET /api/admin/registrations`; `null` si no se pudo o no se pidió. */
  readonly registrations: RegistrationPage | null;
  /** Cola de `GET /api/admin/disputes`; `null` si no se pudo, no se pidió o el rol no la ve. */
  readonly disputes: readonly QueueItem[] | null;
}

export interface AdminNotification {
  readonly kind: 'REGISTRATIONS' | 'DISPUTES';
  readonly count: number;
  readonly text: string;
  readonly detail?: string;
  readonly section: AdminSectionId;
}

export const NOTIF_EMPTY_TEXT = 'No tienes pendientes. Aquí aparecerán las solicitudes y disputas nuevas.';
export const NOTIF_ERROR_TEXT = 'No pudimos cargar las notificaciones.';
export const NOTIF_EXPIRED_TEXT = 'Tu sesión de administración venció. Vuelve a entrar para ver los pendientes.';

export function deriveAdminNotifications(input: NotificationInput): readonly AdminNotification[] {
  const out: AdminNotification[] = [];
  if (input.registrations !== null && input.registrations.items.length > 0) {
    const n = input.registrations.items.length;
    const shown = input.registrations.nextCursor === null ? String(n) : `${n}+`;
    out.push({ kind: 'REGISTRATIONS', count: n, text: n === 1 && input.registrations.nextCursor === null ? '1 solicitud de registro pendiente' : `${shown} solicitudes de registro pendientes`, section: 'solicitudes' });
  }
  if (input.disputes !== null && input.disputes.length > 0) {
    const n = input.disputes.length;
    const overdue = input.disputes.filter((d) => d.slaOverdue).length;
    out.push({ kind: 'DISPUTES', count: n, text: n === 1 ? '1 disputa en la cola' : `${n} disputas en la cola`, ...(overdue > 0 ? { detail: overdue === 1 ? '1 con plazo vencido' : `${overdue} con plazo vencido` } : {}), section: 'solicitudes' });
  }
  return out;
}

export const notificationTotal = (items: readonly AdminNotification[]): number => items.reduce((sum, item) => sum + item.count, 0);
