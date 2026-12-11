/**
 * Repositorio SQLite de `password_reset_tokens` (023, Bloque F, R1, T3738; migración 0073). Mismo contrato que PostgreSQL y memoria; solo el hash del token.
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-013
 */
import type { PasswordResetRecord, PasswordResetRepositoryPort } from '../../../application/ports/password-reset.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface Row {
  id: string;
  user_id: string;
  token_hash: string;
  created_at: string;
  expires_at: string;
  consumed_at: string | null;
}
const COLUMNS = 'id, user_id, token_hash, created_at, expires_at, consumed_at';
const fromRow = (r: Row): PasswordResetRecord => ({ id: r.id, userId: r.user_id, tokenHash: r.token_hash, createdAt: r.created_at, expiresAt: r.expires_at, consumedAt: r.consumed_at });

export function sqlitePasswordResetRepository(db: SqliteDatabase): PasswordResetRepositoryPort {
  const insert = db.prepare(`INSERT INTO password_reset_tokens (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?)`);
  const byToken = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM password_reset_tokens WHERE token_hash = ?`);
  const invalidate = db.prepare('UPDATE password_reset_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL');
  const consume = db.prepare('UPDATE password_reset_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ?');
  const purge = db.prepare('DELETE FROM password_reset_tokens WHERE id IN (SELECT id FROM password_reset_tokens WHERE created_at <= ? AND (consumed_at IS NOT NULL OR expires_at <= ?) ORDER BY created_at ASC, id ASC LIMIT ?)');
  return {
    async insert(r) {
      insert.run(r.id, r.userId, r.tokenHash, r.createdAt, r.expiresAt, r.consumedAt);
    },
    async findByTokenHash(tokenHash) {
      const row = byToken.get(tokenHash);
      return row === undefined ? null : fromRow(row);
    },
    async invalidateForUser(userId, now) {
      return Number(invalidate.run(now, userId).changes);
    },
    async consume(id, now) {
      return Number(consume.run(now, id, now).changes) === 1;
    },
    async purgeBefore(cutoff, limit) {
      return Number(purge.run(cutoff, cutoff, limit).changes);
    },
  };
}
