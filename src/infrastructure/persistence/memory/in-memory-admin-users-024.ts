/**
 * Repositorios en memoria del Bloque B de la 024 (#179): misma semantica que SQLite (0082/0083) y PostgreSQL (0078/0079). Opera sobre el borrador de la unidad de trabajo.
 * `lastActive` solo se conserva para cuentas que existen en `users` (se purga con la cuenta). Sin correo, nombre de usuario, texto libre ni IP (INV-024-002, INV-024-004).
 *
 * @implements REQ-USR24-003, REQ-USR24-007, REQ-USR24-009, EDGE-024-003, INV-024-002
 */
import type { AdminQuotaResetLogRepository, QuotaResetLogRow } from '../../../application/ports/admin-quota-reset-log.port.ts';
import type { UserAccount } from '../../../application/ports/repositories.port.ts';
import type { UserActivityRepository } from '../../../application/ports/user-activity.port.ts';
import { shouldWriteActivity } from '../../../domain/admin/user-activity.ts';

export interface AdminUsers024MemoryState {
  adminQuotaResetLog?: QuotaResetLogRow[];
  userLastActive?: Record<string, string>;
  users: UserAccount[];
}

export function memoryAdminQuotaResetLogRepository(state: AdminUsers024MemoryState): AdminQuotaResetLogRepository {
  const rows = (): QuotaResetLogRow[] => (state.adminQuotaResetLog ??= []);
  return {
    async insert(row) {
      rows().push({ ...row });
    },
    async listByTarget(targetRef, after, limit) {
      return rows()
        .filter((r) => r.targetRef === targetRef)
        .sort((a, b) => (a.resetAt < b.resetAt ? 1 : a.resetAt > b.resetAt ? -1 : a.id < b.id ? 1 : a.id > b.id ? -1 : 0))
        .filter((r) => after === null || r.resetAt < after.resetAt || (r.resetAt === after.resetAt && r.id < after.id))
        .slice(0, limit);
    },
    async anonymizeTarget(targetRef) {
      let count = 0;
      state.adminQuotaResetLog = rows().map((r) => {
        if (r.targetRef !== targetRef) return r;
        count += 1;
        return { ...r, targetRef: null };
      });
      return count;
    },
    async purgeDue(now) {
      const before = rows().length;
      state.adminQuotaResetLog = rows().filter((r) => r.purgeAfter > now);
      return before - state.adminQuotaResetLog.length;
    },
  };
}

export function memoryUserActivityRepository(state: AdminUsers024MemoryState): UserActivityRepository {
  const exists = (id: string): boolean => state.users.some((u) => u.id === id);
  const map = (): Record<string, string> => (state.userLastActive ??= {});
  return {
    async touch(userId, window) {
      if (!exists(userId)) return { written: false, previous: null };
      const previous = map()[userId] ?? null;
      if (!shouldWriteActivity(previous, window)) return { written: false, previous };
      map()[userId] = window.now;
      return { written: true, previous };
    },
    async lastActiveOf(userIds) {
      const out = new Map<string, string | null>();
      for (const id of userIds) out.set(id, exists(id) ? (map()[id] ?? null) : null);
      return out;
    },
  };
}
