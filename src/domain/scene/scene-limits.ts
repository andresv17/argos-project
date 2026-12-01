/**
 * Limites de escenas administrables (feature 017, Bloque A2, T2410; ADR-017-14, AD-17-13, AD-17-17, AD-17-18, AD-17-24). PURO: sin E/S, sin reloj, sin entorno; enteros en micro-USD.
 * Catalogo cerrado de 12 claves (AD-17-27) (T_GEN y T_LEASE se quedan en codigo, AD-17-19), semilla unica, regla de guardado `cupo x costo del modelo activo <= techo`, ventanas de la cuota propia,
 * orden de bloqueo por causa y gasto reconstruible solo de costos por intento.
 *
 * @implements REQ-BUG17-004, REQ-BUG17-005, REQ-BUG17-006, REQ-BUG17-007, REQ-BUG17-008, REQ-BUG17-009, REQ-BUG17-010, INV-BUG17-004, INV-BUG17-006, EDGE-017-008, EDGE-017-010, EDGE-017-011, EDGE-017-013
 */

import { shiftIsoTimestamp, toEpochDays } from '../shared/date-utils.ts';
import { nextQuotaWindow, quotaWindowOf } from './quota-window.ts';
import { epochMillis } from './utc-instant.ts';

/** Techo absoluto de codigo del techo mensual editable (Q17-A2-02, AD-17-21): 5 USD en µUSD. Subirlo es cambio de codigo de Nivel 2. */
export const SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD = 5_000_000;

export type SceneLimitScope = 'PLATFORM_MONTH' | 'PER_USER_PERIOD' | 'PER_USER_SCENE_DAY' | 'PER_USER_DAY' | 'PER_USER_SCENE' | 'PLATFORM_INSTANT';
export type SceneLimitUnit = 'MICRO_USD' | 'IMAGES' | 'GENERATIONS' | 'ATTEMPTS' | 'SECONDS' | 'PETS' | 'PERIOD';
export type SceneUserQuotaPeriod = 'DAY' | 'WEEK' | 'MONTH';

export interface SceneLimitCatalogEntry {
  readonly key: string;
  readonly unit: SceneLimitUnit;
  readonly scope: SceneLimitScope;
  readonly defaultValue: number | string;
  readonly min: number | null;
  readonly max: number | null;
}

const COST_MODEL_25 = 'gemini-2.5-flash-image';
const COST_MODEL_31 = 'gemini-3.1-flash-image';

/** Semilla unica (Q17-A2-01, AD-17-20): cupo 80, techo 5 USD, costos del Anexo A. */
export const SCENE_LIMITS_SEED: Readonly<Record<string, number | string>> = Object.freeze({
  'scene.monthly_cap_micro_usd': 5_000_000,
  'scene.monthly_cap_absolute_micro_usd': 5_000_000,
  'scene.cost_micro_usd.gemini-2.5-flash-image': 45_000,
  'scene.cost_micro_usd.gemini-3.1-flash-image': 75_000,
  'scene.global_quota_max': 80,
  'scene.user_quota.max': 5,
  'scene.user_quota.period': 'MONTH',
  'scene.limit.failed_per_user_scene_day': 10,
  'scene.limit.closed_without_call_per_user_scene_day': 20,
  'scene.limit.attempts_per_user_day': 15,
  'scene.limit.cooldown_seconds': 60,
  'scene.limit.max_pets': 8,
});

const entry = (key: string, unit: SceneLimitUnit, scope: SceneLimitScope, min: number | null, max: number | null): SceneLimitCatalogEntry =>
  Object.freeze({ key, unit, scope, defaultValue: SCENE_LIMITS_SEED[key] as number | string, min, max });

