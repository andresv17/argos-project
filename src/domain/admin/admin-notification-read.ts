/**
 * Estado «leido» de la campana de /admin (feature 021, Bloque P, `[GH:#139]`; esquema `admin-notifications.schema.json`: `AdminNotificationEventKey`, `AdminNotificationsMarkReadInput`).
 * Dominio PURO: valida y normaliza el cuerpo de `PUT /api/admin/notifications/read` a mano porque el compilador de contratos aun no emite la 021 para este esquema. El sujeto NO viene del
 * cuerpo (INV-021-014): `adminId` o cualquier propiedad sobrante se rechaza (422). Las claves repetidas dentro del lote tambien (el esquema no expresa unicidad por campo).
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-035
 */

import { DomainError } from '../../generated/index.ts';
import { isIsoCalendarDate } from '../shared/date-utils.ts';

export const ADMIN_NOTIFICATION_MAX_EVENTS = 200;
export const ADMIN_NOTIFICATION_READ_STATE_LIMIT = 500;
export const ADMIN_NOTIFICATION_RETENTION_DAYS = 90;
/** Holgura maxima (ms) de `createdAt` por delante del reloj del servidor: 5 minutos (BAJA-1 de /trinity sobre T3164). */
export const ADMIN_NOTIFICATION_FUTURE_SKEW_MS = 300_000;
export const ADMIN_NOTIFICATIONS_AUDIT_ACTION = 'ADMIN_NOTIFICATIONS_MARKED_READ';

const KEY_PATTERN = /^(?:REGISTRATION|DISPUTE):[A-Za-z0-9_-]+$/;
const KEY_MAX_LENGTH = 80;
const INSTANT_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?Z$/;

export interface AdminNotificationReadEvent {
  readonly key: string;
  /** Instante UTC normalizado (`toISOString`) en que nacio el evento. */
  readonly createdAt: string;
}

const invalid = (detail: string, field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Instante UTC (`...Z`) con fecha real, normalizado a `YYYY-MM-DDTHH:mm:ss.sssZ` con aritmetica entera (sin `Date`, INV-ARCH-001); `null` si no lo es. */
function normalizedInstant(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = INSTANT_PATTERN.exec(value);
  if (m === null) return null;
  const [, date, hh, mm, ss, fraction] = m as unknown as [string, string, string, string, string, string | undefined];
  if (!isIsoCalendarDate(date) || Number(hh) > 23 || Number(mm) > 59 || Number(ss) > 59) return null;
  return `${date}T${hh}:${mm}:${ss}.${(fraction ?? '').padEnd(3, '0').slice(0, 3)}Z`;
}

/** Valida `AdminNotificationsMarkReadInput`: `{ events: 1..200 de { key, createdAt } }` sin propiedades extra ni claves repetidas; `latestCreatedAt` (instante canonico = ahora + holgura) es el tope superior de `createdAt`. */
export function parseAdminNotificationsMarkRead(body: unknown, latestCreatedAt: string): readonly AdminNotificationReadEvent[] {
  if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto con events.', 'body');
  for (const name of Object.keys(body)) if (name !== 'events') throw invalid('El cuerpo solo admite events.', 'body');
  const events = body['events'];
  if (!Array.isArray(events)) throw invalid('events debe ser una lista.', 'events');
  if (events.length < 1 || events.length > ADMIN_NOTIFICATION_MAX_EVENTS) throw invalid('events debe tener entre 1 y 200 elementos.', 'events');
  const seen = new Set<string>();
  const parsed: AdminNotificationReadEvent[] = [];
  for (const item of events) {
    if (!isRecord(item)) throw invalid('Cada evento debe ser un objeto con key y createdAt.', 'events');
    for (const name of Object.keys(item)) if (name !== 'key' && name !== 'createdAt') throw invalid('Cada evento solo admite key y createdAt.', 'events');
    const key = item['key'];
    if (typeof key !== 'string' || key.length > KEY_MAX_LENGTH || !KEY_PATTERN.test(key)) throw invalid('key debe ser REGISTRATION:<id> o DISPUTE:<id>.', 'key');
    const createdAt = normalizedInstant(item['createdAt']);
    if (createdAt === null) throw invalid('createdAt debe ser un instante ISO-8601.', 'createdAt');
    if (createdAt > latestCreatedAt) throw invalid('createdAt no puede estar en el futuro.', 'createdAt');
    if (seen.has(key)) throw invalid('Las claves no pueden repetirse dentro del lote.', 'events');
    seen.add(key);
    parsed.push({ key, createdAt });
  }
  return parsed;
}
