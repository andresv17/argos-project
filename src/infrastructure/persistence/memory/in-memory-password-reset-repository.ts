/**
 * Repositorio en memoria de `password_reset_tokens` (023, Bloque F, R1, T3738): mismas reglas observables que SQLite y PostgreSQL.
 *
 * @implements REQ-INV23-012, REQ-INV23-013, INV-023-013
 */
import type { PasswordResetRecord, PasswordResetRepositoryPort } from '../../../application/ports/password-reset.port.ts';

export interface PasswordResetMemoryState {
  passwordResets?: PasswordResetRecord[] | undefined;
}

export function memoryPasswordResetRepository(state: PasswordResetMemoryState): PasswordResetRepositoryPort {
  const rows = (): PasswordResetRecord[] => (state.passwordResets ??= []);
  return {
    async insert(record) {
      if (rows().some((r) => r.id === record.id || r.tokenHash === record.tokenHash)) throw new Error('UNIQUE constraint failed: password_reset_tokens');
      state.passwordResets = [...rows(), { ...record }];
    },
    async findByTokenHash(tokenHash) {
      return rows().find((r) => r.tokenHash === tokenHash) ?? null;
    },
    async invalidateForUser(userId, now) {
      const hit = rows().filter((r) => r.userId === userId && r.consumedAt === null).map((r) => r.id);
      state.passwordResets = rows().map((r) => (hit.includes(r.id) ? { ...r, consumedAt: now } : r));
      return hit.length;
    },
    async consume(id, now) {
      const row = rows().find((r) => r.id === id);
      if (row === undefined || row.consumedAt !== null || row.expiresAt <= now) return false;
      state.passwordResets = rows().map((r) => (r.id === id ? { ...r, consumedAt: now } : r));
      return true;
    },
    async purgeBefore(cutoff, limit) {
      const doomed = rows()
        .filter((r) => r.createdAt <= cutoff && (r.consumedAt !== null || r.expiresAt <= cutoff))
        .sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
        .slice(0, limit)
        .map((r) => r.id);
      state.passwordResets = rows().filter((r) => !doomed.includes(r.id));
      return doomed.length;
    },
  };
}