/** Catalogo cerrado (INV-BUG17-006): 12 claves, sin crear mas desde la interfaz. */
export const SCENE_LIMIT_CATALOG: readonly SceneLimitCatalogEntry[] = Object.freeze([
  entry('scene.monthly_cap_micro_usd', 'MICRO_USD', 'PLATFORM_MONTH', 1, SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD),
  entry('scene.monthly_cap_absolute_micro_usd', 'MICRO_USD', 'PLATFORM_INSTANT', 1, SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD),
  entry(`scene.cost_micro_usd.${COST_MODEL_25}`, 'MICRO_USD', 'PLATFORM_MONTH', 1, 1_000_000),
  entry(`scene.cost_micro_usd.${COST_MODEL_31}`, 'MICRO_USD', 'PLATFORM_MONTH', 1, 1_000_000),
  entry('scene.global_quota_max', 'IMAGES', 'PLATFORM_MONTH', 1, 5_000_000),
  entry('scene.user_quota.max', 'GENERATIONS', 'PER_USER_PERIOD', 1, 50),
  entry('scene.user_quota.period', 'PERIOD', 'PER_USER_PERIOD', null, null),
  entry('scene.limit.failed_per_user_scene_day', 'ATTEMPTS', 'PER_USER_SCENE_DAY', 1, 1000),
  entry('scene.limit.closed_without_call_per_user_scene_day', 'ATTEMPTS', 'PER_USER_SCENE_DAY', 1, 1000),
  entry('scene.limit.attempts_per_user_day', 'ATTEMPTS', 'PER_USER_DAY', 1, 1000),
  entry('scene.limit.cooldown_seconds', 'SECONDS', 'PER_USER_SCENE', 0, 3600),
  entry('scene.limit.max_pets', 'PETS', 'PLATFORM_INSTANT', 1, 8),
]);

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Regla de guardado (REQ-BUG17-007, SC-017-015)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------

export interface SceneSaveRuleInput {
  readonly monthlyCapMicroUsd: number;
  /** Techo absoluto OPERATIVO vigente (AD-17-27); ausente = tope duro de codigo. */
  readonly absoluteMicroUsd?: number | null;
  readonly globalQuotaMax: number;
  readonly activeModel: string;
  /** Costo por imagen por modelo; solo interviene el del modelo ACTIVO. */
  readonly costs: Readonly<Record<string, number>>;
}

export interface SceneSaveRuleResult {
  readonly accepted: boolean;
  /** `floor(techo / costo)`: cuantas imagenes caben (0 si no hay costo valido). */
  readonly fits: number;
  /** `cupo x costo` del modelo activo. */
  readonly capacityMicroUsd: number;
}

/** Techo EFECTIVO (AD-17-27, EDGE-017-018): `min(techo, absoluto, tope duro)`; el absoluto ausente o invalido (`null`) cae al tope duro. */
export function effectiveMonthlyCap(monthlyCapMicroUsd: number, absoluteMicroUsd: number | null): number {
  return Math.min(monthlyCapMicroUsd, absoluteMicroUsd ?? SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD, SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD);
}

