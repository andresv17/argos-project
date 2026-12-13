/**
 * Parametros de catalogo del asistente de IA (022, T3267; AD-22-10, D22-09, D22-10): claves `ai.*` en `platform_parameters`, interpretadas aqui con el defecto del codigo. Fila ausente o
 * ilegible = defecto (INV-CFG9-003), nunca un error. Lo que decide Neo NO tiene valor inicial: `ai.model`, `ai.embedding_model` y `ai.monthly_usd_cap` valen `null` (sin fijar) y la
 * tarifa estimada vale 0; el adaptador real falla cerrado sin modelo valido. El interruptor `ai.owner.enabled` nace APAGADO. PURO: sin E/S ni reloj. `ai.vet.*` se anade en el Bloque G (T3383).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, INV-CFG9-003
 */
import { AI_ANSWER_MAX_OUTPUT_TOKENS, AI_GLOBAL_MONTHLY_QUOTA_DEFAULT, AI_GLOBAL_MONTHLY_QUOTA_RANGE, AI_GLOBAL_QUOTA_MAX_DEFAULT, AI_GLOBAL_QUOTA_PERIOD_DEFAULT, AI_GLOBAL_QUOTA_PERIODS, AI_VET_LINK_TOTAL_CAP_DEFAULT, type AiGlobalQuotaPeriod, AI_HISTORY_MAX_TURNS_DEFAULT, AI_HISTORY_MAX_TURNS_RANGE, AI_HISTORY_RETENTION_DAYS_DEFAULT, AI_HISTORY_RETENTION_DAYS_RANGE, AI_OWNER_MONTHLY_QUOTA_DEFAULT, AI_OWNER_MONTHLY_QUOTA_RANGE, AI_OWNER_PERIOD_QUOTA_DEFAULT, AI_OWNER_PERIOD_QUOTA_RANGE } from './ai-limits.ts';
import { OWNER_SYSTEM_PROMPT_DEFAULT, VET_SYSTEM_PROMPT_DEFAULT, isValidSystemPromptBlock } from './ai-prompt.ts';
import { isSafeAiModel } from './ai-provider.ts';

export const AI_PARAMETER_KEYS = [
  'ai.owner.enabled',
  'ai.owner.daily_quota',
  'ai.global_quota_max',
  'ai.global_quota_period',
  'ai.monthly_usd_cap',
  'ai.usd_alert_threshold',
  'ai.model',
  'ai.embedding_model',
  'ai.max_output_tokens',
  'ai.cost_input_micro_usd_per_mtok',
  'ai.cost_output_micro_usd_per_mtok',
  'ai.vet.enabled',
  'ai.vet.daily_quota',
  'ai.vet.link_total_cap',
  'ai.owner.system_prompt',
  'ai.vet.system_prompt',
  'ai.owner.history_max_turns',
  'ai.owner.history_retention_days',
  'ai.owner.monthly_quota',
  'ai.owner.period_quota_max',
  'ai.global_monthly_quota_max',
] as const;
export type AiParameterKey = (typeof AI_PARAMETER_KEYS)[number];

