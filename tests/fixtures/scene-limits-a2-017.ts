/**
 * Utilidades de las pruebas ROJAS del bloque A2 (feature 017, T2403..T2406; `/keymaker`). Los modulos de A2 (`domain/scene/scene-limits`, casos de uso de `/admin`, `getSceneAllowances`) aun NO existen:
 * se cargan por import dinamico con ruta en variable (tsc no la resuelve) para que cada prueba falle por su causa real (modulo/funcion ausente o comportamiento distinto), no por sintaxis.
 * Cuando T2410..T2416 creen los modulos, estas pruebas pasan a evaluar el contrato real. Sin PII ni claves reales.
 */
export const SCENE_LIMITS_MODULE = '../../src/domain/scene/scene-limits.ts';

/** Carga un modulo de produccion por ruta relativa a `tests/unit/`; si no existe, la prueba falla con el error de carga (causa real: implementacion ausente). */
export async function loadModule<T = Record<string, unknown>>(path: string): Promise<T> {
  return (await import(/* @vite-ignore */ path)) as T;
}

/** Funcion exportada por el modulo; si falta lanza un error legible con el nombre (causa real: funcion ausente). */
export async function fn<R = unknown>(path: string, name: string): Promise<(...args: never[]) => R> {
  const mod = await loadModule<Record<string, unknown>>(path);
  const value = mod[name];
  if (typeof value !== 'function') throw new Error(`falta la funcion ${name} en ${path}`);
  return value as (...args: never[]) => R;
}

/** Constante exportada por el modulo; si falta lanza un error legible con el nombre. */
export async function constant<R = unknown>(path: string, name: string): Promise<R> {
  const mod = await loadModule<Record<string, unknown>>(path);
  if (!(name in mod)) throw new Error(`falta la constante ${name} en ${path}`);
  return mod[name] as R;
}

/** Las 14 claves cerradas (T2447, AD-17-40; 023 T3618: +3 por admin-parameters 1.15.1, INV-BUG17-006 enmendada) del contrato `scene-limits.schema.json` y su alcance (AD-17-24). */
export const LIMIT_KEYS = [
  'scene.monthly_cap_micro_usd',
  'scene.cost_micro_usd.gemini-2.5-flash-image',
  'scene.cost_micro_usd.gemini-3.1-flash-image',
  'scene.global_quota_max',
  'scene.user_quota.max',
  'scene.user_quota.period',
  'scene.limit.failed_per_user_scene_day',
  'scene.limit.closed_without_call_per_user_scene_day',
  'scene.limit.attempts_per_user_day',
  'scene.limit.cooldown_seconds',
  'scene.limit.max_pets',
  'scene.global_period_quota_max',
  'scene.user_monthly_quota_max',
  'scene.usd_alert_threshold',
] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

export const LIMIT_SCOPE: Readonly<Record<LimitKey, string>> = {
  'scene.monthly_cap_micro_usd': 'PLATFORM_MONTH',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'PLATFORM_MONTH',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'PLATFORM_MONTH',
  'scene.global_quota_max': 'PLATFORM_MONTH',
  'scene.user_quota.max': 'PER_USER_PERIOD',
  'scene.user_quota.period': 'PER_USER_PERIOD',
  'scene.limit.failed_per_user_scene_day': 'PER_USER_SCENE_DAY',
  'scene.limit.closed_without_call_per_user_scene_day': 'PER_USER_SCENE_DAY',
  'scene.limit.attempts_per_user_day': 'PER_USER_DAY',
  'scene.limit.cooldown_seconds': 'PER_USER_SCENE',
  'scene.limit.max_pets': 'PLATFORM_INSTANT',
  'scene.global_period_quota_max': 'PLATFORM_PERIOD',
  'scene.user_monthly_quota_max': 'PER_USER_MONTH',
  'scene.usd_alert_threshold': 'PLATFORM_MONTH',
};

/** Valores de PRUEBA anclados a la semilla original de 017 (Q17-A2-01, AD-17-20): cupo 80, techo 5 USD, costos 45 000 y 75 000. La semilla del codigo pasa a 39 000 y 67 000 en 023 (admin-parameters 1.15.1 (g)); estas pruebas fijan explicitamente los costos que usan. */
export const SEED_VALUES: Readonly<Record<LimitKey, number | string>> = {
  'scene.monthly_cap_micro_usd': 5_000_000,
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
  'scene.global_period_quota_max': 80,
  'scene.user_monthly_quota_max': 5,
  'scene.usd_alert_threshold': 80,
};

/** Los 7 codigos de bloqueo por causa en el orden de verificacion de REQ-BUG17-010. */
export const BLOCK_ORDER = [
  'ERR-SCENE-SPEND-CAP-REACHED',
  'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED',
  'ERR-SCENE-QUOTA-EXCEEDED',
  'ERR-SCENE-COOLDOWN-ACTIVE',
  'ERR-SCENE-FAILED-LIMIT',
  'ERR-SCENE-CLOSED-LIMIT',
  'ERR-SCENE-ACTOR-LIMIT',
] as const;
