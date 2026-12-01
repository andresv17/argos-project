/**
 * Limites de escenas editables desde `/admin` (feature 017, Bloque A2, T2412; ADR-017-09, AD-17-14, AD-17-24, AD-17-25, AD-17-26; contrato `scene-limits.openapi.yaml` 0.1.0 DRAFT).
 * - Lectura (`ListSceneLimitsUseCase`): SIEMPRE las 12 claves del catalogo cerrado de `domain/scene/scene-limits`, en su orden, con valor vigente (fila legible y en rango; si no, el defecto de la semilla),
 *   defecto, alcance, descripcion, fecha y autor de la ultima edicion (de `admin_audit_entries`, nunca de `updated_by_user_id`) y un `ETag` de TODA la lista. Lee la FILA, sin la cache de <= 60 s.
 * - Escritura (`UpdateSceneLimitUseCase`): orden clave del catalogo -> `If-Match` (ausente o mal formado = 422 ERR-SCHEMA-VALIDATION-FAILED, AD-17-25) -> cuerpo cerrado `{ value }` -> tipo y rango por clave (AD-17-26)
 *   -> precondicion (412 con el etag de la lista desfasado) -> regla de guardado `cupo x costo del modelo activo <= techo` (422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED con cuantas imagenes caben, sin escribir ni auditar).
 *   En UNA transaccion: compare-and-set de la fila y UNA entrada de auditoria con id de administrador, accion y clave, SIN el valor.
 * - Vista previa (`PreviewSceneLimitUseCase`): solo lectura de la misma regla con el valor propuesto; no escribe ni audita.
 * `T_GEN` y `T_LEASE` no son parametros (AD-17-19): cualquier clave fuera del catalogo es 422 sin escribir. Sin USD fuera de `/admin`.
 *
 * @implements REQ-BUG17-006, REQ-BUG17-007, REQ-BUG17-009, REQ-BUG17-012, INV-BUG17-006, EDGE-017-009, SC-017-012, SC-017-015, ERR-ADMIN-SCENE-COST-CAP-EXCEEDED, ERR-ADMIN-PARAMETER-PRECONDITION-FAILED, INV-ARCH-001, INV-ARCH-002
 */

import { sha256Hex } from '../../domain/audit/sha256.ts';
import { ADMIN_PARAMETER_CATALOG, effectiveParameter } from '../../domain/platform/admin-parameter-catalog.ts';
import { quotaWindowOf } from '../../domain/scene/quota-window.ts';
import { SCENE_PARAM_MODEL_KEY } from '../../domain/scene/provider-parameters.ts';
import { SCENE_LIMIT_CATALOG, effectiveMonthlyCap, evaluateSceneSaveRule, sceneMonthSpend, type SceneLimitCatalogEntry } from '../../domain/scene/scene-limits.ts';
import { DomainError } from '../../generated/v35/index.ts';
import type { ParameterRowRecord } from '../ports/admin.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { ADMIN_AUDIT_ACTIONS } from './admin-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const invalid = (field: string, detail: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);

const IF_MATCH = /^"[A-Za-z0-9_-]{8,64}"$/;
const CAP_KEY = 'scene.monthly_cap_micro_usd';
const ABSOLUTE_KEY = 'scene.monthly_cap_absolute_micro_usd';
const GLOBAL_QUOTA_KEY = 'scene.global_quota_max';
const COST_PREFIX = 'scene.cost_micro_usd.';
const PERIOD_VALUES: readonly string[] = ['DAY', 'WEEK', 'MONTH'];
const CANONICAL_INTEGER = /^(0|[1-9][0-9]{0,15})$/;

