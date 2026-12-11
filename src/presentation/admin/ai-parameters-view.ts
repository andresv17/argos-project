/**
 * Textos y reglas del panel «Asistente IA» de /admin → Parámetros (022, T3271; enmienda admin 1.8.0 aprobada por Neo). Sin identificadores ni correos. Las validaciones previas al envío espejan las
 * del servidor (que sigue siendo la autoridad): enteros canónicos dentro del rango que informa el servidor, tope mensual en DÓLARES ENTEROS (decisión 5), modelo con el patrón de código
 * `gemini-*` sin «..» (D22-10, anti-SSRF) y embeddings con el suyo. Modelo, embeddings y tope vacíos se muestran como «Sin fijar» (los decide Neo).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, REQ-CFG9-001
 */
import type { ParameterConstraints, ParameterKey, ParameterView } from './parameters-api.ts';
import { microToUsdField, parseUsdToMicro } from './scene-limits-view.ts';

export const AI_KEYS = [
  'ai.owner.enabled',
  'ai.owner.daily_quota',
  'ai.global_quota_max',
  'ai.global_quota_period',
  'ai.model',
  'ai.embedding_model',
  'ai.monthly_usd_cap',
  'ai.usd_alert_threshold',
  'ai.cost_input_micro_usd_per_mtok',
  'ai.cost_output_micro_usd_per_mtok',
  'ai.owner.history_max_turns',
  'ai.owner.history_retention_days',
  'ai.owner.monthly_quota',
  'ai.global_monthly_quota_max',
  'ai.owner.period_quota_max',
] as const satisfies readonly ParameterKey[];
export type AiKey = (typeof AI_KEYS)[number];
export const isAiKey = (key: string): key is AiKey => (AI_KEYS as readonly string[]).includes(key);

export const AI_CARD_TITLE = 'Asistente IA usuario';
export const AI_CARD_PURPOSE = 'Interruptor, cupos, gasto y modelo del asistente de la ficha y de la Manada. Los cambios se aplican de inmediato en el portal.';
export const AI_ENABLED_TEXT = 'Asistente habilitado';
export const AI_DISABLED_TEXT = 'Asistente deshabilitado';
export const AI_TOGGLE_HINT_OFF = 'Mientras esté deshabilitado las personas ven el asistente en gris y no se hace ninguna llamada al proveedor.';
export const AI_TOGGLE_HINT_ON = 'Las personas con consentimiento vigente podrán preguntar, dentro de sus cupos y del tope de gasto.';
export const AI_TOGGLE_BLOCKED = 'No se pudo habilitar: con el proveedor real hay que fijar antes el modelo y el tope mensual en dólares.';
export const AI_SAVED_SUFFIX = 'guardado.';
export const AI_UNSET = 'Sin fijar';

interface FieldText {
  readonly heading: string;
  readonly label: string;
  readonly help: string;
  readonly kind: 'integer' | 'model' | 'embedding' | 'period';
}

