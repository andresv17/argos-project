/**
 * Textos y reglas puras de la seccion «Limites de escenas» de /admin (feature 017, Bloque A2, T2415; acta `/sati` T2402 §1 y §5.1). Sin React ni red: formatos de valor por unidad, alcance,
 * conversion USD <-> micro-USD por aritmetica de texto (sin `Number` de coma flotante), validacion de borradores y textos de vista previa y de error. USD y costos existen SOLO aqui (AD-17-16).
 *
 * @implements EDGE-017-022, EDGE-017-024, REQ-ADM17-001, REQ-ADM17-002, REQ-ADM17-003, REQ-ADM17-006, SC-017-023, SC-017-024, SC-017-025, REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
export type LimitUnit = 'MICRO_USD' | 'IMAGES' | 'GENERATIONS' | 'ATTEMPTS' | 'SECONDS' | 'PETS' | 'PERIOD' | 'PERCENT';

export const LIM_HEADING = 'Límites de escenas';
export const LIM_GROUP_SUMMARY = 'Resumen del mes';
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
export const LIM_PERIOD_LEGEND = 'Período de la cuota por persona';
export const LIM_PREVIEW_LOADING = 'Calculando…';
export const LIM_PREVIEW_FAIL = 'No pudimos calcular la vista previa. Puedes guardar igualmente; el servidor valida.';
export const LIM_DECIMALS = 'Usa hasta 6 decimales.';
export const LIM_LOADING = 'Cargando límites…';
export const LIM_LOAD_ERROR = 'No pudimos cargar los límites de escenas. Recarga la pantalla para volver a intentarlo.';
export const LIM_READONLY = 'Solo lectura con tu rol.';

/** Clave -> grupo, nombre y unidad (catalogo cerrado, INV-BUG17-006). El orden es el de presentacion. */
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
  // 023 (T3618, admin-parameters 1.15.1): INV-BUG17-006 enmendada a 14 claves.
  'scene.global_period_quota_max',
  'scene.user_monthly_quota_max',
  'scene.usd_alert_threshold',
] as const;
export type LimitKey = (typeof LIMIT_KEYS)[number];

export const LIMIT_NAME: Readonly<Record<LimitKey, string>> = {
  'scene.monthly_cap_micro_usd': 'Techo mensual de gasto',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'Costo por imagen, Gemini 2.5',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'Costo por imagen, Gemini 3.1',
  'scene.global_quota_max': 'Imágenes por mes en toda la plataforma',
  'scene.user_quota.max': 'Generaciones por persona',
  'scene.user_quota.period': 'Período de la cuota por persona',
  'scene.limit.failed_per_user_scene_day': 'Intentos con error por usuario y escena',
  'scene.limit.closed_without_call_per_user_scene_day': 'Intentos cerrados sin imagen por usuario y escena',
  'scene.limit.attempts_per_user_day': 'Intentos iniciados por usuario',
  'scene.limit.cooldown_seconds': 'Espera entre intentos',
  'scene.limit.max_pets': 'Mascotas por escena',
  'scene.global_period_quota_max': 'Imágenes por período en toda la plataforma',
  'scene.user_monthly_quota_max': 'Generaciones por persona al mes',
  'scene.usd_alert_threshold': 'Alerta de gasto de escenas',
};

export const LIMIT_UNIT: Readonly<Record<LimitKey, LimitUnit>> = {
  'scene.monthly_cap_micro_usd': 'MICRO_USD',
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
  'scene.global_period_quota_max': 'IMAGES',
  'scene.user_monthly_quota_max': 'GENERATIONS',
  'scene.usd_alert_threshold': 'PERCENT',
};

/** Las 4 claves de la regla de guardado `cupo x costo <= techo` (AD-17-14): admiten vista previa. */
export const RULE_KEYS: ReadonlySet<string> = new Set(['scene.monthly_cap_micro_usd', 'scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image', 'scene.global_quota_max']);
export const COST_KEYS: ReadonlySet<string> = new Set(['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image']);

export type LimitBlockId = 'budget' | 'user' | 'costs' | 'abuse' | 'scene';
export interface LimitBlockDef {
  readonly id: LimitBlockId;
  readonly title: string;
  readonly description: string;
  readonly keys: readonly LimitKey[];
}
/**
 * Los cuatro bloques de «Parametros» (acta `/sati` T2440 §1.3, REQ-ADM17-001). El bloque 4 contiene SOLO `scene.limit.max_pets` (H-17-I1: los demas editores de la pagina no se mueven). El cupo global va antes
 * de los costos porque la regla de guardado los une (`cupo x costo <= techo`).
 */
