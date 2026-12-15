/**
 * Textos y entradas de la tarjeta «Costo mensual estimado» de /admin → Parámetros (024, Bloque N, T4154, #182; prototipo T4151 con valores por defecto a..n). Puro: arma las entradas de
 * `estimateMonthlyUserCost` desde los parámetros vigentes y los borradores del cliente. Todo importe sale en USD (INV-024-007). Un rubro sin tarifa cuenta 0 y se rotula (EDGE-024-013).
 * El guardado de cada tope sigue en su propia tarjeta (defecto g): aquí solo hay vista previa sin guardar y «Cancelar cambios».
 *
 * @implements REQ-COS24-002, REQ-COS24-003, EDGE-024-013, INV-024-007, SC-024-012
 */
import { AI_ANSWER_MAX_OUTPUT_TOKENS } from '../../domain/ai/ai-limits.ts';
import { PROJECTED_USERS_DEFAULT, PROJECTED_USERS_RANGE, TOKENS_ENTRADA_MEDIOS, vetMonthlyQueries, type CostInputs, type Rate } from './monthly-cost-estimate.ts';
import type { ParameterView } from './parameters-api.ts';
import type { LimitItemView } from './scene-limits-view.ts';

export const COST_CARD_TITLE = 'Costo mensual estimado';
export const COST_CARD_PURPOSE = 'Cuánto costaría un usuario al mes si consume el 100 % de cada tope. Valores en USD. Edita un tope y el desglose se recalcula al instante, sin guardar.';
export const COST_DRAFT_TITLE = 'Vista previa sin guardar.';
export const COST_DRAFT_BODY = 'Estos valores aún no están guardados. Cancela para volver a los vigentes. Para guardar un tope, edítalo en su tarjeta.';
export const COST_CANCEL = 'Cancelar cambios';
export const COST_NO_RATE = 'Sin tarifa';
export const COST_INCOMPLETE = 'Total incompleto: los rubros sin tarifa cuentan 0.';
export const COST_TOKENS_NOTE = `Tokens de entrada medios por consulta del asistente: ${TOKENS_ENTRADA_MEDIOS.toLocaleString('es-CO')} (estimación fija: contexto máximo de resumen y pregunta a 4 caracteres por token).`;
export const COST_EMAILS_HINT = 'Aún no existe un tope de correos por usuario en los parámetros: escribe cuántos correos al mes recibe un usuario como máximo.';
export const COST_N_HINT = `De ${PROJECTED_USERS_RANGE.min} a ${PROJECTED_USERS_RANGE.max.toLocaleString('es-CO')}. No se guarda.`;
export const COST_N_INVALID = `Escribe un entero entre ${PROJECTED_USERS_RANGE.min} y ${PROJECTED_USERS_RANGE.max.toLocaleString('es-CO')}.`;
export const COST_ROW_LABEL = { scenes: 'Escenas', owner: 'Asistente IA del dueño', vet: 'Asistente IA del veterinario', emails: 'Correos' } as const;

export type CostDraftKey = 'scene' | 'owner' | 'vet' | 'emails';
export type CostDrafts = Readonly<Record<CostDraftKey, string>>;
export const COST_DRAFT_KEYS: readonly CostDraftKey[] = ['scene', 'owner', 'vet', 'emails'];
export const COST_CATALOG_KEY = { scene: 'scene.user_monthly_quota_max', owner: 'ai.owner.monthly_quota', vet: 'ai.vet.daily_quota' } as const;
export const COST_DRAFT_LABEL: Readonly<Record<CostDraftKey, { readonly label: string; readonly help: string }>> = {
  scene: { label: 'Tope mensual de escenas', help: 'Imágenes por usuario y mes' },
  owner: { label: 'Cupo mensual del asistente', help: 'Consultas por mes' },
  vet: { label: 'Cupo diario del veterinario', help: 'Consultas por día × 30' },
  emails: { label: 'Correos al mes por usuario', help: 'Tope de correos' },
};

const intOf = (raw: string | undefined): number | null => (raw !== undefined && /^\d{1,9}$/.test(raw) ? Number(raw) : null);
const paramValue = (params: readonly ParameterView[], key: string): string | undefined => params.find((p) => p.key === key)?.value;

/** Borradores iniciales = valores vigentes (los correos nacen en 0: no hay clave). */
export function currentDrafts(params: readonly ParameterView[]): CostDrafts {
  return {
    scene: paramValue(params, COST_CATALOG_KEY.scene) ?? '0',
    owner: paramValue(params, COST_CATALOG_KEY.owner) ?? '0',
    vet: paramValue(params, COST_CATALOG_KEY.vet) ?? '0',
    emails: '0',
  };
}
export const isDirty = (drafts: CostDrafts, base: CostDrafts): boolean => COST_DRAFT_KEYS.some((k) => drafts[k] !== base[k]);

/** Costo por imagen del modelo vigente (`scene.cost_micro_usd.<modelo>`); sin esa fila, `null` (rubro sin tarifa). */
export function sceneRate(params: readonly ParameterView[], limits: readonly LimitItemView[]): Rate {
  const model = paramValue(params, 'scene.provider_model');
  if (model === undefined) return null;
  const item = limits.find((i) => (i.key as string) === `scene.cost_micro_usd.${model}`);
  return item !== undefined && typeof item.value === 'number' ? item.value : null;
}

export interface CostContext {
  readonly params: readonly ParameterView[];
  readonly limits: readonly LimitItemView[];
  readonly existingUsers: number;
  readonly projectedUsers: number;
}
/** Entradas de la función pura; un borrador ilegible cuenta 0. Tarifas de entrada y salida: `null` si el parámetro no llega. */
export function buildCostInputs(ctx: CostContext, drafts: CostDrafts): CostInputs {
  const rate = (key: string): Rate => intOf(paramValue(ctx.params, key));
  const emailRate = rate('email.cost_micro_usd_per_email');
  return {
    sceneMonthlyQuota: intOf(drafts.scene) ?? 0,
    sceneCostMicroUsd: sceneRate(ctx.params, ctx.limits),
    ownerMonthlyQueries: intOf(drafts.owner) ?? 0,
    vetMonthlyQueries: vetMonthlyQueries(intOf(drafts.vet) ?? 0),
    avgInputTokens: TOKENS_ENTRADA_MEDIOS,
    maxOutputTokens: AI_ANSWER_MAX_OUTPUT_TOKENS,
    inputRateMicroPerMtok: rate('ai.cost_input_micro_usd_per_mtok'),
    outputRateMicroPerMtok: rate('ai.cost_output_micro_usd_per_mtok'),
    emailsPerMonth: intOf(drafts.emails) ?? 0,
    // Tarifa 0 (defecto) = sin tarifa: el rubro se rotula (EDGE-024-013).
    emailCostMicroUsd: emailRate === null || emailRate === 0 ? null : emailRate,
    existingUsers: ctx.existingUsers,
    projectedUsers: ctx.projectedUsers,
  };
}
export { PROJECTED_USERS_DEFAULT };
