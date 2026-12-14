/**
 * Repositorio en memoria de `email_invitations` (023, Bloque F, T3626): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-INV23-003, REQ-INV23-005, INV-023-003
 */
import type { EmailInvitationRecord, EmailInvitationRepositoryPort } from '../../../application/ports/email-invitation.port.ts';
import type { SealedEmail } from '../../../application/ports/invite-email-cipher.port.ts';

export interface EmailInvitationMemoryState {
  emailInvitations?: EmailInvitationRecord[] | undefined;
  /** Correo cifrado de las invitaciones PENDING (M-3: fuera de `EmailInvitationRecord`, como la columna que `COLUMNS` no incluye). Solo existe para filas `PENDING` (M-2). */
  emailInvitationSeals?: Array<{ id: string; ciphertext: Uint8Array; keyVersion: number }> | undefined;
}

export function memoryEmailInvitationRepository(state: EmailInvitationMemoryState): EmailInvitationRepositoryPort {
  const rows = (): EmailInvitationRecord[] => (state.emailInvitations ??= []);
  const seals = (): Array<{ id: string; ciphertext: Uint8Array; keyVersion: number }> => (state.emailInvitationSeals ??= []);
  /** M-2: toda salida de PENDING borra el ciphertext en la misma operacion; el CHECK de la base lo impone en SQLite y PostgreSQL. */
  const dropSeals = (ids: readonly string[]): void => {
    state.emailInvitationSeals = seals().filter((x) => !ids.includes(x.id));
  };
  const putSeal = (id: string, sealed: SealedEmail): void => {
    state.emailInvitationSeals = [...seals().filter((x) => x.id !== id), { id, ciphertext: new Uint8Array(sealed.ciphertext), keyVersion: sealed.keyVersion }];
  };
  const replace = (id: string, change: (row: EmailInvitationRecord) => EmailInvitationRecord): void => {
    state.emailInvitations = rows().map((row) => (row.id === id ? change(row) : row));
  };
  return {
    async insert(record, sealed) {
      if (rows().some((r) => r.id === record.id || r.tokenHash === record.tokenHash)) throw new Error('UNIQUE constraint failed: email_invitations');
      if (sealed !== null && record.status !== 'PENDING') throw new Error('CHECK constraint failed: email_invitations');
      state.emailInvitations = [...rows(), { ...record }];
      if (sealed !== null) putSeal(record.id, sealed);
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
      dropSeals(rows().filter((r) => r.status === 'PENDING' && r.inviterUserId === userId).map((r) => r.id));
      state.emailInvitations = rows().map((r) => {
        if (r.inviterUserId !== userId && r.consumedByUserId !== userId) return r;
        touched += 1;
        return { ...r, status: r.status === 'PENDING' && r.inviterUserId === userId ? ('REVOKED' as const) : r.status, inviterUserId: r.inviterUserId === userId ? pseudonym : r.inviterUserId, consumedByUserId: r.consumedByUserId === userId ? null : r.consumedByUserId, emailHash: '0'.repeat(64) };
      });
      return touched;
    },
    async retireOtherKeyVersions(currentVersion, keepVersion = currentVersion) {
      const hit = rows().filter((r) => r.status === 'PENDING' && r.emailHashVersion !== currentVersion && r.emailHashVersion !== keepVersion).map((r) => r.id);
      dropSeals(hit);
      state.emailInvitations = rows().map((r) => (hit.includes(r.id) ? { ...r, status: 'REVOKED' as const } : r));
      return hit.length;
    },
    async listPendingSealedByInviter(inviterUserId, now) {
      return rows()
        .filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING' && r.expiresAt > now && seals().some((x) => x.id === r.id))
        .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => {
          const seal = seals().find((x) => x.id === r.id)!;
          return { id: r.id, inviterUserId: r.inviterUserId, expiresAt: r.expiresAt, createdAt: r.createdAt, sealed: { ciphertext: new Uint8Array(seal.ciphertext), keyVersion: seal.keyVersion } };
        });
    },
    async rewriteSealed(id, fromKeyVersion, sealed) {
      const row = rows().find((r) => r.id === id);
      const seal = seals().find((x) => x.id === id);
      if (row === undefined || row.status !== 'PENDING' || seal === undefined || seal.keyVersion !== fromKeyVersion) return false;
      putSeal(id, sealed);
      return true;
    },
    async expireDue(now) {
      const hit = rows().filter((r) => r.status === 'PENDING' && r.expiresAt <= now).map((r) => r.id);
      dropSeals(hit);
      state.emailInvitations = rows().map((r) => (hit.includes(r.id) ? { ...r, status: 'EXPIRED' as const } : r));
      return hit.length;
    },
    async countActiveByInviter(inviterUserId, now) {
      return rows().filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING' && r.expiresAt > now).length;
    },
    async findActiveByInviterAndEmail(inviterUserId, emailHash, now) {
      return rows().find((r) => r.inviterUserId === inviterUserId && r.emailHash === emailHash && r.status === 'PENDING' && r.expiresAt > now) ?? null;
    },
    async rotateToken(id, tokenHash, expiresAt, sentAt, sealed) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING') return false;
      replace(id, (r) => ({ ...r, tokenHash, expiresAt, lastSentAt: sentAt, resendCount: r.resendCount + 1 }));
      if (sealed !== null) putSeal(id, sealed);
      return true;
    },
    async revoke(id) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING') return false;
      dropSeals([id]);
      replace(id, (r) => ({ ...r, status: 'REVOKED' }));
      return true;
    },
    async consume(id, consumedByUserId, now) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.status !== 'PENDING' || row.expiresAt <= now) return false;
      dropSeals([id]);
      replace(id, (r) => ({ ...r, status: 'CONSUMED', consumedAt: now, consumedByUserId }));
      return true;
    },
    async revokePendingByInviter(inviterUserId) {
      const hit = rows().filter((r) => r.inviterUserId === inviterUserId && r.status === 'PENDING').map((r) => r.id);
      dropSeals(hit);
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
      dropSeals(doomed);
      return doomed.length;
    },
  };
}
