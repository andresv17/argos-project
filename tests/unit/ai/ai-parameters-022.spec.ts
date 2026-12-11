/**
 * T3267 (022, Bloque E, #27): parametros de catalogo del asistente (`ai.*`). Fila ausente o ilegible = defecto del codigo (INV-CFG9-003); el modelo, el tope USD y la tarifa NO tienen valor
 * inicial (los decide Neo, D22-10): `null`/0 hasta entonces. El interruptor nace APAGADO (`ai.owner.enabled=false`) para que ningun despliegue exponga la funcion sin decision de Neo.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, INV-CFG9-003
 */
import { describe, expect, it } from 'vitest';
import { AI_PARAMETER_KEYS, interpretAiParameters } from '../../../src/domain/ai/ai-parameters.ts';
import { OWNER_SYSTEM_PROMPT_DEFAULT, VET_SYSTEM_PROMPT_DEFAULT } from '../../../src/domain/ai/ai-prompt.ts';

const rows = (r: Record<string, string>) => (key: string): string | null => r[key] ?? null;

describe('T3267 parametros ai.* [REQ-IAD22-004, REQ-IAD22-005]', () => {
  it('claves del catalogo (AD-22-10): exactamente las del data-model mas la tarifa estimada', () => {
    expect([...AI_PARAMETER_KEYS]).toEqual([
      'ai.owner.enabled', 'ai.owner.daily_quota', 'ai.global_quota_max', 'ai.global_quota_period', 'ai.monthly_usd_cap', 'ai.usd_alert_threshold', 'ai.model', 'ai.embedding_model', 'ai.max_output_tokens',
      'ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok', 'ai.vet.enabled', 'ai.vet.daily_quota', 'ai.vet.link_total_cap', 'ai.owner.system_prompt', 'ai.vet.system_prompt', 'ai.owner.history_max_turns', 'ai.owner.history_retention_days', 'ai.owner.monthly_quota', 'ai.owner.period_quota_max', 'ai.global_monthly_quota_max',
    ]);
  });
  it('sin filas: defectos de D22-09 (20/dia, 150 global, 512 tokens), apagado, con los defectos de Neo (modelo, embeddings, tope 5 USD, tarifas)', () => {
    expect(interpretAiParameters(rows({}))).toEqual({
      enabled: false, ownerPeriodQuota: 20, monthlyQuota: 200, globalMonthlyQuotaMax: 3000, globalQuotaMax: 150, globalQuotaPeriod: 'DAY', monthlyUsdCapMicros: 5_000_000, usdAlertThresholdPercent: 80, model: 'gemini-3.1-flash-lite', embeddingModel: 'text-multilingual-embedding-002', maxOutputTokens: 512,
      costInputMicrosPerMillion: 250_000, costOutputMicrosPerMillion: 1_500_000, vetEnabled: false, vetDailyQuota: 5, vetLinkTotalCap: 10, ownerSystemPrompt: OWNER_SYSTEM_PROMPT_DEFAULT, vetSystemPrompt: VET_SYSTEM_PROMPT_DEFAULT, historyMaxTurns: 10, historyRetentionDays: 30,
    });
  });
  it('filas validas rigen: interruptor, cupos, tope USD (USD enteros -> micro-USD), alerta, modelo y tarifa', () => {
    const p = interpretAiParameters(rows({
      'ai.owner.enabled': 'true', 'ai.owner.daily_quota': '5', 'ai.global_quota_max': '40', 'ai.global_quota_period': 'WEEK', 'ai.vet.link_total_cap': '25', 'ai.monthly_usd_cap': '25', 'ai.usd_alert_threshold': '90', 'ai.model': 'gemini-test-1', 'ai.embedding_model': 'text-embedding-test', 'ai.max_output_tokens': '256',
      'ai.cost_input_micro_usd_per_mtok': '100000', 'ai.cost_output_micro_usd_per_mtok': '400000',
    }));
    expect(p).toEqual({ enabled: true, ownerPeriodQuota: 5, monthlyQuota: 200, globalMonthlyQuotaMax: 3000, globalQuotaMax: 40, globalQuotaPeriod: 'WEEK', monthlyUsdCapMicros: 25_000_000, usdAlertThresholdPercent: 90, model: 'gemini-test-1', embeddingModel: 'text-embedding-test', maxOutputTokens: 256, costInputMicrosPerMillion: 100000, costOutputMicrosPerMillion: 400000, vetEnabled: false, vetDailyQuota: 5, vetLinkTotalCap: 25, ownerSystemPrompt: OWNER_SYSTEM_PROMPT_DEFAULT, vetSystemPrompt: VET_SYSTEM_PROMPT_DEFAULT, historyMaxTurns: 10, historyRetentionDays: 30 });
  });
  it.each([
    ['ai.owner.enabled', 'si'], ['ai.owner.enabled', 'TRUE'], ['ai.owner.daily_quota', '0'], ['ai.owner.daily_quota', '-3'], ['ai.owner.daily_quota', '1.5'], ['ai.owner.daily_quota', '1001'], ['ai.owner.daily_quota', ' 7'], ['ai.owner.monthly_quota', '-1'], ['ai.owner.monthly_quota', '100001'], ['ai.owner.monthly_quota', '2.5'], ['ai.owner.monthly_quota', ' 5'],
    ['ai.global_quota_max', 'abc'], ['ai.global_quota_max', '0'], ['ai.global_quota_period', 'YEAR'], ['ai.global_quota_period', 'day'], ['ai.vet.link_total_cap', '0'], ['ai.vet.link_total_cap', '1001'], ['ai.monthly_usd_cap', '0'], ['ai.monthly_usd_cap', 'diez'], ['ai.usd_alert_threshold', '0'], ['ai.usd_alert_threshold', '101'], ['ai.model', 'gemini-x/../y'], ['ai.model', 'otro-modelo'], ['ai.max_output_tokens', '8'], ['ai.max_output_tokens', '99999'],
  ])('fila ilegible %s=%s: rige el defecto, sin lanzar', (key, value) => {
    expect(interpretAiParameters(rows({ [key]: value }))).toEqual(interpretAiParameters(rows({})));
  });
});