export const LIMIT_BLOCKS: readonly LimitBlockDef[] = [
  // 023 (T3536, REQ-CUP23-002; prototipo T3531 firmado, decision 4): mismo orden que «Asistente IA» (Plataforma, Por persona); los costos van en su propio bloque. Claves sin renombrar; sin cupo diario de plataforma (decision b).
  { id: 'budget', title: 'Plataforma', description: 'Aplica a todas las personas juntas: cuánto se puede gastar al mes en crear imágenes y cuántas imágenes se permiten en total.', keys: ['scene.monthly_cap_micro_usd', 'scene.global_quota_max'] },
  { id: 'user', title: 'Por persona', description: 'Aplica a cada persona por separado: cuántas imágenes puede crear y cada cuánto se reinicia ese número.', keys: ['scene.user_quota.max', 'scene.user_quota.period'] },
  { id: 'costs', title: 'Costos', description: 'Lo que cuesta cada imagen según el modelo; se usa para la regla del techo mensual.', keys: ['scene.cost_micro_usd.gemini-2.5-flash-image', 'scene.cost_micro_usd.gemini-3.1-flash-image'] },
  { id: 'abuse', title: 'Protección antiabuso', description: 'Frenos para que nadie pida imágenes sin parar ni repita intentos fallidos.', keys: ['scene.limit.failed_per_user_scene_day', 'scene.limit.closed_without_call_per_user_scene_day', 'scene.limit.attempts_per_user_day', 'scene.limit.cooldown_seconds'] },
  { id: 'scene', title: 'Límites de escena y plataforma', description: 'Reglas de cada escena, como cuántas mascotas caben juntas.', keys: ['scene.limit.max_pets'] },
];
export const LIM_BLOCK_RULE = 'Regla: el cupo de imágenes por el costo de cada imagen no puede superar el techo mensual. Al guardar te mostramos cuántas imágenes caben.';
export const LIM_UNSAVED = '● Cambios sin guardar';
export const LIM_PERIOD_HINT = 'Valores permitidos: Día, Semana o Mes.';

/** Copy visible de cada limite: es del CLIENTE (H-17-I2); el `description` del servidor ya no se pinta. */
export const LIMIT_DESCRIPTION: Readonly<Record<LimitKey, string>> = {
  'scene.monthly_cap_micro_usd': 'Lo máximo que se puede gastar al mes en crear imágenes. Si se alcanza, nadie puede generar hasta el mes siguiente.',
  'scene.global_quota_max': 'Cuántas imágenes se pueden crear al mes entre todos los usuarios. Cuando se agotan, nadie puede generar hasta el mes siguiente. Este número solo se ve aquí; los usuarios no lo ven.',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'Lo que cuesta cada imagen con Gemini 2.5. Solo cuenta cuando ese es el modelo activo.',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'Lo que cuesta cada imagen con Gemini 3.1. Solo cuenta cuando ese es el modelo activo.',
  'scene.user_quota.max': 'Cuántas generaciones puede crear cada persona en un período. Cuando las usa todas, espera a que el período se reinicie.',
  'scene.user_quota.period': 'Cada cuánto se reinicia el número de generaciones que puede crear cada persona. Al reiniciarse, todos vuelven a tener su cupo completo.',
  'scene.limit.failed_per_user_scene_day': 'Cuántos intentos con error puede acumular una persona en una escena, en 24 horas, antes de que esa escena se bloquee para ella.',
  'scene.limit.closed_without_call_per_user_scene_day': 'Cuántos intentos puede dejar una persona sin llegar a generar imagen, en una escena y en 24 horas, antes de bloquearla.',
  'scene.limit.attempts_per_user_day': 'Cuántos intentos puede iniciar una persona en 24 horas, sumando todas las escenas.',
  'scene.limit.cooldown_seconds': 'Segundos que una persona debe esperar entre un intento y el siguiente en la misma escena. 0 quita la espera.',
  'scene.limit.max_pets': 'Cuántas mascotas pueden aparecer juntas en una misma escena.',
  'scene.global_period_quota_max': 'Cuántas imágenes se pueden crear por período entre todos los usuarios. El período es el de la cuota por persona.',
  'scene.user_monthly_quota_max': 'Cuántas generaciones puede crear cada persona por mes calendario.',
  'scene.usd_alert_threshold': 'Porcentaje del techo mensual de gasto en el que se avisa a los administradores.',
};

