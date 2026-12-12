import { describe, expect, it } from 'vitest';
import { interpretAiParameters } from '../../src/domain/ai/ai-parameters.ts';
import { SCENE_DEFAULT_GLOBAL_QUOTA_MAX } from '../../src/domain/scene/provider-parameters.ts';
import { SCENE_COST_TABLE_MICRO_USD, evaluateSceneSpendRule, sceneCostCeiling } from '../../src/domain/scene/scene-cost.ts';
import { SCENE_LIMITS_SEED } from '../../src/domain/scene/scene-limits.ts';

/** T3618 (023, admin-parameters 1.15.2): defecto 66, costos del Anexo A 45 000 / 75 000 y respaldo de ai.owner.daily_quota acotado a 1..150. */
const rows = (r: Record<string, string>) => (key: string): string | null => r[key] ?? null;
const M25 = 'gemini-2.5-flash-image';
const M31 = 'gemini-3.1-flash-image';

describe('T3618 1.15.2 costos y defecto de Escena', () => {
  it('REQ-ADM23-003, REQ-ADM23-004, REQ-ADM23-005, REQ-ADM23-008: [1.15.2 (g)] una sola cifra por modelo: tabla 45 000 / 75 000, semilla igual y techo derivado 111', () => {
    expect(SCENE_COST_TABLE_MICRO_USD[M25]).toMatchObject({ 'us-central1': 45_000 });
    expect(SCENE_COST_TABLE_MICRO_USD[M31]).toMatchObject({ global: 75_000 });
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-2.5-flash-image']).toBe(45_000);
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-3.1-flash-image']).toBe(75_000);
    expect(sceneCostCeiling(SCENE_COST_TABLE_MICRO_USD)).toBe(111);
  });

  it('[1.15.2 (b)] defecto 66 en dominio y semilla; con el modelo 3.1 66 cabe (4 950 000) y 67 no; con el 2.5 caben 111 y no 112', () => {
    expect(SCENE_DEFAULT_GLOBAL_QUOTA_MAX).toBe(66);
    expect(SCENE_LIMITS_SEED['scene.global_quota_max']).toBe(66);
    const run = (model: string, location: string, max: number) => evaluateSceneSpendRule({ table: SCENE_COST_TABLE_MICRO_USD, attempts: [], used: 0, model, location, max });
    expect(run(M31, 'global', 65)).toMatchObject({ ok: true, projectedMicroUsd: 4_875_000 });
    expect(run(M31, 'global', 66)).toMatchObject({ ok: true, projectedMicroUsd: 4_950_000 });
    expect(run(M31, 'global', 67)).toMatchObject({ ok: false, reason: 'SPEND_EXCEEDED' });
    expect(run(M25, 'us-central1', 111)).toMatchObject({ ok: true, projectedMicroUsd: 4_995_000 });
    expect(run(M25, 'us-central1', 112)).toMatchObject({ ok: false, reason: 'SPEND_EXCEEDED' });
  });
});

describe('T3618 1.15.2 respaldo de ai.owner.daily_quota (1..150)', () => {
  it.each([['1', 1], ['149', 149], ['150', 150], ['151', 20], ['1000', 20], ['0', 20]])('respaldo %s => %i cuando ai.owner.period_quota_max no tiene valor', (raw, expected) => {
    expect(interpretAiParameters(rows({ 'ai.owner.daily_quota': raw })).ownerPeriodQuota).toBe(expected);
  });

  it('la clave nueva legible gana al respaldo, aunque el respaldo este fuera de rango', () => {
    expect(interpretAiParameters(rows({ 'ai.owner.period_quota_max': '35', 'ai.owner.daily_quota': '1000' })).ownerPeriodQuota).toBe(35);
  });
});
