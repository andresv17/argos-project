/**
 * T3268 (022): eliminar la cuenta borra de forma EXPLICITA su `ai_usage` OWNER y por cascada su `ai_consents` (0 filas, INV-022-009, EDGE-022-006); el mantenimiento aplica la retencion de 62 dias
 * a `ai_usage` de cualquier ambito (REQ-IAD22-007) sin tocar los dias vigentes.
 *
 * @implements INV-022-009, EDGE-022-006, REQ-IAD22-007
 */
import { describe, expect, it } from 'vitest';
import { DeleteAccountUseCase } from '../../../src/application/use-cases/account-use-cases.ts';
import { purgeAiUsage } from '../../../src/application/use-cases/ai-maintenance.ts';
import { AI_USAGE_RETENTION_DAYS } from '../../../src/domain/ai/ai-limits.ts';
import { createHarness } from '../../fixtures/application-harness.ts';
import { ELENA, IDENTITY_PASSWORDS, REFERENCE_NOW, REFERENCE_TODAY, identityState } from '../../fixtures/identity-fixtures.ts';

const key = (userId: string, day: string, kind: 'CALL' | 'REFUSAL' = 'CALL') => ({ scope: 'OWNER' as const, subjectKey: userId, day, kind });

describe('T3268 baja de cuenta y retencion de ai_usage', () => {
  it('[INV-022-009][EDGE-022-006] la baja deja 0 filas OWNER y 0 consentimientos de la cuenta; GLOBAL y COST no se tocan', async () => {
    const h = createHarness(identityState());
    h.clock.setClock(REFERENCE_TODAY, REFERENCE_NOW);
    await h.uow.runInTransaction(async (r) => {
      await r.aiUsage.consume(key(ELENA, REFERENCE_TODAY), 20);
      await r.aiUsage.consume(key(ELENA, REFERENCE_TODAY, 'REFUSAL'), 60);
      await r.aiUsage.consume({ scope: 'GLOBAL', subjectKey: '', day: REFERENCE_TODAY, kind: 'CALL' }, 150);
      await r.aiUsage.addCost('ASSISTANT', REFERENCE_TODAY, 50);
      await r.aiConsents.grant(ELENA, 'ASSISTANT', 'v1', REFERENCE_NOW);
      await r.sessions.save('ses', { userId: ELENA, createdAt: REFERENCE_NOW, lastActivityAt: REFERENCE_NOW, revokedAt: null });
    });
    const token = (await h.uow.runInTransaction((r) => h.deps.backupTokens.issue(r, ELENA, REFERENCE_NOW))).token;
    await new DeleteAccountUseCase(h.deps).execute(ELENA, 'ses', { confirmationPhrase: 'ELIMINAR MI CUENTA', password: IDENTITY_PASSWORDS['elena.solo']!, backupConfirmationToken: token });
    const snap = h.uow.snapshot();
    expect(snap.aiUsage?.filter((r) => r.scope === 'OWNER' && r.subjectKey === ELENA)).toEqual([]);
    expect(snap.aiConsents?.filter((c) => c.userId === ELENA)).toEqual([]);
    expect(snap.aiUsage?.map((r) => r.scope).sort()).toEqual(['COST', 'GLOBAL']);
  });

  it('[REQ-IAD22-007] la retencion es de 62 dias (023, T3534) y el mantenimiento borra solo lo anterior', async () => {
    expect(AI_USAGE_RETENTION_DAYS).toBe(62);
    const h = createHarness(identityState());
    h.clock.setClock('2026-12-07', '2026-12-07T10:00:00.000Z');
    await h.uow.runInTransaction(async (r) => {
      await r.aiUsage.consume(key(ELENA, '2026-10-05'), 20); // 63 dias: vence
      await r.aiUsage.consume(key(ELENA, '2026-10-06'), 20); // 62 dias: se conserva
      await r.aiUsage.consume(key(ELENA, '2026-12-07'), 20);
    });
    expect(await purgeAiUsage(h.deps)).toBe(1);
    expect(h.uow.snapshot().aiUsage?.map((r) => r.day).sort()).toEqual(['2026-10-06', '2026-12-07']);
  });
});
