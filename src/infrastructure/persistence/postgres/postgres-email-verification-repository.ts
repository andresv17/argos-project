/**
 * Repositorio PostgreSQL de `email_verification_tokens` (023, Bloque F, T3810; migración 0065). Mismo contrato que SQLite y memoria; solo hashes.
 *
 * @implements REQ-AUT23-010, INV-023-003
 */
import type { EmailVerificationRecord, EmailVerificationRepositoryPort } from '../../../application/ports/email-verification.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

const COLUMNS = 'id, user_id, email_hash, email_hash_version, token_hash, created_at, expires_at, consumed_at';
const fromRow = (r: Record<string, unknown>): EmailVerificationRecord => ({
  id: String(r['id']),
  userId: String(r['user_id']),
  emailHash: String(r['email_hash']),
  emailHashVersion: Number(r['email_hash_version']),
  tokenHash: String(r['token_hash']),
  createdAt: String(r['created_at']),
  expiresAt: String(r['expires_at']),
  consumedAt: (r['consumed_at'] ?? null) as string | null,
});

export function postgresEmailVerificationRepository(client: PoolClientLike): EmailVerificationRepositoryPort {
  return {
    async insert(r) {
      await client.query(`INSERT INTO email_verification_tokens (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`, [r.id, r.userId, r.emailHash, r.emailHashVersion, r.tokenHash, r.createdAt, r.expiresAt, r.consumedAt]);
    },
    async findByTokenHash(tokenHash) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM email_verification_tokens WHERE token_hash = $1`, [tokenHash]);
      return rows[0] === undefined ? null : fromRow(rows[0] as Record<string, unknown>);
    },
    async invalidateForUser(userId, now) {
      const result = await client.query('UPDATE email_verification_tokens SET consumed_at = $1 WHERE user_id = $2 AND consumed_at IS NULL', [now, userId]);
      return result.rowCount ?? 0;
    },
    async consume(id, now) {
      const result = await client.query('UPDATE email_verification_tokens SET consumed_at = $1 WHERE id = $2 AND consumed_at IS NULL AND expires_at > $1', [now, id]);
      return (result.rowCount ?? 0) === 1;
    },
    async retireOtherKeyVersions(currentVersion, now, keepVersion = currentVersion) {
      const result = await client.query('UPDATE email_verification_tokens SET consumed_at = $1 WHERE consumed_at IS NULL AND email_hash_version <> $2 AND email_hash_version <> $3', [now, currentVersion, keepVersion]);
      return result.rowCount ?? 0;
    },
    async hasAny(userId) {
      const { rows } = await client.query('SELECT COUNT(*) AS n FROM email_verification_tokens WHERE user_id = $1', [userId]);
      return Number(rows[0]?.['n'] ?? 0) > 0;
    },
    async latestCreatedAt(userId) {
      const { rows } = await client.query('SELECT MAX(created_at) AS at FROM email_verification_tokens WHERE user_id = $1', [userId]);
      const at = rows[0]?.['at'];
      return at === null || at === undefined ? null : String(at);
    },
    async purgeBefore(cutoff, limit) {
      const result = await client.query(`DELETE FROM email_verification_tokens WHERE id IN (SELECT t.id FROM email_verification_tokens t WHERE t.created_at <= $1 AND (t.consumed_at IS NOT NULL OR t.expires_at <= $1) AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.user_id AND u.account_status = 'PENDING') ORDER BY created_at ASC, id ASC LIMIT $2)`, [cutoff, limit]);
      return result.rowCount ?? 0;
    },
  };
}
