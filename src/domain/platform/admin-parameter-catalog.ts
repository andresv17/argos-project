/**
 * Catalogo CERRADO de los parametros editables desde `/admin` (Feature 009, Fase 5a, #20; REQ-CFG9-001, REQ-CFG9-007, INV-CFG9-003; contrato `admin.openapi.yaml` 1.4.0).
 * Fuente unica en codigo de clave, tipo, defecto, restricciones y si la clave es escribible en esta entrega (P5-06 = B: en 5a solo `album.max_photos_per_pet` y `scene.enabled`).
 * PURO: sin E/S ni reloj. La fila de `platform_parameters` solo guarda texto; aqui se interpreta. Fila ausente o ilegible = defecto del codigo (nunca un error, INV-CFG9-003).
 * Una clave nueva exige tocar este catalogo, la siembra y el contrato.
 *
 * @implements REQ-CFG9-001, REQ-CFG9-003, REQ-CFG9-007, REQ-CFG9-008, INV-CFG9-003, EDGE-009-014
 */

import { DEFAULT_PROMPT_BLOCKS, PROMPT_BLOCK_MAX_LENGTH, validatePromptBlocks } from '../scene/prompt-blocks.ts';
import {
  SCENE_DEFAULT_GLOBAL_QUOTA_MAX,
  SCENE_DEFAULT_MODEL,
  SCENE_GLOBAL_QUOTA_RUNTIME_MAX,
  SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY,
  SCENE_PARAM_DRIVER_KEY,
  SCENE_PARAM_MODEL_KEY,
  SCENE_PROVIDER_DRIVERS,
  isSceneProviderDriver,
  parseSceneGlobalQuotaMax,
} from '../scene/provider-parameters.ts';
import { AI_COST_INPUT_DEFAULT, AI_COST_OUTPUT_DEFAULT, AI_EMBEDDING_MODEL_DEFAULT_VALUE, AI_MODEL_DEFAULT_VALUE, AI_MONTHLY_USD_CAP_DEFAULT, AI_DAILY_QUOTA_RANGE, AI_GLOBAL_CAP_RANGE, AI_MONTHLY_USD_CAP_MAX, AI_USD_ALERT_DEFAULT_PERCENT, AI_VET_DAILY_QUOTA_DEFAULT, AI_VET_QUOTA_RANGE, AI_VET_LINK_TOTAL_CAP_RANGE } from '../ai/ai-parameters.ts';
import { AI_GLOBAL_QUOTA_MAX_DEFAULT, AI_GLOBAL_QUOTA_PERIOD_DEFAULT, AI_GLOBAL_QUOTA_PERIODS, AI_VET_LINK_TOTAL_CAP_DEFAULT, AI_HISTORY_MAX_TURNS_DEFAULT, AI_HISTORY_MAX_TURNS_RANGE, AI_HISTORY_RETENTION_DAYS_DEFAULT, AI_HISTORY_RETENTION_DAYS_RANGE, AI_OWNER_DAILY_QUOTA_DEFAULT, AI_OWNER_MONTHLY_QUOTA_DEFAULT, AI_OWNER_MONTHLY_QUOTA_RANGE, AI_GLOBAL_MONTHLY_QUOTA_DEFAULT, AI_GLOBAL_MONTHLY_QUOTA_RANGE, AI_OWNER_PERIOD_QUOTA_DEFAULT, AI_OWNER_PERIOD_QUOTA_RANGE } from '../ai/ai-limits.ts';
import { SCENE_LIMIT_CATALOG, SCENE_LIMITS_SEED } from '../scene/scene-limits.ts';
import { SUGGESTION_DAILY_LIMIT_DEFAULT, SUGGESTION_GLOBAL_MONTHLY_DEFAULT, SUGGESTION_GLOBAL_MONTHLY_RANGE, SUGGESTION_PENDING_CAP_DEFAULT, SUGGESTION_USER_MONTHLY_DEFAULT, SUGGESTION_USER_MONTHLY_RANGE } from '../suggestions/suggestion-limits.ts';
import { isSafeAiModel } from '../ai/ai-provider.ts';
import { OWNER_SYSTEM_PROMPT_DEFAULT, SYSTEM_PROMPT_MAX_CHARS, SYSTEM_PROMPT_MIN_CHARS, VET_SYSTEM_PROMPT_DEFAULT, isValidSystemPromptBlock } from '../ai/ai-prompt.ts';
import { EMAIL_INVITATION_IP_PER_HOUR_DEFAULT, EMAIL_INVITATION_MAX_ACTIVE_DEFAULT, EMAIL_INVITATION_TTL_DAYS_DEFAULT } from '../invitations/email-invitation.ts';
import { PROMO_SOURCES_DEFAULT, PUBLIC_STATS_THRESHOLD_DEFAULT, PUBLIC_STATS_THRESHOLD_MAX, PUBLIC_STATS_THRESHOLD_MIN } from './feature-015-limits.ts';
import { PROMO_SOURCES_KEY, PUBLIC_STATS_THRESHOLD_KEY, parsePromoSources, parsePublicStatsThreshold } from './public-metrics-parameters.ts';
import { ABSENCE_MIN_INACTIVE_DAYS_KEY, ALBUM_MAX_PHOTOS_PER_PET_KEY, PARAMETER_CATALOG, interpretParameter } from './platform-parameters.ts';

export const SCENE_ENABLED_KEY = 'scene.enabled' as const;
export const SCENE_PROMPT_BLOCKS_KEY = 'scene.prompt.blocks' as const;
export { PROMPT_BLOCK_MAX_LENGTH };

/** Claves `ai.*` del panel «Asistente IA» (022, T3271), en el orden de la enmienda 1.8.0. */
export const AI_ADMIN_KEYS = [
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
] as const;

