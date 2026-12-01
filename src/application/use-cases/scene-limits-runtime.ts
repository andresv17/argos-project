/**
 * Lectura de los limites de escenas en la GENERACION (feature 017, Bloque A2, T2414; AD-17-13, AD-17-18, AD-17-27): cada solicitud lee los 12 valores del catalogo cerrado y los traduce a
 * valores tipados. Fuente: `SceneServices.limits` (objeto o funcion, doble de pruebas o lector de la composicion) y, sin ella, la FILA directa de `platform_parameters` por el repositorio de
 * la transaccion (sin cache de 60 s: resuelve BAJA-1 de `/oracle` T2413, EDGE-009-045). Un valor ausente o fuera de rango cae al defecto de la semilla (INV-CFG9-003) salvo el techo y el costo
 * del modelo activo, que fallan cerrado (EDGE-017-014): se devuelven como `null` y el llamador responde `ERR-SCENE-DISABLED` sin intento ni llamada. `T_GEN` y `T_LEASE` no son claves.
 * Tambien aloja el error de bloqueo con un codigo por causa (REQ-BUG17-010) y el gasto del mes reconstruido de los costos guardados por intento (INV-BUG17-004).
 *
 * @implements REQ-BUG17-004, REQ-BUG17-005, REQ-BUG17-008, REQ-BUG17-010, REQ-BUG17-012, INV-BUG17-004, INV-BUG17-007, EDGE-017-014, EDGE-017-016, EDGE-017-018, EDGE-009-045
 */

import { quotaWindowOf } from '../../domain/scene/quota-window.ts';
import { SCENE_DEFAULT_MODEL } from '../../domain/scene/provider-parameters.ts';
import {
  SCENE_LIMIT_CATALOG,
  SCENE_LIMITS_SEED,
  effectiveMonthlyCap,
  sceneMonthSpend,
  type SceneLimitCatalogEntry,
  type SceneUserQuotaPeriod,
} from '../../domain/scene/scene-limits.ts';
import { ERROR_CATALOG as ERROR_CATALOG_V41 } from '../../generated/v41/errors/error-codes.ts';
import { DomainError as DomainErrorV34 } from '../../generated/v34/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps, SceneServices } from './use-case-support.ts';

const COST_PREFIX = 'scene.cost_micro_usd.';
const CANONICAL_INTEGER = /^(0|[1-9]\d*)$/;
const PERIODS: readonly string[] = ['DAY', 'WEEK', 'MONTH'];

/** Valores de los 12 limites tal como los usa la generacion. `null` = fila presente e invalida del techo o del costo (falla cerrado). */
export interface SceneLimitValues {
  readonly monthlyCapMicroUsd: number | null;
  /** Techo absoluto operativo; `null` (ausente o invalido) cae al tope duro de codigo (EDGE-017-018). */
  readonly absoluteMicroUsd: number | null;
  /** Costo por imagen por modelo; `null` = invalido. */
  readonly costs: Readonly<Record<string, number | null>>;
  readonly globalQuotaMax: number;
  readonly userQuotaMax: number;
  readonly userQuotaPeriod: SceneUserQuotaPeriod;
  readonly failedPerUserSceneDay: number;
  readonly closedPerUserSceneDay: number;
  readonly attemptsPerUserDay: number;
  readonly cooldownSeconds: number;
  readonly maxPets: number;
  /**
   * Claves cuya fila esta PRESENTE pero es invalida (fuera de rango, tipo o formato). Fila ausente = defecto de codigo (no entra aqui). Los 12 valores fallan cerrado (AD-17-28, EDGE-017-014): ver
   * `isSceneGenerationUnavailable`. Los valores de arriba conservan el defecto de la semilla solo para la lectura de pantalla.
   */
  readonly invalidKeys: readonly string[];
}

type RawSource = (key: string) => Promise<number | string | null | undefined>;

