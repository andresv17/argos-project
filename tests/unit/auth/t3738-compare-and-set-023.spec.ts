import { describe, expect, it } from 'vitest';
import { ConfirmPasswordResetUseCase } from '../../../src/application/use-cases/password-reset-use-cases.ts';
import { hashInviteToken } from '../../../src/domain/invitations/email-invitation.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';

/**
 * S-R1-01 /seraph (023, R1, T3739): oraculo determinista del compare-and-set de un solo uso. Un puerto falso devuelve la fila SIN consumir en `findByTokenHash` (la otra confirmacion aun no escribio) y `consume` devuelve
 * `false` (la otra confirmacion gano): la segunda debe recibir el 404 uniforme y NO cambiar la clave, ni revocar sesiones, ni auditar. La carrera real con conexiones concurrentes vive en t3738 (solo con TEST_DATABASE_URL).
 * @verifies REQ-INV23-013, INV-023-013
 */
const TOKEN = 'T'.repeat(43);

function harness(consumeResult: boolean) {
  const calls: string[] = [];
  const row = { id: 'r1', userId: 'u1', tokenHash: hashInviteToken(TOKEN), createdAt: '2026-12-11T10:00:00.000Z', expiresAt: '2026-12-11T11:00:00.000Z', consumedAt: null };
  const account = { id: 'u1', username: 'ana', passwordHash: 'hash-viejo', accountStatus: 'ACTIVE', email: 'ana@ejemplo.com' };
  const repos = {
    passwordResets: {
      findByTokenHash: async () => row,
      consume: async () => { calls.push('consume'); return consumeResult; },
      invalidateForUser: async () => { calls.push('invalidateForUser'); return 0; },
    },
    users: {
      findById: async () => account,
      update: async () => { calls.push('users.update'); },
      setTemporaryPasswordState: async () => { calls.push('setTemporaryPasswordState'); },
    },
    sessions: { revokeOthersByTokenHash: async () => { calls.push('revokeSessions'); return 0; } },
    authIdentities: { listByUser: async () => [] },
  };
  const deps = {
    clock: { nowIsoTimestamp: () => '2026-12-11T10:30:00.000Z' },
    hasher: { hash: async () => 'hash-nuevo' },
    uow: { runInTransaction: async (fn: (r: unknown) => Promise<unknown>) => fn(repos) },
  } as unknown as ApplicationDeps;
  const limiter = { consume: () => undefined };
  return { calls, useCase: new ConfirmPasswordResetUseCase(deps, limiter) };
}

describe('S-R1-01 compare-and-set del token de restablecimiento', () => {
  it('si consume() devuelve false (perdio la carrera) responde 404 uniforme y no cambia nada', async () => {
    const { calls, useCase } = harness(false);
    await expect(useCase.execute({ token: TOKEN, newPassword: 'Argos-2026-Luna!' }, '203.0.113.9')).rejects.toMatchObject({ code: 'ERR-AUTH23-RESET-TOKEN-INVALID' });
    expect(calls).toEqual(['consume']);
  });
});