/** Claves `ai.vet.*` (022, Bloque G; enmienda admin 1.11.0 APPROVED, ajustada a mano en T3384): asistente del veterinario por enlace, interruptor independiente. */
export const AI_VET_ADMIN_KEYS = ['ai.vet.enabled', 'ai.vet.daily_quota', 'ai.vet.link_total_cap'] as const;

/** Claves de prompt (022, Bloque H; enmienda admin 1.12.0): bloque EDITABLE del prompt de sistema del asistente del dueno y del veterinario (el sobre de seguridad NO es parametro, INV-022-011). */
export const AI_PROMPT_ADMIN_KEYS = ['ai.owner.system_prompt', 'ai.vet.system_prompt'] as const;

/** Claves de historial del asistente (022, E1, T3437; enmienda admin 1.13.0 APPROVED): N turnos y D dias de retencion por usuario y mascota. */
export const AI_HISTORY_ADMIN_KEYS = ['ai.owner.history_max_turns', 'ai.owner.history_retention_days'] as const;

/** Cupo mensual del asistente (023, T3533; admin 1.14.0 APPROVED, D23-09 A): entero 0..100000, defecto 200. */
export const AI_MONTHLY_ADMIN_KEYS = ['ai.owner.monthly_quota'] as const;

/**
 * Claves de invitaciones por correo (023, Bloque F, T3630; REQ-INV23-009): vigencia del enlace, tope de invitaciones ACTIVAS por persona, tope por IP y por hora, e interruptor de pausa de envios (`email.sending_paused`,
 * nace apagado). Fila ausente o ilegible = defecto del codigo (INV-CFG9-003). Quedan en el catalogo cerrado existente; el contrato `admin-parameters` no las lista aun (pendiente de enmienda de /architect).
 */
export const EMAIL_INVITATION_ADMIN_KEYS = ['invitations.email.ttl_days', 'invitations.email.max_active_per_user', 'invitations.email.ip_limit_per_hour', 'email.sending_paused'] as const;

/** Claves de la verificacion de correo (023, T3810; D23-19): `email.verification_required` nace APAGADO (lo enciende Neo con T3637) y `email.verification.ttl_hours` (24; 1..168). Pendiente de enmienda de contrato (admin-parameters). */
export const EMAIL_VERIFICATION_ADMIN_KEYS = ['email.verification_required', 'email.verification.ttl_hours'] as const;

/**
 * Claves de 1.16.0 (023, Bloque F, R6, T3772; admin-parameters 1.16.0 APPROVED por Neo, T3771): modo de envio, vigencia y limites del restablecimiento, limite de la baja en un clic, aviso a administradores y tope
 * de destinatarios del aviso de Novedades. El catalogo pasa de 44 a 52 claves. Fila ausente o ilegible = defecto (INV-CFG9-003). TODO(compile 1.16.0): el tipo viene de esta lista local hasta compilar el contrato.
 */
export const EMAIL_OPERATION_ADMIN_KEYS = [
  'email.sending_mode',
  'auth.password_reset.ttl_minutes',
  'auth.password_reset.ip_limit_per_hour',
  'auth.password_reset.email_limit_per_hour',
  'email.unsubscribe.ip_limit_per_hour',
  'email.admin_notice.enabled',
  'email.admin_notice.min_interval_minutes',
  'email.novedades.max_recipients_per_send',
] as const;
/**
 * Clave de 024 (Bloque N, T4152, REQ-COS24-001, D24-07): costo por correo en micro-USD (entero 0..1 000 000, defecto 0 = sin tarifa). Solo alimenta la estimacion de costo mensual de /admin; la interfaz la muestra en USD (INV-024-007).
 * Entra al catalogo cerrado por la via normal de claves (sin contrato nuevo, contracts/README.md); fila ausente o ilegible = defecto (INV-CFG9-003).
 */
export const EMAIL_COST_ADMIN_KEYS = ['email.cost_micro_usd_per_email'] as const;
export const EMAIL_COST_MICRO_USD_RANGE = { min: 0, max: 1_000_000 } as const;
export const EMAIL_SENDING_MODES = ['ALL', 'CRITICAL_ONLY', 'PAUSED'] as const;

/**
 * Claves nuevas de 023 (T3618; admin-parameters 1.15.1 APPROVED por Neo, 2026-12-10), las que muestra el prototipo aprobado y no existian. Las tres `scene.*` tambien viven en el catalogo cerrado de
 * `scene-limits` (14 claves, INV-BUG17-006 enmendada); `ai.owner.period_quota_max` reemplaza a `ai.owner.daily_quota` (DEPRECATED, sigue legible y escribible hasta su retiro).
 */
export const DELTA_1151_ADMIN_KEYS = [
  'scene.global_period_quota_max',
  'scene.user_monthly_quota_max',
  'scene.usd_alert_threshold',
  'ai.global_monthly_quota_max',
  'suggestions.global_monthly_quota_max',
  'suggestions.user_monthly_limit',
  'ai.owner.period_quota_max',
] as const;

/** Claves `suggestions.*` de la seccion de sugerencias (022, T3312), en el orden de la enmienda admin 1.10.0 (APPROVED por Neo, 2026-12-08). */
export const SUGGESTIONS_ADMIN_KEYS = ['suggestions.enabled', 'suggestions.daily_limit', 'suggestions.pending_cap', 'suggestions.header_text'] as const;
export const SUGGESTION_HEADER_TEXT_MAX_CHARS = 600;

