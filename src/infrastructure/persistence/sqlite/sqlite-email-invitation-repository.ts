/**
 * Repositorio SQLite de `email_invitations` (023, Bloque F, T3626; migraciones 0067, 0070 y 0080). Mismo contrato que PostgreSQL y memoria; hashes y, solo mientras PENDING, el correo cifrado en columnas que `COLUMNS` NO incluye (M-3).
 *
 * @implements REQ-INV23-003, REQ-INV23-005, REQ-INV23-008, REQ-INV23-010, INV-023-003
 */
import type { EmailInvitationRecord, EmailInvitationRepositoryPort, SealedInvitation } from '../../../application/ports/email-invitation.port.ts';
import type { EmailInvitationContextKind, EmailInvitationStatus } from '../../../domain/invitations/email-invitation.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface Row {
  id: string;
  inviter_user_id: string;
  email_hash: string;
  email_hash_version: number;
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

/** M-3: NUNCA incluye `email_ciphertext` ni `email_key_version`; solo los metodos dedicados las tocan. */
const COLUMNS = 'id, inviter_user_id, email_hash, email_hash_version, token_hash, expires_at, status, context_kind, context_ref, context_role, created_at, last_sent_at, resend_count, consumed_at, consumed_by_user_id';
const ZERO_HASH = '0'.repeat(64);

interface SealedRow {
  id: string;
  inviter_user_id: string;
  expires_at: string;
  created_at: string;
  email_ciphertext: Uint8Array;
  email_key_version: number;
}

const sealedFromRow = (r: SealedRow): SealedInvitation => ({
  id: r.id,
  inviterUserId: r.inviter_user_id,
  expiresAt: r.expires_at,
  createdAt: r.created_at,
  sealed: { ciphertext: new Uint8Array(r.email_ciphertext), keyVersion: Number(r.email_key_version) },
});

