/**
 * Estado «leido» de la campana de /admin (feature 021, Bloque P, `[GH:#139]`; contrato `admin-notifications` 0.1.0): dos casos de uso. El SUJETO es siempre el `adminId` de la sesion
 * (INV-021-014): ninguno acepta otro id ni lo devuelve, y un administrador no lee ni escribe lo de otro. La lectura no audita; la escritura audita SOLO el conteo (nunca las claves).
 *
 * @implements REQ-ADM21-015, INV-021-014, EDGE-021-034, EDGE-021-035, NFR-021-010
 */
import {
  ADMIN_NOTIFICATIONS_AUDIT_ACTION,
  ADMIN_NOTIFICATION_FUTURE_SKEW_MS,
  ADMIN_NOTIFICATION_READ_STATE_LIMIT,
  ADMIN_NOTIFICATION_RETENTION_DAYS,
  parseAdminNotificationsMarkRead,
} from '../../domain/admin/admin-notification-read.ts';
import { shiftIsoTimestamp } from '../../domain/shared/date-utils.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const DAY_MS = 86_400_000;

/** @implements REQ-ADM21-015, INV-021-014, EDGE-021-034 */
export class GetAdminNotificationReadStateUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Hasta 500 claves leidas por el administrador de la sesion cuyo evento nacio dentro de los ultimos 90 dias; sin filas, lista vacia. */
  async execute(adminId: string): Promise<{ readonly readKeys: string[] }> {
    const since = shiftIsoTimestamp(this.deps.clock.nowIsoTimestamp(), -ADMIN_NOTIFICATION_RETENTION_DAYS * DAY_MS);
    const readKeys = await this.deps.uow.runInTransaction((repositories) => repositories.adminNotificationReads.listReadKeys(adminId, since, ADMIN_NOTIFICATION_READ_STATE_LIMIT));
    return { readKeys };
  }
}

/** @implements REQ-ADM21-015, INV-021-014, EDGE-021-035 */
export class MarkAdminNotificationsReadUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Valida la forma (422) ANTES de escribir; marca de forma idempotente (la primera lectura gana) y audita solo el conteo. */
  async execute(input: { readonly adminId: string; readonly body: unknown }): Promise<{ readonly marked: number }> {
    const now = this.deps.clock.nowIsoTimestamp();
    const events = parseAdminNotificationsMarkRead(input.body, shiftIsoTimestamp(now, ADMIN_NOTIFICATION_FUTURE_SKEW_MS));
    return this.deps.uow.runInTransaction(async (repositories) => {
      const marked = await repositories.adminNotificationReads.markRead(input.adminId, events, now);
      await repositories.adminAudit.insert({ id: this.deps.ids.nextId(), adminId: input.adminId, action: ADMIN_NOTIFICATIONS_AUDIT_ACTION, objectRef: String(marked), occurredAt: now });
      return { marked };
    });
  }
}
