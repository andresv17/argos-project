/**
 * Traza de usuarios y directorio de /admin en memoria (023, Bloque C, #164): misma semántica que SQLite (0063) y PostgreSQL (0059). Opera sobre el borrador de la unidad de trabajo.
 * Sin correo, fecha de nacimiento ni edad (INV-023-001). La fila no tiene relación con `users` (sobrevive a la baja).
 *
 * @implements REQ-USR23-001, REQ-USR23-004, REQ-USR23-005, REQ-USR23-006, REQ-USR23-013, INV-023-002
 */
import type { DirectoryRow, UserExistenceTraceRepository } from '../../../application/ports/user-existence-trace.port.ts';
import { usernameKeyOf, type DeactivationReason, type DeletionChannel } from '../../../domain/account/user-existence-trace.ts';
import type { UserAccount } from '../../../application/ports/repositories.port.ts';

export interface TraceRowMemory {
  readonly id: string;
  readonly username: string;
  readonly usernameKey: string;
  readonly requestedAt: string;
  readonly acceptedAt: string | null;
  readonly deletedAt: string | null;
  readonly deletionChannel: DeletionChannel | null;
  readonly deletionReason?: DeactivationReason | null;
  readonly reservedUntil?: string | null;
  readonly purgeAfter: string | null;
}
export interface TraceMemoryState {
  userExistenceTrace?: TraceRowMemory[];
  users: UserAccount[];
  userDecisions?: Record<string, { decidedAt: string; decidedBy: string }>;
}

const byPosition = (a: DirectoryRow, b: DirectoryRow): number => (a.usernameKey < b.usernameKey ? -1 : a.usernameKey > b.usernameKey ? 1 : a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);

export function memoryUserExistenceTraceRepository(state: TraceMemoryState): UserExistenceTraceRepository {
  const rows = (): TraceRowMemory[] => (state.userExistenceTrace ??= []);
  const directory = (): DirectoryRow[] => [
    ...state.users
      .filter((u) => (u.accountStatus ?? 'ACTIVE') === 'ACTIVE')
      .map((u): DirectoryRow => ({ ref: u.id, username: u.username, usernameKey: u.username.toLowerCase(), status: 'ACTIVE', requestedAt: u.createdAt, acceptedAt: state.userDecisions?.[u.id]?.decidedAt ?? null, deletedAt: null, deletionChannel: null, deletionReason: null })),
    ...rows()
      .filter((r) => r.deletedAt !== null)
      .map((r): DirectoryRow => ({ ref: r.id, username: r.username, usernameKey: r.usernameKey, status: 'INACTIVE', requestedAt: r.requestedAt, acceptedAt: r.acceptedAt, deletedAt: r.deletedAt, deletionChannel: r.deletionChannel, deletionReason: r.deletionReason ?? null })),
  ];
  const matching = (q: string, status: 'ACTIVE' | 'INACTIVE' | 'ALL'): DirectoryRow[] => directory().filter((d) => (status === 'ALL' || d.status === status) && (q === '' || d.usernameKey.includes(q))).sort(byPosition);
  return {
    async recordAcceptance(row) {
      const key = usernameKeyOf(row.username);
      if (rows().some((r) => r.usernameKey === key && r.deletedAt === null)) return; // índice único parcial sobre filas vivas (0077/0081)
      rows().push({ id: row.id, username: row.username, usernameKey: key, requestedAt: row.requestedAt, acceptedAt: row.acceptedAt, deletedAt: null, deletionChannel: null, purgeAfter: null });
    },
    async recordDeletion(row) {
      const key = usernameKeyOf(row.username);
      const index = rows().findIndex((r) => r.usernameKey === key && r.deletedAt === null);
      if (index >= 0) {
        const current = rows()[index]!;
        rows()[index] = { ...current, deletedAt: row.deletedAt, deletionChannel: row.channel, deletionReason: row.reason, reservedUntil: row.reservedUntil, purgeAfter: row.purgeAfter, acceptedAt: current.acceptedAt ?? row.acceptedAt };
        return;
      }
      rows().push({ id: row.id, username: row.username, usernameKey: key, requestedAt: row.requestedAt, acceptedAt: row.acceptedAt, deletedAt: row.deletedAt, deletionChannel: row.channel, deletionReason: row.reason, reservedUntil: row.reservedUntil, purgeAfter: row.purgeAfter });
    },
    async isUsernameReserved(usernameKey, now) {
      return rows().some((r) => r.usernameKey === usernameKey && r.deletedAt !== null && r.reservedUntil != null && r.reservedUntil > now);
    },
    async listAccepted(limit) {
      return rows()
        .filter((r) => r.acceptedAt !== null)
        .sort((a, b) => (a.acceptedAt! < b.acceptedAt! ? 1 : a.acceptedAt! > b.acceptedAt! ? -1 : a.id < b.id ? 1 : -1))
        .slice(0, limit)
        .map((r) => ({ username: r.username, requestedAt: r.requestedAt, acceptedAt: r.acceptedAt! }));
    },
    async listDirectory(query, after, limit) {
      return matching(query.q, query.status)
        .filter((d) => after === null || d.usernameKey > after.key || (d.usernameKey === after.key && d.ref > after.ref))
        .slice(0, limit);
    },
    async countDirectory(query) {
      return matching(query.q, query.status).length;
    },
    async findDirectoryEntry(ref) {
      return directory().find((d) => d.ref === ref) ?? null;
    },
    async purgeDue(now) {
      const before = rows().length;
      state.userExistenceTrace = rows().filter((r) => r.purgeAfter === null || r.purgeAfter > now);
      return before - state.userExistenceTrace.length;
    },
  };
}
