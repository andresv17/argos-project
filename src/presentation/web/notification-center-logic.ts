/**
 * Decisiones PURAS del centro de notificaciones (Feature 016, Bloque F, T2274, GH #87; acta `sati-016-bloqueF-2026-11-30.md` §2 a §4.1): nombre accesible, insignia, icono, anuncio de la región viva,
 * cierre (`Escape` y `pointerdown`), reductores locales de lectura, texto de los avisos (tabla cerrada `type` -> texto, §3.7) y la activación de un ítem. Sin DOM, sin reloj propio ni azar: el
 * momento actual llega por parámetro y las peticiones por el cliente inyectado.
 *
 * @implements REQ-NOT16-003, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-007, REQ-NOT16-008, REQ-NOT16-009, INV-NOT16-001, INV-NOT16-003, INV-AUTH2-002, EDGE-016-014, EDGE-016-026, EDGE-016-037, EDGE-016-011, EDGE-016-019, SC-016-005, SC-016-006, SC-016-007
 */
import type { Notification, NotificationParams, NotificationsApi } from './notifications-api.ts';
import { resolveNotificationTarget } from './notification-routes.ts';
import { HOUSEHOLD_PHRASE as HP } from './terms.ts';

export type NotificationItem = Notification;

/** Tope de la insignia: sobre este valor se pinta `99+` y el nombre dice «más de 99 novedades». */
export const NOTIFICATION_BADGE_CAP = 99;
/** Dónde queda el foco al abrir: en el botón (patrón *disclosure*; el panel es el siguiente nodo del DOM). */
export const NOTIFICATION_PANEL_INITIAL_FOCUS = 'TRIGGER';
/** `id` del título del panel: destino del foco tras «Marcar todo como leído». */
export const NOTIFICATION_TITLE_ID = 'notif-title';

const ICON_WITH_NEWS = '/brand/tipi-notif-con-novedades.svg';
const ICON_WITHOUT_NEWS = '/brand/tipi-notif-sin-novedades.svg';

function newsPhrase(attention: number): string {
  if (attention > NOTIFICATION_BADGE_CAP) return 'más de 99 novedades';
  return attention === 1 ? '1 novedad' : `${attention} novedades`;
}

/** Nombre accesible del botón (acta §2.3). `null` = el resumen aún no cargó. */
export function notificationButtonName(attention: number | null): string {
  if (attention === null) return 'Notificaciones';
  return attention === 0 ? 'Notificaciones, sin novedades' : `Notificaciones, ${newsPhrase(attention)}`;
}

/** Texto de la insignia (`null` = sin insignia). */
export function notificationBadgeText(attention: number | null): string | null {
  if (attention === null || attention <= 0) return null;
  return attention > NOTIFICATION_BADGE_CAP ? `${NOTIFICATION_BADGE_CAP}+` : String(attention);
}

export function notificationIconSrc(attention: number | null): string {
  return attention !== null && attention >= 1 ? ICON_WITH_NEWS : ICON_WITHOUT_NEWS;
}

/** Mensaje de la región viva: solo cuando `attention` SUBE sobre un valor ya cargado; en cualquier otro caso `''` (vacía la región para que una subida igual posterior se vuelva a anunciar). */
export function nextAnnouncement(previous: number | null, next: number): string {
  if (previous === null || next <= previous) return '';
  return `Tienes ${newsPhrase(next)} en Notificaciones.`;
}

/** Resultado de «Marcar todo como leído» (`marked` = filas que el servidor marcó). */
export function markAllMessage(marked: number): string {
  return marked > 0 ? 'Listo. Marcamos tus avisos como leídos.' : 'No había avisos nuevos para marcar.';
}

export type EscapeActive = 'PANEL' | 'BODY' | 'TRIGGER' | 'OTHER';
/**
 * `Escape` con el panel abierto: se ignora si ya fue manejado o nace en un diálogo superior; si no, cierra y devuelve el foco al botón solo cuando estaba dentro del panel o en `body` (nunca se le roba a quien ya
 * pasó a otro control).
 */
export function decideEscape(input: { readonly defaultPrevented: boolean; readonly fromOtherDialog: boolean; readonly activeElement: EscapeActive }): { readonly close: boolean; readonly returnFocus: boolean } {
  if (input.defaultPrevented || input.fromOtherDialog) return { close: false, returnFocus: false };
  return { close: true, returnFocus: input.activeElement === 'PANEL' || input.activeElement === 'BODY' };
}

/** `pointerdown` fuera del botón y del panel cierra; dentro no. */
export function shouldCloseOnPointerDown(input: { readonly insideCenter: boolean }): boolean {
  return !input.insideCenter;
}

