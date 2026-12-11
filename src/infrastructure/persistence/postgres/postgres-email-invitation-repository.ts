/**
 * Repositorio PostgreSQL de `email_invitations` (023, Bloque F, T3626; migraciones 0063 y 0066). Mismo contrato que SQLite y memoria; solo hashes.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, REQ-INV23-008, REQ-INV23-010, INV-023-003
 */
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../application/ports/email-invitation.port.ts';
import type { EmailInvitationContextKind, EmailInvitationStatus } from '../../../domain/invitations/email-invitation.ts';
import type { PoolClientLike } from './postgres-database.ts';

const COLUMNS = 'id, inviter_user_id, email_hash, email_hash_version, token_hash, expires_at, status, context_kind, context_ref, context_role, created_at, last_sent_at, resend_count, consumed_at, consumed_by_user_id';
const ZERO_HASH = '0'.repeat(64);

const fromRow = (r: Record<string, unknown>): EmailInvitationRecord => ({
  id: String(r['id']),
  inviterUserId: String(r['inviter_user_id']),
  emailHash: String(r['email_hash']),
  emailHashVersion: Number(r['email_hash_version']),
  tokenHash: String(r['token_hash']),
  expiresAt: String(r['expires_at']),
  status: String(r['status']) as EmailInvitationStatus,
  contextKind: (r['context_kind'] ?? null) as EmailInvitationContextKind | null,
  contextRef: (r['context_ref'] ?? null) as string | null,
  contextRole: (r['context_role'] ?? null) as string | null,
  createdAt: String(r['created_at']),
  lastSentAt: String(r['last_sent_at']),
  resendCount: Number(r['resend_count']),
  consumedAt: (r['consumed_at'] ?? null) as string | null,
  consumedByUserId: (r['consumed_by_user_id'] ?? null) as string | null,
});

export function postgresEmailInvitationRepository(client: PoolClientLike): EmailInvitationRepositoryPort {
  const one = async (sql: string, params: unknown[]): Promise<EmailInvitationRecord | null> => {
    const { rows } = await client.query(sql, params);
    return rows[0] === undefined ? null : fromRow(rows[0] as Record<string, unknown>);
  };
  return {
    async insert(r) {
      await client.query(`INSERT INTO email_invitations (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`, [
        r.id, r.inviterUserId, r.emailHash, r.emailHashVersion, r.tokenHash, r.expiresAt, r.status, r.contextKind, r.contextRef, r.contextRole, r.createdAt, r.lastSentAt, r.resendCount, r.consumedAt, r.consumedByUserId,
      ]);
    },
    findById: (id) => one(`SELECT ${COLUMNS} FROM email_invitations WHERE id = $1`, [id]),
    findByTokenHash: (tokenHash) => one(`SELECT ${COLUMNS} FROM email_invitations WHERE token_hash = $1`, [tokenHash]),
    findByConsumer: (consumedByUserId) => one(`SELECT ${COLUMNS} FROM email_invitations WHERE consumed_by_user_id = $1 AND status = 'CONSUMED' ORDER BY consumed_at DESC, id DESC LIMIT 1`, [consumedByUserId]),
    async listPendingByInviter(inviterUserId) {
      const { rows } = await client.query(`SELECT ${COLUMNS} FROM email_invitations WHERE inviter_user_id = $1 AND status = 'PENDING' ORDER BY created_at DESC, id DESC`, [inviterUserId]);
      return rows.map((r: Record<string, unknown>) => fromRow(r));
    },
    async countActiveByInviter(inviterUserId, now) {
      const { rows } = await client.query("SELECT COUNT(*) AS c FROM email_invitations WHERE inviter_user_id = $1 AND status = 'PENDING' AND expires_at > $2", [inviterUserId, now]);
      return Number(rows[0]?.['c'] ?? 0);
    },
    findActiveByInviterAndEmail: (inviterUserId, emailHash, now) =>
      one(`SELECT ${COLUMNS} FROM email_invitations WHERE inviter_user_id = $1 AND email_hash = $2 AND status = 'PENDING' AND expires_at > $3 LIMIT 1`, [inviterUserId, emailHash, now]),
    async rotateToken(id, tokenHash, expiresAt, sentAt) {
      const result = await client.query("UPDATE email_invitations SET token_hash = $1, expires_at = $2, last_sent_at = $3, resend_count = resend_count + 1 WHERE id = $4 AND status = 'PENDING'", [tokenHash, expiresAt, sentAt, id]);
      return (result.rowCount ?? 0) === 1;
    },
    async revoke(id) {
      const result = await client.query("UPDATE email_invitations SET status = 'REVOKED' WHERE id = $1 AND status = 'PENDING'", [id]);
      return (result.rowCount ?? 0) === 1;
    },
    async consume(id, consumedByUserId, now) {
      const result = await client.query("UPDATE email_invitations SET status = 'CONSUMED', consumed_at = $1, consumed_by_user_id = $2 WHERE id = $3 AND status = 'PENDING' AND expires_at > $1", [now, consumedByUserId, id]);
      return (result.rowCount ?? 0) === 1;
    },
    async revokePendingByInviter(inviterUserId) {
      const result = await client.query("UPDATE email_invitations SET status = 'REVOKED' WHERE inviter_user_id = $1 AND status = 'PENDING'", [inviterUserId]);
      return result.rowCount ?? 0;
    },
    async anonymizeForUser(userId, pseudonym) {
      const result = await client.query(
        `UPDATE email_invitations SET status = CASE WHEN status = 'PENDING' AND inviter_user_id = $1 THEN 'REVOKED' ELSE status END,
           inviter_user_id = CASE WHEN inviter_user_id = $1 THEN $2 ELSE inviter_user_id END,
           consumed_by_user_id = CASE WHEN consumed_by_user_id = $1 THEN NULL ELSE consumed_by_user_id END,
           email_hash = $3
         WHERE inviter_user_id = $1 OR consumed_by_user_id = $1`,
        [userId, pseudonym, ZERO_HASH],
      );
      return result.rowCount ?? 0;
    },
    async retireOtherKeyVersions(currentVersion) {
      const result = await client.query("UPDATE email_invitations SET status = 'REVOKED' WHERE status = 'PENDING' AND email_hash_version <> $1", [currentVersion]);
      return result.rowCount ?? 0;
    },
    async listInvitersOfConsumers(userIds) {
      if (userIds.length === 0) return [];
      const { rows } = await client.query("SELECT consumed_by_user_id, inviter_user_id FROM email_invitations WHERE status = 'CONSUMED' AND consumed_by_user_id = ANY($1::text[])", [userIds]);
      return rows.map((r: Record<string, unknown>) => ({ consumedByUserId: String(r['consumed_by_user_id']), inviterUserId: String(r['inviter_user_id']) }));
    },
    async purgeBefore(cutoff, limit) {
      const result = await client.query(
        `DELETE FROM email_invitations WHERE id IN (
           SELECT i.id FROM email_invitations i WHERE i.expires_at <= $1
             AND NOT (i.status = 'CONSUMED' AND EXISTS (SELECT 1 FROM users u WHERE u.id = i.consumed_by_user_id AND u.account_status = 'PENDING'))
           ORDER BY i.expires_at ASC, i.id ASC LIMIT $2)`,
        [cutoff, limit],
      );
      return result.rowCount ?? 0;
    },
  };
}
