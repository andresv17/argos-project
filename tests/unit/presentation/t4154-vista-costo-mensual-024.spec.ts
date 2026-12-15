import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CostEstimateCard } from '../../../src/presentation/admin/CostEstimateCard.tsx';
import { buildCostInputs, currentDrafts, isDirty, sceneRate } from '../../../src/presentation/admin/cost-estimate-view.ts';
import { estimateMonthlyUserCost } from '../../../src/presentation/admin/monthly-cost-estimate.ts';
import type { ParameterView } from '../../../src/presentation/admin/parameters-api.ts';
import type { LimitItemView } from '../../../src/presentation/admin/scene-limits-view.ts';

/**
 * T4154 (024, Bloque N, #182; `/keymaker`): tarjeta «Costo mensual estimado»: entradas desde parámetros, vista previa sin guardar, cancelar y USD.
 *
 * @implements REQ-COS24-002, REQ-COS24-003, EDGE-024-013, INV-024-007, SC-024-012
 */
const p = (key: string, value: string): ParameterView => ({ key, valueType: 'INTEGER', value, default: value, source: 'DATABASE', constraints: {}, writable: true, lastEditedAt: null, lastEditedBy: null, etag: 'e' }) as unknown as ParameterView;
const limit = (key: string, value: number): LimitItemView => ({ key, value, defaultValue: value, unit: 'MICRO_USD', scope: 'GLOBAL', description: '', min: 0, max: null, lastEditedAt: null, lastEditedBy: null, writable: true }) as unknown as LimitItemView;
const params = [p('scene.provider_model', 'gemini-2.5-flash-image'), p('scene.user_monthly_quota_max', '10'), p('ai.owner.monthly_quota', '200'), p('ai.vet.daily_quota', '5'), p('ai.cost_input_micro_usd_per_mtok', '250000'), p('ai.cost_output_micro_usd_per_mtok', '1500000'), p('email.cost_micro_usd_per_email', '0')];
const limits = [limit('scene.cost_micro_usd.gemini-2.5-flash-image', 40_000), limit('scene.cost_micro_usd.gemini-3.1-flash-image', 70_000)];
const ctx = { params, limits, existingUsers: 12, projectedUsers: 100 };

describe('T4154 entradas desde los parámetros vigentes', () => {
  it('la tarifa de escena es la del modelo vigente; cambiar de modelo cambia el total', () => {
    expect(sceneRate(params, limits)).toBe(40_000);
    const g31 = params.map((x) => (x.key === 'scene.provider_model' ? p('scene.provider_model', 'gemini-3.1-flash-image') : x));
    expect(sceneRate(g31, limits)).toBe(70_000);
    expect(sceneRate(params, [])).toBeNull();
  });
  it('correo con tarifa 0 queda «sin tarifa»; tarifa mayor a 0 suma', () => {
    const d = { ...currentDrafts(params), emails: '10' };
    expect(estimateMonthlyUserCost(buildCostInputs(ctx, d)).items.find((i) => i.key === 'emails')?.missingRate).toBe(true);
    const withRate = params.map((x) => (x.key === 'email.cost_micro_usd_per_email' ? p(x.key, '2000') : x));
    expect(estimateMonthlyUserCost(buildCostInputs({ ...ctx, params: withRate }, d)).items.find((i) => i.key === 'emails')?.microUsd).toBe(20_000);
  });
  it('editar un tope sin guardar cambia el total y volver a los vigentes lo restituye [REQ-COS24-003]', () => {
    const base = currentDrafts(params);
    const total = (d: typeof base): number => estimateMonthlyUserCost(buildCostInputs(ctx, d)).totalMicroUsd;
    const edited = { ...base, scene: '20' };
    expect(isDirty(edited, base)).toBe(true);
    expect(total(edited)).toBe(total(base) + 10 * 40_000);
    expect(isDirty(base, base)).toBe(false);
    expect(total({ ...base })).toBe(total(base));
  });
  it('un borrador ilegible cuenta 0, nunca NaN', () => {
    const r = estimateMonthlyUserCost(buildCostInputs(ctx, { scene: 'x', owner: '', vet: '-3', emails: '1.5' }));
    expect(r.totalMicroUsd).toBe(0);
    expect(r.totalUsd).not.toMatch(/NaN/);
  });
});

describe('T4154 tarjeta renderizada', () => {
  const html = renderToStaticMarkup(createElement(CostEstimateCard, { params, limits, existingUsers: 12 }));
  it('muestra USD, el campo N con defecto 100, el tope de existentes y la nota de tokens; sin micro ni NaN [REQ-COS24-002]', () => {
    expect(html).toContain('Costo mensual estimado');
    expect(html).toContain('value="100"');
    expect(html).toContain('12 cuentas activas');
    expect(html).toContain('Sin tarifa');
    expect(html).toContain('3.125');
    expect(html).toMatch(/ USD</);
    const text = html.replace(/<[^>]+>/g, ' ');
    expect(text).not.toMatch(/micro|NaN/i);
  });
  it('sin cambios no hay vista previa ni se puede cancelar', () => {
    expect(html).not.toContain('Vista previa sin guardar');
    expect(html).toMatch(/disabled=""[^>]*>Cancelar cambios/);
  });
});
