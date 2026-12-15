/** 024 T4153/T4155 (REQ-COS24-001, EDGE-024-013, INV-024-007): costo mensual estimado por usuario, funcion pura con aritmetica entera. */
import { describe, expect, it } from 'vitest';
import { estimateMonthlyUserCost, type CostInputs } from '../../../src/presentation/admin/monthly-cost-estimate.ts';

const BASE: CostInputs = {
  sceneMonthlyQuota: 10,
  sceneCostMicroUsd: 40_000,
  ownerMonthlyQueries: 200,
  vetMonthlyQueries: 300,
  avgInputTokens: 2_000,
  maxOutputTokens: 500,
  inputRateMicroPerMtok: 300_000,
  outputRateMicroPerMtok: 2_500_000,
  emailsPerMonth: 20,
  emailCostMicroUsd: 1_000,
  existingUsers: 12,
  projectedUsers: 1_000,
};

describe('t4155 estimateMonthlyUserCost [REQ-COS24-001]', () => {
  it('desglosa por rubro en micro-USD enteros y suma el total, el tope de existentes y la proyeccion de N', () => {
    const r = estimateMonthlyUserCost(BASE);
    // escenas 10 x 40 000 = 400 000; dueno 200 x (2000x300000 + 500x2500000)/1e6 = 200 x 1 850 = 370 000; vet 300 x 1 850 = 555 000; correos 20 000
    expect(r.items.map((i) => [i.key, i.microUsd, i.missingRate])).toEqual([['scenes', 400_000, false], ['assistantOwner', 370_000, false], ['assistantVet', 555_000, false], ['emails', 20_000, false]]);
    expect(r.totalMicroUsd).toBe(1_345_000);
    expect(r.existingUsersCapMicroUsd).toBe(1_345_000 * 12);
    expect(r.projectedMicroUsd).toBe(1_345_000 * 1_000);
  });
  it('INV-024-007: los textos salen en USD, nunca en micro-USD', () => {
    const r = estimateMonthlyUserCost(BASE);
    for (const text of [r.totalUsd, r.existingUsersCapUsd, r.projectedUsd, ...r.items.map((i) => i.usd)]) {
      expect(text).toMatch(/ USD$/);
      expect(text).not.toMatch(/micro/i);
    }
    expect(r.totalUsd).toBe('1,345 USD');
  });
  it('EDGE-024-013: un rubro sin tarifa cuenta 0 y se rotula; los demas siguen sumando', () => {
    const r = estimateMonthlyUserCost({ ...BASE, emailCostMicroUsd: null, inputRateMicroPerMtok: null });
    expect(r.items.filter((i) => i.missingRate).map((i) => i.key)).toEqual(['assistantOwner', 'assistantVet', 'emails']);
    expect(r.totalMicroUsd).toBe(400_000);
  });
  it('cambiar modelo (tarifa de escena), region (tarifa) o topes recalcula el total', () => {
    const base = estimateMonthlyUserCost(BASE).totalMicroUsd;
    expect(estimateMonthlyUserCost({ ...BASE, sceneCostMicroUsd: 80_000 }).totalMicroUsd).toBe(base + 400_000);
    expect(estimateMonthlyUserCost({ ...BASE, sceneMonthlyQuota: 0 }).totalMicroUsd).toBe(base - 400_000);
    expect(estimateMonthlyUserCost({ ...BASE, ownerMonthlyQueries: 0 }).totalMicroUsd).toBe(base - 370_000);
  });
  it('aritmetica entera exacta con valores grandes (sin perdida de coma flotante) y entradas invalidas cuentan 0', () => {
    const big = estimateMonthlyUserCost({ ...BASE, sceneMonthlyQuota: 1_000_000, sceneCostMicroUsd: 9_007_199 });
    expect(big.items[0]!.microUsd).toBe(9_007_199_000_000);
    expect(estimateMonthlyUserCost({ ...BASE, sceneMonthlyQuota: -1, ownerMonthlyQueries: 1.5 }).items.slice(0, 2).map((i) => i.microUsd)).toEqual([0, 0]);
  });
});