/** Título y unidad de cada límite en las filas planas del prototipo T3614 (rótulos literales; las claves del catálogo no cambian). */
export const LIMIT_ROW_TITLE: Readonly<Record<LimitKey, string>> = {
  'scene.monthly_cap_micro_usd': 'Techo mensual global de gasto',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'Costo por imagen, Gemini 2.5',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'Costo por imagen, Gemini 3.1',
  'scene.global_quota_max': 'Escenas globales al mes',
  'scene.user_quota.max': 'Escenas personales por período',
  'scene.user_quota.period': 'Período de la cuota',
  'scene.limit.failed_per_user_scene_day': 'Intentos con error por usuario y escena',
  'scene.limit.closed_without_call_per_user_scene_day': 'Intentos cerrados sin imagen por usuario y escena',
  'scene.limit.attempts_per_user_day': 'Intentos iniciados por usuario',
  'scene.limit.cooldown_seconds': 'Espera entre intento',
  'scene.limit.max_pets': 'Mascotas por escena',
  'scene.global_period_quota_max': 'Escenas globales por período',
  'scene.user_monthly_quota_max': 'Escenas personales al mes',
  'scene.usd_alert_threshold': 'Alerta de gasto',
};
export const LIMIT_ROW_UNIT: Readonly<Partial<Record<LimitKey, string>>> = {
  'scene.monthly_cap_micro_usd': 'USD al mes',
  'scene.cost_micro_usd.gemini-2.5-flash-image': 'USD por imagen',
  'scene.cost_micro_usd.gemini-3.1-flash-image': 'USD por imagen',
  'scene.global_quota_max': 'escenas al mes',
  'scene.user_quota.max': 'escenas por período',
  'scene.limit.failed_per_user_scene_day': 'intentos',
  'scene.limit.closed_without_call_per_user_scene_day': 'intentos',
  'scene.limit.attempts_per_user_day': 'intentos',
  'scene.limit.cooldown_seconds': 'segundos',
  'scene.limit.max_pets': 'mascotas',
  'scene.global_period_quota_max': 'escenas por período',
  'scene.user_monthly_quota_max': 'escenas al mes',
  'scene.usd_alert_threshold': '% del techo',
};
/** Valor sin unidad para los mosaicos «Valor vigente / Por defecto» (la unidad va junto al campo; USD con coma, nunca micro-USD). */
export function limitPlainValue(key: LimitKey, value: number | string): string {
  const unit = LIMIT_UNIT[key];
  if (unit === 'PERIOD') return periodLabel(String(value));
  return unit === 'MICRO_USD' ? usdAmount(Number(value)) : String(value);
}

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
    case 'PERCENT': return `${n} % del techo`;
    default: return plural(n, 'mascota', 'mascotas');
  }
}

const PERIOD_PER: Readonly<Record<string, string>> = { DAY: 'por día', WEEK: 'por semana', MONTH: 'por mes' };
const periodPhrase = (period: string): string => PERIOD_PER[period] ?? 'por período';

/** Alcance de «Generaciones por usuario» con el periodo del FORMULARIO (EDGE-017-024, H-17-I7); si difiere del vigente se avisa que aun no rige. */
export const userQuotaScope = (periodDraft: string, savedPeriod: string): string => `Cada usuario, ${periodPhrase(periodDraft)}${periodDraft === savedPeriod ? '' : ' (período sin guardar)'}`;
export const SCOPE_ALL_USERS = 'Todos los usuarios';

export function scopeText(scope: string, period: string | null): string {
  switch (scope) {
    case 'PLATFORM_MONTH': return 'Toda la plataforma, por mes';
    case 'PLATFORM_PERIOD': return `Toda la plataforma, ${periodPhrase(period ?? 'MONTH')}`;
    case 'PER_USER_MONTH': return 'Cada usuario, por mes';
    case 'PER_USER_PERIOD': return `Cada usuario, ${periodPhrase(period ?? 'MONTH')}`;
    case 'PER_USER_SCENE_DAY': return 'Cada usuario y escena, ventana de 24 horas';
    case 'PER_USER_DAY': return 'Cada usuario, ventana de 24 horas';
    case 'PER_USER_SCENE': return 'Cada usuario y escena';
    case 'PLATFORM_INSTANT': return 'Cada escena, al generar';
    default: return scope;
  }
}