export const AI_FIELD: Readonly<Record<Exclude<AiKey, 'ai.owner.enabled'>, FieldText>> = {
  // DEPRECATED desde admin 1.15.1: ya no se muestra en la pantalla (la reemplaza `ai.owner.period_quota_max`); la clave sigue legible y escribible por la API hasta su retiro.
  'ai.owner.daily_quota': { heading: 'Preguntas por persona al día (en retiro)', label: 'Preguntas por persona al día (en retiro)', help: 'Clave en retiro: la reemplaza «Consultas personales por período».', kind: 'integer' },
  // 023 (T3618, admin 1.15.1 APPROVED, decisión 3 B): consultas personales por período del asistente (DAY, WEEK o MONTH según el período de la cuota).
  'ai.owner.period_quota_max': { heading: 'Consultas personales por período', label: 'Consultas personales por período', help: 'Rango de 1 a 150. Defecto 20. Rige por el período de la cuota (Día, Semana o Mes).', kind: 'integer' },
  // 023 (T3618, admin 1.15.1 APPROVED): tope global mensual del asistente.
  'ai.global_monthly_quota_max': { heading: 'Consultas globales al mes', label: 'Consultas globales al mes', help: 'Rango de 1 a 1 000 000. Defecto 3 000. Al agotarse, nadie pregunta hasta el mes siguiente.', kind: 'integer' },
  // 023 (T3536, REQ-CUP23-001/002; admin 1.14.0 APPROVED): cupo mensual por persona, defecto 200, de 0 a 100000.
  'ai.owner.monthly_quota': { heading: 'Consultas personales al mes', label: 'Consultas personales al mes', help: 'Rango de 0 a 100 000. Defecto 200. Se renueva el día 1 de cada mes a las 00:00 (hora local).', kind: 'integer' },
  // 023 (T3615, admin 1.15.0 APPROVED, D23-25 b): el tope global es POR PERIODO y reemplaza al tope por día (`ai.global_daily_cap`, retirado).
  'ai.global_quota_max': { heading: 'Consultas globales por período', label: 'Consultas globales por período', help: 'Rango de 1 a 100 000. Defecto 150. Al agotarse, nadie pregunta hasta que el período se renueve (00:00, hora local).', kind: 'integer' },
  'ai.global_quota_period': { heading: 'Período de la cuota', label: 'Período de la cuota', help: 'Cada cuánto se reinicia el tope global: Día, Semana (de lunes a domingo) o Mes. Por defecto: Día. Cambiarlo reinicia el conteo.', kind: 'period' },
  'ai.model': { heading: 'Modelo de asistente', label: 'Modelo (por ejemplo gemini-…)', help: 'Identificador del modelo del proveedor. Sin fijar, el proveedor real no puede encenderse.', kind: 'model' },
  'ai.embedding_model': { heading: 'Modelo para agrupar sugerencias', label: 'Modelo de embeddings', help: 'Lo usan las sugerencias para agruparlas. Sin fijar, no se agrupan con inteligencia artificial.', kind: 'embedding' },
  'ai.monthly_usd_cap': { heading: 'Techo mensual global de gasto', label: 'Tope mensual en dólares (USD), solo enteros', help: 'Cantidad entera de dólares al mes. Al alcanzarlo las llamadas al proveedor se cortan. Sin fijar, el proveedor real no puede encenderse.', kind: 'integer' },
  'ai.usd_alert_threshold': { heading: 'Alerta de gasto', label: 'Alerta al llegar a este porcentaje del tope', help: 'Se avisa cuando el gasto estimado alcanza este porcentaje del tope mensual.', kind: 'integer' },
  'ai.cost_input_micro_usd_per_mtok': { heading: 'Tarifa estimada de entrada', label: 'Tarifa de entrada (micro-USD por millón de tokens)', help: 'Es una estimación para calcular el gasto del mes; no es la facturación del proveedor. Con 0 el gasto estimado no suma.', kind: 'integer' },
  'ai.owner.history_max_turns': { heading: 'Mensajes que se recuerdan por mascota', label: 'Mensajes guardados por persona y mascota', help: 'Cada persona conserva como máximo este número de preguntas con sus respuestas por mascota (de 1 a 50). Bajar el valor borra el historial más antiguo de las personas.', kind: 'integer' },
  'ai.owner.history_retention_days': { heading: 'Días que se conserva el historial', label: 'Días de conservación del historial', help: 'Pasado este número de días cada conversación se borra sola (de 1 a 365). Bajar el valor borra el historial más antiguo de las personas.', kind: 'integer' },
  'ai.cost_output_micro_usd_per_mtok': { heading: 'Tarifa estimada de salida', label: 'Tarifa de salida (micro-USD por millón de tokens)', help: 'Es una estimación para calcular el gasto del mes; no es la facturación del proveedor. Con 0 el gasto estimado no suma.', kind: 'integer' },
};