export const emailInvitationFromRow = (r: Row): EmailInvitationRecord => ({
  id: r.id,
  inviterUserId: r.inviter_user_id,
  emailHash: r.email_hash,
  emailHashVersion: Number(r.email_hash_version),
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
  const insert = db.prepare(`INSERT INTO email_invitations (${COLUMNS}, email_ciphertext, email_key_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const byId = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE id = ?`);
  const byToken = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE token_hash = ?`);
  const byConsumer = db.prepare<[string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE consumed_by_user_id = ? AND status = 'CONSUMED' ORDER BY consumed_at DESC, id DESC LIMIT 1`);
  const sealedList = db.prepare<[string, string], SealedRow>("SELECT id, inviter_user_id, expires_at, created_at, email_ciphertext, email_key_version FROM email_invitations WHERE inviter_user_id = ? AND status = 'PENDING' AND expires_at > ? AND email_ciphertext IS NOT NULL ORDER BY created_at DESC, id DESC");
  const rewrite = db.prepare("UPDATE email_invitations SET email_ciphertext = ?, email_key_version = ? WHERE id = ? AND status = 'PENDING' AND email_key_version = ?");
  const expireDue = db.prepare("UPDATE email_invitations SET status = 'EXPIRED', email_ciphertext = NULL, email_key_version = NULL WHERE status = 'PENDING' AND expires_at <= ?");
  const active = db.prepare<[string, string], { c: number }>("SELECT COUNT(*) AS c FROM email_invitations WHERE inviter_user_id = ? AND status = 'PENDING' AND expires_at > ?");
  const dup = db.prepare<[string, string, string], Row>(`SELECT ${COLUMNS} FROM email_invitations WHERE inviter_user_id = ? AND email_hash = ? AND status = 'PENDING' AND expires_at > ? LIMIT 1`);
  const rotate = db.prepare("UPDATE email_invitations SET token_hash = ?, expires_at = ?, last_sent_at = ?, resend_count = resend_count + 1 WHERE id = ? AND status = 'PENDING'");
  const rotateSealed = db.prepare("UPDATE email_invitations SET token_hash = ?, expires_at = ?, last_sent_at = ?, resend_count = resend_count + 1, email_ciphertext = ?, email_key_version = ? WHERE id = ? AND status = 'PENDING'");
  const revoke = db.prepare("UPDATE email_invitations SET status = 'REVOKED', email_ciphertext = NULL, email_key_version = NULL WHERE id = ? AND status = 'PENDING'");
  const consume = db.prepare("UPDATE email_invitations SET status = 'CONSUMED', consumed_at = ?, consumed_by_user_id = ?, email_ciphertext = NULL, email_key_version = NULL WHERE id = ? AND status = 'PENDING' AND expires_at > ?");
  const revokeAll = db.prepare("UPDATE email_invitations SET status = 'REVOKED', email_ciphertext = NULL, email_key_version = NULL WHERE inviter_user_id = ? AND status = 'PENDING'");
  const anonymize = db.prepare(
    `UPDATE email_invitations SET status = CASE WHEN status = 'PENDING' AND inviter_user_id = @u THEN 'REVOKED' ELSE status END,
       inviter_user_id = CASE WHEN inviter_user_id = @u THEN @p ELSE inviter_user_id END,
       consumed_by_user_id = CASE WHEN consumed_by_user_id = @u THEN NULL ELSE consumed_by_user_id END,
       email_ciphertext = CASE WHEN status = 'PENDING' AND inviter_user_id = @u THEN NULL ELSE email_ciphertext END,
       email_key_version = CASE WHEN status = 'PENDING' AND inviter_user_id = @u THEN NULL ELSE email_key_version END,
       email_hash = @z
     WHERE inviter_user_id = @u OR consumed_by_user_id = @u`,
  );
  const retire = db.prepare("UPDATE email_invitations SET status = 'REVOKED', email_ciphertext = NULL, email_key_version = NULL WHERE status = 'PENDING' AND email_hash_version <> ? AND email_hash_version <> ?");
  const purge = db.prepare(
    `DELETE FROM email_invitations WHERE id IN (
       SELECT i.id FROM email_invitations i WHERE i.expires_at <= ?
         AND NOT (i.status = 'CONSUMED' AND EXISTS (SELECT 1 FROM users u WHERE u.id = i.consumed_by_user_id AND u.account_status = 'PENDING'))
       ORDER BY i.expires_at ASC, i.id ASC LIMIT ?)`,
  );
  return {
    async insert(r, sealed) {
      insert.run(r.id, r.inviterUserId, r.emailHash, r.emailHashVersion, r.tokenHash, r.expiresAt, r.status, r.contextKind, r.contextRef, r.contextRole, r.createdAt, r.lastSentAt, r.resendCount, r.consumedAt, r.consumedByUserId, sealed === null ? null : Buffer.from(sealed.ciphertext), sealed === null ? null : sealed.keyVersion);
    },
    async findById(id) {
      const row = byId.get(id);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async findByTokenHash(tokenHash) {
      const row = byToken.get(tokenHash);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async findByConsumer(consumedByUserId) {
      const row = byConsumer.get(consumedByUserId);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async listPendingSealedByInviter(inviterUserId, now) {
      return sealedList.all(inviterUserId, now).map(sealedFromRow);
    },
    async rewriteSealed(id, fromKeyVersion, sealed) {
      return Number(rewrite.run(Buffer.from(sealed.ciphertext), sealed.keyVersion, id, fromKeyVersion).changes) === 1;
    },
    async expireDue(now) {
      return Number(expireDue.run(now).changes);
    },
    async countActiveByInviter(inviterUserId, now) {
      return Number(active.get(inviterUserId, now)?.c ?? 0);
    },
    async findActiveByInviterAndEmail(inviterUserId, emailHash, now) {
      const row = dup.get(inviterUserId, emailHash, now);
      return row === undefined ? null : emailInvitationFromRow(row);
    },
    async rotateToken(id, tokenHash, expiresAt, sentAt, sealed) {
      if (sealed === null) return Number(rotate.run(tokenHash, expiresAt, sentAt, id).changes) === 1;
      return Number(rotateSealed.run(tokenHash, expiresAt, sentAt, Buffer.from(sealed.ciphertext), sealed.keyVersion, id).changes) === 1;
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
    async anonymizeForUser(userId, pseudonym) {
      return Number(anonymize.run({ u: userId, p: pseudonym, z: ZERO_HASH }).changes);
    },
    async retireOtherKeyVersions(currentVersion, keepVersion = currentVersion) {
      return Number(retire.run(currentVersion, keepVersion).changes);
    },
    async listInvitersOfConsumers(userIds) {
      if (userIds.length === 0) return [];
      const marks = userIds.map(() => '?').join(', ');
      const rows = db.prepare<string[], { consumed_by_user_id: string; inviter_user_id: string }>(`SELECT consumed_by_user_id, inviter_user_id FROM email_invitations WHERE status = 'CONSUMED' AND consumed_by_user_id IN (${marks})`).all(...userIds);
      return rows.map((r) => ({ consumedByUserId: r.consumed_by_user_id, inviterUserId: r.inviter_user_id }));
    },
    async purgeBefore(cutoff, limit) {
      return Number(purge.run(cutoff, limit).changes);
    },
  };
}
