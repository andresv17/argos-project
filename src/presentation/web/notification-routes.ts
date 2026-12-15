/**
 * Resolución `target_kind` + `target_ref` -> ruta de la SPA (Feature 016, Bloque F, T2275, GH #87; REQ-NOT16-009, INV-NOT16-003). TABLA CERRADA: cada `kind` tiene un formato fijo de `ref` (UUID v4 de la mascota o del
 * Tipi, una de las cuatro anclas de `/solicitudes`, o ninguno) y la ruta se compone con `encodeURIComponent`; nunca se navega a una URL libre. Un `kind` desconocido o un `ref` fuera de formato (`//evil`,
 * `..%2f`, `javascript:`, longitud > 36) da la pantalla neutra «Ya no tienes acceso» (EDGE-016-014), jamás una ruta.
 *
 * @implements REQ-NOT16-009, INV-NOT16-003, EDGE-016-014, SC-016-005
 */
import type { NotificationTarget } from './notifications-api.ts';

export type NotificationTargetResolution = { readonly kind: 'ROUTE'; readonly path: string } | { readonly kind: 'NEUTRAL' };

const NEUTRAL: NotificationTargetResolution = { kind: 'NEUTRAL' };
/** UUID v4 en minúsculas, el formato de `target_ref` del contrato. */
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
/** Anclas de `/solicitudes` (`SOLICITUDES.ref`). */
const SOLICITUDES_ANCHORS: ReadonlySet<string> = new Set(['aprobaciones', 'co-propiedad', 'tipi', 'disputas']);
/** Destinos que abren la ficha de la mascota en la pantalla principal (la pestaña la resuelve la SPA). */
const PET_FICHA_KINDS: ReadonlySet<string> = new Set(['PET', 'PET_CARE', 'PET_RECORDS', 'PET_QR']);
/** 024 (R-NAV24-02, Resolución 6): anclas de la ficha a las que se hace scroll tras abrir la pestaña (ver `notification-destinations.ts`). */
export const FICHA_ANCHORS = ['contactos-qr', 'cuidados', 'registros'] as const;

const route = (path: string): NotificationTargetResolution => ({ kind: 'ROUTE', path });

/** @implements REQ-NOT16-009, INV-NOT16-003, EDGE-016-014 */
export function resolveNotificationTarget(target: NotificationTarget | null | undefined | unknown): NotificationTargetResolution {
  if (typeof target !== 'object' || target === null) return NEUTRAL;
  const { kind, ref } = target as { kind?: unknown; ref?: unknown };
  if (typeof kind !== 'string') return NEUTRAL;
  if (kind === 'SOLICITUDES') {
    if (ref === null) return route('/solicitudes');
    return typeof ref === 'string' && SOLICITUDES_ANCHORS.has(ref) ? route(`/solicitudes#${ref}`) : NEUTRAL;
  }
  if (kind === 'ACCOUNT_NOTIFICATIONS') return ref === null ? route('/cuenta#notificaciones') : NEUTRAL;
  if (typeof ref !== 'string' || !UUID_V4.test(ref)) return NEUTRAL;
  if (kind === 'PET_ALBUM') return route(`/mascotas/${encodeURIComponent(ref)}/album`);
  if (kind === 'HOUSEHOLD') return route('/households');
  // 023 (Bloque G, directiva 266): el aviso de contacto del lector abre la pestaña QR de la ficha, donde vive FinderContactsPanel (`?tab=qr#contactos-qr`, mapa cerrado de pet-sections).
  if (kind === 'PET_QR') return route(`/?pet=${encodeURIComponent(ref)}&tab=qr#contactos-qr`);
  // 024 (Resolución 6, REQ-NAV24-003): los avisos de cuidado abren la pestaña «Modo cuidador» y los de registros/salud la pestaña «Registro», con ancla para el scroll exacto.
  if (kind === 'PET_CARE') return route(`/?pet=${encodeURIComponent(ref)}&tab=cuidador#cuidados`);
  if (kind === 'PET_RECORDS') return route(`/?pet=${encodeURIComponent(ref)}&tab=registro#registros`);
  if (PET_FICHA_KINDS.has(kind)) return route(`/?pet=${encodeURIComponent(ref)}`);
  return NEUTRAL;
}