export interface AiParameters {
  readonly enabled: boolean;
  /** Consultas personales por ventana de conteo. 023 (T3618, admin 1.15.1): sale de `ai.owner.period_quota_max`; mientras esa clave no tenga valor legible guardado rige `ai.owner.daily_quota` (DEPRECATED) y, sin ninguna, el defecto 20. */
  readonly ownerPeriodQuota: number;
  /** Consultas globales por mes civil (`ai.global_monthly_quota_max`, 1..1 000 000, defecto 3000); ilegible = defecto. Comparte consumo con el veterinario. */
  readonly globalMonthlyQuotaMax: number;
  /** Cupo mensual por persona (023, T3533, REQ-CUP23-001); ilegible = defecto 200. */
  readonly monthlyQuota: number;
  /** Tope global de consultas por periodo (023, T3615; reemplaza `ai.global_daily_cap`). */
  readonly globalQuotaMax: number;
  readonly globalQuotaPeriod: AiGlobalQuotaPeriod;
  /** Tope mensual en micro-USD; `null` = sin fijar (Neo, T3275). */
  readonly monthlyUsdCapMicros: number | null;
  readonly usdAlertThresholdPercent: number;
  readonly model: string | null;
  readonly embeddingModel: string | null;
  readonly maxOutputTokens: number;
  readonly costInputMicrosPerMillion: number;
  readonly costOutputMicrosPerMillion: number;
  /** Asistente del veterinario por enlace (Bloque G): interruptor INDEPENDIENTE de `enabled` (INV-022-005); nace apagado. */
  readonly vetEnabled: boolean;
  /** Consultas por hash del token y por IP, por dia civil (D22-09; defecto 5 desde 023, D23-25 a). */
  readonly vetDailyQuota: number;
  /** Consultas de VIDA del enlace del veterinario (023, T3616; defecto 10). */
  readonly vetLinkTotalCap: number;
  /** Bloques EDITABLES del prompt de sistema (admin 1.12.0): valor valido de la fila o defecto del codigo. NUNCA sale en `status`, respuestas ni logs (INV-022-011). */
  readonly ownerSystemPrompt: string;
  readonly vetSystemPrompt: string;
  /** Historial del asistente (E1, admin 1.13.0): N turnos (1..50, defecto 10) y D dias (1..365, defecto 30); ilegible o fuera de rango = defecto (INV-CFG9-003). */
  readonly historyMaxTurns: number;
  readonly historyRetentionDays: number;
}

/** Defectos que fijo Neo (Nivel 2, 2026-12-09): fila ausente o ilegible = este valor (INV-CFG9-003). El interruptor del asistente sigue APAGADO por defecto. */
export const AI_MODEL_DEFAULT_VALUE = 'gemini-3.1-flash-lite';
export const AI_EMBEDDING_MODEL_DEFAULT_VALUE = 'text-multilingual-embedding-002';
export const AI_MONTHLY_USD_CAP_DEFAULT = 5;
export const AI_COST_INPUT_DEFAULT = 250_000;
export const AI_COST_OUTPUT_DEFAULT = 1_500_000;
export const AI_DAILY_QUOTA_RANGE = { min: 1, max: 1000 } as const;
/** Respaldo de `ai.owner.daily_quota` (DEPRECATED) cuando `ai.owner.period_quota_max` no es legible: solo 1..150; fuera de rango = defecto 20, no se recorta (admin-parameters 1.15.2). */
export const AI_DAILY_QUOTA_FALLBACK_RANGE = { min: 1, max: 150 } as const;
export const AI_VET_DAILY_QUOTA_DEFAULT = 5;
export const AI_VET_LINK_TOTAL_CAP_RANGE = { min: 1, max: 1000 } as const;
export const AI_VET_QUOTA_RANGE = { min: 1, max: 1000 } as const;
export const AI_GLOBAL_CAP_RANGE = { min: 1, max: 100_000 } as const;
export const AI_MAX_OUTPUT_TOKENS_RANGE = { min: 16, max: 2048 } as const;
export const AI_MONTHLY_USD_CAP_MAX = 100_000;
export const AI_USD_ALERT_DEFAULT_PERCENT = 80;
const MICROS_PER_USD = 1_000_000;
const CANONICAL_INTEGER = /^(0|[1-9][0-9]{0,15})$/;

const int = (raw: string | null | undefined, min: number, max: number): number | null => {
  if (typeof raw !== 'string' || !CANONICAL_INTEGER.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) && n >= min && n <= max ? n : null;
};

