/**
 * Parámetros del proveedor Vertex AI de la escena (feature 006, Fase 14, T946/T948; D6-22; REQ-ESC6-017, REQ-ESC6-031; NFR-ESC6-001): claves de `platform_parameters`, valores
 * por defecto, lista cerrada de regiones y regex del modelo. PURO: sin entorno, sin reloj, sin E/S. La lectura de la fila y del entorno es de `infrastructure/`.
 *
 * @implements REQ-ESC6-017, REQ-ESC6-031, NFR-ESC6-001
 */

import { SCENE_COST_TABLE_MICRO_USD, SCENE_GEMINI_API_COST_KEY, sceneCostCeiling } from './scene-cost.ts';

/** Claves en `platform_parameters` (texto); si la fila no existe rige el respaldo de entorno y, en su defecto, el valor por defecto. */
export const SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY = 'scene.global_quota_max';
export const SCENE_PARAM_MODEL_KEY = 'scene.provider_model';
/** D9-30: proveedor de generacion seleccionable en caliente (`vertex` | `gemini-api`). */
export const SCENE_PARAM_DRIVER_KEY = 'scene.provider_driver';
/** Prefijo de la fila contador de la ventana mensual: `scene.global_quota_used.YYYY-MM` (valor entero en texto). */
export const SCENE_GLOBAL_QUOTA_USED_PREFIX = 'scene.global_quota_used.';
/** Prefijo de la fila contador global por ventana de periodo (023, T3618, 1.15.2 (c1)): `scene.global_period_used.<ventana>` (DAY YYYY-MM-DD, WEEK YYYY-Www, MONTH YYYY-MM; entero en texto). */
export const SCENE_GLOBAL_PERIOD_USED_PREFIX = 'scene.global_period_used.';

/** Defecto de codigo del cupo global mensual (017, AD-17-29, decision de Neo T2414 (e)): 74 imagenes (admin-parameters 1.15.2: 74 x 67 000 = 4,958 USD <= techo de 5 USD), igual que la semilla de `/admin` (`SCENE_LIMITS_SEED`). La fila ya sembrada con 80 por la migracion 0049/0045 se lleva a 74 con la migracion de datos D-2. */
export const SCENE_DEFAULT_GLOBAL_QUOTA_MAX = 74;
export const SCENE_DEFAULT_MODEL = 'gemini-2.5-flash-image';
export const SCENE_DEFAULT_LOCATION = 'us-central1';
/**
 * Region `global` (Enmienda 009-B, condicion (g); EDGE-009-046): constante de CODIGO, no clave de `platform_parameters` ni del catalogo de /admin. Con `false` la region `global` se rechaza en
 * cualquier forma. Activada (`true`) por la enmienda D9-27 (2026-11-24, Neo, Nivel 2) SOLO para el par `gemini-3.1-flash-image` + `global` (host literal fijo, sin residencia regional).
 */
export const SCENE_GLOBAL_LOCATION_ENABLED = true as boolean;

/** Lista cerrada de regiones de Vertex AI admitidas (el host se compone solo con una de ellas, anti-SSRF). */
export const SCENE_ALLOWED_LOCATIONS: readonly string[] = [
  'us-central1',
  'us-east1',
  'us-east4',
  'us-east5',
  'us-south1',
  'us-west1',
  'us-west4',
  'northamerica-northeast1',
  'europe-west1',
  'europe-west2',
  'europe-west3',
  'europe-west4',
  'europe-west9',
  'asia-northeast1',
  'asia-southeast1',
];

/** Regiones aceptables: lista cerrada (sensible a caja, sin espacios ni rutas); `global` solo detras de `SCENE_GLOBAL_LOCATION_ENABLED`. */
export const isAllowedSceneLocation = (value: string): boolean => SCENE_ALLOWED_LOCATIONS.includes(value) || (SCENE_GLOBAL_LOCATION_ENABLED && value === 'global');

const MODEL_PATTERN = /^gemini-[A-Za-z0-9][A-Za-z0-9._-]{0,56}$/;
/** Modelo seguro para interpolar en la ruta: empieza por `gemini-`, sin `/`, `?`, `#`, espacios ni `..`. */
export const isSafeSceneModel = (value: string): boolean => MODEL_PATTERN.test(value) && !value.includes('..');

/** Techo del tope global DERIVADO de la tabla de costes aprobada (floor(5_000_000 / costeMin) = 111); 0 con la tabla vacia (nada es editable). */
export const SCENE_GLOBAL_QUOTA_MAX_DERIVED_CEILING: number = sceneCostCeiling(SCENE_COST_TABLE_MICRO_USD) ?? 0;

/** Rango del cupo global (017, AD-17-26/AD-17-29, T2422): `1..5 000 000` en la ruta 009, en el lector runtime y en `ARGOS_SCENE_GLOBAL_QUOTA_MAX`. El techo derivado de la tabla de costes (111) ya NO es un rango: la regla de guardado `cupo x costo <= techo` lo aplica despues. */
export const SCENE_GLOBAL_QUOTA_RUNTIME_MAX = 5_000_000;
const QUOTA_TEXT = /^[1-9][0-9]{0,6}$/;
export const parseSceneGlobalQuotaRuntime = (value: string): number | null => {
  if (!QUOTA_TEXT.test(value)) return null;
  const parsed = Number(value);
  return parsed >= 1 && parsed <= SCENE_GLOBAL_QUOTA_RUNTIME_MAX ? parsed : null;
};
/** Mismo rango `1..5 000 000` para la ruta de parametros de la 009 y la variable de entorno (T2422). */
export const parseSceneGlobalQuotaMax = parseSceneGlobalQuotaRuntime;