/** «5,05», «5.05» o «5» -> micro-USD entero sin coma flotante; `DECIMALS` si hay mas de 6 decimales; `null` si no es un numero valido. */
export function parseUsdToMicro(text: string): number | 'DECIMALS' | null {
  const m = /^(\d{1,12})(?:[.,](\d*))?$/.exec(text.trim());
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
  // Sin respaldo de politica (AD-17-39): la unica cota por defecto es tecnica (entero seguro).
  const max = item.max ?? Number.MAX_SAFE_INTEGER;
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
  LIMIT_UNIT[key] === 'PERIOD'
    ? LIM_PERIOD_HINT
    : LIMIT_UNIT[key] === 'MICRO_USD'
      ? max === null || max >= Number.MAX_SAFE_INTEGER
        ? `Mínimo ${usdText(min ?? 0)}, sin máximo.`
        : `Entre ${usdAmount(min ?? 0)} y ${usdText(max)}.`
      : `Entre ${min ?? 0} y ${max ?? Number.MAX_SAFE_INTEGER}.`;
export const limErrRange = (key: LimitKey, min: number, max: number): string => `No se guardó ${LIMIT_NAME[key]}. Escribe un número entero entre ${min} y ${max}.`;
export const limErrRangeUsd = (key: LimitKey, min: number, max: number): string =>
  max >= Number.MAX_SAFE_INTEGER
    ? `No se guardó ${LIMIT_NAME[key]}. Escribe un valor de al menos ${usdText(min)}, con hasta ${usdText(Number.MAX_SAFE_INTEGER)}.`
    : `No se guardó ${LIMIT_NAME[key]}. Escribe un valor entre ${usdAmount(min)} y ${usdText(max)}.`;

/** Umbral de la confirmacion (AD-17-39, acta `/sati` T2440 §2.3): la semilla de 5,00 USD. NO es un tope: solo pide confirmar al superarlo. */
export const LIM_CAP_CONFIRM_FROM_MICRO_USD = 5_000_000;
/** La confirmacion aplica solo al techo mensual y solo si el valor SUPERA estrictamente 5,00 USD. */
export const requiresCapConfirmation = (key: string, micro: number): boolean => key === 'scene.monthly_cap_micro_usd' && micro > LIM_CAP_CONFIRM_FROM_MICRO_USD;
/** `v` = `usdAmount(micro)` (p. ej. «100,00»); sin equivalente en pesos. */
export const capConfirmTitle = (v: string): string => `¿Subir el techo mensual a ${v} USD?`;
export const capConfirmBody = (v: string): string =>
  `Estás fijando un techo más alto que el valor inicial de 5,00 USD. La plataforma podrá gastar hasta ${v} USD al mes creando imágenes. Este valor queda registrado con tu nombre y la fecha. El límite de gasto que pusiste en la consola de Google sigue siendo la última barrera: revísalo si cambias este valor.`;
export const capConfirmYes = (v: string): string => `Sí, subir a ${v} USD`;
export const capConfirmYesLabel = (v: string): string => `Confirmar techo mensual de ${v} USD`;
export const LIM_CAP_CONFIRM_CANCEL = 'Cancelar';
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


const modelShortName = (model: string): string => {
  const m = /^gemini-(\d+(?:\.\d+)?)/.exec(model);
  return m === null ? model : `Gemini ${m[1]}`;
};

/** Resumen del encabezado de cada bloque con los valores VIGENTES guardados (no borradores; acta `/sati` T2440 §1.4). Sin filas, cadena vacia. */
export function blockSummary(id: LimitBlockId, list: Pick<SceneLimitsList, 'items' | 'activeModel'>): string {
  const value = (key: LimitKey): number | string | undefined => list.items.find((i) => i.key === key)?.value;
  const num = (key: LimitKey): number | null => {
    const v = value(key);
    return v === undefined ? null : Number(v);
  };
  switch (id) {
    case 'budget': {
      const cap = num('scene.monthly_cap_micro_usd');
      const quota = num('scene.global_quota_max');
      if (cap === null || quota === null) return '';
      return `Techo ${usdText(cap)} · ${plural(quota, 'imagen', 'imágenes')} al mes`;
    }
    case 'user': {
      const max = num('scene.user_quota.max');
      const period = value('scene.user_quota.period');
      return max === null || period === undefined ? '' : `${plural(max, 'generación', 'generaciones')} por persona, ${periodPhrase(String(period))}`;
    }
    case 'costs': {
      const cost = list.items.find((i) => i.key === `scene.cost_micro_usd.${list.activeModel}`);
      return cost === undefined ? '' : `${modelShortName(list.activeModel)}: ${usdAmount(Number(cost.value))} USD por imagen`;
    }
    case 'abuse': {
      const attempts = num('scene.limit.attempts_per_user_day');
      const cooldown = num('scene.limit.cooldown_seconds');
      const failed = num('scene.limit.failed_per_user_scene_day');
      const closed = num('scene.limit.closed_without_call_per_user_scene_day');
      if (attempts === null || cooldown === null || failed === null || closed === null) return '';
      return `${plural(attempts, 'intento', 'intentos')} al día · ${cooldown === 0 ? 'sin espera' : `espera de ${cooldown} s`} · ${failed} con error y ${closed} sin imagen por escena`;
    }
    case 'scene': {
      const pets = num('scene.limit.max_pets');
      return pets === null ? '' : `Hasta ${plural(pets, 'mascota', 'mascotas')} por escena`;
    }
  }
}
