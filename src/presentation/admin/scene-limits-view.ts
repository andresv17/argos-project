/**
 * Textos y reglas puras de la seccion «Limites de escenas» de /admin (feature 017, Bloque A2, T2415; acta `/sati` T2402 §1 y §5.1). Sin React ni red: formatos de valor por unidad, alcance,
 * conversion USD <-> micro-USD por aritmetica de texto (sin `Number` de coma flotante), validacion de borradores y textos de vista previa y de error. USD y costos existen SOLO aqui (AD-17-16).
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
export type LimitUnit = 'MICRO_USD' | 'IMAGES' | 'GENERATIONS' | 'ATTEMPTS' | 'SECONDS' | 'PETS' | 'PERIOD';

export const LIM_HEADING = 'Límites de escenas';
export const LIM_GROUP_SUMMARY = 'Resumen del mes';
export const LIM_GROUP_BUDGET = 'Presupuesto de la plataforma';
export const LIM_GROUP_USER = 'Por usuario';
export const LIM_GROUP_ABUSE = 'Antiabuso';
export const LIM_GROUP_SCENE = 'Escena';
export const LIM_ACTIVE_MARK = '(activo)';
export const LIM_DL_VALUE = 'Valor vigente';
export const LIM_DL_DEFAULT = 'Valor por defecto';
export const LIM_DL_SCOPE = 'Alcance';
export const LIM_DL_EDITED = 'Última edición';
export const LIM_EDITED_SEED = 'Sin cambios: valor inicial del sistema';
export const LIM_SAVE = 'Guardar';
export const LIM_SAVING = 'Guardando…';
/** Nombre accesible unico por limite (BAJA-1 de /oracle A2, WCAG 2.4.6 AA): el texto visible («Guardar» / «Guardando…») va primero (2.5.3) y el nombre del limite desambigua. */
export const LIM_SAVE_LABEL = (name: string, busy: boolean): string => `${busy ? 'Guardando' : 'Guardar'} ${name}`;
export const LIM_FORM_LABEL = (name: string): string => `Editar ${name}`;
export const LIM_USE_FITS = (n: number): string => `Usar ${n}`;
export const LIM_PROPAGATION = 'Puede tardar hasta 1 minuto en aplicarse.';
export const LIM_PERIOD_LEGEND = 'Período de la cuota por usuario';
export const LIM_PREVIEW_LOADING = 'Calculando…';
export const LIM_PREVIEW_FAIL = 'No pudimos calcular la vista previa. Puedes guardar igualmente; el servidor valida.';
export const LIM_DECIMALS = 'Usa hasta 6 decimales.';
export const LIM_LOADING = 'Cargando límites…';
export const LIM_LOAD_ERROR = 'No pudimos cargar los límites de escenas. Recarga la pantalla para volver a intentarlo.';
export const LIM_READONLY = 'Solo lectura con tu rol.';

/** Clave -> grupo, nombre y unidad (catalogo cerrado, INV-BUG17-006). El orden es el de presentacion. */
export const LIMIT_KEYS = [
  'scene.monthly_cap_micro_usd',
  'scene.monthly_cap_absolute_micro_usd',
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
] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

export const LIMIT_NAME: Readonly<Record<LimitKey, string>> = {
  'scene.monthly_cap_micro_usd': 'Techo mensual de gasto',
  'scene.monthly_cap_absolute_micro_usd': 'Techo absoluto de gasto',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'Costo por imagen, Gemini 2.5',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'Costo por imagen, Gemini 3.1',
  'scene.global_quota_max': 'Cupo global de imágenes',
  'scene.user_quota.max': 'Generaciones por usuario',
  'scene.user_quota.period': 'Período de la cuota por usuario',
  'scene.limit.failed_per_user_scene_day': 'Intentos con error por usuario y escena',
  'scene.limit.closed_without_call_per_user_scene_day': 'Intentos cerrados sin imagen por usuario y escena',
  'scene.limit.attempts_per_user_day': 'Intentos iniciados por usuario',
  'scene.limit.cooldown_seconds': 'Espera entre intentos',
  'scene.limit.max_pets': 'Mascotas por escena',
};

export const LIMIT_UNIT: Readonly<Record<LimitKey, LimitUnit>> = {
  'scene.monthly_cap_micro_usd': 'MICRO_USD',
  'scene.monthly_cap_absolute_micro_usd': 'MICRO_USD',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'MICRO_USD',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'MICRO_USD',
  'scene.global_quota_max': 'IMAGES',
  'scene.user_quota.max': 'GENERATIONS',
  'scene.user_quota.period': 'PERIOD',
  'scene.limit.failed_per_user_scene_day': 'ATTEMPTS',
  'scene.limit.closed_without_call_per_user_scene_day': 'ATTEMPTS',
  'scene.limit.attempts_per_user_day': 'ATTEMPTS',
  'scene.limit.cooldown_seconds': 'SECONDS',
  'scene.limit.max_pets': 'PETS',
};

