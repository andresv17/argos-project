import { describe, expect, it } from 'vitest';
import { interpretAiParameters } from '../../src/domain/ai/ai-parameters.ts';
import { ADMIN_PARAMETER_CATALOG, ADMIN_PARAMETER_KEYS, DELTA_1151_ADMIN_KEYS } from '../../src/domain/platform/admin-parameter-catalog.ts';
import { SCENE_LIMIT_INTEGER_KEYS } from '../../src/domain/platform/platform-parameters.ts';
import { SCENE_LIMIT_CATALOG, SCENE_LIMITS_SEED, sceneMonthSpend } from '../../src/domain/scene/scene-limits.ts';

/**
 * T3618 (023): cableado de admin-parameters 1.15.1 (APPROVED por Neo, 2026-12-10). Catalogo con las 7 claves nuevas (rango y defecto exactos del contrato), Escena en 14 claves (INV-BUG17-006 enmendada),
 * costos de imagen 0,039 y 0,067 USD como defecto y lectura de `ai.owner.period_quota_max` con respaldo a `ai.owner.daily_quota` (DEPRECATED).
 *
 * @implements REQ-ADM23-009, REQ-ADM23-013, REQ-CUP23-002, INV-BUG17-006
 */
const rows = (r: Record<string, string>) => (key: string): string | null => r[key] ?? null;

describe('T3618 las 7 claves de admin-parameters 1.15.1 en el catalogo', () => {
  const EXPECTED = [
    ['scene.global_period_quota_max', '80', 1, 5_000_000],
    ['scene.user_monthly_quota_max', '5', 1, 50],
    ['scene.usd_alert_threshold', '80', 1, 100],
    ['ai.global_monthly_quota_max', '3000', 1, 1_000_000],
    ['suggestions.global_monthly_quota_max', '500', 1, 1_000_000],
    ['suggestions.user_monthly_limit', '5', 1, 100],
    ['ai.owner.period_quota_max', '20', 1, 150],
  ] as const;

  it('REQ-CUP23-002: [REQ-ADM23-009] las 7 claves, en este orden, cierran el catalogo', () => {
    expect([...DELTA_1151_ADMIN_KEYS]).toEqual(EXPECTED.map((e) => e[0]));
    expect(ADMIN_PARAMETER_KEYS.slice(-21, -14)).toEqual(EXPECTED.map((e) => e[0]));
  });

  it.each(EXPECTED)('%s: entero escribible, defecto %s, rango %i..%i', (key, def, min, max) => {
    const spec = ADMIN_PARAMETER_CATALOG[key];
    expect(spec).toMatchObject({ key, valueType: 'INTEGER', defaultValue: def, writable: true, constraints: { min, max } });
    expect([String(min), String(max), def].every(spec.isCanonical)).toBe(true);
    for (const bad of [String(min - 1), String(max + 1), '', '01', '1.5', ' 5', 'abc']) expect(spec.isCanonical(bad), bad).toBe(false);
  });
});

describe('T3618 Escena en 14 claves (INV-BUG17-006 enmendada) y costos de imagen', () => {
  it('[INV-BUG17-006] el catalogo y la semilla tienen 14 claves; las 3 nuevas conservan rango y defecto del contrato', () => {
    expect(SCENE_LIMIT_CATALOG).toHaveLength(14);
    expect(Object.keys(SCENE_LIMITS_SEED)).toHaveLength(14);
    const by = (k: string) => SCENE_LIMIT_CATALOG.find((e) => e.key === k);
    expect(by('scene.global_period_quota_max')).toMatchObject({ min: 1, max: 5_000_000, defaultValue: 80 });
    expect(by('scene.user_monthly_quota_max')).toMatchObject({ min: 1, max: 50, defaultValue: 5 });
    expect(by('scene.usd_alert_threshold')).toMatchObject({ min: 1, max: 100, defaultValue: 80, unit: 'PERCENT' });
    for (const k of ['scene.global_period_quota_max', 'scene.user_monthly_quota_max', 'scene.usd_alert_threshold']) expect(SCENE_LIMIT_INTEGER_KEYS as readonly string[]).toContain(k);
  });

  it('[1.15.1 (g)] defecto de los costos: 0,039 y 0,067 USD; el resto de defectos no cambia', () => {
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-2.5-flash-image']).toBe(45_000);
    expect(SCENE_LIMITS_SEED['scene.cost_micro_usd.gemini-3.1-flash-image']).toBe(75_000);
    expect(SCENE_LIMITS_SEED).toMatchObject({ 'scene.monthly_cap_micro_usd': 5_000_000, 'scene.global_quota_max': 66, 'scene.user_quota.max': 5, 'scene.user_quota.period': 'MONTH', 'scene.limit.cooldown_seconds': 60, 'scene.limit.max_pets': 8 });
  });

  it('el gasto de intentos viejos sin costo guardado sigue valorandose con la referencia del Anexo A (45 000 / 75 000, Anexo A verificado)', () => {
    const attempt = (providerModel: string) => ({ providerModel, providerCallStartedAt: '2026-11-10T12:00:00.000Z', providerCostMicroUsd: null });
    expect(sceneMonthSpend([attempt('gemini-2.5-flash-image'), attempt('gemini-3.1-flash-image')])).toBe(120_000);
  });
});

describe('T3618 consultas personales por periodo del Asistente (admin 1.15.1, decision 3 B)', () => {
  it('sin ninguna fila rige el defecto 20', () => {
    expect(interpretAiParameters(rows({})).ownerPeriodQuota).toBe(20);
  });

  it('con valor guardado en la clave nueva, rige la nueva y se ignora ai.owner.daily_quota', () => {
    expect(interpretAiParameters(rows({ 'ai.owner.period_quota_max': '35', 'ai.owner.daily_quota': '7' })).ownerPeriodQuota).toBe(35);
  });

  it('mientras la nueva no tenga valor guardado, rige el respaldo ai.owner.daily_quota (DEPRECATED)', () => {
    expect(interpretAiParameters(rows({ 'ai.owner.daily_quota': '7' })).ownerPeriodQuota).toBe(7);
  });

  it('una fila nueva ilegible o fuera de 1..150 no pisa al respaldo', () => {
    for (const bad of ['0', '151', 'abc', '1.5', '']) expect(interpretAiParameters(rows({ 'ai.owner.period_quota_max': bad, 'ai.owner.daily_quota': '9' })).ownerPeriodQuota, bad).toBe(9);
    expect(interpretAiParameters(rows({ 'ai.owner.period_quota_max': '150' })).ownerPeriodQuota).toBe(150);
  });
});