/** Descripciones de la tabla de `/admin` (texto de `/sati`, sin datos personales ni cifras de gasto). */
const DESCRIPTIONS: Readonly<Record<string, string>> = {
  [CAP_KEY]: 'Techo de gasto mensual de la plataforma en la creacion de imagenes de escena.',
  [`${COST_PREFIX}gemini-2.5-flash-image`]: 'Costo por imagen del modelo gemini-2.5-flash-image; rige solo si es el modelo activo.',
  [`${COST_PREFIX}gemini-3.1-flash-image`]: 'Costo por imagen del modelo gemini-3.1-flash-image; rige solo si es el modelo activo.',
  [ABSOLUTE_KEY]: 'Techo absoluto operativo del techo mensual; solo se puede bajar (maximo 5 USD fijado en el sistema).',
  [GLOBAL_QUOTA_KEY]: 'Cupo global mensual de imagenes de escena de toda la plataforma.',
  'scene.user_quota.max': 'Generaciones que cada usuario puede crear por periodo.',
  'scene.user_quota.period': 'Periodo de la cuota propia de cada usuario: DAY, WEEK o MONTH.',
  'scene.limit.failed_per_user_scene_day': 'Intentos fallidos por usuario y escena al dia antes de bloquear.',
  'scene.limit.closed_without_call_per_user_scene_day': 'Intentos cerrados sin llamada al proveedor por usuario y escena al dia.',
  'scene.limit.attempts_per_user_day': 'Intentos iniciados por usuario al dia.',
  'scene.limit.cooldown_seconds': 'Segundos de enfriamiento por usuario y escena tras una generacion; 0 lo desactiva. Puede tardar hasta 1 minuto en aplicar.',
  'scene.limit.max_pets': 'Maximo de mascotas por escena.',
};

type LimitValue = number | string;

export interface SceneLimitItemView {
  readonly key: string;
  readonly value: LimitValue;
  readonly defaultValue: LimitValue;
  readonly unit: string;
  readonly scope: string;
  readonly description: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly lastEditedAt: string | null;
  readonly lastEditedBy: string | null;
  readonly writable: boolean;
}

export interface SceneLimitsListView {
  readonly items: readonly SceneLimitItemView[];
  readonly imagesFit: readonly { readonly model: string; readonly costMicroUsd: number; readonly fits: number }[];
  readonly activeModel: string;
  readonly monthSpendMicroUsd: number;
  readonly monthlyCapMicroUsd: number;
  readonly etag: string;
}

export interface SceneLimitPreviewView {
  readonly accepted: boolean;
  readonly fits: number;
  readonly globalQuotaMax: number;
  readonly capacityMicroUsd: number;
  readonly monthlyCapMicroUsd: number;
}

/** Valor efectivo de una fila cruda: texto canonico y en rango (o periodo valido); si no, el defecto de la semilla (INV-CFG9-003). */
export function effectiveSceneLimit(entry: SceneLimitCatalogEntry, raw: string | null): LimitValue {
  if (raw === null) return entry.defaultValue;
  if (entry.unit === 'PERIOD') return PERIOD_VALUES.includes(raw) ? raw : entry.defaultValue;
  if (!CANONICAL_INTEGER.test(raw)) return entry.defaultValue;
  const parsed = Number(raw);
  return parsed >= (entry.min as number) && parsed <= (entry.max as number) ? parsed : entry.defaultValue;
}

/** ETag opaco de TODA la lista: cambia con cualquier escritura de cualquiera de las 12 filas. */
export function sceneLimitsEtag(rows: ReadonlyMap<string, ParameterRowRecord | null>): string {
  const material = SCENE_LIMIT_CATALOG.map((entry) => {
    const row = rows.get(entry.key) ?? null;
    return `${entry.key}\n${row === null ? 'ABSENT' : `${row.value}\n${row.updatedAt}`}`;
  }).join('\n--\n');
  return `"${sha256Hex(`scene-limits\n${material}`).slice(0, 32)}"`;
}

async function readRows(repositories: RepositorySet): Promise<Map<string, ParameterRowRecord | null>> {
  const rows = new Map<string, ParameterRowRecord | null>();
  for (const entry of SCENE_LIMIT_CATALOG) rows.set(entry.key, await repositories.adminParameters.find(entry.key));
  return rows;
}