/** Orden FIJO del catalogo (el de la respuesta de `listAdminParameters`). */
export const ADMIN_PARAMETER_KEYS = [
  ALBUM_MAX_PHOTOS_PER_PET_KEY,
  SCENE_ENABLED_KEY,
  SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY,
  SCENE_PARAM_MODEL_KEY,
  SCENE_PARAM_DRIVER_KEY,
  SCENE_PROMPT_BLOCKS_KEY,
  ABSENCE_MIN_INACTIVE_DAYS_KEY,
  PUBLIC_STATS_THRESHOLD_KEY,
  PROMO_SOURCES_KEY,
  // Feature 022 (T3271, enmienda admin 1.8.0 aprobada por Neo): asistente de IA. `ai.max_output_tokens` queda FUERA del panel (decision 3).
  ...AI_ADMIN_KEYS,
  // Feature 022 (T3312, enmienda admin 1.10.0 APPROVED): sugerencias de los usuarios.
  ...SUGGESTIONS_ADMIN_KEYS,
  // Feature 022 (Bloque G, enmienda admin 1.11.0 APPROVED): veterinario por enlace.
  ...AI_VET_ADMIN_KEYS,
  // Feature 022 (Bloque H, enmienda admin 1.12.0): prompts editables del asistente (dueno y veterinario).
  ...AI_PROMPT_ADMIN_KEYS,
  // Feature 022 (Bloque I, enmienda admin 1.13.0 APPROVED): historial del asistente (N turnos y D dias).
  ...AI_HISTORY_ADMIN_KEYS,
  // Feature 023 (T3533, enmienda admin 1.14.0 APPROVED): cupo mensual del asistente por persona.
  ...AI_MONTHLY_ADMIN_KEYS,
  // Feature 023 (T3618, enmienda admin 1.15.1 APPROVED): 7 claves del prototipo aprobado (3 de Escena, 1 global y 1 personal de Sugerencias, 1 global mensual y 1 personal por periodo del Asistente).
  ...DELTA_1151_ADMIN_KEYS,
  // Feature 023 (T3630): invitaciones por correo (vigencia, tope por persona, tope por IP, pausa de envios), al final del catalogo.
  ...EMAIL_INVITATION_ADMIN_KEYS,
  // Feature 023 (T3810): verificacion de correo por enlace (interruptor y vigencia).
  ...EMAIL_VERIFICATION_ADMIN_KEYS,
  // Feature 023 (T3772, enmienda admin 1.16.0 APPROVED): modo de envio y limites del correo de Tipi (8 claves; el catalogo llega a 52).
  ...EMAIL_OPERATION_ADMIN_KEYS,
  // Feature 024 (T4152, Bloque N): tarifa por correo para el costo mensual estimado (defecto 0).
  ...EMAIL_COST_ADMIN_KEYS,
] as const;
export type AdminParameterKey = (typeof ADMIN_PARAMETER_KEYS)[number];

/**
 * Modelos del selector unico (D9-29, D9-30 (5)): la region NO es un parametro, se deriva del modelo (`deriveLocation`; gemini-2.5-flash-image => us-central1, 45_000 µUSD; gemini-3.1-flash-image =>
 * global, 75_000 µUSD, solo Vertex). Union de los modelos de ambos proveedores; cada proveedor admite un subconjunto (`SCENE_MODELS_BY_DRIVER`) y guardar un modelo que el proveedor vigente no admite es 422.
 */
export const SCENE_ALLOWED_MODELS: readonly string[] = ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'];

export interface AdminParameterConstraints {
  readonly min?: number;
  readonly max?: number;
  readonly allowed?: readonly string[];
  /** Largo maximo por bloque de `scene.prompt.blocks` (A-3, cota de ergonomia). */
  readonly maxBlockLength?: number;
}

export interface AdminParameterSpec {
  readonly key: AdminParameterKey;
  readonly valueType: 'INTEGER' | 'BOOLEAN' | 'STRING' | 'JSON_BLOCKS';
  readonly defaultValue: string;
  readonly constraints: AdminParameterConstraints;
  /** `false` en las claves de la subfase 5b (P5-06 = B): se declaran, pero su escritura es 422 sin escribir. */
  readonly writable: boolean;
  /** Descripcion de la fila si la escritura debe crearla (fila ausente de una clave del catalogo: no es una clave nueva). */
  readonly description: string;
  /** `true` si el texto es el valor canonico EXACTO de la clave (se usa al escribir: sin recortar ni normalizar). */
  isCanonical(raw: string): boolean;
  /** `true` si la fila guardada es legible y rige (si no, rige el defecto). Es lo que lee la aplicacion en caliente. */
  isEffective(raw: string): boolean;
}

const albumSpec = PARAMETER_CATALOG[ALBUM_MAX_PHOTOS_PER_PET_KEY];
const CANONICAL_INTEGER = /^[1-9][0-9]{0,15}$/;
const absenceSpec = PARAMETER_CATALOG[ABSENCE_MIN_INACTIVE_DAYS_KEY];
/** Entero estricto de 2 o 3 cifras sin ceros a la izquierda ni signo (T2074, TRI-F-31); el rango se comprueba aparte. */
const isAbsenceDays = (raw: string): boolean => /^[1-9][0-9]{1,2}$/.test(raw) && Number(raw) >= absenceSpec.min && Number(raw) <= absenceSpec.max;
const isBooleanText = (raw: string): boolean => raw === 'true' || raw === 'false';

/** Entero canonico sin ceros a la izquierda ni signo, dentro de `[min, max]` (`0` solo si `min` es 0). */
const canonicalInRange = (min: number, max: number) => (raw: string): boolean => /^(0|[1-9][0-9]{0,15})$/.test(raw) && Number(raw) >= min && Number(raw) <= max;
const AI_COST_MAX = 1_000_000_000;
const AI_EMBEDDING_PATTERN = /^[a-z0-9][a-z0-9._-]{2,80}$/;

function aiInteger(key: (typeof AI_ADMIN_KEYS)[number], defaultValue: string, min: number, max: number, description: string): AdminParameterSpec {
  const ok = canonicalInRange(min, max);
  return { key, valueType: 'INTEGER', defaultValue, constraints: { min, max }, writable: true, description, isCanonical: ok, isEffective: ok };
}

