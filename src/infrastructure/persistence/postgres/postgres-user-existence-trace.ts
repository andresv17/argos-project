/**
 * Traza de usuarios y directorio de /admin en PostgreSQL (023, Bloque C, #164; migración 0059), con paridad con SQLite (0063) y memoria. SQL parametrizado `$n`, sin interpolación.
 * NO VERIFICADO EN VIVO contra PostgreSQL (solo con `TEST_DATABASE_URL`). Sin correo, fecha de nacimiento ni edad (INV-023-001).
 *
 * @implements REQ-USR23-001, REQ-USR23-004, REQ-USR23-005, REQ-USR23-006, REQ-USR23-013, INV-023-002, REQ-PG-002, INV-ARCH-005
 */
import type { AcceptedRecord, DirectoryRow, UserExistenceTraceRepository } from '../../../application/ports/user-existence-trace.port.ts';
import { usernameKeyOf, type DeactivationReason, type DeletionChannel } from '../../../domain/account/user-existence-trace.ts';
import type { PoolClientLike } from './postgres-database.ts';

const DIRECTORY = `WITH d AS (
  SELECT id AS ref, username, lower(username) AS k, 'ACTIVE'::text AS status, data->>'createdAt' AS requested_at, decided_at AS accepted_at, NULL::text AS removed_at, NULL::text AS channel, NULL::text AS reason FROM users WHERE account_status = 'ACTIVE'
  UNION ALL
  SELECT id, username_pseudonym, username_key, 'INACTIVE'::text, requested_at, accepted_at, removed_at, deletion_channel, deletion_reason FROM user_existence_trace WHERE removed_at IS NOT NULL
)`;

const toRow = (r: Record<string, unknown>): DirectoryRow => ({
  ref: String(r['ref']),
  username: String(r['username']),
  usernameKey: String(r['k']),
  status: r['status'] === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
  requestedAt: String(r['requested_at']),
  acceptedAt: r['accepted_at'] === null || r['accepted_at'] === undefined ? null : String(r['accepted_at']),
  deletedAt: r['removed_at'] === null || r['removed_at'] === undefined ? null : String(r['removed_at']),
  deletionChannel: r['channel'] === null || r['channel'] === undefined ? null : (String(r['channel']) as DeletionChannel),
  deletionReason: r['reason'] === null || r['reason'] === undefined ? null : (String(r['reason']) as DeactivationReason),
});

export function postgresUserExistenceTraceRepository(client: PoolClientLike): UserExistenceTraceRepository {
  return {
    async recordAcceptance(row) {
      await client.query('INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (username_key) WHERE removed_at IS NULL DO NOTHING', [row.id, row.username, usernameKeyOf(row.username), row.requestedAt, row.acceptedAt]);
    },
    async recordDeletion(row) {
      const key = usernameKeyOf(row.username);
      const done = await client.query('UPDATE user_existence_trace SET removed_at = $1, deletion_channel = $2, deletion_reason = $3, reserved_until = $4, purge_after = $5, accepted_at = COALESCE(accepted_at, $6) WHERE username_key = $7 AND removed_at IS NULL', [row.deletedAt, row.channel, row.reason, row.reservedUntil, row.purgeAfter, row.acceptedAt, key]);
      if ((done.rowCount ?? 0) === 1) return;
      await client.query(
        'INSERT INTO user_existence_trace (id, username_pseudonym, username_key, requested_at, accepted_at, removed_at, deletion_channel, deletion_reason, reserved_until, purge_after) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (username_key) WHERE removed_at IS NULL DO NOTHING',
        [row.id, row.username, key, row.requestedAt, row.acceptedAt, row.deletedAt, row.channel, row.reason, row.reservedUntil, row.purgeAfter],
      );
    },
    async isUsernameReserved(usernameKey, now) {
      const { rows } = await client.query('SELECT 1 AS n FROM user_existence_trace WHERE username_key = $1 AND removed_at IS NOT NULL AND reserved_until > $2 LIMIT 1', [usernameKey, now]);
      return rows[0] !== undefined;
    },
    async listAccepted(limit): Promise<AcceptedRecord[]> {
      const { rows } = await client.query('SELECT username_pseudonym, requested_at, accepted_at FROM user_existence_trace WHERE accepted_at IS NOT NULL ORDER BY accepted_at DESC, id DESC LIMIT $1', [limit]);
      return rows.map((r) => ({ username: String(r['username_pseudonym']), requestedAt: String(r['requested_at']), acceptedAt: String(r['accepted_at']) }));
    },
    async listDirectory(query, after, limit) {
      const filter = "($1 = 'ALL' OR status = $1) AND ($2 = '' OR strpos(k, $2) > 0)";
      if (after === null) return (await client.query(`${DIRECTORY} SELECT * FROM d WHERE ${filter} ORDER BY k, ref LIMIT $3`, [query.status, query.q, limit])).rows.map(toRow);
      return (await client.query(`${DIRECTORY} SELECT * FROM d WHERE ${filter} AND (k > $3 OR (k = $3 AND ref > $4)) ORDER BY k, ref LIMIT $5`, [query.status, query.q, after.key, after.ref, limit])).rows.map(toRow);
    },
    async countDirectory(query) {
      const { rows } = await client.query(`${DIRECTORY} SELECT COUNT(*) AS n FROM d WHERE ($1 = 'ALL' OR status = $1) AND ($2 = '' OR strpos(k, $2) > 0)`, [query.status, query.q]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async findDirectoryEntry(ref) {
      const { rows } = await client.query(`${DIRECTORY} SELECT * FROM d WHERE ref = $1`, [ref]);
      return rows[0] === undefined ? null : toRow(rows[0]);
    },
    async purgeDue(now) {
      const result = await client.query('DELETE FROM user_existence_trace WHERE purge_after IS NOT NULL AND purge_after <= $1', [now]);
      return result.rowCount ?? 0;
    },
  };
}
