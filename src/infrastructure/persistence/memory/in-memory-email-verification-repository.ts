/**
 * Repositorio en memoria de `email_verification_tokens` (023, Bloque F, T3810): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-AUT23-010, INV-023-003
 */
import type { EmailVerificationRecord, EmailVerificationRepositoryPort } from '../../../application/ports/email-verification.port.ts';

export interface EmailVerificationMemoryState {
  emailVerifications?: EmailVerificationRecord[] | undefined;
}

export function memoryEmailVerificationRepository(state: EmailVerificationMemoryState): EmailVerificationRepositoryPort {
  const rows = (): EmailVerificationRecord[] => (state.emailVerifications ??= []);
  return {
    async insert(record) {
      if (rows().some((r) => r.id === record.id || r.tokenHash === record.tokenHash)) throw new Error('UNIQUE constraint failed: email_verification_tokens');
      state.emailVerifications = [...rows(), { ...record }];
    },
    async findByTokenHash(tokenHash) {
      return rows().find((r) => r.tokenHash === tokenHash) ?? null;
    },
    async invalidateForUser(userId, now) {
      const hit = rows().filter((r) => r.userId === userId && r.consumedAt === null).map((r) => r.id);
      state.emailVerifications = rows().map((r) => (hit.includes(r.id) ? { ...r, consumedAt: now } : r));
      return hit.length;
    },
    async consume(id, now) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.consumedAt !== null || row.expiresAt <= now) return false;
      state.emailVerifications = rows().map((r) => (r.id === id ? { ...r, consumedAt: now } : r));
      return true;
    },
    async retireOtherKeyVersions(currentVersion, now, keepVersion = currentVersion) {
      const hit = rows().filter((r) => r.consumedAt === null && r.emailHashVersion !== currentVersion && r.emailHashVersion !== keepVersion).map((r) => r.id);
      state.emailVerifications = rows().map((r) => (hit.includes(r.id) ? { ...r, consumedAt: now } : r));
      return hit.length;
    },
    async hasAny(userId) {
      return rows().some((r) => r.userId === userId);
    },
    async latestCreatedAt(userId) {
      const mine = rows().filter((r) => r.userId === userId).map((r) => r.createdAt);
      return mine.length === 0 ? null : mine.reduce((a, b) => (a > b ? a : b));
    },
    async purgeBefore(cutoff, limit) {
      const doomed = rows()
        .filter((r) => r.createdAt <= cutoff && (r.consumedAt !== null || r.expiresAt <= cutoff))
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
        .slice(0, limit)
        .map((r) => r.id);
      state.emailVerifications = rows().filter((r) => !doomed.includes(r.id));
      return doomed.length;
    },
  };
}
