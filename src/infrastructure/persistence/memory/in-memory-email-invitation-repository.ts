/**
 * Repositorio en memoria de `email_invitations` (023, Bloque F, T3626): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, INV-023-003
 */
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../application/ports/email-invitation.port.ts';

export interface EmailInvitationMemoryState {
  emailInvitations?: EmailInvitationRecord[] | undefined;
}

export function memoryEmailInvitationRepository(state: EmailInvitationMemoryState): EmailInvitationRepositoryPort {
  const rows = (): EmailInvitationRecord[] => (state.emailInvitations ??= []);
  const replace = (id: string, change: (row: EmailInvitationRecord) => EmailInvitationRecord): void => {
    state.emailInvitations = rows().map((row) => (row.id === id ? change(row) : row));
  };
  return {
    async insert(record) {
      if (rows().some((r) => r.id === record.id || r.tokenHash === record.tokenHash)) throw new Error('UNIQUE constraint failed: email_invitations');
      state.emailInvitations = [...rows(), { ...record }];
    },
    async findById(id) {
      return rows().find((r) => r.id === id) ?? null;
    },
    async findByTokenHash(tokenHash) {
      return rows().find((r) => r.tokenHash === tokenHash) ?? null;
    },
    async findByConsumer(consumedByUserId) {
      return rows().filter((r) => r.status === 'CONSUMED' && r.consumedByUserId === consumedByUserId).sort((a, b) => ((a.consumedAt ?? '') < (b.consumedAt ?? '') ? 1 : -1))[0] ?? null;
    },
    async anonymizeForUser(userId, pseudonym) {
      let touched = 0;
      state.emailInvitations = rows().map((r) => {
        if (r.inviterUserId !== userId && r.consumedByUserId !== userId) return r;
        touched += 1;
        return { ...r, status: r.status === 'PENDING' && r.inviterUserId === userId ? ('REVOKED' as const) : r.status, inviterUserId: r.inviterUserId === userId ? pseudonym : r.inviterUserId, consumedByUserId: r.consumedByUserId === userId ? null : r.consumedByUserId, emailHash: '0'.repeat(64) };
      });
      return touched;
    },
    async retireOtherKeyVersions(currentVersion) {
      const hit = rows().filter((r) => r.status === 'PENDING' && r.emailHashVersion !== currentVersion).map((r) => r.id);
      state.emailInvitations = rows().map((r) => (hit.includes(r.id) ? { ...r, status: 'REVOKED' as const } : r));
      return hit.length;
    },
    async listPendingByInviter(inviterUserId) {
      return rows()
        .filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING')
        .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1));
    },
    async countActiveByInviter(inviterUserId, now) {
      return rows().filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING' && r.expiresAt > now).length;
    },
    async findActiveByInviterAndEmail(inviterUserId, emailHash, now) {
      return rows().find((r) => r.inviterUserId === inviterUserId && r.emailHash === emailHash && r.status === 'PENDING' && r.expiresAt > now) ?? null;
    },
    async rotateToken(id, tokenHash, expiresAt, sentAt) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING') return false;
      replace(id, (r) => ({ ...r, tokenHash, expiresAt, lastSentAt: sentAt, resendCount: r.resendCount + 1 }));
      return true;
    },
    async revoke(id) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING') return false;
      replace(id, (r) => ({ ...r, status: 'REVOKED' }));
      return true;
    },
    async consume(id, consumedByUserId, now) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING' || row.expiresAt <= now) return false;
      replace(id, (r) => ({ ...r, status: 'CONSUMED', consumedAt: now, consumedByUserId }));
      return true;
    },
    async revokePendingByInviter(inviterUserId) {
      const hit = rows().filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING').map((r) => r.id);
      state.emailInvitations = rows().map((r) => (hit.includes(r.id) ? { ...r, status: 'REVOKED' as const } : r));
      return hit.length;
    },
    async listInvitersOfConsumers(userIds) {
      return rows()
        .filter((r) => r.status === 'CONSUMED' && r.consumedByUserId !== null && userIds.includes(r.consumedByUserId))
        .map((r) => ({ consumedByUserId: r.consumedByUserId!, inviterUserId: r.inviterUserId }));
    },
    async purgeBefore(cutoff, limit) {
      // La memoria no ve las cuentas: no puede conservar la invitacion consumida por una cuenta PENDING (SQLite y PostgreSQL si; H-03).
      const doomed = rows()
        .filter((r) => r.expiresAt <= cutoff)
        .sort((a, b) => (a.expiresAt < b.expiresAt ? -1 : 1))
        .slice(0, limit)
        .map((r) => r.id);
      state.emailInvitations = rows().filter((r) => !doomed.includes(r.id));
      return doomed.length;
    },
  };
}
