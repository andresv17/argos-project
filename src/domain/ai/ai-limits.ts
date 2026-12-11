/**
 * Limites y validacion de entrada del asistente de IA del dueno (022, Bloque E, #27). Valores iniciales de D22-09; viven como DEFAULT del catalogo de parametros de `/admin`
 * (nunca se usan como tope fijo: el valor vigente lo lee el caso de uso). Dominio puro: sin reloj, sin entorno, sin E/S.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-009, REQ-IAD22-010, INV-022-001
 */

export const AI_QUESTION_MAX_CHARS = 500;
export const AI_ANSWER_MAX_OUTPUT_TOKENS = 512;
export const AI_CONVERSATION_MAX_TURNS = 6;
export const AI_OWNER_DAILY_QUOTA_DEFAULT = 20;
/** Consultas personales por PERIODO (023, T3618, admin 1.15.1 APPROVED, decision 3 B): reemplaza a `ai.owner.daily_quota` (DEPRECATED). Rango 1..150, defecto 20; el periodo es `ai.global_quota_period`. */
export const AI_OWNER_PERIOD_QUOTA_DEFAULT = 20;
export const AI_OWNER_PERIOD_QUOTA_RANGE = { min: 1, max: 150 } as const;
/** Tope global de consultas del asistente por MES (023, T3618, admin 1.15.1): defecto 3000, rango 1..1 000 000. */
export const AI_GLOBAL_MONTHLY_QUOTA_DEFAULT = 3000;
export const AI_GLOBAL_MONTHLY_QUOTA_RANGE = { min: 1, max: 1_000_000 } as const;
/** Tope global de consultas por periodo (023, T3615, D23-25 b; reemplaza el tope diario `ai.global_daily_cap`): defecto 150 y periodo DAY (hereda el valor migrado). */
export const AI_GLOBAL_QUOTA_MAX_DEFAULT = 150;
export const AI_GLOBAL_QUOTA_PERIOD_DEFAULT = 'DAY' as const;
export const AI_GLOBAL_QUOTA_PERIODS = ['DAY', 'WEEK', 'MONTH'] as const;
export type AiGlobalQuotaPeriod = (typeof AI_GLOBAL_QUOTA_PERIODS)[number];
/** Tope de consultas de VIDA del enlace del veterinario (023, T3616, D23-25 a): defecto 10, rango 1..1000. */
export const AI_VET_LINK_TOTAL_CAP_DEFAULT = 10;
/** Cupo mensual por persona (023, T3533; D23-09 A, valor fijado por Neo 2026-12-09): 200; rango 0..100000 (0 = sin preguntas el mes). El mes es el civil de Bogota. */
export const AI_OWNER_MONTHLY_QUOTA_DEFAULT = 200;
export const AI_OWNER_MONTHLY_QUOTA_RANGE = { min: 0, max: 100_000 } as const;
/** Tope propio de rechazos de dominio = 3x la cuota diaria del usuario (REQ-IAD22-010). */
export const AI_REFUSAL_CAP_FACTOR = 3;
/** Tope de caracteres del resumen clinico que viaja al modelo (EDGE-022-010); la ventana por lista acota ademas el numero de registros. */
export const AI_SUMMARY_MAX_CHARS = 12_000;
export const AI_SUMMARY_MAX_ITEMS_PER_LIST = 12;
export const AI_ANSWER_MAX_CHARS = 4000;
/** Historial del asistente en servidor (E1, D22-17; admin 1.13.0): N turnos por (usuario, mascota) y D dias, lo primero; defectos y rangos cerrados. */
export const AI_HISTORY_MAX_TURNS_DEFAULT = 10;
export const AI_HISTORY_MAX_TURNS_RANGE = { min: 1, max: 50 } as const;
export const AI_HISTORY_RETENTION_DAYS_DEFAULT = 30;
export const AI_HISTORY_RETENTION_DAYS_RANGE = { min: 1, max: 365 } as const;
/** Retencion de `ai_usage` (REQ-IAD22-007; 023 T3534, REQ-CUP23-001, INV-023-001): 62 dias (cubre el mes civil del cupo mensual; recomendacion de /rama T3539, orden de Neo); el mantenimiento borra lo anterior. */
export const AI_USAGE_RETENTION_DAYS = 62;
/** Dia civil de la cuota (D22-09). */
export const AI_QUOTA_DAY_TIMEZONE = 'America/Bogota';

export interface AssistantTurn {
  readonly question: string;
  readonly answer: string;
}

/** Caracteres de control C0/C1 salvo tabulacion y saltos de linea comunes. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;

export const refusalCapFor = (dailyQuota: number): number => (Number.isInteger(dailyQuota) && dailyQuota > 0 ? dailyQuota * AI_REFUSAL_CAP_FACTOR : 0);

export type QuestionCheck = { readonly ok: true; readonly question: string } | { readonly ok: false };

/** Pregunta valida: texto no vacio tras recortar, <= 500 caracteres y sin caracteres de control (ERR-AI-QUESTION-INVALID si falla). */
export function validateQuestion(raw: unknown): QuestionCheck {
  if (typeof raw !== 'string') return { ok: false };
  const question = raw.trim();
  if (question.length === 0 || question.length > AI_QUESTION_MAX_CHARS || CONTROL.test(question)) return { ok: false };
  return { ok: true, question };
}

/** Turnos previos de la memoria del cliente: ausente = []; hasta 6 pares cerrados; cualquier otra forma = `null`. */
export function validateTurns(raw: unknown): AssistantTurn[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > AI_CONVERSATION_MAX_TURNS) return null;
  const turns: AssistantTurn[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return null;
    const keys = Object.keys(item);
    const { question, answer } = item as Record<string, unknown>;
    if (keys.length !== 2 || typeof question !== 'string' || typeof answer !== 'string') return null;
    if (question.length < 1 || question.length > AI_QUESTION_MAX_CHARS || answer.length < 1 || answer.length > AI_ANSWER_MAX_CHARS || CONTROL.test(question) || CONTROL.test(answer)) return null;
    turns.push({ question, answer });
  }
  return turns;
}
