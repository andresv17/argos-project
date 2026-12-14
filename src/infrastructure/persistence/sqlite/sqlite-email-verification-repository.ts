/**
 * Repositorio SQLite de `email_verification_tokens` (023, Bloque F, T3810; migración 0069). Mismo contrato que PostgreSQL y memoria; solo hashes.
 *
 * @implements REQ-AUT23-010, INV-023-003
 */
import type { EmailVerificationRecord, EmailVerificationRepositoryPort } from '../../../application/ports/email-verification.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface Row {
  id: string;
  user_id: string;
  email_hash: string;
  email_hash_version: number;
  token_hash: string;
  created_at: string;
  expires_at: string;
  consumed_at: string | null;
}
const COLUMNS = 'id, user_id, email_hash, email_hash_version, token_hash, created_at, expires_at, consumed_at';
const fromRow = (r: Row): EmailVerificationRecord => ({ id: r.id, userId: r.user_id, emailHash: r.email_hash, emailHashVersion: Number(r.email_hash_version), tokenHash: r.token_hash, createdAt: r.created_at, expiresAt: r.expires_at, consumedAt: r.consumed_at });

export function sqliteEmailVerificationRepository(db: SqliteDatabase): EmailVerificationRepositoryPort {
  const insert = db.prepare(`INSERT INTO email_verification_tokens (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  const byToken = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_verification_tokens WHERE token_hash = ?`);
  const invalidate = db.prepare('UPDATE email_verification_tokens SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL');
  const consume = db.prepare('UPDATE email_verification_tokens SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ?');
  const any = db.prepare<[string], { n: number }>('SELECT COUNT(*) AS n FROM email_verification_tokens WHERE user_id = ?');
  const latest = db.prepare<[string], { at: string | null }>('SELECT MAX(created_at) AS at FROM email_verification_tokens WHERE user_id = ?');
  const purge = db.prepare(`DELETE FROM email_verification_tokens WHERE id IN (SELECT t.id FROM email_verification_tokens t WHERE t.created_at <= ? AND (t.consumed_at IS NOT NULL OR t.expires_at <= ?) AND NOT EXISTS (SELECT 1 FROM users u WHERE u.id = t.user_id AND u.account_status = 'PENDING') ORDER BY t.created_at ASC, t.id ASC LIMIT ?)`);
  return {
    async insert(r) {
      insert.run(r.id, r.userId, r.emailHash, r.emailHashVersion, r.tokenHash, r.createdAt, r.expiresAt, r.consumedAt);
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
    async retireOtherKeyVersions(currentVersion, now, keepVersion = currentVersion) {
      return Number(db.prepare('UPDATE email_verification_tokens SET consumed_at = ? WHERE consumed_at IS NULL AND email_hash_version <> ? AND email_hash_version <> ?').run(now, currentVersion, keepVersion).changes);
    },
    async hasAny(userId) {
      return Number(any.get(userId)?.n ?? 0) > 0;
    },
    async latestCreatedAt(userId) {
      return latest.get(userId)?.at ?? null;
    },
    async purgeBefore(cutoff, limit) {
      return Number(purge.run(cutoff, cutoff, limit).changes);
    },
  };
}