export type SceneProviderDriver = 'vertex' | 'gemini-api';

/** Lista cerrada de proveedores (D9-30 (1)); el orden es el del catalogo de /admin. */
export const SCENE_PROVIDER_DRIVERS: readonly SceneProviderDriver[] = ['vertex', 'gemini-api'];
export const isSceneProviderDriver = (value: string): value is SceneProviderDriver => (SCENE_PROVIDER_DRIVERS as readonly string[]).includes(value);

/** D9-30 (5): modelos por proveedor (Vertex = los 2 pares de D9-27; `gemini-api` = los 3 de la Enmienda 009-C). */
export const SCENE_MODELS_BY_DRIVER: Readonly<Record<SceneProviderDriver, readonly string[]>> = {
  vertex: ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'],
  'gemini-api': ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'],
};
export const driverSupportsModel = (driver: SceneProviderDriver, model: string): boolean => SCENE_MODELS_BY_DRIVER[driver].includes(model);

/**
 * D9-29: la region NO es un parametro; es una funcion pura del proveedor y del modelo. Vertex: `gemini-2.5-flash-image` => `us-central1` y `gemini-3.1-flash-image` => `global` (los 2 pares con
 * coste de fuente de la tabla); un modelo sin par con coste => `null`. `gemini-api` no tiene region (`null`). Se deriva de la tabla de costes, sin E/S ni reloj.
 */
export function deriveLocation(driver: SceneProviderDriver, model: string): string | null {
  if (driver !== 'vertex') return null;
  if (!Object.prototype.hasOwnProperty.call(SCENE_COST_TABLE_MICRO_USD, model)) return null;
  const regions = Object.keys(SCENE_COST_TABLE_MICRO_USD[model]!).filter((key) => key !== SCENE_GEMINI_API_COST_KEY);
  return regions.length === 1 ? regions[0]! : null;
}

/**
 * Seleccion EFECTIVA del proveedor (D9-30 (2)(4)): fila valida > defecto del despliegue. `configured: false` (falla cerrado) si no hay proveedor, si el proveedor no tiene credenciales en el
 * despliegue o si no admite el modelo vigente. PURO. Nunca recurre al otro proveedor.
 */
export interface SceneProviderSelectionInput {
  readonly rowDriver: string | null;
  readonly available: readonly SceneProviderDriver[];
  readonly defaultDriver: SceneProviderDriver | null;
  readonly model: string;
}
export interface SceneProviderSelection {
  readonly driver: SceneProviderDriver | null;
  readonly configured: boolean;
  readonly model: string;
  readonly location: string | null;
}
export function resolveSceneProviderSelection(input: SceneProviderSelectionInput): SceneProviderSelection {
  const driver: SceneProviderDriver | null = input.rowDriver !== null && isSceneProviderDriver(input.rowDriver) ? input.rowDriver : input.defaultDriver;
  if (driver === null) return { driver: null, configured: false, model: input.model, location: null };
  const configured = input.available.includes(driver) && driverSupportsModel(driver, input.model);
  return { driver, configured, model: input.model, location: deriveLocation(driver, input.model) };
}

export interface SceneProviderParameters {
  readonly globalQuotaMax: number;
  readonly model: string;
  readonly location: string;
}

/** Error de arranque: nombra solo la clave, jamás el valor. */
export class SceneParameterError extends Error {
  constructor(readonly keys: readonly string[]) {
    super(`Parámetro de la escena inválido: ${keys.join(', ')}.`);
    this.name = 'SceneParameterError';
  }
}

export interface SceneParameterSources {
  /** Texto de la fila de `platform_parameters` (o `null` si no existe). */
  readonly db: { readonly globalQuotaMax: string | null; readonly model: string | null };
  /** Respaldo de entorno ya validado por `app-config.ts` (o `null` si no se definió). */
  /** La region de entorno ya no interviene (D9-29): se deriva del modelo. */
  readonly env: { readonly globalQuotaMax: number | null; readonly model: string | null; readonly location?: string | null };
}

/** Fila de `platform_parameters` > respaldo de entorno > valor por defecto. Una fila presente pero fuera de rango, de lista o de regex rechaza el arranque. */
export function resolveSceneProviderParameters(sources: SceneParameterSources): SceneProviderParameters {
  const invalid: string[] = [];
  let globalQuotaMax = sources.env.globalQuotaMax ?? SCENE_DEFAULT_GLOBAL_QUOTA_MAX;
  if (sources.db.globalQuotaMax !== null) {
    const parsed = parseSceneGlobalQuotaRuntime(sources.db.globalQuotaMax);
    if (parsed === null) invalid.push(SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY);
    else globalQuotaMax = parsed;
  }
  let model = sources.env.model ?? SCENE_DEFAULT_MODEL;
  if (sources.db.model !== null) {
    if (isSafeSceneModel(sources.db.model)) model = sources.db.model;
    else invalid.push(SCENE_PARAM_MODEL_KEY);
  }
  // D9-29 / INV-CFG9-001: la region se deriva del modelo; un modelo sin par con coste de fuente rechaza el arranque (nombra solo la clave).
  const location = deriveLocation('vertex', model);
  if (invalid.length === 0 && sources.db.model !== null && location === null) invalid.push(SCENE_PARAM_MODEL_KEY);
  if (invalid.length > 0) throw new SceneParameterError(invalid);
  return { globalQuotaMax, model, location: location ?? SCENE_DEFAULT_LOCATION };
}