const valuesOf = (rows: ReadonlyMap<string, ParameterRowRecord | null>): Map<string, LimitValue> => {
  const values = new Map<string, LimitValue>();
  for (const entry of SCENE_LIMIT_CATALOG) values.set(entry.key, effectiveSceneLimit(entry, rows.get(entry.key)?.value ?? null));
  return values;
};

const activeModelOf = async (repositories: RepositorySet): Promise<string> =>
  effectiveParameter(ADMIN_PARAMETER_CATALOG[SCENE_PARAM_MODEL_KEY], (await repositories.adminParameters.find(SCENE_PARAM_MODEL_KEY))?.value ?? null).value;

const costsOf = (values: ReadonlyMap<string, LimitValue>): Record<string, number> => {
  const costs: Record<string, number> = {};
  for (const entry of SCENE_LIMIT_CATALOG) if (entry.key.startsWith(COST_PREFIX)) costs[entry.key.slice(COST_PREFIX.length)] = values.get(entry.key) as number;
  return costs;
};

/** Regla de guardado unica (AD-17-14) con los valores vigentes y, si se indica, uno propuesto en su lugar. */
function ruleWith(values: ReadonlyMap<string, LimitValue>, activeModel: string, proposed?: { readonly key: string; readonly value: LimitValue }) {
  const merged = new Map(values);
  if (proposed !== undefined) merged.set(proposed.key, proposed.value);
  const absoluteMicroUsd = merged.get(ABSOLUTE_KEY) as number;
  // Techo EFECTIVO min(techo, absoluto, tope duro) (AD-17-27): la fila incoherente por edicion directa no rompe la lectura.
  const monthlyCapMicroUsd = effectiveMonthlyCap(merged.get(CAP_KEY) as number, absoluteMicroUsd);
  const globalQuotaMax = merged.get(GLOBAL_QUOTA_KEY) as number;
  return { ...evaluateSceneSaveRule({ monthlyCapMicroUsd, absoluteMicroUsd, globalQuotaMax, activeModel, costs: costsOf(merged) }), monthlyCapMicroUsd, globalQuotaMax };
}

async function monthSpendOf(repositories: RepositorySet, deps: ApplicationDeps): Promise<number> {
  // Costo guardado por intento (T2413); la referencia del Anexo A rige solo cuando es NULL (intento previo a la migracion).
  const attempts = await repositories.adminParameters.listSceneSpendCosts(quotaWindowOf(deps.clock.todayIsoDate()));
  return sceneMonthSpend(attempts.map((a) => ({ providerModel: a.providerModel, providerCallStartedAt: a.providerCallStartedAt, providerCostMicroUsd: a.providerCostMicroUsd ?? null })));
}

function itemOf(entry: SceneLimitCatalogEntry, raw: ParameterRowRecord | null, editor: string | null, absolute: number): SceneLimitItemView {
  return {
    key: entry.key,
    value: effectiveSceneLimit(entry, raw?.value ?? null),
    defaultValue: entry.defaultValue,
    unit: entry.unit,
    scope: entry.scope,
    description: DESCRIPTIONS[entry.key] as string,
    min: entry.min,
    // El max del techo editable es DINAMICO = absoluto vigente (AD-17-27).
    max: entry.key === CAP_KEY ? absolute : entry.max,
    // Fecha y autor solo si la edicion salio de `/admin` (una fila escrita fuera de `/admin` no inventa autor).
    lastEditedAt: editor === null || raw === null ? null : raw.updatedAt,
    lastEditedBy: editor,
    writable: true,
  };
}

/** Valida el cuerpo cerrado `{ value }` y el tipo y rango de la clave (AD-17-26); cualquier otra forma es 422 de esquema. */
function parseLimitValue(entry: SceneLimitCatalogEntry, raw: unknown): LimitValue {
  if (entry.unit === 'PERIOD') {
    if (typeof raw !== 'string' || !PERIOD_VALUES.includes(raw)) throw invalid('value', 'El valor debe ser DAY, WEEK o MONTH.');
    return raw;
  }
  if (typeof raw !== 'number' || !Number.isSafeInteger(raw) || raw < (entry.min as number) || raw > (entry.max as number)) throw invalid('value', 'El valor no cumple el tipo o el rango del limite.');
  return raw;
}