/** `undefined` = ausente; `null` = presente pero ilegible o fuera de rango. */
function parseLimit(entry: SceneLimitCatalogEntry, raw: number | string | null | undefined): number | string | null | undefined {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (entry.unit === 'PERIOD') return typeof raw === 'string' && PERIODS.includes(raw) ? raw : null;
  const parsed = typeof raw === 'number' ? raw : CANONICAL_INTEGER.test(raw) ? Number(raw) : Number.NaN;
  return Number.isInteger(parsed) && parsed >= (entry.min as number) && parsed <= (entry.max as number) ? parsed : null;
}

async function rawSourceOf(r: RepositorySet, svc: SceneServices): Promise<RawSource> {
  if (svc.limits !== undefined) {
    const live = typeof svc.limits === 'function' ? await svc.limits() : svc.limits;
    return async (key) => live[key];
  }
  return async (key) => (await r.adminParameters.find(key))?.value;
}

/**
 * Lee los 12 limites vigentes de ESTA solicitud (sin congelar nada al arrancar, AD-17-18); `r` es el repositorio de la transaccion en curso.
 */
export async function readSceneLimits(r: RepositorySet, svc: SceneServices): Promise<SceneLimitValues> {
  const source = await rawSourceOf(r, svc);
  const values = new Map<string, number | string | null>();
  for (const entry of SCENE_LIMIT_CATALOG) {
    const parsed = parseLimit(entry, await source(entry.key));
    values.set(entry.key, parsed === undefined ? (SCENE_LIMITS_SEED[entry.key] as number | string) : parsed);
  }
  const num = (key: string): number => values.get(key) as number;
  // Con valor presente pero invalido el catalogo ya devolvio `null`; los demas limites caen al defecto de la semilla (INV-CFG9-003).
  const orSeed = (key: string): number => (values.get(key) === null ? (SCENE_LIMITS_SEED[key] as number) : num(key));
  const costs: Record<string, number | null> = {};
  for (const entry of SCENE_LIMIT_CATALOG) if (entry.key.startsWith(COST_PREFIX)) costs[entry.key.slice(COST_PREFIX.length)] = values.get(entry.key) as number | null;
  const period = values.get('scene.user_quota.period');
  const invalidKeys = SCENE_LIMIT_CATALOG.filter((entry) => values.get(entry.key) === null).map((entry) => entry.key);
  return {
    invalidKeys,
    monthlyCapMicroUsd: values.get('scene.monthly_cap_micro_usd') as number | null,
    absoluteMicroUsd: values.get('scene.monthly_cap_absolute_micro_usd') as number | null,
    costs,
    globalQuotaMax: orSeed('scene.global_quota_max'),
    userQuotaMax: orSeed('scene.user_quota.max'),
    userQuotaPeriod: (typeof period === 'string' ? period : (SCENE_LIMITS_SEED['scene.user_quota.period'] as string)) as SceneUserQuotaPeriod,
    failedPerUserSceneDay: orSeed('scene.limit.failed_per_user_scene_day'),
    closedPerUserSceneDay: orSeed('scene.limit.closed_without_call_per_user_scene_day'),
    attemptsPerUserDay: orSeed('scene.limit.attempts_per_user_day'),
    cooldownSeconds: orSeed('scene.limit.cooldown_seconds'),
    maxPets: orSeed('scene.limit.max_pets'),
  };
}

/**
 * Fallo cerrado (AD-17-28 (b), EDGE-017-014, EDGE-017-018): cualquiera de los 12 valores con fila PRESENTE e invalida deja la generacion no disponible (`ERR-SCENE-DISABLED`, sin intento, descuento ni
 * llamada). El costo de un modelo que NO es el activo no interviene (ese modelo no es seleccionable, pero no bloquea al activo).
 */
export function isSceneGenerationUnavailable(limits: SceneLimitValues, activeModel: string): boolean {
  return limits.invalidKeys.some((key) => !key.startsWith(COST_PREFIX) || key === `${COST_PREFIX}${activeModel}`);
}

