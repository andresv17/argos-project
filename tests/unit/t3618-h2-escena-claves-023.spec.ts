/**
 * T3618 (023, admin-parameters 1.15.2 (c1)(c2)(c3), H-2): `scene.global_period_quota_max` frena en N+1 y el refund devuelve la unidad; la ventana mensual personal es `M`+YYYY-MM;
 * `scene.usd_alert_threshold` emite `scene-usd-threshold` desde el umbral, sin bloquear, y subir el umbral deja de emitir.
 *
 * @implements REQ-ADM23-011, REQ-CUP23-001
 */
import { describe, expect, it } from 'vitest';
import { alertSceneSpendThreshold, type SceneLimitValues } from '../../src/application/use-cases/scene-limits-runtime.ts';
import { userMonthlyWindow } from '../../src/domain/scene/scene-limits.ts';
import { SqlSceneGlobalQuota } from '../../src/infrastructure/persistence/scene-global-quota.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

describe('T3618 H-2 Escena c1: cupo global por periodo', () => {
  it('N=2: pasan 2, la 3a falla; refund devuelve la unidad; otra ventana parte de cero', async () => {
    const quota = SqlSceneGlobalQuota.forSqlite(openSqliteDatabase(IN_MEMORY_DATABASE), { readMax: async () => 99, readPeriodMax: async () => 2, now: () => '2026-11-05T12:00:00.000Z' });
    expect([await quota.tryConsumePeriod('2026-W45'), await quota.tryConsumePeriod('2026-W45')]).toEqual([true, true]);
    expect(await quota.isPeriodExhausted('2026-W45')).toBe(true);
    expect(await quota.tryConsumePeriod('2026-W45')).toBe(false);
    await quota.refundPeriod('2026-W45');
    expect(await quota.isPeriodExhausted('2026-W45')).toBe(false);
    expect(await quota.tryConsumePeriod('2026-W45')).toBe(true);
    expect(await quota.tryConsumePeriod('2026-W46')).toBe(true);
    expect(await quota.tryConsumePeriod('basura')).toBe(false);
  });
  it('un tope ilegible falla cerrado', async () => {
    const quota = SqlSceneGlobalQuota.forSqlite(openSqliteDatabase(IN_MEMORY_DATABASE), { readMax: async () => 5, readPeriodMax: async () => { throw new Error('x'); }, now: () => '2026-11-05T12:00:00.000Z' });
    expect(await quota.tryConsumePeriod('2026-11')).toBe(false);
  });
});

describe('T3618 H-2 Escena c2: ventana mensual personal', () => {
  it('es M+YYYY-MM y se renueva el dia 1 siguiente, sin importar el periodo', () => {
    const w = userMonthlyWindow('2026-11-30', -300);
    expect(w.windowKey).toBe('M2026-11');
    expect(w.resetsAt).toMatch(/^2026-12-01T/);
    expect(userMonthlyWindow('2026-12-01', -300).windowKey).toBe('M2026-12');
  });
});

describe('T3618 H-2 Escena c3: alerta de gasto', () => {
  const run = async (spentMicro: number, threshold: number): Promise<number> => {
    const warns: string[] = [];
    const deps = { clock: { todayIsoDate: () => '2026-11-05' }, structuredLog: { warn: (m: string) => void warns.push(m) } } as never;
    const r = { adminParameters: { listSceneSpendCosts: async () => [{ providerModel: 'm', providerCallStartedAt: '2026-11-05T00:00:00Z', providerCostMicroUsd: spentMicro }] } } as never;
    const limits = { monthlyCapMicroUsd: 1_000_000, usdAlertThresholdPercent: threshold } as unknown as SceneLimitValues;
    await alertSceneSpendThreshold(deps, r, limits);
    return warns.filter((m) => m === 'scene-usd-threshold').length;
  };
  it('no emite al 79 %, emite al 80 %, y con umbral 90 deja de emitir', async () => {
    expect(await run(790_000, 80)).toBe(0);
    expect(await run(800_000, 80)).toBe(1);
    expect(await run(800_000, 90)).toBe(0);
  });
});