/** Las 4 claves de la regla de guardado `cupo x costo <= techo` (AD-17-14): admiten vista previa. */
export const RULE_KEYS: ReadonlySet<string> = new Set(['scene.monthly_cap_micro_usd', 'scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image', 'scene.global_quota_max']);
export const COST_KEYS: ReadonlySet<string> = new Set(['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image']);

export const GROUPS: readonly { readonly id: string; readonly title: string; readonly keys: readonly LimitKey[] }[] = [
  { id: 'budget', title: LIM_GROUP_BUDGET, keys: ['scene.monthly_cap_micro_usd', 'scene.monthly_cap_absolute_micro_usd', 'scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image', 'scene.global_quota_max'] },
  { id: 'user', title: LIM_GROUP_USER, keys: ['scene.user_quota.max', 'scene.user_quota.period'] },
  { id: 'abuse', title: LIM_GROUP_ABUSE, keys: ['scene.limit.failed_per_user_scene_day', 'scene.limit.closed_without_call_per_user_scene_day', 'scene.limit.attempts_per_user_day', 'scene.limit.cooldown_seconds'] },
  { id: 'scene', title: LIM_GROUP_SCENE, keys: ['scene.limit.max_pets'] },
];

export const isLimitKey = (value: unknown): value is LimitKey => typeof value === 'string' && (LIMIT_KEYS as readonly string[]).includes(value);

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
const PERIOD_TEXT: Readonly<Record<string, string>> = { DAY: 'Día', WEEK: 'Semana', MONTH: 'Mes' };
export const PERIODS: readonly string[] = ['DAY', 'WEEK', 'MONTH'];
export const periodLabel = (value: string): string => PERIOD_TEXT[value] ?? value;

/** USD con coma decimal: de 2 a 6 decimales (los minimos necesarios, al menos 2), por aritmetica entera. 5 000 000 -> «5,00»; 45 000 -> «0,045». */
export function usdAmount(micro: number): string {
  const whole = Math.floor(micro / 1_000_000);
  let frac = String(micro % 1_000_000).padStart(6, '0');
  while (frac.length > 2 && frac.endsWith('0')) frac = frac.slice(0, -1);
  return `${whole},${frac}`;
}
export const usdText = (micro: number): string => `${usdAmount(micro)} USD`;

export function formatLimitValue(key: LimitKey, value: number | string): string {
  const unit = LIMIT_UNIT[key];
  if (unit === 'PERIOD') return periodLabel(String(value));
  const n = Number(value);
  switch (unit) {
    case 'MICRO_USD': return usdText(n);
    case 'IMAGES': return plural(n, 'imagen', 'imágenes');
    case 'GENERATIONS': return plural(n, 'generación', 'generaciones');
    case 'ATTEMPTS': return plural(n, 'intento', 'intentos');
    case 'SECONDS': return plural(n, 'segundo', 'segundos');
    default: return plural(n, 'mascota', 'mascotas');
  }
}

export function scopeText(scope: string, period: string | null): string {
  switch (scope) {
    case 'PLATFORM_MONTH': return 'Toda la plataforma, por mes';
    case 'PER_USER_PERIOD': return `Cada usuario, por ${period === 'DAY' ? 'día' : period === 'WEEK' ? 'semana' : 'mes'} según el período`;
    case 'PER_USER_SCENE_DAY': return 'Cada usuario y escena, ventana de 24 horas';
    case 'PER_USER_DAY': return 'Cada usuario, ventana de 24 horas';
    case 'PER_USER_SCENE': return 'Cada usuario y escena';
    case 'PLATFORM_INSTANT': return 'Cada escena, al generar';
    default: return scope;
  }
}

/** «5,05», «5.05» o «5» -> micro-USD entero sin coma flotante; `DECIMALS` si hay mas de 6 decimales; `null` si no es un numero valido. */
export function parseUsdToMicro(text: string): number | 'DECIMALS' | null {
  const m = /^(\d{1,7})(?:[.,](\d*))?$/.exec(text.trim());
  if (m === null) return null;
  const frac = m[2] ?? '';
  if (frac.length > 6) return 'DECIMALS';
  return Number(m[1]) * 1_000_000 + Number(frac.padEnd(6, '0'));
}
/** Valor de campo USD a partir de micro-USD (la interfaz nunca muestra los micro-USD). */
export const microToUsdField = (micro: number): string => usdAmount(micro);

export interface LimitItemView {
  readonly key: LimitKey;
  readonly value: number | string;
  readonly defaultValue: number | string;
  readonly unit: string;
  readonly scope: string;
  readonly description: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly lastEditedAt: string | null;
  readonly lastEditedBy: string | null;
  readonly writable: boolean;
}
export interface ImagesFitView {
  readonly model: string;
  readonly costMicroUsd: number;
  readonly fits: number;
}
export interface SceneLimitsList {
  readonly items: readonly LimitItemView[];
  readonly imagesFit: readonly ImagesFitView[];
  readonly activeModel: string;
  readonly monthSpendMicroUsd: number;
  readonly monthlyCapMicroUsd: number;
}
export interface LimitPreview {
  readonly accepted: boolean;
  readonly fits: number;
  readonly globalQuotaMax: number;
  readonly capacityMicroUsd: number;
  readonly monthlyCapMicroUsd: number;
}