/** Estado local de las dos listas (pendientes y actividad). */
export interface NotificationLists {
  readonly pending: readonly NotificationItem[];
  readonly recent: readonly NotificationItem[];
}

const markIn = (items: readonly NotificationItem[], id: string, nowIso: string): readonly NotificationItem[] =>
  items.map((item) => (item.id === id && item.readAt === null ? { ...item, readAt: nowIso } : item));

/** Abrir un ítem lo marca leído en SU sección: una pendiente abierta NO cambia de sección (Q16-05 = C); solo su resolución la saca en la próxima carga. */
export function markItemReadLocal<T extends NotificationLists>(state: T, id: string, nowIso: string): T {
  return { ...state, pending: markIn(state.pending, id, nowIso), recent: markIn(state.recent, id, nowIso) };
}

/** Un `404` al marcar (el aviso se purgó) = éxito silencioso: el ítem sale de la lista local. */
export function removeItemLocal<T extends NotificationLists>(state: T, id: string): T {
  return { ...state, pending: state.pending.filter((item) => item.id !== id), recent: state.recent.filter((item) => item.id !== id) };
}

/** «Marcar todo» lee la actividad y NO toca las pendientes abiertas (Q16-05 = C: siguen hasta que se resuelva su fuente). */
export function applyMarkAllReadLocal<T extends NotificationLists>(state: T, nowIso: string): T {
  return { ...state, recent: state.recent.map((item) => (item.readAt === null ? { ...item, readAt: nowIso } : item)) };
}

/** Resultado con el que se asienta la marca de lectura de un ítem activado. */
export type MarkReadOutcome = 'READ' | 'PURGED' | 'FAILED';

/** Parte de la ubicación del enrutador que decide si un destino está en la misma ruta. */
export interface RouteLocation {
  readonly pathname: string;
  readonly search: string;
}

/** `true` si `path` (con o sin `#ancla`) apunta al mismo `pathname` y `search` que la ubicación actual; el hash no cuenta (acta §3.3: también se enfoca el ancla si el hash no cambia). */
export function isSameRouteTarget(path: string, current: RouteLocation): boolean {
  const withoutHash = path.split('#', 1)[0] ?? '';
  const queryAt = withoutHash.indexOf('?');
  const pathname = queryAt === -1 ? withoutHash : withoutHash.slice(0, queryAt);
  const search = queryAt === -1 ? '' : withoutHash.slice(queryAt);
  return pathname === current.pathname && search === current.search;
}

/**
 * Activar un ítem (REQ-NOT16-005, REQ-NOT16-009): pide marcarlo leído SIN esperar la red, navega por la tabla cerrada (o muestra la pantalla neutra si el destino no es válido) y cierra el panel. Un fallo de
 * red o un `404` no rompen la navegación ni muestran error.
 */
export async function activateNotification(args: {
  readonly api: Pick<NotificationsApi, 'markRead'>;
  readonly item: NotificationItem;
  readonly navigate: (path: string, options?: { readonly replace?: boolean }) => void;
  readonly showNeutral: () => void;
  readonly close: () => void;
  /** Ubicación actual: si el destino cae en la misma ruta se navega con `replace` (la página destino enfoca su ancla por `location.key`). */
  readonly current?: RouteLocation;
  readonly onSettled?: (outcome: MarkReadOutcome) => void;
}): Promise<void> {
  const pending = args.api.markRead(args.item.id);
  const target = resolveNotificationTarget(args.item.target);
  if (target.kind === 'ROUTE') {
    if (args.current !== undefined && isSameRouteTarget(target.path, args.current)) args.navigate(target.path, { replace: true });
    else args.navigate(target.path);
  } else args.showNeutral();
  args.close();
  let outcome: MarkReadOutcome;
  try {
    outcome = await pending;
  } catch {
    outcome = 'FAILED';
  }
  args.onSettled?.(outcome);
}

const FALLBACK_TEXT = 'Tienes un aviso nuevo.';
const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

/** `occurredAt` (UTC) en America/Bogota (EDGE-016-019); `''` si falta o no es una fecha. */
function occurredOn(params: NotificationParams): string {
  const ms = params.occurredAt === undefined ? Number.NaN : Date.parse(params.occurredAt);
  return Number.isNaN(ms) ? '' : DATE_FORMAT.format(ms);
}

/**
 * Texto de un aviso (acta §3.7): verbo activo, sin medicamento, dosis, microchip ni identidad de la contraparte (INV-NOT16-001). Se pinta como NODO DE TEXTO. Un `type` desconocido (versión nueva del servidor)
 * no rompe la lista.
 */
