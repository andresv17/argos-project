/**
 * Traza de usuarios y directorio de /admin en SQLite (023, Bloque C, #164; migración 0063 `user_existence_trace`). SQL parametrizado, sin interpolación; todo dentro del `BEGIN IMMEDIATE` de la unidad de trabajo.
 * Directorio = cuentas ACTIVE de `users` + filas de la traza ya dadas de baja; el nombre se compara por `instr` (sin comodines) sobre la forma en minúsculas. Sin correo, fecha de nacimiento ni edad (INV-023-001).
 *
 * @implements REQ-USR23-001, REQ-USR23-004, REQ-USR23-005, REQ-USR23-006, REQ-USR23-013, INV-023-002, INV-ARCH-005
 */
import type { AcceptedRecord, DirectoryPosition, DirectoryQuery, DirectoryRow, UserExistenceTraceRepository } from '../../../application/ports/user-existence-trace.port.ts';
import { usernameKeyOf, type DeactivationReason, type DeletionChannel } from '../../../domain/account/user-existence-trace.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface DirectoryDbRow {
  readonly ref: string;
  readonly username: string;
  readonly k: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
  readonly requested_at: string;
  readonly accepted_at: string | null;
  readonly removed_at: string | null;
  readonly channel: DeletionChannel | null;
  readonly reason: DeactivationReason | null;
}

const DIRECTORY = `WITH d AS (
  SELECT id AS ref, username, lower(username) AS k, 'ACTIVE' AS status, json_extract(data, '$.createdAt') AS requested_at, decided_at AS accepted_at, NULL AS removed_at, NULL AS channel, NULL AS reason FROM users WHERE account_status = 'ACTIVE'
  UNION ALL
  SELECT id, username_pseudonym, username_key, 'INACTIVE', requested_at, accepted_at, removed_at, deletion_channel, deletion_reason FROM user_existence_trace WHERE removed_at IS NOT NULL
)`;
const FILTER = `(? = 'ALL' OR status = ?) AND (? = '' OR instr(k, ?) > 0)`;

const toRow = (r: DirectoryDbRow): DirectoryRow => ({ ref: r.ref, username: r.username, usernameKey: r.k, status: r.status, requestedAt: r.requested_at, acceptedAt: r.accepted_at, deletedAt: r.removed_at, deletionChannel: r.channel, deletionReason: r.reason });

export function sqliteUserExistenceTraceRepository(db: SqliteDatabase): UserExistenceTraceRepository {
  const insertAcceptance = db.prepare('INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (username_key) WHERE removed_at IS NULL DO NOTHING');
  const complete = db.prepare('UPDATE user_existence_trace SET removed_at = ?, deletion_channel = ?, deletion_reason = ?, reserved_until = ?, purge_after = ?, accepted_at = COALESCE(accepted_at, ?) WHERE username_key = ? AND removed_at IS NULL');
  const insertDeleted = db.prepare('INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at, removed_at, deletion_channel, deletion_reason, reserved_until, purge_after) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (username_key) WHERE removed_at IS NULL DO NOTHING');
  const reserved = db.prepare<[string, string], { n: number }>('SELECT 1 AS n FROM user_existence_trace WHERE username_key = ? AND removed_at IS NOT NULL AND reserved_until > ? LIMIT 1');
  const accepted = db.prepare<[number], { username_pseudonym: string; requested_at: string; accepted_at: string }>(
    'SELECT username_pseudonym, requested_at, accepted_at FROM user_existence_trace WHERE accepted_at IS NOT NULL ORDER BY accepted_at DESC, id DESC LIMIT ?',
  );
  const first = db.prepare<unknown[], DirectoryDbRow>(`${DIRECTORY} SELECT * FROM d WHERE ${FILTER} ORDER BY k, ref LIMIT ?`);
  const next = db.prepare<unknown[], DirectoryDbRow>(`${DIRECTORY} SELECT * FROM d WHERE ${FILTER} AND (k > ? OR (k = ? AND ref > ?)) ORDER BY k, ref LIMIT ?`);
  const count = db.prepare<unknown[], { n: number }>(`${DIRECTORY} SELECT COUNT(*) AS n FROM d WHERE ${FILTER}`);
  const byRef = db.prepare<[string], DirectoryDbRow>(`${DIRECTORY} SELECT * FROM d WHERE ref = ?`);
  const purge = db.prepare('DELETE FROM user_existence_trace WHERE purge_after IS NOT NULL AND purge_after <= ?');
  return {
    async recordAcceptance(row) {
      insertAcceptance.run(row.id, row.username, usernameKeyOf(row.username), row.requestedAt, row.acceptedAt);
    },
    async recordDeletion(row) {
      const key = usernameKeyOf(row.username);
      if (complete.run(row.deletedAt, row.channel, row.reason, row.reservedUntil, row.purgeAfter, row.acceptedAt, key).changes === 1) return;
      insertDeleted.run(row.id, row.username, key, row.requestedAt, row.acceptedAt, row.deletedAt, row.channel, row.reason, row.reservedUntil, row.purgeAfter);
    },
    async isUsernameReserved(usernameKey, now) {
      return reserved.get(usernameKey, now) !== undefined;
    },
    async listAccepted(limit): Promise<AcceptedRecord[]> {
      return accepted.all(limit).map((r) => ({ username: r.username_pseudonym, requestedAt: r.requested_at, acceptedAt: r.accepted_at }));
    },
    async listDirectory(query: DirectoryQuery, after: DirectoryPosition | null, limit) {
      const rows = after === null ? first.all(query.status, query.status, query.q, query.q, limit) : next.all(query.status, query.status, query.q, query.q, after.key, after.key, after.ref, limit);
      return rows.map(toRow);
    },
    async countDirectory(query) {
      return count.get(query.status, query.status, query.q, query.q)?.n ?? 0;
    },
    async findDirectoryEntry(ref) {
      const row = byRef.get(ref);
      return row === undefined ? null : toRow(row);
    },
    async purgeDue(now) {
      return purge.run(now).changes;
    },
  };
}