/** Modelo ACTIVO: el efectivo del enrutador, el de `providerCall` o, sin ninguno (driver simulado), el modelo por defecto de la plataforma. */
export async function activeSceneModel(svc: SceneServices): Promise<string> {
  try {
    if (svc.providerRouting !== undefined) {
      const selection = await svc.providerRouting.resolve();
      if (selection.model !== null && selection.model !== undefined && selection.model !== '') return selection.model;
    }
    if (svc.providerCall !== undefined) {
      const call = typeof svc.providerCall === 'function' ? await svc.providerCall() : svc.providerCall;
      if (call.model !== '') return call.model;
    }
  } catch {
    /* sin lectura valida rige el modelo por defecto */
  }
  return SCENE_DEFAULT_MODEL;
}

/** Techo EFECTIVO `min(techo, absoluto, tope duro)` o `null` si el techo es invalido. */
export const effectiveCapOf = (limits: SceneLimitValues): number | null =>
  limits.monthlyCapMicroUsd === null ? null : effectiveMonthlyCap(limits.monthlyCapMicroUsd, limits.absoluteMicroUsd);

/** Gasto del mes (`America/Bogota`) reconstruido SOLO de los costos guardados por intento (INV-BUG17-004), con el repositorio de la transaccion en curso. */
export async function monthSpendOf(deps: ApplicationDeps, r: RepositorySet): Promise<number> {
  const attempts = await r.adminParameters.listSceneSpendCosts(quotaWindowOf(deps.clock.todayIsoDate()));
  return sceneMonthSpend(attempts.map((a) => ({ providerModel: a.providerModel, providerCallStartedAt: a.providerCallStartedAt, providerCostMicroUsd: a.providerCostMicroUsd ?? null })));
}

/**
 * Bloqueo de la generacion con UN codigo por causa (REQ-BUG17-010). Hereda de la clase del catalogo 3.4.0 (la unica que la capa HTTP ya traduce) y toma `code`, `title`, `status`, `detail` e
 * `invariantRef` del catalogo 017 (`v41`); los 429 llevan `retryAfterSeconds` (cabecera `Retry-After`). El cuerpo `problem+json` no se amplia (AD-17-02): la fecha o ventana la compone la
 * interfaz con `getSceneAllowances`.
 */
export type SceneBlockCode =
  | 'ERR-SCENE-SPEND-CAP-REACHED'
  | 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED'
  | 'ERR-SCENE-QUOTA-EXCEEDED'
  | 'ERR-SCENE-COOLDOWN-ACTIVE'
  | 'ERR-SCENE-FAILED-LIMIT'
  | 'ERR-SCENE-CLOSED-LIMIT'
  | 'ERR-SCENE-ACTOR-LIMIT';

export class SceneBlockedError extends DomainErrorV34 {
  readonly retryAfterSeconds: number | null;
  readonly blockedReason: 'SPEND_CAP' | 'GLOBAL_QUOTA_EXHAUSTED' | 'QUOTA_EXHAUSTED' | 'COOLDOWN';
  constructor(code: SceneBlockCode, retryAfterSeconds: number | null = null) {
    super('ERR-SCENE-QUOTA-EXCEEDED');
    const entry = ERROR_CATALOG_V41[code];
    Object.defineProperties(this, {
      code: { value: code, enumerable: true },
      title: { value: entry.title, enumerable: true },
      status: { value: entry.status, enumerable: true },
      detail: { value: entry.detailTemplate, enumerable: true },
      invariantRef: { value: entry.invariantRef, enumerable: true },
      message: { value: `[${code}] ${entry.detailTemplate}` },
    });
    this.name = 'SceneBlockedError';
    this.retryAfterSeconds = retryAfterSeconds;
    this.blockedReason = code === 'ERR-SCENE-SPEND-CAP-REACHED' ? 'SPEND_CAP' : code === 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED' ? 'GLOBAL_QUOTA_EXHAUSTED' : code === 'ERR-SCENE-QUOTA-EXCEEDED' ? 'QUOTA_EXHAUSTED' : 'COOLDOWN';
  }
}
