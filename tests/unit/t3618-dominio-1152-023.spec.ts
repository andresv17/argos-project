import { describe, expect, it } from 'vitest';
import { interpretAiParameters } from '../../src/domain/ai/ai-parameters.ts';
import { SCENE_DEFAULT_GLOBAL_QUOTA_MAX } from '../../src/domain/scene/provider-parameters.ts';
import { SCENE_COST_TABLE_MICRO_USD, evaluateSceneSpendRule, sceneCostCeiling } from '../../src/domain/scene/scene-cost.ts';
import { SCENE_LIMITS_SEED } from '../../src/domain/scene/scene-limits.ts';

/** T3618 (023, admin-parameters 1.15.2): defecto 74, costos 39 000 / 67 000 y respaldo de ai.owner.daily_quota acotado a 1..150. */
const rows = (r: Record<string, string>) => (key: string): string | null => r[key] ?? null;
const M25 = 'gemini-2.5-flash-image';
const M31 = 'gemini-3.1-flash-image';

describe('T3618 1.15.2 costos y defecto de Escena', () => {
  it('[1.15.2 (g)] una sola cifra por modelo: tabla 39 000 / 67 000, semilla igual y techo derivado 128', () => {
    expect(SCENE_COST_TABLE_MICRO_USD[M25]).toMatchObject({ 'us-central1': 39_000 });
    expect(SCENE_COST_TABLE_MICRO_USD[M31]).toMatchObject({ global: 67_000 });
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-2.5-flash-image']).toBe(39_000);
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-3.1-flash-image']).toBe(67_000);
    expect(sceneCostCeiling(SCENE_COST_TABLE_MICRO_USD)).toBe(128);
  });

  it('[1.15.2 (b)] defecto 74 en dominio y semilla; con el modelo 3.1 74 cabe (4 958 000) y 75 no; con el 2.5 caben 128 y no 129', () => {
    expect(SCENE_DEFAULT_GLOBAL_QUOTA_MAX).toBe(74);
    expect(SCENE_LIMITS_SEED['scene.global_quota_max']).toBe(74);
    const run = (model: string, location: string, max: number) => evaluateSceneSpendRule({ table: SCENE_COST_TABLE_MICRO_USD, attempts: [], used: 0, model, location, max });
    expect(run(M31, 'global', 74)).toMatchObject({ ok: true, projectedMicroUsd: 4_958_000 });
    expect(run(M31, 'global', 75)).toMatchObject({ ok: false, reason: 'SPEND_EXCEEDED' });
    expect(run(M25, 'us-central1', 128)).toMatchObject({ ok: true, projectedMicroUsd: 4_992_000 });
    expect(run(M25, 'us-central1', 129)).toMatchObject({ ok: false, reason: 'SPEND_EXCEEDED' });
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