/** Campo -> valor para el servidor (entero o periodo) o el texto de error en linea. */
export function draftToValue(key: LimitKey, draft: string, item: Pick<LimitItemView, 'min' | 'max'>): { readonly value: number | string } | { readonly error: string } {
  const unit = LIMIT_UNIT[key];
  if (unit === 'PERIOD') return PERIODS.includes(draft) ? { value: draft } : { error: `No se guardó ${LIMIT_NAME[key]}. Elige día, semana o mes.` };
  const min = item.min ?? 0;
  const max = item.max ?? 5_000_000;
  if (unit === 'MICRO_USD') {
    const micro = parseUsdToMicro(draft);
    if (micro === 'DECIMALS') return { error: LIM_DECIMALS };
    if (micro === null || micro < min || micro > max) return { error: limErrRangeUsd(key, min, max) };
    return { value: micro };
  }
  if (!/^(0|[1-9][0-9]{0,9})$/.test(draft.trim())) return { error: limErrRange(key, min, max) };
  const n = Number(draft.trim());
  return n < min || n > max ? { error: limErrRange(key, min, max) } : { value: n };
}

export const limHintRange = (key: LimitKey, min: number | null, max: number | null): string =>
  LIMIT_UNIT[key] === 'MICRO_USD' ? `Entre ${usdAmount(min ?? 0)} y ${usdText(max ?? 5_000_000)}.` : `Entre ${min ?? 0} y ${max ?? 5_000_000}.`;
export const limErrRange = (key: LimitKey, min: number, max: number): string => `No se guardó ${LIMIT_NAME[key]}. Escribe un número entero entre ${min} y ${max}.`;
export const limErrRangeUsd = (key: LimitKey, min: number, max: number): string => `No se guardó ${LIMIT_NAME[key]}. Escribe un valor entre ${usdAmount(min)} y ${usdText(max)}.`;
export const limSaved = (key: LimitKey): string => `Guardado: ${LIMIT_NAME[key]}. ${LIM_PROPAGATION}`;
export const limErr412 = (key: LimitKey): string => `Otro administrador cambió ${LIMIT_NAME[key]} mientras lo editabas. Mostramos el valor vigente; revisa y vuelve a guardar.`;
export const limErrSave = (key: LimitKey): string => `No pudimos guardar ${LIMIT_NAME[key]}. Tu valor anterior sigue vigente. Inténtalo de nuevo.`;
export const limErrCapNoPreview = (key: LimitKey): string => `No se guardó ${LIMIT_NAME[key]}: la combinación supera el techo mensual. Cambia el valor y vuelve a guardar.`;

/** Rechazo de la regla de guardado con las cifras de la vista previa: cuantas imagenes caben, sin escribir (REQ-BUG17-007). */
export const limErrCap = (key: LimitKey, p: LimitPreview): string =>
  `No se guardó ${LIMIT_NAME[key]}. ${p.globalQuotaMax} imágenes usarían ${usdText(p.capacityMicroUsd)} y el techo mensual es ${usdText(p.monthlyCapMicroUsd)}. Con este valor caben ${p.fits} imágenes. Cambia el valor y vuelve a guardar.`;

/** Texto de la vista previa «caben N imagenes» (SC-017-015). */
export function previewText(p: LimitPreview): string {
  return p.accepted
    ? `Con este valor caben ${p.fits} imágenes al mes. El cupo global de ${p.globalQuotaMax} imágenes usaría ${usdText(p.capacityMicroUsd)} de ${usdText(p.monthlyCapMicroUsd)}.`
    : `Con este valor no se podrá guardar: ${p.globalQuotaMax} imágenes usarían ${usdText(p.capacityMicroUsd)}, y el techo es ${usdText(p.monthlyCapMicroUsd)}. Caben ${p.fits} imágenes.`;
}

export const costBelowText = (referenceMicro: number): string =>
  `Aviso: este valor es menor que el precio oficial de referencia (${usdAmount(referenceMicro)} USD por imagen). Si el precio real es mayor, el gasto que calcula la plataforma quedará por debajo del real.`;

export const summarySpend = (list: Pick<SceneLimitsList, 'monthSpendMicroUsd' | 'monthlyCapMicroUsd'>): string => `Uso del mes: ${usdText(list.monthSpendMicroUsd)} de ${usdText(list.monthlyCapMicroUsd)}.`;
export const summaryFits = (model: string, n: number): string => `Con ${model} caben ${n} imágenes al mes.`;

export function lastEditedText(item: Pick<LimitItemView, 'lastEditedAt' | 'lastEditedBy'>, author: (id: string | null) => string, format: (iso: string | null) => string): string {
  return item.lastEditedBy === null && item.lastEditedAt === null ? LIM_EDITED_SEED : `${author(item.lastEditedBy)}, ${format(item.lastEditedAt)}`;
}