/** Claves de tarifa: se guardan en micro-USD por millón de tokens, pero la pantalla las pide y las muestra en USD (el código convierte; nunca se ven micro-USD). */
export const AI_COST_KEYS: readonly string[] = ['ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok'];
export const isAiCostKey = (key: string): boolean => AI_COST_KEYS.includes(key);

/** Unidad junto al campo en las filas planas (prototipo T3614). Modelo, embeddings y período no llevan unidad. */
export const AI_UNIT: Readonly<Partial<Record<Exclude<AiKey, 'ai.owner.enabled'>, string>>> = {
  'ai.global_quota_max': 'consultas por período',
  'ai.owner.monthly_quota': 'consultas al mes',
  'ai.global_monthly_quota_max': 'consultas al mes',
  'ai.owner.period_quota_max': 'consultas por período',
  'ai.owner.daily_quota': 'consultas al día',
  'ai.monthly_usd_cap': 'USD al mes',
  'ai.usd_alert_threshold': '% del techo',
  'ai.cost_input_micro_usd_per_mtok': 'USD por millón de tokens',
  'ai.cost_output_micro_usd_per_mtok': 'USD por millón de tokens',
  'ai.owner.history_max_turns': 'mensajes',
  'ai.owner.history_retention_days': 'días',
};

/** Valor tal como se muestra y se edita: tarifas en USD, período con su rótulo en «vigente/defecto» (el borrador del selector sigue siendo el código). */
export const aiFormValue = (key: string, value: string): string => (isAiCostKey(key) && /^\d+$/.test(value) ? microToUsdField(Number(value)) : value);
export const aiShownValue = (key: string, value: string): string => (value === '' ? AI_UNSET : key === 'ai.global_quota_period' ? (AI_PERIOD_LABEL[value] ?? value) : aiFormValue(key, value));

/** Orden de las filas de la tarjeta «Asistente IA usuario» (prototipo T3614); el texto base y el reinicio los coloca la tarjeta. */
export const AI_ROWS_BEFORE_PROMPT: ReadonlyArray<Exclude<AiKey, 'ai.owner.enabled'>> = ['ai.global_monthly_quota_max', 'ai.global_quota_max', 'ai.owner.monthly_quota', 'ai.owner.period_quota_max', 'ai.global_quota_period', 'ai.monthly_usd_cap', 'ai.usd_alert_threshold'];
export const AI_ROWS_AFTER_PROMPT: ReadonlyArray<Exclude<AiKey, 'ai.owner.enabled'>> = ['ai.model', 'ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok', 'ai.owner.history_max_turns', 'ai.owner.history_retention_days'];

export const AI_FIELD_KEYS = Object.keys(AI_FIELD) as ReadonlyArray<Exclude<AiKey, 'ai.owner.enabled'>>;

export const AI_KEY_LABEL: Readonly<Record<AiKey, string>> = {
  'ai.owner.enabled': 'Asistente de IA',
  'ai.owner.daily_quota': AI_FIELD['ai.owner.daily_quota'].heading,
  'ai.owner.period_quota_max': AI_FIELD['ai.owner.period_quota_max'].heading,
  'ai.global_monthly_quota_max': AI_FIELD['ai.global_monthly_quota_max'].heading,
  'ai.global_quota_max': AI_FIELD['ai.global_quota_max'].heading,
  'ai.global_quota_period': AI_FIELD['ai.global_quota_period'].heading,
  'ai.owner.monthly_quota': AI_FIELD['ai.owner.monthly_quota'].heading,
  'ai.model': AI_FIELD['ai.model'].heading,
  'ai.embedding_model': AI_FIELD['ai.embedding_model'].heading,
  'ai.monthly_usd_cap': AI_FIELD['ai.monthly_usd_cap'].heading,
  'ai.usd_alert_threshold': AI_FIELD['ai.usd_alert_threshold'].heading,
  'ai.cost_input_micro_usd_per_mtok': AI_FIELD['ai.cost_input_micro_usd_per_mtok'].heading,
  'ai.cost_output_micro_usd_per_mtok': AI_FIELD['ai.cost_output_micro_usd_per_mtok'].heading,
  'ai.owner.history_max_turns': AI_FIELD['ai.owner.history_max_turns'].heading,
  'ai.owner.history_retention_days': AI_FIELD['ai.owner.history_retention_days'].heading,
};