export function notificationText(type: string, params: Readonly<Record<string, string | undefined>>): string {
  const pet = params['petName'] ?? 'tu mascota';
  const who = params['actorLabel'];
  const actor = who ?? 'Alguien';
  const when = occurredOn(params);
  const withWhen = (text: string): string => (when === '' ? text : `${text} ${when}`);
  switch (type) {
    case 'CO_OWNER_INVITE_RECEIVED':
      return 'Te invitaron a ser co-propietario de una mascota.';
    case 'HOUSEHOLD_INVITE_RECEIVED':
      return `Te invitaron a ${HP.una}.`;
    case 'OWNER_REQUEST_PENDING':
      return who === undefined || params['petName'] === undefined ? `Hay una solicitud sobre ${pet} que falta aprobar.` : `${who} pidió un cambio en ${pet}. Falta tu aprobación.`;
    case 'OWNER_REQUEST_DECIDED':
      return `Se resolvió la solicitud sobre ${pet}.`;
    case 'CHIP_CLAIM_RECEIVED':
      return `Hay una reclamación de microchip sobre ${pet}.`;
    case 'DISPUTE_OPENED':
      return `Se abrió una disputa sobre ${pet}.`;
    case 'DISPUTE_RESOLVED':
      return `Se cerró la disputa sobre ${pet}.`;
    case 'ABSENCE_DISPUTE_AGAINST_ME':
      return `Hay una disputa de ausencia sobre ${pet} que necesita tu respuesta.`;
    case 'PROMOTED_TO_PRINCIPAL':
      return `Ahora eres titular de ${pet}.`;
    case 'CARE_DOSE_LOGGED':
      return withWhen(`${actor} registró una dosis de ${pet}.`);
    case 'CARE_DOSE_REVERTED':
      return `${actor} deshizo el registro de una dosis de ${pet}.`;
    case 'CARE_ROUTINE_DONE':
      return params['routineName'] === undefined ? `${actor} completó una rutina de ${pet}.` : `${actor} completó la rutina «${params['routineName']}» de ${pet}.`;
    case 'CARE_ROUTINE_OVERDUE':
      return when === '' ? `Una rutina de ${pet} está vencida.` : `Una rutina de ${pet} está vencida desde ${when}.`;
    case 'CARE_LINK_FIRST_USE':
      return `${actor} abrió el enlace temporal de ${pet}.`;
    case 'CARE_LINK_EXPIRING':
      return when === '' ? `El enlace temporal de ${pet} está por vencer.` : `El enlace temporal de ${pet} vence ${when}.`;
    case 'RECORD_CREATED':
      return `${actor} agregó un registro a ${pet}.`;
    case 'ALBUM_PHOTO_ADDED':
      return `${actor} agregó una foto al álbum de ${pet}.`;
    case 'SCENE_CHANGED':
      return `${actor} cambió la escena del hogar.`;
    case 'INVITE_ACCEPTED':
      return params['petName'] === undefined ? `${actor} aceptó tu invitación.` : `${actor} aceptó tu invitación a ${pet}.`;
    case 'MEMBER_LEFT':
      return params['petName'] === undefined ? `${actor} dejó ${HP.la}.` : `${actor} dejó ${pet}.`;
    case 'VACCINE_DUE_SOON':
      return when === '' ? `La vacuna de ${pet} vence pronto.` : `La vacuna de ${pet} vence ${when}.`;
    case 'DEWORMING_DUE_SOON':
      return when === '' ? `La desparasitación de ${pet} vence pronto.` : `La desparasitación de ${pet} vence ${when}.`;
    case 'QR_AUTO_DEACTIVATED':
      return when === '' ? `El QR de ${pet} se desactivó solo.` : `El QR de ${pet} se desactivó solo (${when}).`;
    case 'QR_SCANNED':
      return withWhen(`Escanearon el QR de ${pet}.`);
    case 'QR_CONTACT_LEFT':
      // 023 (G, T3654): sin nada del lector en el aviso; el detalle se abre en la ficha.
      return withWhen(`Alguien dejó un contacto al escanear el QR de ${pet}.`);
    default:
      return FALLBACK_TEXT;
  }
}

/** Hora del aviso: relativa («ahora», «hace 5 min», «hace 3 h», «ayer», «hace N días») hasta 7 días y fecha corta después; sin `nowMs` solo la fecha corta. */
export function notificationTimeLabel(createdAt: string, nowMs: number | undefined): string {
  const created = Date.parse(createdAt);
  if (Number.isNaN(created)) return '';
  if (nowMs === undefined) return DATE_FORMAT.format(created);
  const minutes = Math.floor((nowMs - created) / 60_000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ayer';
  return days < 7 ? `hace ${days} días` : SHORT_DATE_FORMAT.format(created);
}
