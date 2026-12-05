/**
 * Eventos del centro de notificaciones de /admin (021, T3043; GH:#139; REQ-ADM21-003, DD-21-09, INV-021-005; ampliado por la directiva de Neo 2026-12-04). Se DERIVAN de dos lecturas que ya
 * existen —`GET /api/admin/registrations` (primera página de pendientes) y `GET /api/admin/disputes` (cola)—, sin endpoint, tabla ni contrato nuevo: UNA fila por solicitud pendiente y una por
 * disputa en la cola, con la hora en que se crearon, igual que la lista del centro de Tipi. Los textos no llevan nombres de usuario, ids ni dígitos de chip. El estado «leído» se persiste por
 * administrador (T3161, REQ-ADM21-015; cliente `notifications-api.ts`); la memoria queda como respaldo si el guardado falla (EDGE-021-033). Módulo puro, sin red ni almacenamiento ni reloj propio: la hora actual llega por parámetro.
 *
 * @implements REQ-ADM21-003, INV-021-005, EDGE-021-018
 */
import type { AdminSectionId } from './admin-sections.ts';
import type { QueueItem } from './disputes-api.ts';
import { isEventKey, type ReadEventInput } from './notifications-api.ts';
import type { Outcome, RegistrationPage } from './registrations-api.ts';

export interface NotificationInput {
  /** Primera página de `GET /api/admin/registrations`; `null` si no se pudo o no se pidió. */
  readonly registrations: RegistrationPage | null;
  /** Cola de `GET /api/admin/disputes`; `null` si no se pudo, no se pidió o el rol no la ve. */
  readonly disputes: readonly QueueItem[] | null;
}

export interface AdminNotification {
  /** Clave estable del evento y clave del contrato `admin-notifications` (`REGISTRATION:<id>` | `DISPUTE:<id>`); solo para el estado leído y las listas de React; nunca se pinta. */
  readonly id: string;
  readonly kind: 'REGISTRATION' | 'DISPUTE';
  readonly text: string;
  readonly detail?: string;
  readonly createdAt: string;
  readonly section: AdminSectionId;
}

/** Filas visibles de cada vez en «Pendientes de acción» (el mismo tamaño de página que Tipi). */
export const NOTIF_PAGE_SIZE = 10;
export const NOTIF_EMPTY_TEXT = 'No tienes avisos nuevos. Aquí aparecerán las solicitudes y disputas pendientes.';
export const NOTIF_ERROR_TEXT = 'No pudimos cargar las notificaciones.';
export const NOTIF_PERSIST_ERROR_TEXT = 'No se pudo guardar lo leído. Lo conservamos mientras tengas esta pantalla abierta.';
/** Máximo de eventos por `PUT` (contrato `admin-notifications`; EDGE-021-035). */
export const READ_BATCH_SIZE = 200;
export const NOTIF_READSTATE_ERROR_TEXT = 'No pudimos cargar lo que ya leíste. Algunos avisos pueden verse como no leídos.';
export const NOTIF_EXPIRED_TEXT = 'Tu sesión de administración venció. Vuelve a entrar para ver los pendientes.';

const byNewest = (a: AdminNotification, b: AdminNotification): number => Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.id < b.id ? -1 : 1);

export function deriveAdminNotifications(input: NotificationInput): readonly AdminNotification[] {
  const out: AdminNotification[] = [];
  for (const item of input.registrations?.items ?? []) {
    out.push({ id: `REGISTRATION:${item.registrationId}`, kind: 'REGISTRATION', text: 'Solicitud de registro pendiente', createdAt: item.requestedAt, section: 'solicitudes' });
  }
  for (const item of input.disputes ?? []) {
    out.push({ id: `DISPUTE:${item.disputeId}`, kind: 'DISPUTE', text: 'Disputa en la cola', ...(item.slaOverdue ? { detail: 'Plazo vencido' } : {}), createdAt: item.createdAt, section: 'solicitudes' });
  }
  return out.sort(byNewest);
}

/** `true` si hay más solicitudes que las de la primera página (la lista es un mínimo, no el total). */
export const hasMoreRegistrations = (input: NotificationInput): boolean => input.registrations !== null && input.registrations.nextCursor !== null;

export type ReadEvent = ReadEventInput;

/** Eventos aún no leídos que el contrato acepta (clave válida), listos para `PUT`; los que no caben en la forma del contrato se quedan solo en memoria. */
export const toReadEvents = (items: readonly AdminNotification[], read: ReadonlySet<string>): readonly ReadEvent[] =>
  items.filter((item) => !read.has(item.id) && isEventKey(item.id)).map((item) => ({ key: item.id, createdAt: item.createdAt }));

export interface ReadSyncResult {
  /** Claves confirmadas por el servidor. */
  readonly synced: readonly string[];
  /** Claves que no se pudieron guardar (siguen leídas en memoria; se reintentan en el siguiente envío). */
  readonly failed: readonly string[];
  readonly sessionLost: boolean;
}

/**
 * Envía los eventos leídos en lotes de <= 200 (EDGE-021-035) de uno en uno. Un lote fallido no revierte los anteriores (el `PUT` es idempotente) y los siguientes se intentan igual;
 * la sesión perdida corta el envío. El `send` llega por parámetro: el módulo sigue sin red.
 */
export async function persistReadEvents(events: readonly ReadEvent[], send: (batch: readonly ReadEvent[]) => Promise<Outcome<number>>): Promise<ReadSyncResult> {
  const synced: string[] = [];
  const failed: string[] = [];
  for (let at = 0; at < events.length; at += READ_BATCH_SIZE) {
    const batch = events.slice(at, at + READ_BATCH_SIZE);
    const outcome = await send(batch);
    if (outcome.kind === 'OK') synced.push(...batch.map((e) => e.key));
    else if (outcome.kind === 'SESSION_LOST') return { synced, failed: [...failed, ...events.slice(at).map((e) => e.key)], sessionLost: true };
    else failed.push(...batch.map((e) => e.key));
  }
  return { synced, failed, sessionLost: false };
}

/** Estado leído en memoria (respaldo si la persistencia falla): reductores puros (no mutan el conjunto recibido). */
export const markRead = (read: ReadonlySet<string>, id: string): ReadonlySet<string> => new Set([...read, id]);
export const markAllRead = (read: ReadonlySet<string>, items: readonly AdminNotification[]): ReadonlySet<string> => new Set([...read, ...items.map((item) => item.id)]);
export const unreadCount = (items: readonly AdminNotification[], read: ReadonlySet<string>): number => items.filter((item) => !read.has(item.id)).length;

const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const SHORT_DATE_FORMAT = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

/** Hora relativa del evento (misma tabla que el centro de Tipi); sin `nowMs`, fecha corta. Fecha inválida: vacío. */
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
