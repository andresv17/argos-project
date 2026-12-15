/**
 * Costo mensual estimado por usuario (024, Bloque N, T4153, #182; D24-07; REQ-COS24-001, EDGE-024-013, INV-024-007). Funcion PURA sobre los topes y tarifas vigentes (o en edicion): desglose por rubro en micro-USD con aritmetica
 * ENTERA (`bigint`, sin coma flotante), total por usuario si consume el 100 % de cada tope, tope maximo para los usuarios existentes y proyeccion para *N* usuarios activos. Un rubro SIN tarifa cuenta 0 y se rotula
 * (`missingRate`). Las tarifas se guardan en micro-USD; la interfaz muestra USD con `usdText` (nunca micro-USD). Sin React, red ni reloj.
 *
 * @implements REQ-COS24-001, EDGE-024-013, INV-024-007
 */
import { AI_QUESTION_MAX_CHARS, AI_SUMMARY_MAX_CHARS } from '../../domain/ai/ai-limits.ts';
import { usdText } from './scene-limits-view.ts';

/**
 * TOKENS-ENTRADA-MEDIOS (R-COS24, T4153): tokens de entrada que se asumen por consulta del Asistente IA. CONSTANTE DOCUMENTADA, no parametro de catalogo (decision de Neo, R-COS24). Fuente: el contexto
 * que `ai-limits.ts` deja entrar al modelo (resumen de la mascota `AI_SUMMARY_MAX_CHARS` = 12 000 caracteres y pregunta `AI_QUESTION_MAX_CHARS` = 500) a 4 caracteres por token (regla corriente para
 * texto en espanol), redondeado hacia arriba: ceil(12 500 / 4) = 3 125. Es una ESTIMACION prudente (no incluye el prompt de sistema ni el historial); no es una tarifa ni un dato medido.
 * La vista la declara junto al desglose.
 */
export const CHARS_PER_TOKEN = 4;
export const TOKENS_ENTRADA_MEDIOS = Math.ceil((AI_SUMMARY_MAX_CHARS + AI_QUESTION_MAX_CHARS) / CHARS_PER_TOKEN);

/** Dias de un mes para convertir el cupo diario del veterinario (`ai.vet.daily_quota` x 30, R-COS24). */
export const VET_DAYS_PER_MONTH = 30;
export const vetMonthlyQueries = (dailyQuota: number): number => (Number.isSafeInteger(dailyQuota) && dailyQuota >= 0 ? dailyQuota * VET_DAYS_PER_MONTH : 0);

