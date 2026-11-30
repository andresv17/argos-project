/**
 * Casos de uso de la bandeja de notificaciones (feature 016, Bloques B, T2223 y T2224; `notifications.openapi.yaml` 0.1.1): `listNotifications`, `getNotificationSummary`, `markNotificationRead` y
 * `markAllNotificationsRead`. Solo el destinatario (la sesión): el repositorio filtra SIEMPRE por `recipient_user_id` y aplica en la MISMA sentencia el predicado de acceso y el de vigencia (REQ-NOT16-010,
 * Q16-01 = A), de modo que la lista, la insignia y la lectura no divergen (EDGE-016-036). Un único instante de reloj por operación (`ClockPort`, INV-ARCH-001). El `404 ERR-NOT16-NOT-FOUND` es uniforme
 * para ajena, inexistente, purgada, vencida, sin acceso e id mal formado (el id mal formado ni siquiera llega a la base).
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, REQ-NOT16-010, REQ-NOT16-011, INV-NOT16-002, ERR-NOT16-NOT-FOUND, ERR-NOT16-INVALID-CURSOR
 */
import type { NotificationRecord, NotificationSection } from '../ports/notification.port.ts';
import { decodeNotificationCursor, encodeNotificationCursor, isNotificationId, type NotificationCursor } from '../../domain/notifications/notification-policy.ts';
import { NOTIFICATION_PAGE_DEFAULT, NOTIFICATION_PAGE_MAX } from '../../domain/platform/feature-016-limits.ts';
import { DomainError } from '../../generated/v40/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** `Notification` del contrato: solo lo que la SPA necesita para componer el aviso. Nunca `dedupe_key`, `source_id`, `pet_id`, destinatario ni autor. */
export interface NotificationView {
  readonly id: string;
  readonly category: NotificationRecord['category'];
  readonly type: string;
  readonly target: { readonly kind: NotificationRecord['targetKind']; readonly ref: string | null };
  readonly params: NotificationRecord['params'];
  readonly createdAt: string;
  readonly readAt: string | null;
}

export function toNotificationView(row: NotificationRecord): NotificationView {
  return { id: row.id, category: row.category, type: row.type, target: { kind: row.targetKind, ref: row.targetRef }, params: { ...row.params }, createdAt: row.createdAt, readAt: row.readAt };
}

export interface NotificationPageView {
  readonly items: NotificationView[];
  readonly nextCursor: string | null;
}

const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, field);
const readOnly = <T>(deps: ApplicationDeps, work: (repositories: RepositorySet) => Promise<T>): Promise<T> => (deps.uow.runReadOnly === undefined ? deps.uow.runInTransaction(work) : deps.uow.runReadOnly(work));

/** Parseo ESTRICTO de la consulta: `section` ∈ {pending, recent}, `limit` entero 1..30 (por defecto 10) y cursor opaco sin firma. Todo lo demás es 422 (el orden de comprobaciones lo fija la ruta). */
function parseListQuery(query: { readonly section?: unknown; readonly limit?: unknown; readonly cursor?: unknown }): { section: NotificationSection; limit: number; after: NotificationCursor | null } {
  const { section, limit, cursor } = query;
  if (section !== undefined && section !== 'pending' && section !== 'recent') throw invalid('section');
  let size = NOTIFICATION_PAGE_DEFAULT;
  if (limit !== undefined) {
    if (typeof limit !== 'string' || !/^[1-9][0-9]{0,2}$/.test(limit)) throw invalid('limit');
    size = Number(limit);
    if (size > NOTIFICATION_PAGE_MAX) throw invalid('limit');
  }
  let after: NotificationCursor | null = null;
  if (cursor !== undefined) {
    after = typeof cursor === 'string' ? decodeNotificationCursor(cursor) : null;
    if (after === null) throw new DomainError('ERR-NOT16-INVALID-CURSOR', undefined, 'cursor');
  }
  return { section: section ?? 'all', limit: size, after };
}

/** @implements REQ-NOT16-003, REQ-NOT16-010, NFR-016-004, EDGE-016-013 */
export class ListNotificationsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Una consulta por página (se pide una fila de más para saber si hay otra página); `nextCursor` apunta a la última fila devuelta. */
  async execute(userId: string, query: { readonly section?: unknown; readonly limit?: unknown; readonly cursor?: unknown }): Promise<NotificationPageView> {
    const { section, limit, after } = parseListQuery(query);
    const nowIso = this.deps.clock.nowIsoTimestamp();
    const rows = await readOnly(this.deps, (r) => r.notifications.list({ recipientUserId: userId, nowIso, section, limit: limit + 1, after }));
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { items: page.map(toNotificationView), nextCursor: rows.length > limit && last !== undefined ? encodeNotificationCursor({ createdAt: last.createdAt, id: last.id }) : null };
  }
}

/** @implements REQ-NOT16-004, REQ-NOT16-010, SC-016-004, EDGE-016-036 */
export class GetNotificationSummaryUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** `unread`, `pendingAction` (fuente abierta, Q16-05 = C) y `attention` (distintas, sin doble conteo), con los mismos predicados que la lista. */
  async execute(userId: string): Promise<{ unread: number; pendingAction: number; attention: number }> {
    const nowIso = this.deps.clock.nowIsoTimestamp();
    const counts = await readOnly(this.deps, (r) => r.notifications.summary(userId, nowIso));
    return { unread: counts.unread, pendingAction: counts.pendingAction, attention: counts.attention };
  }
}

/** @implements REQ-NOT16-005, REQ-NOT16-011, INV-NOT16-002, ERR-NOT16-NOT-FOUND, EDGE-016-005 */
export class MarkNotificationReadUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Un solo `UPDATE … RETURNING` (idempotente, `read_at` estable). Cualquier causa de «no existe para ti» lanza el MISMO `404`; un id que no es UUID ni toca la base. */
  async execute(userId: string, notificationId: string): Promise<NotificationView> {
    if (!isNotificationId(notificationId)) throw new DomainError('ERR-NOT16-NOT-FOUND');
    const nowIso = this.deps.clock.nowIsoTimestamp();
    const row = await this.deps.uow.runInTransaction((r) => r.notifications.markRead(notificationId, userId, nowIso));
    if (row === null) throw new DomainError('ERR-NOT16-NOT-FOUND');
    return toNotificationView(row);
  }
}

/** @implements REQ-NOT16-006, Q16-05 */
export class MarkAllNotificationsReadUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Sin parámetros; no toca las `ACTION_REQUIRED` con fuente abierta ni filas ajenas, sin acceso o vencidas. Devuelve solo `marked`. */
  async execute(userId: string): Promise<{ marked: number }> {
    const nowIso = this.deps.clock.nowIsoTimestamp();
    return { marked: await this.deps.uow.runInTransaction((r) => r.notifications.markAllRead(userId, nowIso)) };
  }
}