/** Patrón de código del modelo (espejo de `AI_MODEL_PATTERN`; el servidor es la autoridad). */
const MODEL = /^gemini-[a-z0-9][a-z0-9.-]{1,60}$/;
const EMBEDDING = /^[a-z0-9][a-z0-9._-]{2,80}$/;
const INTEGER = /^(0|[1-9][0-9]{0,15})$/;

/** Periodos del tope global (mismos valores que Escena: DAY, WEEK, MONTH) y sus rótulos en pantalla. */
export const AI_PERIOD_VALUES: readonly string[] = ['DAY', 'WEEK', 'MONTH'];
export const AI_PERIOD_LABEL: Readonly<Record<string, string>> = { DAY: 'Día', WEEK: 'Semana', MONTH: 'Mes' };

export type AiFieldCheck = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly message: string };

export function validateAiField(key: Exclude<AiKey, 'ai.owner.enabled'>, raw: string, constraints: ParameterConstraints): AiFieldCheck {
  const kind = AI_FIELD[key].kind;
  if (kind === 'model') return MODEL.test(raw) && !raw.includes('..') ? { ok: true, value: raw } : { ok: false, message: 'Escribe un identificador de modelo que empiece por «gemini-», en minúsculas y sin espacios.' };
  if (kind === 'period') return AI_PERIOD_VALUES.includes(raw) ? { ok: true, value: raw } : { ok: false, message: 'Elige Día, Semana o Mes.' };
  if (kind === 'embedding') return EMBEDDING.test(raw) ? { ok: true, value: raw } : { ok: false, message: 'Escribe un identificador en minúsculas, de 3 a 81 caracteres, sin espacios.' };
  const min = constraints.min ?? 0;
  const max = constraints.max ?? 0;
  if (isAiCostKey(key)) {
    const micro = parseUsdToMicro(raw);
    const bad = `Escribe un monto en USD entre ${microToUsdField(min)} y ${microToUsdField(max)}, con hasta 6 decimales (por ejemplo 0,25).`;
    return typeof micro === 'number' && micro >= min && micro <= max ? { ok: true, value: String(micro) } : { ok: false, message: bad };
  }
  const usd = key === 'ai.monthly_usd_cap';
  const message = usd ? `Escribe una cantidad de dólares enteros entre ${min} y ${max}, sin decimales ni símbolos.` : `Escribe un número entero entre ${min} y ${max}, sin espacios.`;
  return INTEGER.test(raw) && Number(raw) >= min && Number(raw) <= max ? { ok: true, value: raw } : { ok: false, message };
}

/** Valor para mostrar: vacío = «Sin fijar»; el tope se muestra en dólares. */
export function aiDisplayValue(param: ParameterView): string {
  if (param.value === '') return AI_UNSET;
  if (param.key === 'ai.global_quota_period') return AI_PERIOD_LABEL[param.value] ?? param.value;
  return param.key === 'ai.monthly_usd_cap' ? `${param.value} USD` : param.value;
}

export function aiSummary(params: readonly ParameterView[]): string {
  const by = (key: AiKey): ParameterView | undefined => params.find((p) => p.key === key);
  const enabled = by('ai.owner.enabled');
  if (enabled === undefined) return 'Sin datos.';
  const quota = by('ai.owner.daily_quota');
  const cap = by('ai.monthly_usd_cap');
  return `${enabled.value === 'true' ? AI_ENABLED_TEXT.toLowerCase() : AI_DISABLED_TEXT.toLowerCase()} · ${quota === undefined ? '' : `${quota.value} preguntas por persona al día · `}tope mensual ${cap === undefined ? AI_UNSET.toLowerCase() : aiDisplayValue(cap).toLowerCase()}.`;
}