/** Claves `ai.*` (022, T3271). Defectos del codigo (D22-09); modelo, embedding, tope USD y tarifas nacen con el defecto que fijo Neo el 2026-12-09 (D22-10); el interruptor nace APAGADO (INV-022-005). */
const AI_SPECS: Readonly<Record<(typeof AI_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'ai.owner.enabled': { key: 'ai.owner.enabled', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Interruptor del asistente de IA del dueño', isCanonical: isBooleanText, isEffective: isBooleanText },
  'ai.owner.daily_quota': aiInteger('ai.owner.daily_quota', String(AI_OWNER_DAILY_QUOTA_DEFAULT), AI_DAILY_QUOTA_RANGE.min, AI_DAILY_QUOTA_RANGE.max, 'Preguntas al asistente por usuario y día'),
  // 023 (T3615/T3619, admin 1.15.0 APPROVED, D23-25 b): el tope global POR PERIODO reemplaza al tope diario `ai.global_daily_cap` (retirado del catalogo; su valor se migra en SQL).
  'ai.global_quota_max': aiInteger('ai.global_quota_max', String(AI_GLOBAL_QUOTA_MAX_DEFAULT), AI_GLOBAL_CAP_RANGE.min, AI_GLOBAL_CAP_RANGE.max, 'Consultas globales al asistente por período'),
  'ai.global_quota_period': { key: 'ai.global_quota_period', valueType: 'STRING', defaultValue: AI_GLOBAL_QUOTA_PERIOD_DEFAULT, constraints: { allowed: [...AI_GLOBAL_QUOTA_PERIODS] }, writable: true, description: 'Período del tope global del asistente: DAY, WEEK o MONTH', isCanonical: (raw) => (AI_GLOBAL_QUOTA_PERIODS as readonly string[]).includes(raw), isEffective: (raw) => (AI_GLOBAL_QUOTA_PERIODS as readonly string[]).includes(raw) },
  'ai.model': { key: 'ai.model', valueType: 'STRING', defaultValue: AI_MODEL_DEFAULT_VALUE, constraints: {}, writable: true, description: 'Modelo del asistente de IA', isCanonical: isSafeAiModel, isEffective: isSafeAiModel },
  'ai.embedding_model': { key: 'ai.embedding_model', valueType: 'STRING', defaultValue: AI_EMBEDDING_MODEL_DEFAULT_VALUE, constraints: {}, writable: true, description: 'Modelo de embeddings de las sugerencias', isCanonical: (raw) => AI_EMBEDDING_PATTERN.test(raw), isEffective: (raw) => AI_EMBEDDING_PATTERN.test(raw) },
  // Decision 5 (Neo): USD ENTEROS; el dominio lo convierte a micro-USD.
  'ai.monthly_usd_cap': aiInteger('ai.monthly_usd_cap', String(AI_MONTHLY_USD_CAP_DEFAULT), 1, AI_MONTHLY_USD_CAP_MAX, 'Tope mensual de gasto del asistente de IA en USD'),
  'ai.usd_alert_threshold': aiInteger('ai.usd_alert_threshold', String(AI_USD_ALERT_DEFAULT_PERCENT), 1, 100, 'Porcentaje del tope USD que dispara la alerta'),
  // Decision 2 (Neo): tarifas editables.
  'ai.cost_input_micro_usd_per_mtok': aiInteger('ai.cost_input_micro_usd_per_mtok', String(AI_COST_INPUT_DEFAULT), 0, AI_COST_MAX, 'Tarifa estimada de entrada (micro-USD por millón de tokens)'),
  'ai.cost_output_micro_usd_per_mtok': aiInteger('ai.cost_output_micro_usd_per_mtok', String(AI_COST_OUTPUT_DEFAULT), 0, AI_COST_MAX, 'Tarifa estimada de salida (micro-USD por millón de tokens)'),
};

// eslint-disable-next-line no-control-regex
const HEADER_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;
/** Invisibles que parten palabras al pintar (guion blando U+00AD, anchos cero U+200B-U+200D, U+2060, U+FEFF); regla de texto dentro del limite aprobado de 600. */
export const HEADER_INVISIBLE = /[\u00ad\u200b-\u200d\u2060\ufeff]/;
const isHeaderText = (raw: string): boolean => raw.length <= SUGGESTION_HEADER_TEXT_MAX_CHARS && !HEADER_CONTROL.test(raw) && !HEADER_INVISIBLE.test(raw);

function suggestionInteger(key: (typeof SUGGESTIONS_ADMIN_KEYS)[number], defaultValue: number, min: number, max: number, description: string): AdminParameterSpec {
  const ok = canonicalInRange(min, max);
  return { key, valueType: 'INTEGER', defaultValue: String(defaultValue), constraints: { min, max }, writable: true, description, isCanonical: ok, isEffective: ok };
}

/** Claves `ai.vet.*` (022, Bloque G). `ai.vet.enabled` nace APAGADO (INV-022-005); `ai.vet.daily_quota` = 10 (D22-09), rango 1..1000. */
const AI_VET_SPECS: Readonly<Record<(typeof AI_VET_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'ai.vet.enabled': { key: 'ai.vet.enabled', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Interruptor del asistente para veterinarios (enlace compartido)', isCanonical: isBooleanText, isEffective: isBooleanText },
  'ai.vet.daily_quota': (() => {
    const ok = canonicalInRange(AI_VET_QUOTA_RANGE.min, AI_VET_QUOTA_RANGE.max);
    return { key: 'ai.vet.daily_quota', valueType: 'INTEGER', defaultValue: String(AI_VET_DAILY_QUOTA_DEFAULT), constraints: { min: AI_VET_QUOTA_RANGE.min, max: AI_VET_QUOTA_RANGE.max }, writable: true, description: 'Consultas del veterinario por enlace y por IP al día', isCanonical: ok, isEffective: ok } as AdminParameterSpec;
  })(),
  // 023 (T3616, admin 1.15.0, D23-25 a): consultas de VIDA del enlace del veterinario; cuentan tambien las rechazadas por fuera de tema.
  'ai.vet.link_total_cap': (() => {
    const ok = canonicalInRange(AI_VET_LINK_TOTAL_CAP_RANGE.min, AI_VET_LINK_TOTAL_CAP_RANGE.max);
    return { key: 'ai.vet.link_total_cap', valueType: 'INTEGER', defaultValue: String(AI_VET_LINK_TOTAL_CAP_DEFAULT), constraints: { min: AI_VET_LINK_TOTAL_CAP_RANGE.min, max: AI_VET_LINK_TOTAL_CAP_RANGE.max }, writable: true, description: 'Consultas de toda la vida de cada enlace del veterinario', isCanonical: ok, isEffective: ok } as AdminParameterSpec;
  })(),
};

/** Claves de historial (022, E1): enteros canonicos; defectos 10 turnos (1..50) y 30 dias (1..365); ilegible = defecto (INV-CFG9-003). Bajar el valor borra historial en la siguiente lectura o escritura. */
const AI_HISTORY_SPECS: Readonly<Record<(typeof AI_HISTORY_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'ai.owner.history_max_turns': (() => {
    const ok = canonicalInRange(AI_HISTORY_MAX_TURNS_RANGE.min, AI_HISTORY_MAX_TURNS_RANGE.max);
    return { key: 'ai.owner.history_max_turns', valueType: 'INTEGER', defaultValue: String(AI_HISTORY_MAX_TURNS_DEFAULT), constraints: { min: AI_HISTORY_MAX_TURNS_RANGE.min, max: AI_HISTORY_MAX_TURNS_RANGE.max }, writable: true, description: 'Turnos del historial del asistente por usuario y mascota', isCanonical: ok, isEffective: ok } as AdminParameterSpec;
  })(),
  'ai.owner.history_retention_days': (() => {
    const ok = canonicalInRange(AI_HISTORY_RETENTION_DAYS_RANGE.min, AI_HISTORY_RETENTION_DAYS_RANGE.max);
    return { key: 'ai.owner.history_retention_days', valueType: 'INTEGER', defaultValue: String(AI_HISTORY_RETENTION_DAYS_DEFAULT), constraints: { min: AI_HISTORY_RETENTION_DAYS_RANGE.min, max: AI_HISTORY_RETENTION_DAYS_RANGE.max }, writable: true, description: 'Días de conservación del historial del asistente', isCanonical: ok, isEffective: ok } as AdminParameterSpec;
  })(),
};

/** Cupo mensual (023, T3533): entero canonico 0..100000 (0 valido), defecto 200; ilegible = defecto (INV-CFG9-003). */
const AI_MONTHLY_SPECS: Readonly<Record<(typeof AI_MONTHLY_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'ai.owner.monthly_quota': (() => {
    const ok = canonicalInRange(AI_OWNER_MONTHLY_QUOTA_RANGE.min, AI_OWNER_MONTHLY_QUOTA_RANGE.max);
    return { key: 'ai.owner.monthly_quota', valueType: 'INTEGER', defaultValue: String(AI_OWNER_MONTHLY_QUOTA_DEFAULT), constraints: { min: AI_OWNER_MONTHLY_QUOTA_RANGE.min, max: AI_OWNER_MONTHLY_QUOTA_RANGE.max }, writable: true, description: 'Preguntas al asistente por usuario y mes', isCanonical: ok, isEffective: ok } as AdminParameterSpec;
  })(),
};

/** Claves de prompt (022, Bloque H). Defecto = texto del codigo; 20..2000 caracteres (`min`/`max` de longitud), sin `<`, `>` ni controles salvo salto de linea; valor ilegible = defecto (INV-CFG9-003). */
const AI_PROMPT_SPECS: Readonly<Record<(typeof AI_PROMPT_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'ai.owner.system_prompt': { key: 'ai.owner.system_prompt', valueType: 'STRING', defaultValue: OWNER_SYSTEM_PROMPT_DEFAULT, constraints: { min: SYSTEM_PROMPT_MIN_CHARS, max: SYSTEM_PROMPT_MAX_CHARS }, writable: true, description: 'Instrucciones del asistente de IA del dueño (bloque editable)', isCanonical: isValidSystemPromptBlock, isEffective: isValidSystemPromptBlock },
  'ai.vet.system_prompt': { key: 'ai.vet.system_prompt', valueType: 'STRING', defaultValue: VET_SYSTEM_PROMPT_DEFAULT, constraints: { min: SYSTEM_PROMPT_MIN_CHARS, max: SYSTEM_PROMPT_MAX_CHARS }, writable: true, description: 'Instrucciones del asistente para veterinarios (bloque editable)', isCanonical: isValidSystemPromptBlock, isEffective: isValidSystemPromptBlock },
};

/** Claves `suggestions.*` (022, T3312). El interruptor nace APAGADO e independiente de `ai.owner.enabled` (INV-022-005); la cabecera vacia = texto por defecto del codigo. */
const SUGGESTIONS_SPECS: Readonly<Record<(typeof SUGGESTIONS_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'suggestions.enabled': { key: 'suggestions.enabled', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Interruptor de la seccion de sugerencias', isCanonical: isBooleanText, isEffective: isBooleanText },
  'suggestions.daily_limit': suggestionInteger('suggestions.daily_limit', SUGGESTION_DAILY_LIMIT_DEFAULT, 1, 20, 'Sugerencias por usuario y dia'),
  'suggestions.pending_cap': suggestionInteger('suggestions.pending_cap', SUGGESTION_PENDING_CAP_DEFAULT, 1, 50, 'Sugerencias pendientes por persona'),
  // `AdminParameterConstraints` (additionalProperties:false) no declara largo: el limite de 600 lo aplica el servidor.
  'suggestions.header_text': { key: 'suggestions.header_text', valueType: 'STRING', defaultValue: '', constraints: {}, writable: true, description: 'Texto de la cabecera de sugerencias', isCanonical: isHeaderText, isEffective: isHeaderText },
};

function deltaInteger(key: (typeof DELTA_1151_ADMIN_KEYS)[number], defaultValue: number, min: number, max: number, description: string): AdminParameterSpec {
  const ok = canonicalInRange(min, max);
  return { key, valueType: 'INTEGER', defaultValue: String(defaultValue), constraints: { min, max }, writable: true, description, isCanonical: ok, isEffective: ok };
}
/** Rango y defecto de una clave `scene.*` desde el catalogo cerrado de `scene-limits` (fuente unica). */
const sceneDelta = (key: Extract<(typeof DELTA_1151_ADMIN_KEYS)[number], `scene.${string}`>, description: string): AdminParameterSpec => {
  const entry = SCENE_LIMIT_CATALOG.find((e) => e.key === key);
  return deltaInteger(key, SCENE_LIMITS_SEED[key] as number, entry?.min ?? 1, entry?.max ?? 1, description);
};

function emailInteger(key: (typeof EMAIL_INVITATION_ADMIN_KEYS)[number], defaultValue: number, min: number, max: number, description: string): AdminParameterSpec {
  const ok = canonicalInRange(min, max);
  return { key, valueType: 'INTEGER', defaultValue: String(defaultValue), constraints: { min, max }, writable: true, description, isCanonical: ok, isEffective: ok };
}

/** Claves de invitaciones por correo (023, T3630): enteros canonicos en rango; la pausa es booleana y nace APAGADA. */
const EMAIL_INVITATION_SPECS: Readonly<Record<(typeof EMAIL_INVITATION_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'invitations.email.ttl_days': emailInteger('invitations.email.ttl_days', EMAIL_INVITATION_TTL_DAYS_DEFAULT, 1, 30, 'Dias de vigencia del enlace de una invitacion por correo'),
  'invitations.email.max_active_per_user': emailInteger('invitations.email.max_active_per_user', EMAIL_INVITATION_MAX_ACTIVE_DEFAULT, 1, 100, 'Invitaciones por correo activas por persona'),
  'invitations.email.ip_limit_per_hour': emailInteger('invitations.email.ip_limit_per_hour', EMAIL_INVITATION_IP_PER_HOUR_DEFAULT, 1, 1000, 'Envios de invitaciones por correo por IP y por hora'),
  'email.sending_paused': { key: 'email.sending_paused', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Pausa de envio de invitaciones por correo', isCanonical: isBooleanText, isEffective: isBooleanText },
};

/** Claves de la verificacion de correo (023, T3810): interruptor APAGADO por defecto y vigencia en horas (24; 1..168). */
const EMAIL_VERIFICATION_SPECS: Readonly<Record<(typeof EMAIL_VERIFICATION_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'email.verification_required': { key: 'email.verification_required', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Exigir verificar el correo de los registros nuevos por enlace', isCanonical: isBooleanText, isEffective: isBooleanText },
  'email.verification.ttl_hours': (() => {
    const ok = canonicalInRange(1, 168);
    return { key: 'email.verification.ttl_hours', valueType: 'INTEGER', defaultValue: '24', constraints: { min: 1, max: 168 }, writable: true, description: 'Horas de vigencia del enlace de verificacion de correo', isCanonical: ok, isEffective: ok };
  })(),
};

const isSendingMode = (raw: string): boolean => (EMAIL_SENDING_MODES as readonly string[]).includes(raw);
function operationInteger(key: (typeof EMAIL_OPERATION_ADMIN_KEYS)[number], defaultValue: number, min: number, max: number, description: string): AdminParameterSpec {
  const ok = canonicalInRange(min, max);
  return { key, valueType: 'INTEGER', defaultValue: String(defaultValue), constraints: { min, max }, writable: true, description, isCanonical: ok, isEffective: ok };
}
/** Claves de 1.16.0 (T3772): `email.sending_mode` viaja como STRING con lista cerrada (el valueType del cable no tiene ENUM); enteros canonicos en rango; el aviso a administradores nace APAGADO. */
const EMAIL_OPERATION_SPECS: Readonly<Record<(typeof EMAIL_OPERATION_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'email.sending_mode': { key: 'email.sending_mode', valueType: 'STRING', defaultValue: 'ALL', constraints: { allowed: [...EMAIL_SENDING_MODES] }, writable: true, description: 'Modo de envio de correos de Tipi (ALL, CRITICAL_ONLY o PAUSED)', isCanonical: isSendingMode, isEffective: isSendingMode },
  'auth.password_reset.ttl_minutes': operationInteger('auth.password_reset.ttl_minutes', 30, 10, 60, 'Minutos de vigencia del enlace de restablecimiento de contrasena'),
  'auth.password_reset.ip_limit_per_hour': operationInteger('auth.password_reset.ip_limit_per_hour', 10, 1, 1000, 'Solicitudes de restablecimiento por IP y por hora'),
  'auth.password_reset.email_limit_per_hour': operationInteger('auth.password_reset.email_limit_per_hour', 3, 1, 100, 'Solicitudes de restablecimiento por correo y por hora'),
  'email.unsubscribe.ip_limit_per_hour': operationInteger('email.unsubscribe.ip_limit_per_hour', 60, 1, 10000, 'Bajas en un clic por IP y por hora'),
  'email.admin_notice.enabled': { key: 'email.admin_notice.enabled', valueType: 'BOOLEAN', defaultValue: 'false', constraints: { allowed: ['true', 'false'] }, writable: true, description: 'Aviso por correo a los administradores cuando hay solicitudes pendientes', isCanonical: isBooleanText, isEffective: isBooleanText },
  'email.admin_notice.min_interval_minutes': operationInteger('email.admin_notice.min_interval_minutes', 60, 5, 1440, 'Minutos minimos entre dos avisos a los administradores'),
  'email.novedades.max_recipients_per_send': operationInteger('email.novedades.max_recipients_per_send', 500, 1, 5000, 'Destinatarios maximos de un envio del aviso de Novedades'),
};

/** 024 (T4152): entero canonico 0..1 000 000 micro-USD por correo, defecto 0; ilegible = defecto (INV-CFG9-003). */
const EMAIL_COST_SPECS: Readonly<Record<(typeof EMAIL_COST_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'email.cost_micro_usd_per_email': (() => {
    const ok = canonicalInRange(EMAIL_COST_MICRO_USD_RANGE.min, EMAIL_COST_MICRO_USD_RANGE.max);
    return { key: 'email.cost_micro_usd_per_email', valueType: 'INTEGER', defaultValue: '0', constraints: { min: EMAIL_COST_MICRO_USD_RANGE.min, max: EMAIL_COST_MICRO_USD_RANGE.max }, writable: true, description: 'Costo estimado por correo enviado (micro-USD; la interfaz lo muestra en USD)', isCanonical: ok, isEffective: ok };
  })(),
};

/** Claves de 1.15.1: enteros canonicos en rango; fila ausente o ilegible = defecto (INV-CFG9-003). */
const DELTA_1151_SPECS: Readonly<Record<(typeof DELTA_1151_ADMIN_KEYS)[number], AdminParameterSpec>> = {
  'scene.global_period_quota_max': sceneDelta('scene.global_period_quota_max', 'Cupo global de imágenes de escena por período'),
  'scene.user_monthly_quota_max': sceneDelta('scene.user_monthly_quota_max', 'Generaciones de escena por usuario y mes'),
  'scene.usd_alert_threshold': sceneDelta('scene.usd_alert_threshold', 'Porcentaje del techo mensual de escena que dispara la alerta de gasto'),
  'ai.global_monthly_quota_max': deltaInteger('ai.global_monthly_quota_max', AI_GLOBAL_MONTHLY_QUOTA_DEFAULT, AI_GLOBAL_MONTHLY_QUOTA_RANGE.min, AI_GLOBAL_MONTHLY_QUOTA_RANGE.max, 'Consultas globales al asistente por mes'),
  'suggestions.global_monthly_quota_max': deltaInteger('suggestions.global_monthly_quota_max', SUGGESTION_GLOBAL_MONTHLY_DEFAULT, SUGGESTION_GLOBAL_MONTHLY_RANGE.min, SUGGESTION_GLOBAL_MONTHLY_RANGE.max, 'Sugerencias globales por mes'),
  'suggestions.user_monthly_limit': deltaInteger('suggestions.user_monthly_limit', SUGGESTION_USER_MONTHLY_DEFAULT, SUGGESTION_USER_MONTHLY_RANGE.min, SUGGESTION_USER_MONTHLY_RANGE.max, 'Sugerencias por usuario y mes'),
  'ai.owner.period_quota_max': deltaInteger('ai.owner.period_quota_max', AI_OWNER_PERIOD_QUOTA_DEFAULT, AI_OWNER_PERIOD_QUOTA_RANGE.min, AI_OWNER_PERIOD_QUOTA_RANGE.max, 'Consultas personales al asistente por período (DAY, WEEK o MONTH)'),
};

export const ADMIN_PARAMETER_CATALOG: Readonly<Record<AdminParameterKey, AdminParameterSpec>> = {
  [ALBUM_MAX_PHOTOS_PER_PET_KEY]: {
    key: ALBUM_MAX_PHOTOS_PER_PET_KEY,
    valueType: 'INTEGER',
    defaultValue: String(albumSpec.defaultValue),
    constraints: { min: albumSpec.min, max: albumSpec.max },
    writable: true,
    description: 'Máximo de fotos de álbum por mascota',
    isCanonical: (raw) => CANONICAL_INTEGER.test(raw) && Number(raw) >= albumSpec.min && Number(raw) <= albumSpec.max,
    // La misma lectura que usa el tope real del album (`interpretParameter`): lo que se muestra es lo que rige.
    isEffective: (raw) => interpretParameter(ALBUM_MAX_PHOTOS_PER_PET_KEY, raw).warning === null,
  },
  [SCENE_ENABLED_KEY]: {
    key: SCENE_ENABLED_KEY,
    valueType: 'BOOLEAN',
    defaultValue: 'true',
    constraints: { allowed: ['true', 'false'] },
    writable: true,
    description: 'Interruptor de la creación de imágenes de la escena del hogar',
    isCanonical: isBooleanText,
    isEffective: isBooleanText,
  },
  [SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY]: {
    key: SCENE_PARAM_GLOBAL_QUOTA_MAX_KEY,
    valueType: 'INTEGER',
    defaultValue: String(SCENE_DEFAULT_GLOBAL_QUOTA_MAX),
    constraints: { min: 1, max: SCENE_GLOBAL_QUOTA_RUNTIME_MAX },
    writable: true,
    description: 'Cuota global mensual de imágenes de escena',
    isCanonical: (raw) => parseSceneGlobalQuotaMax(raw) !== null,
    isEffective: (raw) => parseSceneGlobalQuotaMax(raw) !== null,
  },
  [SCENE_PARAM_MODEL_KEY]: {
    key: SCENE_PARAM_MODEL_KEY,
    valueType: 'STRING',
    defaultValue: SCENE_DEFAULT_MODEL,
    constraints: { allowed: SCENE_ALLOWED_MODELS },
    writable: true,
    description: 'Modelo de generación de imágenes de escena',
    isCanonical: (raw) => SCENE_ALLOWED_MODELS.includes(raw),
    isEffective: (raw) => SCENE_ALLOWED_MODELS.includes(raw),
  },
  [SCENE_PARAM_DRIVER_KEY]: {
    key: SCENE_PARAM_DRIVER_KEY,
    valueType: 'STRING',
    // D9-30 (2): el defecto REAL depende del despliegue (`vertex` con configuracion de Vertex; si no, el del entorno); la lista `allowed` de la vista la restringe a los proveedores con credenciales.
    defaultValue: 'vertex',
    constraints: { allowed: SCENE_PROVIDER_DRIVERS },
    writable: true,
    description: 'Proveedor de generación de imágenes de escena',
    isCanonical: isSceneProviderDriver,
    isEffective: isSceneProviderDriver,
  },
  [SCENE_PROMPT_BLOCKS_KEY]: {
    key: SCENE_PROMPT_BLOCKS_KEY,
    valueType: 'JSON_BLOCKS',
    // T1267/T1303: el defecto es el JSON canonico de los 6 bloques vigentes; desde 5b (T1296) la clave es escribible y el valor se valida con `validatePromptBlocks` (A-2, maxBlockLength 1000).
    defaultValue: JSON.stringify(DEFAULT_PROMPT_BLOCKS),
    constraints: { maxBlockLength: PROMPT_BLOCK_MAX_LENGTH },
    writable: true,
    description: 'Bloques del prompt de la escena',
    isCanonical: (raw) => validatePromptBlocks(raw, PROMPT_BLOCK_MAX_LENGTH).ok,
    isEffective: (raw) => validatePromptBlocks(raw, PROMPT_BLOCK_MAX_LENGTH).ok,
  },
  // Feature 015 (T2074, Q15-09 = A): días de inactividad del `target` para abrir una disputa por ausencia. Defecto 30 (antes 14 en 012: cambio de comportamiento declarado en `feature-015-limits.ts`); el valor llega como ENTERO JSON.
  [ABSENCE_MIN_INACTIVE_DAYS_KEY]: {
    key: ABSENCE_MIN_INACTIVE_DAYS_KEY,
    valueType: 'INTEGER',
    defaultValue: String(absenceSpec.defaultValue),
    constraints: { min: absenceSpec.min, max: absenceSpec.max },
    writable: true,
    description: 'Días de inactividad del titular ausente para abrir una disputa por ausencia',
    isCanonical: isAbsenceDays,
    isEffective: isAbsenceDays,
  },
  // Feature 015 (Bloque G, T2093, D-G1 = SÍ): umbral de las métricas públicas. Entero 10..10000, defecto 50; sin siembra (fila ausente = defecto, INV-CFG9-003).
  [PUBLIC_STATS_THRESHOLD_KEY]: {
    key: PUBLIC_STATS_THRESHOLD_KEY,
    valueType: 'INTEGER',
    defaultValue: String(PUBLIC_STATS_THRESHOLD_DEFAULT),
    constraints: { min: PUBLIC_STATS_THRESHOLD_MIN, max: PUBLIC_STATS_THRESHOLD_MAX },
    writable: true,
    description: 'Mínimo de cuentas para mostrar las cifras públicas',
    isCanonical: (raw) => parsePublicStatsThreshold(raw) !== null,
    isEffective: (raw) => parsePublicStatsThreshold(raw) !== null,
  },
  // Feature 015 (Bloque G, T2093, D-G1 = SÍ): lista blanca de fuentes `?src=` (texto canónico `src1,src2,…`, 1..20 distintas, `otras` reservada); sin siembra.
  [PROMO_SOURCES_KEY]: {
    key: PROMO_SOURCES_KEY,
    valueType: 'STRING',
    defaultValue: PROMO_SOURCES_DEFAULT,
    constraints: {},
    writable: true,
    description: 'Fuentes permitidas para las visitas por QR',
    isCanonical: (raw) => parsePromoSources(raw) !== null,
    isEffective: (raw) => parsePromoSources(raw) !== null,
  },
  ...AI_SPECS,
  ...SUGGESTIONS_SPECS,
  ...AI_VET_SPECS,
  ...AI_PROMPT_SPECS,
  ...AI_HISTORY_SPECS,
  ...AI_MONTHLY_SPECS,
  ...DELTA_1151_SPECS,
  ...EMAIL_INVITATION_SPECS,
  ...EMAIL_VERIFICATION_SPECS,
  ...EMAIL_OPERATION_SPECS,
  ...EMAIL_COST_SPECS,
};
export const isAdminParameterKey = (value: string): value is AdminParameterKey => (ADMIN_PARAMETER_KEYS as readonly string[]).includes(value);

/** Valor efectivo y su origen para una fila cruda (`null` = fila ausente). */
export function effectiveParameter(spec: AdminParameterSpec, raw: string | null): { readonly value: string; readonly source: 'DATABASE' | 'DEFAULT' } {
  if (raw !== null && spec.isEffective(raw)) return { value: spec.key === ALBUM_MAX_PHOTOS_PER_PET_KEY ? String(interpretParameter(ALBUM_MAX_PHOTOS_PER_PET_KEY, raw).value) : raw, source: 'DATABASE' };
  return { value: spec.defaultValue, source: 'DEFAULT' };
}

/** `scene.enabled` rige con `true`/`false` exactos; fila ausente o ilegible = habilitado (INV-CFG9-003). */
export const interpretSceneEnabled = (raw: string | null): { readonly enabled: boolean; readonly legible: boolean } => (raw === 'false' ? { enabled: false, legible: true } : { enabled: true, legible: raw === 'true' });