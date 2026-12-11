/**
 * Repositorio SQLite de `email_invitations` (023, Bloque F, T3626; migración 0067). Mismo contrato que PostgreSQL y memoria; solo hashes.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, INV-023-003
 */
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../application/ports/email-invitation.port.ts';
import type { EmailInvitationContextKind, EmailInvitationStatus } from '../../../domain/invitations/email-invitation.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface Row {
  id: string;
  inviter_user_id: string;
  email_hash: string;
  token_hash: string;
  expires_at: string;
  status: string;
  context_kind: string | null;
  context_ref: string | null;
  context_role: string | null;
  created_at: string;
  last_sent_at: string;
  resend_count: number;
  consumed_at: string | null;
  consumed_by_user_id: string | null;
}

const COLUMNS = 'id, inviter_user_id, email_hash, token_hash, expires_at, status, context_kind, context_ref, context_role, created_at, last_sent_at, resend_count, consumed_at, consumed_by_user_id';

export const emailInvitationFromRow = (r: Row): EmailInvitationRecord => ({
  id: r.id,
  inviterUserId: r.inviter_user_id,
  emailHash: r.email_hash,
  tokenHash: r.token_hash,
  expiresAt: r.expires_at,
  status: r.status as EmailInvitationStatus,
  contextKind: r.context_kind as EmailInvitationContextKind | null,
  contextRef: r.context_ref,
  contextRole: r.context_role,
  createdAt: r.created_at,
  lastSentAt: r.last_sent_at,
  resendCount: Number(r.resend_count),
  consumedAt: r.consumed_at,
  consumedByUserId: r.consumed_by_user_id,
});

export function sqliteEmailInvitationRepository(db: SqliteDatabase): EmailInvitationRepositoryPort {
  const insert = db.prepare(`INSERT INTO email_invitations (${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const byId = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE id = ?`);
  const byToken = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE token_hash = ?`);
  const pending = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE inviter_user_id = ? AND status = 'PENDING' ORDER BY created_at DESC, id DESC`);
  const active = db.prepare<[string, string], { c: number }>("SELECT COUNT(*) AS c FROM email_invitations WHERE inviter_user_id = ? AND status = 'PENDING' AND expires_at > ?");
  const dup = db.prepare<[string, string, string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE inviter_user_id = ? AND email_hash = ? AND status = 'PENDING' AND expires_at > ? LIMIT 1`);
  const rotate = db.prepare("UPDATE email_invitations SET token_hash = ?, expires_at = ?, last_sent_at = ?, resend_count = resend_count + 1 WHERE id = ? AND status = 'PENDING'");
  const revoke = db.prepare("UPDATE email_invitations SET status = 'REVOKED' WHERE id = ? AND status = 'PENDING'");
  const consume = db.prepare("UPDATE email_invitations SET status = 'CONSUMED', consumed_at = ?, consumed_by_user_id = ? WHERE id = ? AND status = 'PENDING' AND expires_at > ?");
  const revokeAll = db.prepare("UPDATE email_invitations SET status = 'REVOKED' WHERE inviter_user_id = ? AND status = 'PENDING'");
  const purge = db.prepare("DELETE FROM email_invitations WHERE id IN (SELECT id FROM email_invitations WHERE created_at <= ? AND (status <> 'PENDING' OR expires_at <= ?) ORDER BY created_at ASC, id ASC LIMIT ?)");
  return {
    async insert(r) {
      insert.run(r.id, r.inviterUserId, r.emailHash, r.tokenHash, r.expiresAt, r.status, r.contextKind, r.contextRef, r.contextRole, r.createdAt, r.lastSentAt, r.resendCount, r.consumedAt, r.consumedByUserId);
    },
    async findById(id) {
      const row = byId.get(id);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async findByTokenHash(tokenHash) {
      const row = byToken.get(tokenHash);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async listPendingByInviter(inviterUserId) {
      return pending.all(inviterUserId).map(emailInvitationFromRow);
    },
    async countActiveByInviter(inviterUserId, now) {
      return Number(active.get(inviterUserId, now)?.c ?? 0);
    },
    async findActiveByInviterAndEmail(inviterUserId, emailHash, now) {
      const row = dup.get(inviterUserId, emailHash, now);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async rotateToken(id, tokenHash, expiresAt, sentAt) {
      return Number(rotate.run(tokenHash, expiresAt, sentAt, id).changes) === 1;
    },
    async revoke(id) {
      return Number(revoke.run(id).changes) === 1;
    },
    async consume(id, consumedByUserId, now) {
      return Number(consume.run(now, consumedByUserId, id, now).changes) === 1;
    },
    async revokePendingByInviter(inviterUserId) {
      return Number(revokeAll.run(inviterUserId).changes);
    },
    async listInvitersOfConsumers(userIds) {
      if (userIds.length === 0) return [];
      const marks = userIds.map(() => '?').join(', ');
      const rows = db.prepare<string[], { consumed_by_user_id: string; inviter_user_id: string }>(`SELECT consumed_by_user_id, inviter_user_id FROM email_invitations WHERE status = 'CONSUMED' AND consumed_by_user_id IN (${marks})`).all(...userIds);
      return rows.map((r) => ({ consumedByUserId: r.consumed_by_user_id, inviterUserId: r.inviter_user_id }));
    },
    async purgeBefore(cutoff, limit) {
      return Number(purge.run(cutoff, cutoff, limit).changes);
    },
  };
}