/**
 * Listas cerradas de los selectores de `ai.model` y `ai.embedding_model` (orden de Neo, #27).
 * `ai.model` (orden de Neo 2026-12-09): `gemini-3.1-flash-lite` (defecto) y `gemini-3.5-flash-lite`, ambos VERIFICADOS por Neo con gcloud en `global` (200 OK, proyecto argos-av-2026); `gemini-3.5-flash` sale del selector (no verificado).
 * Embeddings (orden de Neo 2026-12-09, ambos VERIFICADOS por Neo con 200 OK en argos-av-2026): text-multilingual-embedding-002 (defecto) y gemini-embedding-001; la regla `^gemini-` solo aplica a `ai.model`.
 */
export const AI_MODEL_OPTIONS: readonly string[] = ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'];
export const AI_MODEL_DEFAULT: string | null = 'gemini-3.1-flash-lite';
export const AI_EMBEDDING_OPTIONS: readonly string[] = ['text-multilingual-embedding-002', 'gemini-embedding-001'];
export const AI_EMBEDDING_DEFAULT: string | null = 'text-multilingual-embedding-002';

export const aiDefaultFor = (key: Exclude<AiKey, 'ai.owner.enabled'>): string | null => (key === 'ai.model' ? AI_MODEL_DEFAULT : key === 'ai.embedding_model' ? AI_EMBEDDING_DEFAULT : null);

/** Ayuda del campo: la frase «Sin fijar, …» solo se dice cuando el valor guardado está vacío; con valor guardado se omite (el texto es el de Neo, sin añadidos). */
export const aiHelpFor = (key: Exclude<AiKey, 'ai.owner.enabled'>, savedValue: string): string => {
  const help = AI_FIELD[key].help;
  if (savedValue === '') return help;
  const cut = help.indexOf(' Sin fijar,');
  return cut === -1 ? help : help.slice(0, cut);
};

export const aiOptionsFor = (key: Exclude<AiKey, 'ai.owner.enabled'>): readonly string[] | undefined => {
  const list = key === 'ai.model' ? AI_MODEL_OPTIONS : key === 'ai.embedding_model' ? AI_EMBEDDING_OPTIONS : key === 'ai.global_quota_period' ? AI_PERIOD_VALUES : [];
  return list.length > 0 ? list : undefined;
};

/** `ai.embedding_model` se edita en la tarjeta «Sugerencias» (bloque «Modelo»); la clave y el contrato no cambian. */
/** Grupos de la tarjeta unificada (mismo patrón de bloques que «Generación de escenas»). */
export const AI_GROUPS: ReadonlyArray<{ readonly id: string; readonly title: string; readonly summary: string; readonly keys: ReadonlyArray<Exclude<AiKey, 'ai.owner.enabled'>> }> = [
  // 023 (T3536, prototipo T3531 firmado): mismo orden que el rechazo del backend (funcion apagada, plataforma, mes, dia). Las claves no se renombran.
  { id: 'platform', title: 'Plataforma', summary: 'Aplica a todas las personas juntas. Se revisa primero.', keys: ['ai.global_quota_max', 'ai.global_quota_period'] },
  { id: 'monthly', title: 'Por persona: al mes', summary: 'Aplica a cada persona por separado.', keys: ['ai.owner.monthly_quota'] },
  { id: 'daily', title: 'Por persona: al día', summary: 'Aplica a cada persona por separado. Se revisa al final.', keys: ['ai.owner.daily_quota'] },
  { id: 'history', title: 'Historial', summary: 'Cuánto se conserva la conversación de cada persona con el asistente. Bajar un valor borra historial de las personas.', keys: ['ai.owner.history_max_turns', 'ai.owner.history_retention_days'] },
  { id: 'models', title: 'Modelo', summary: 'Modelo del asistente.', keys: ['ai.model'] },
  { id: 'spend', title: 'Gasto', summary: 'Tope mensual, alerta y tarifas estimadas.', keys: ['ai.monthly_usd_cap', 'ai.usd_alert_threshold', 'ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok'] },
];
