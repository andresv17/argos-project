/**
 * Repositorio PostgreSQL de `password_reset_tokens` (023, Bloque F, R1, T3738; migración 0069). Mismo contrato que SQLite y memoria; solo el hash del token.
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-013
 */
import type { PasswordResetRecord, PasswordResetRepositoryPort } from '../../../application/ports/password-reset.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

const COLUMNS = 'id, user_id, token_hash, created_at, expires_at, consumed_at';
const fromRow = (r: Record<string, unknown>): PasswordResetRecord => ({
  id: String(r['id']),
  userId: String(r['user_id']),
  tokenHash: String(r['token_hash']),
  createdAt: String(r['created_at']),
  expiresAt: String(r['expires_at']),
  consumedAt: (r['consumed_at'] ?? null) as string | null,
});

export function postgresPasswordResetRepository(client: PoolClientLike): PasswordResetRepositoryPort {
  return {
    async insert(r) {
      await client.query(`INSERT INTO password_reset_tokens (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6)`, [r.id, r.userId, r.tokenHash, r.createdAt, r.expiresAt, r.consumedAt]);
    },
    async findByTokenHash(tokenHash) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM password_reset_tokens WHERE token_hash = $1`, [tokenHash]);
      return rows[0] === undefined ? null : fromRow(rows[0] as Record<string, unknown>);
    },
    async invalidateForUser(userId, now) {
      const result = await client.query('UPDATE password_reset_tokens SET consumed_at = $1 WHERE user_id = $2 AND consumed_at IS NULL', [now, userId]);
      return result.rowCount ?? 0;
    },
    async consume(id, now) {
      const result = await client.query('UPDATE password_reset_tokens SET consumed_at = $1 WHERE id = $2 AND consumed_at IS NULL AND expires_at > $1', [now, id]);
      return (result.rowCount ?? 0) === 1;
    },
    async purgeBefore(cutoff, limit) {
      const result = await client.query('DELETE FROM password_reset_tokens WHERE id IN (SELECT id FROM password_reset_tokens WHERE created_at <= $1 AND (consumed_at IS NOT NULL OR expires_at <= $1) ORDER BY created_at ASC, id ASC LIMIT $2)', [cutoff, limit]);
      return result.rowCount ?? 0;
    },
  };
}