/** *N* de la proyeccion (D24-07): campo del cliente, entero 1..100 000, defecto 100; no se persiste. */
export const PROJECTED_USERS_RANGE = { min: 1, max: 100_000 } as const;
export const PROJECTED_USERS_DEFAULT = 100;
/** Texto del campo -> *N* valido; `null` si no es un entero canonico en el rango (la vista conserva el valor anterior y avisa). */
export function parseProjectedUsers(raw: string): number | null {
  if (!/^[1-9]\d{0,5}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= PROJECTED_USERS_RANGE.min && n <= PROJECTED_USERS_RANGE.max ? n : null;
}

/** Entero no negativo en micro-USD o conteo; `null` = tarifa ausente (el rubro cuenta 0 y se rotula). */
export type Rate = number | null;

export interface CostInputs {
  /** Imagenes de escena por usuario y mes (`scene.user_monthly_quota_max`) y costo por imagen del modelo y region vigentes (micro-USD). */
  readonly sceneMonthlyQuota: number;
  readonly sceneCostMicroUsd: Rate;
  /** Consultas del Asistente del dueno por mes (`ai.owner.monthly_quota`) y del veterinario por mes (`ai.vet.daily_quota` x 30 o su tope mensual). */
  readonly ownerMonthlyQueries: number;
  readonly vetMonthlyQueries: number;
  /** Tokens de entrada medios por consulta (constante documentada) y de salida maximos (`ai.max_output_tokens`). */
  readonly avgInputTokens: number;
  readonly maxOutputTokens: number;
  /** Tarifas del asistente en micro-USD por millon de tokens (`ai.cost_input_micro_usd_per_mtok`, `ai.cost_output_micro_usd_per_mtok`). */
  readonly inputRateMicroPerMtok: Rate;
  readonly outputRateMicroPerMtok: Rate;
  /** Correos al mes que un usuario puede recibir al tope y costo por correo (`email.cost_micro_usd_per_email`). El tope de correos por usuario NO tiene clave de catalogo hoy: entra como entrada EXPLICITA de la funcion (R-COS24 nota a); quien llama lo declara. */
  readonly emailsPerMonth: number;
  readonly emailCostMicroUsd: Rate;
  /** Cuentas activas existentes (leidas de /admin) y *N* de la proyeccion. */
  readonly existingUsers: number;
  readonly projectedUsers: number;
}

export type CostItemKey = 'scenes' | 'assistantOwner' | 'assistantVet' | 'emails';
export interface CostItem {
  readonly key: CostItemKey;
  readonly label: string;
  readonly microUsd: number;
  /** Texto en USD, p. ej. `0,50 USD` (formato de `usdText`). */
  readonly usd: string;
  /** Falta una tarifa: el rubro cuenta 0 y la interfaz lo rotula. */
  readonly missingRate: boolean;
}
export interface CostEstimate {
  readonly items: readonly CostItem[];
  readonly totalMicroUsd: number;
  readonly totalUsd: string;
  readonly existingUsersCapMicroUsd: number;
  readonly existingUsersCapUsd: string;
  readonly projectedMicroUsd: number;
  readonly projectedUsd: string;
}

export const COST_LABELS: Readonly<Record<CostItemKey, string>> = {
  scenes: 'Escenas',
  assistantOwner: 'Asistente IA del dueño',
  assistantVet: 'Asistente IA del veterinario',
  emails: 'Correos',
};

const isCount = (value: number): boolean => Number.isSafeInteger(value) && value >= 0;
const big = (value: number): bigint => BigInt(isCount(value) ? value : 0);

function item(key: CostItemKey, micro: bigint, missing: boolean): CostItem {
  const microUsd = Number(micro);
  return { key, label: COST_LABELS[key], microUsd, usd: usdText(microUsd), missingRate: missing };
}

/** Costo del asistente por consulta (micro-USD por millon de tokens): `(in x tarifaIn + out x tarifaOut) / 1 000 000`, truncado SOLO al final sobre el total de consultas. */
function assistantMicro(queries: number, i: CostInputs): { micro: bigint; missing: boolean } {
  if (i.inputRateMicroPerMtok === null || i.outputRateMicroPerMtok === null) return { micro: 0n, missing: true };
  const perQueryScaled = big(i.avgInputTokens) * big(i.inputRateMicroPerMtok) + big(i.maxOutputTokens) * big(i.outputRateMicroPerMtok);
  return { micro: (big(queries) * perQueryScaled) / 1_000_000n, missing: false };
}

export function estimateMonthlyUserCost(input: CostInputs): CostEstimate {
  const scenes = input.sceneCostMicroUsd === null ? { micro: 0n, missing: true } : { micro: big(input.sceneMonthlyQuota) * big(input.sceneCostMicroUsd), missing: false };
  const owner = assistantMicro(input.ownerMonthlyQueries, input);
  const vet = assistantMicro(input.vetMonthlyQueries, input);
  const emails = input.emailCostMicroUsd === null ? { micro: 0n, missing: true } : { micro: big(input.emailsPerMonth) * big(input.emailCostMicroUsd), missing: false };
  const total = scenes.micro + owner.micro + vet.micro + emails.micro;
  const cap = total * big(input.existingUsers);
  const projected = total * big(input.projectedUsers);
  return {
    items: [item('scenes', scenes.micro, scenes.missing), item('assistantOwner', owner.micro, owner.missing), item('assistantVet', vet.micro, vet.missing), item('emails', emails.micro, emails.missing)],
    totalMicroUsd: Number(total),
    totalUsd: usdText(Number(total)),
    existingUsersCapMicroUsd: Number(cap),
    existingUsersCapUsd: usdText(Number(cap)),
    projectedMicroUsd: Number(projected),
    projectedUsd: usdText(Number(projected)),
  };
}
