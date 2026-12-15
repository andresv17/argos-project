import { describe, expect, it } from 'vitest';
import { AI_QUESTION_MAX_CHARS, AI_SUMMARY_MAX_CHARS } from '../../../src/domain/ai/ai-limits.ts';
import { estimateMonthlyUserCost, PROJECTED_USERS_DEFAULT, PROJECTED_USERS_RANGE, parseProjectedUsers, TOKENS_ENTRADA_MEDIOS, vetMonthlyQueries, type CostInputs } from '../../../src/presentation/admin/monthly-cost-estimate.ts';

/**
 * T4153 (024, Bloque N, #182; `/keymaker`): constante TOKENS-ENTRADA-MEDIOS documentada, rango de N (1..100 000, defecto 100) y tope de correos como entrada explícita.
 *
 * @implements REQ-COS24-001, EDGE-024-013, INV-024-007
 */
describe('T4153 constantes de R-COS24', () => {
  it('TOKENS-ENTRADA-MEDIOS sale del contexto máximo de ai-limits (12 500 caracteres a 4 por token)', () => {
    expect(TOKENS_ENTRADA_MEDIOS).toBe(Math.ceil((AI_SUMMARY_MAX_CHARS + AI_QUESTION_MAX_CHARS) / 4));
    expect(TOKENS_ENTRADA_MEDIOS).toBe(3125);
  });
  it('N: rango 1..100 000, defecto 100 dentro del rango', () => {
    expect(PROJECTED_USERS_RANGE).toEqual({ min: 1, max: 100_000 });
    expect(PROJECTED_USERS_DEFAULT).toBe(100);
    expect(parseProjectedUsers(String(PROJECTED_USERS_DEFAULT))).toBe(100);
    expect(parseProjectedUsers('1')).toBe(1);
    expect(parseProjectedUsers('100000')).toBe(100_000);
    for (const bad of ['0', '100001', '-5', '1.5', '', 'abc', '007', '1e3']) expect(parseProjectedUsers(bad), bad).toBeNull();
  });
  it('el cupo diario del veterinario se lleva a mes con x 30', () => {
    expect(vetMonthlyQueries(5)).toBe(150);
    expect(vetMonthlyQueries(-1)).toBe(0);
  });
  it('el tope de correos por usuario es entrada explícita: cambiarlo cambia el rubro de correos y nada más', () => {
    const base: CostInputs = { sceneMonthlyQuota: 0, sceneCostMicroUsd: 0, ownerMonthlyQueries: 0, vetMonthlyQueries: 0, avgInputTokens: TOKENS_ENTRADA_MEDIOS, maxOutputTokens: 512, inputRateMicroPerMtok: 0, outputRateMicroPerMtok: 0, emailsPerMonth: 10, emailCostMicroUsd: 2_000, existingUsers: 1, projectedUsers: PROJECTED_USERS_DEFAULT };
    expect(estimateMonthlyUserCost(base).items.find((i) => i.key === 'emails')?.microUsd).toBe(20_000);
    expect(estimateMonthlyUserCost({ ...base, emailsPerMonth: 30 }).items.find((i) => i.key === 'emails')?.microUsd).toBe(60_000);
    expect(estimateMonthlyUserCost({ ...base, emailsPerMonth: 30 }).items.filter((i) => i.key !== 'emails').every((i) => i.microUsd === 0)).toBe(true);
  });
});