/** Acepta si `cupo x costo <= techo` y el techo no supera el absoluto de codigo; el costo del modelo no activo no interviene. */
export function evaluateSceneSaveRule(input: SceneSaveRuleInput): SceneSaveRuleResult {
  const cost = input.costs[input.activeModel];
  if (cost === undefined || !Number.isInteger(cost) || cost < 1) return { accepted: false, fits: 0, capacityMicroUsd: 0 };
  const capacityMicroUsd = input.globalQuotaMax * cost;
  const fits = Math.floor(input.monthlyCapMicroUsd / cost);
  const absolute = Math.min(input.absoluteMicroUsd ?? SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD, SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD);
  const withinAbsolute = input.monthlyCapMicroUsd >= 1 && input.monthlyCapMicroUsd <= absolute;
  return { accepted: withinAbsolute && capacityMicroUsd <= input.monthlyCapMicroUsd, fits, capacityMicroUsd };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Ventanas de la cuota propia (REQ-BUG17-008, EDGE-017-013)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------

export interface SceneUserQuotaWindow {
  readonly windowKey: string;
  readonly resetsAt: string;
}

const MS_PER_DAY = 86_400_000;
const addDays = (isoDate: string, days: number): string => shiftIsoTimestamp(`${isoDate}T00:00:00.000Z`, days * MS_PER_DAY).slice(0, 10);
const localMidnightUtc = (isoDate: string, utcOffsetMinutes: number): string => shiftIsoTimestamp(`${isoDate}T00:00:00.000Z`, -utcOffsetMinutes * 60_000);

/** Clave ISO-8601 de semana `YYYY-Www` (lunes a domingo) y fecha del lunes siguiente. */
function isoWeekOf(isoDate: string): { key: string; nextMonday: string } {
  const days = toEpochDays(isoDate);
  const weekday = (((days + 3) % 7) + 7) % 7; // 0 = lunes
  const thursday = addDays(isoDate, 3 - weekday);
  const year = thursday.slice(0, 4);
  const dayOfYear = toEpochDays(thursday) - toEpochDays(`${year}-01-01`);
  const week = Math.floor(dayOfYear / 7) + 1;
  return { key: `${year}-W${String(week).padStart(2, '0')}`, nextMonday: addDays(isoDate, 7 - weekday) };
}

/**
 * Ventana de la cuota propia: clave de periodo y renovacion al inicio del siguiente (00:00 local). `today` es la fecha local `YYYY-MM-DD` y `utcOffsetMinutes` el desfase de la zona
 * (-300 para America/Bogota), ambos aportados por la composicion. Cambiar el periodo cambia la clave: el contador efectivo parte de cero.
 */
export function userQuotaWindow(period: SceneUserQuotaPeriod, today: string, utcOffsetMinutes: number): SceneUserQuotaWindow {
  if (period === 'DAY') return { windowKey: today, resetsAt: localMidnightUtc(addDays(today, 1), utcOffsetMinutes) };
  if (period === 'WEEK') {
    const week = isoWeekOf(today);
    return { windowKey: week.key, resetsAt: localMidnightUtc(week.nextMonday, utcOffsetMinutes) };
  }
  const month = quotaWindowOf(today);
  return { windowKey: month, resetsAt: localMidnightUtc(`${nextQuotaWindow(month)}-01`, utcOffsetMinutes) };
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Orden de verificacion y un codigo por causa (REQ-BUG17-010, AD-17-13)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------

export interface GenerationBlockInput {
  readonly spendCapReached: boolean;
  readonly globalExhausted: boolean;
  readonly userQuotaRemaining: number;
  readonly cooldownActive: boolean;
  readonly failedLimit: boolean;
  readonly closedLimit: boolean;
  readonly actorLimit: boolean;
}

export interface GenerationBlock {
  readonly code: string;
  readonly status: 409 | 429;
}

/** Primer bloqueo en el orden techo USD -> cupo global -> cuota propia -> antiabuso (cooldown, fallos, cerrados, actor); `null` si ninguno. */
export function decideGenerationBlock(input: GenerationBlockInput): GenerationBlock | null {
  if (input.spendCapReached) return { code: 'ERR-SCENE-SPEND-CAP-REACHED', status: 409 };
  if (input.globalExhausted) return { code: 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', status: 409 };
  if (input.userQuotaRemaining <= 0) return { code: 'ERR-SCENE-QUOTA-EXCEEDED', status: 409 };
  if (input.cooldownActive) return { code: 'ERR-SCENE-COOLDOWN-ACTIVE', status: 429 };
  if (input.failedLimit) return { code: 'ERR-SCENE-FAILED-LIMIT', status: 429 };
  if (input.closedLimit) return { code: 'ERR-SCENE-CLOSED-LIMIT', status: 429 };
  if (input.actorLimit) return { code: 'ERR-SCENE-ACTOR-LIMIT', status: 429 };
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Gasto del mes (INV-BUG17-004, EDGE-017-010, EDGE-017-011)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------

export interface SceneSpendAttemptCost {
  readonly providerModel: string | null;
  readonly providerCallStartedAt: string | null;
  /** Costo vigente guardado al marcar la llamada; `null` en intentos previos a la migracion. */
  readonly providerCostMicroUsd: number | null;
}

/** Referencia del Anexo A por modelo (valores semilla); solo para intentos previos a la migracion sin costo guardado. */
const ANNEX_A_REFERENCE_MICRO_USD: Readonly<Record<string, number>> = {
  [COST_MODEL_25]: SCENE_LIMITS_SEED[`scene.cost_micro_usd.${COST_MODEL_25}`] as number,
  [COST_MODEL_31]: SCENE_LIMITS_SEED[`scene.cost_micro_usd.${COST_MODEL_31}`] as number,
};
const ANNEX_A_MAX_MICRO_USD = Math.max(...Object.values(ANNEX_A_REFERENCE_MICRO_USD));

/** Suma el costo guardado por cada intento con llamada; con costo `null` usa la referencia del Anexo A de su modelo (cota maxima si el modelo no figura). Sin llamada no suma. */
export function sceneMonthSpend(attempts: readonly SceneSpendAttemptCost[]): number {
  let total = 0;
  for (const attempt of attempts) {
    if (attempt.providerCallStartedAt === null) continue;
    total += attempt.providerCostMicroUsd ?? ANNEX_A_REFERENCE_MICRO_USD[attempt.providerModel ?? ''] ?? ANNEX_A_MAX_MICRO_USD;
  }
  return total;
}

/** Techo alcanzado si `gasto + costo > techo`; `==` se acepta (frontera exacta, REQ-BUG17-004). */
export function isSpendCapReached(spendMicroUsd: number, capMicroUsd: number, costMicroUsd: number): boolean {
  return spendMicroUsd + costMicroUsd > capMicroUsd;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------
// Antiabuso por usuario (REQ-BUG17-010, INV-BUG17-007, EDGE-017-015)
// ---------------------------------------------------------------------------------------------------------------------------------------------------------

export const USER_ATTEMPT_WINDOW_SECONDS = 86_400;

export interface UserAttemptLimitsInput {
  /** Instante de la operacion (UTC canonico). */
  readonly now: string;
  readonly cooldownSeconds: number;
  /** Inicio y resultado del ultimo intento DEL USUARIO en la escena (`null` si no hay o sigue en vuelo): el enfriamiento solo rige tras `SUCCEEDED`. */
  readonly lastStartedAt: string | null;
  readonly lastOutcome: 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | null;
  /** Fallos con llamada del usuario en la escena (24 h) y su limite. */
  readonly failed: { readonly count: number; readonly oldestAt: string | null; readonly max: number };
  /** Cerrados sin llamada del usuario en la escena (24 h) y su limite. */
  readonly closedWithoutCall: { readonly count: number; readonly oldestAt: string | null; readonly max: number };
  /** Intentos iniciados por el usuario (todas las escenas, 24 h) y su limite. */
  readonly actor: { readonly count: number; readonly oldestAt: string | null; readonly max: number };
}

export type UserAttemptLimitsResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly code: 'ERR-SCENE-COOLDOWN-ACTIVE' | 'ERR-SCENE-FAILED-LIMIT' | 'ERR-SCENE-CLOSED-LIMIT' | 'ERR-SCENE-ACTOR-LIMIT'; readonly retryAfterSeconds: number };

const msOf = epochMillis;
const secondsUntil = (targetMs: number, nowMs: number): number => Math.max(1, Math.ceil((targetMs - nowMs) / 1000));
const windowRetry = (oldest: string | null, nowMs: number): number => (oldest === null ? USER_ATTEMPT_WINDOW_SECONDS : secondsUntil(msOf(oldest) + USER_ATTEMPT_WINDOW_SECONDS * 1000, nowMs));

/** Antiabuso en el orden enfriamiento -> fallos -> cerrados sin llamada -> intentos del usuario; cada causa con su propio codigo y `Retry-After` exacto. Cooldown 0 = desactivado. */
export function evaluateUserAttemptLimits(input: UserAttemptLimitsInput): UserAttemptLimitsResult {
  const now = msOf(input.now);
  if (input.cooldownSeconds > 0 && input.lastStartedAt !== null && input.lastOutcome === 'SUCCEEDED') {
    const readyAt = msOf(input.lastStartedAt) + input.cooldownSeconds * 1000;
    if (now < readyAt) return { allowed: false, code: 'ERR-SCENE-COOLDOWN-ACTIVE', retryAfterSeconds: secondsUntil(readyAt, now) };
  }
  if (input.failed.count >= input.failed.max) return { allowed: false, code: 'ERR-SCENE-FAILED-LIMIT', retryAfterSeconds: windowRetry(input.failed.oldestAt, now) };
  if (input.closedWithoutCall.count >= input.closedWithoutCall.max) return { allowed: false, code: 'ERR-SCENE-CLOSED-LIMIT', retryAfterSeconds: windowRetry(input.closedWithoutCall.oldestAt, now) };
  if (input.actor.count >= input.actor.max) return { allowed: false, code: 'ERR-SCENE-ACTOR-LIMIT', retryAfterSeconds: windowRetry(input.actor.oldestAt, now) };
  return { allowed: true };
}