function entryOf(key: string): SceneLimitCatalogEntry {
  const entry = SCENE_LIMIT_CATALOG.find((e) => e.key === key);
  if (entry === undefined) throw invalid('key', 'El limite no existe en el catalogo.');
  return entry;
}

function closedValueBody(body: unknown, extraKey?: string): Record<string, unknown> {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalid('value', 'El cuerpo debe ser un objeto.');
  const record = body as Record<string, unknown>;
  const allowed = extraKey === undefined ? ['value'] : ['value', extraKey];
  const keys = Object.keys(record);
  if (!keys.includes('value') || (extraKey !== undefined && !keys.includes(extraKey)) || keys.some((k) => !allowed.includes(k))) throw invalid('value', 'El cuerpo no cumple el contrato.');
  return record;
}

/**
 * 422 de la regla de guardado (AD-17-14/AD-17-27). El `detail` es texto estatico (NFR-017-002: sin cifras interpoladas en un DomainError);
 * el numero de imagenes que caben viaja en el campo estructurado `fits` del problema y la interfaz compone «caben N imagenes».
 */
class SceneCostCapError extends DomainError {
  constructor(public readonly fits: number) {
    super('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED', 'Con estos valores no caben todas las imágenes del cupo dentro del techo mensual. Ajusta el cupo, el costo o el techo.');
  }

  public override toProblemDetails(instance: string | null = null): ReturnType<DomainError['toProblemDetails']> & { fits: number } {
    return { ...super.toProblemDetails(instance), fits: this.fits };
  }
}

const costCapError = (fits: number): DomainError => new SceneCostCapError(fits);

/**
 * Veredicto de la regla de guardado para un cupo global propuesto, con costos del modelo activo y techo efectivo leidos de la BD en la transaccion vigente (AD-17-32).
 * Lo usa la ruta 009 (`/api/admin/parameters`, `scene.global_quota_max`) para que 009 y A2 acepten y rechacen lo mismo.
 */
export async function evaluateGlobalQuotaSave(repositories: RepositorySet, proposedGlobalQuotaMax: number): Promise<{ readonly accepted: boolean; readonly fits: number }> {
  const rows = await readRows(repositories);
  const verdict = ruleWith(valuesOf(rows), await activeModelOf(repositories), { key: GLOBAL_QUOTA_KEY, value: proposedGlobalQuotaMax });
  return { accepted: verdict.accepted, fits: verdict.fits };
}

const isRuleKey = (key: string): boolean => key === CAP_KEY || key === GLOBAL_QUOTA_KEY || key.startsWith(COST_PREFIX);

/** @implements REQ-BUG17-009, REQ-BUG17-012, INV-BUG17-006, SC-017-012 */
export class ListSceneLimitsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<SceneLimitsListView> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const rows = await readRows(repositories);
      const values = valuesOf(rows);
      const items: SceneLimitItemView[] = [];
      const absolute = values.get(ABSOLUTE_KEY) as number;
      for (const entry of SCENE_LIMIT_CATALOG) {
        const row = rows.get(entry.key) ?? null;
        const editor = row === null ? null : await repositories.adminParameters.lastEditor(ADMIN_AUDIT_ACTIONS.parameterUpdate, entry.key);
        items.push(itemOf(entry, row, editor, absolute));
      }
      const cap = effectiveMonthlyCap(values.get(CAP_KEY) as number, absolute);
      const costs = costsOf(values);
      return {
        items,
        imagesFit: Object.entries(costs).map(([model, costMicroUsd]) => ({ model, costMicroUsd, fits: Math.floor(cap / costMicroUsd) })),
        activeModel: await activeModelOf(repositories),
        monthSpendMicroUsd: await monthSpendOf(repositories, this.deps),
        monthlyCapMicroUsd: cap,
        etag: sceneLimitsEtag(rows),
      };
    });
  }
}

