/**
 * Catálogo de parámetros de plataforma en código (feature 005): fuente única de clave, tipo, defecto y rango (MIF-005-07).
 * La fila de BD solo guarda texto; aquí se interpreta. Fila ausente, ilegible o fuera de rango => defecto del código + motivo del aviso (EDGE-005-03).
 * Una clave nueva exige tocar este catálogo, la siembra y `platform-parameter.schema.json`.
 * @implements REQ-PRM-002, REQ-PRM-001, EDGE-005-03, D5-07
 */

import { SCENE_LIMIT_CATALOG, SCENE_LIMITS_SEED } from '../scene/scene-limits.ts';
import { ABSENCE_MIN_INACTIVE_DAYS_DEFAULT, ABSENCE_MIN_INACTIVE_DAYS_FLOOR, ABSENCE_MIN_INACTIVE_DAYS_MAX } from './feature-015-limits.ts';

export const ALBUM_MAX_PHOTOS_PER_PET_KEY = 'album.max_photos_per_pet' as const;
/** Feature 015 (T2074): umbral de inactividad de la disputa por ausencia. No entra en `KNOWN_PARAMETER_KEYS` (005 no cambia de forma): se lee con `getInt` por `IntegerParameterKey`. */
export const ABSENCE_MIN_INACTIVE_DAYS_KEY = 'care.absence_min_inactive_days' as const;

export const KNOWN_PARAMETER_KEYS = [ALBUM_MAX_PHOTOS_PER_PET_KEY] as const;
export type KnownParameterKey = (typeof KNOWN_PARAMETER_KEYS)[number];
/** Claves enteras que interpreta `interpretParameter` y lee `PlatformParameterPort.getInt`. */
export type IntegerParameterKey = KnownParameterKey | typeof ABSENCE_MIN_INACTIVE_DAYS_KEY | SceneLimitIntegerKey;

/** Feature 017 (T2412, ADR-017-09): las claves ENTERAS de los limites de escenas del catalogo de `scene-limits` (14 claves desde 023, T3618) (la clave de periodo es texto y no pasa por `getInt`). */
export const SCENE_LIMIT_INTEGER_KEYS = [
  'scene.monthly_cap_micro_usd',
  'scene.cost_micro_usd.gemini-2.5-flash-image',
  'scene.cost_micro_usd.gemini-3.1-flash-image',
  'scene.global_quota_max',
  'scene.user_quota.max',
  'scene.limit.failed_per_user_scene_day',
  'scene.limit.closed_without_call_per_user_scene_day',
  'scene.limit.attempts_per_user_day',
  'scene.limit.cooldown_seconds',
  'scene.limit.max_pets',
  'scene.global_period_quota_max',
  'scene.user_monthly_quota_max',
  'scene.usd_alert_threshold',
] as const;
export type SceneLimitIntegerKey = (typeof SCENE_LIMIT_INTEGER_KEYS)[number];
export const isSceneLimitIntegerKey = (key: string): key is SceneLimitIntegerKey => (SCENE_LIMIT_INTEGER_KEYS as readonly string[]).includes(key);

const sceneLimitSpecs = (): Record<SceneLimitIntegerKey, IntegerParameterSpec> => {
  const out = {} as Record<SceneLimitIntegerKey, IntegerParameterSpec>;
  for (const key of SCENE_LIMIT_INTEGER_KEYS) {
    const entry = SCENE_LIMIT_CATALOG.find((e) => e.key === key);
    if (entry === undefined || entry.min === null || entry.max === null) throw new Error(`Falta la clave ${key} en el catalogo de limites de escenas`);
    out[key] = { type: 'INTEGER', defaultValue: SCENE_LIMITS_SEED[key] as number, min: entry.min, max: entry.max };
  }
  return out;
};

export interface IntegerParameterSpec {
  readonly type: 'INTEGER';
  readonly defaultValue: number;
  readonly min: number;
  readonly max: number;
}

export const PARAMETER_CATALOG: Readonly<Record<IntegerParameterKey, IntegerParameterSpec>> = {
  [ALBUM_MAX_PHOTOS_PER_PET_KEY]: { type: 'INTEGER', defaultValue: 10, min: 1, max: 50 },
  [ABSENCE_MIN_INACTIVE_DAYS_KEY]: { type: 'INTEGER', defaultValue: ABSENCE_MIN_INACTIVE_DAYS_DEFAULT, min: ABSENCE_MIN_INACTIVE_DAYS_FLOOR, max: ABSENCE_MIN_INACTIVE_DAYS_MAX },
  ...sceneLimitSpecs(),
};

/** TTL máximo de la caché por instancia (D5-07). */
export const PARAMETER_CACHE_TTL_MS = 60_000;

export type ParameterWarningReason = 'ABSENT' | 'UNREADABLE' | 'OUT_OF_RANGE';

export interface InterpretedParameter {
  readonly value: number;
  readonly warning: ParameterWarningReason | null;
}

const INTEGER_TEXT = /^-?\d{1,15}$/;

export function interpretParameter(key: IntegerParameterKey, raw: string | null): InterpretedParameter {
  const spec = PARAMETER_CATALOG[key];
  if (raw === null) return { value: spec.defaultValue, warning: 'ABSENT' };
  if (!INTEGER_TEXT.test(raw)) return { value: spec.defaultValue, warning: 'UNREADABLE' };
  const parsed = Number(raw);
  if (parsed < spec.min || parsed > spec.max) return { value: spec.defaultValue, warning: 'OUT_OF_RANGE' };
  return { value: parsed, warning: null };
}