export function interpretAiParameters(read: (key: AiParameterKey) => string | null | undefined): AiParameters {
  const usd = int(read('ai.monthly_usd_cap'), 1, AI_MONTHLY_USD_CAP_MAX) ?? AI_MONTHLY_USD_CAP_DEFAULT;
  const model = read('ai.model');
  const embedding = read('ai.embedding_model');
  return {
    enabled: read('ai.owner.enabled') === 'true',
    ownerSystemPrompt: ((raw) => (isValidSystemPromptBlock(raw) ? raw : OWNER_SYSTEM_PROMPT_DEFAULT))(read('ai.owner.system_prompt')),
    vetSystemPrompt: ((raw) => (isValidSystemPromptBlock(raw) ? raw : VET_SYSTEM_PROMPT_DEFAULT))(read('ai.vet.system_prompt')),
    historyMaxTurns: int(read('ai.owner.history_max_turns'), AI_HISTORY_MAX_TURNS_RANGE.min, AI_HISTORY_MAX_TURNS_RANGE.max) ?? AI_HISTORY_MAX_TURNS_DEFAULT,
    historyRetentionDays: int(read('ai.owner.history_retention_days'), AI_HISTORY_RETENTION_DAYS_RANGE.min, AI_HISTORY_RETENTION_DAYS_RANGE.max) ?? AI_HISTORY_RETENTION_DAYS_DEFAULT,
    vetEnabled: read('ai.vet.enabled') === 'true',
    vetDailyQuota: int(read('ai.vet.daily_quota'), AI_VET_QUOTA_RANGE.min, AI_VET_QUOTA_RANGE.max) ?? AI_VET_DAILY_QUOTA_DEFAULT,
    monthlyQuota: int(read('ai.owner.monthly_quota'), AI_OWNER_MONTHLY_QUOTA_RANGE.min, AI_OWNER_MONTHLY_QUOTA_RANGE.max) ?? AI_OWNER_MONTHLY_QUOTA_DEFAULT,
    ownerPeriodQuota: int(read('ai.owner.period_quota_max'), AI_OWNER_PERIOD_QUOTA_RANGE.min, AI_OWNER_PERIOD_QUOTA_RANGE.max) ?? int(read('ai.owner.daily_quota'), AI_DAILY_QUOTA_FALLBACK_RANGE.min, AI_DAILY_QUOTA_FALLBACK_RANGE.max) ?? AI_OWNER_PERIOD_QUOTA_DEFAULT,
    globalMonthlyQuotaMax: int(read('ai.global_monthly_quota_max'), AI_GLOBAL_MONTHLY_QUOTA_RANGE.min, AI_GLOBAL_MONTHLY_QUOTA_RANGE.max) ?? AI_GLOBAL_MONTHLY_QUOTA_DEFAULT,
    globalQuotaMax: int(read('ai.global_quota_max'), AI_GLOBAL_CAP_RANGE.min, AI_GLOBAL_CAP_RANGE.max) ?? AI_GLOBAL_QUOTA_MAX_DEFAULT,
    globalQuotaPeriod: ((raw) => ((AI_GLOBAL_QUOTA_PERIODS as readonly string[]).includes(raw ?? '') ? (raw as AiGlobalQuotaPeriod) : AI_GLOBAL_QUOTA_PERIOD_DEFAULT))(read('ai.global_quota_period')),
    vetLinkTotalCap: int(read('ai.vet.link_total_cap'), AI_VET_LINK_TOTAL_CAP_RANGE.min, AI_VET_LINK_TOTAL_CAP_RANGE.max) ?? AI_VET_LINK_TOTAL_CAP_DEFAULT,
    monthlyUsdCapMicros: usd * MICROS_PER_USD,
    usdAlertThresholdPercent: int(read('ai.usd_alert_threshold'), 1, 100) ?? AI_USD_ALERT_DEFAULT_PERCENT,
    model: typeof model === 'string' && isSafeAiModel(model) ? model : AI_MODEL_DEFAULT_VALUE,
    embeddingModel: typeof embedding === 'string' && /^[a-z0-9][a-z0-9._-]{2,80}$/.test(embedding) ? embedding : AI_EMBEDDING_MODEL_DEFAULT_VALUE,
    maxOutputTokens: int(read('ai.max_output_tokens'), AI_MAX_OUTPUT_TOKENS_RANGE.min, AI_MAX_OUTPUT_TOKENS_RANGE.max) ?? AI_ANSWER_MAX_OUTPUT_TOKENS,
    costInputMicrosPerMillion: int(read('ai.cost_input_micro_usd_per_mtok'), 0, 1_000_000_000) ?? AI_COST_INPUT_DEFAULT,
    costOutputMicrosPerMillion: int(read('ai.cost_output_micro_usd_per_mtok'), 0, 1_000_000_000) ?? AI_COST_OUTPUT_DEFAULT,
  };
}