/** @implements REQ-BUG17-006, REQ-BUG17-007, REQ-BUG17-012, INV-BUG17-006, EDGE-017-009, SC-017-015 */
export class UpdateSceneLimitUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: { readonly adminId: string; readonly key: string; readonly ifMatch: unknown; readonly body: unknown }): Promise<{ readonly item: SceneLimitItemView; readonly etag: string }> {
    const entry = entryOf(input.key);
    if (typeof input.ifMatch !== 'string' || !IF_MATCH.test(input.ifMatch)) throw invalid('If-Match', 'If-Match debe ser el etag vigente de la lista de limites.');
    const value = parseLimitValue(entry, closedValueBody(input.body)['value']);
    const ifMatch = input.ifMatch;
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const rows = await readRows(repositories);
      // El detalle del 412 no incluye el valor vigente (EDGE-009-016).
      if (sceneLimitsEtag(rows) !== ifMatch) throw new DomainError('ERR-ADMIN-PARAMETER-PRECONDITION-FAILED');
      // Invariante `1 <= techo <= absoluto <= 5 000 000` (AD-17-27, EDGE-017-017/019): se valida con las filas leidas EN ESTA transaccion, nunca con la cache.
      const live = valuesOf(rows);
      if (entry.key === CAP_KEY && (value as number) > (live.get(ABSOLUTE_KEY) as number)) throw invalid('value', 'El techo no puede superar el techo absoluto vigente.');
      if (entry.key === ABSOLUTE_KEY && (value as number) < (live.get(CAP_KEY) as number)) throw invalid('value', 'El techo absoluto no puede ser menor que el techo vigente; baje primero el techo.');
      if (isRuleKey(entry.key)) {
        const verdict = ruleWith(valuesOf(rows), await activeModelOf(repositories), { key: entry.key, value });
        if (!verdict.accepted) throw costCapError(verdict.fits);
      }
      const current = rows.get(entry.key) ?? null;
      const written = await repositories.adminParameters.compareAndSet(entry.key, DESCRIPTIONS[entry.key] as string, { value: String(value), updatedAt: now }, current);
      if (!written) throw new DomainError('ERR-ADMIN-PARAMETER-PRECONDITION-FAILED');
      // Solo el id del administrador, la clave y la marca de tiempo: nunca el valor (REQ-BUG17-012).
      await repositories.adminAudit.insert({ id: this.deps.ids.nextId(), adminId: input.adminId, action: ADMIN_AUDIT_ACTIONS.parameterUpdate, objectRef: entry.key, occurredAt: now });
      const next = new Map(rows).set(entry.key, { value: String(value), updatedAt: now });
      const absoluteNow = entry.key === ABSOLUTE_KEY ? (value as number) : (live.get(ABSOLUTE_KEY) as number);
      return { item: itemOf(entry, { value: String(value), updatedAt: now }, input.adminId, absoluteNow), etag: sceneLimitsEtag(next) };
    });
  }
}

/** @implements REQ-BUG17-007, SC-017-015 */
export class PreviewSceneLimitUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: { readonly body: unknown }): Promise<SceneLimitPreviewView> {
    const record = closedValueBody(input.body, 'key');
    const key = record['key'];
    if (typeof key !== 'string') throw invalid('key', 'La clave debe ser texto.');
    const entry = entryOf(key);
    const value = parseLimitValue(entry, record['value']);
    return this.deps.uow.runInTransaction(async (repositories) => {
      const rows = await readRows(repositories);
      const verdict = ruleWith(valuesOf(rows), await activeModelOf(repositories), { key: entry.key, value });
      return { accepted: verdict.accepted, fits: verdict.fits, globalQuotaMax: verdict.globalQuotaMax, capacityMicroUsd: verdict.capacityMicroUsd, monthlyCapMicroUsd: verdict.monthlyCapMicroUsd };
    });
  }
}
