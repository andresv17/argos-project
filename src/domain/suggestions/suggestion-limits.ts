/**
 * Limites y validacion de entrada de Sugerencias (022, Bloque F, #34). Valores iniciales de D22-09 (los cupos viven como parametros de `/admin`; aqui solo sus defectos) y la retencion constante
 * de 12 meses (D22-14, H-12: NO es parametro). Dominio puro: sin reloj, sin entorno, sin E/S. Todo el texto se trata como TEXTO (sin HTML ni Markdown, REQ-SUG22-013): se valida, no se interpreta.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-013, INV-022-008
 */
import { AI_NOTICE_VERSION } from '../ai/ai-notice.ts';

export const SUGGESTION_TEXT_MAX_CHARS = 1000;
export const SUGGESTION_DAILY_LIMIT_DEFAULT = 2;
export const SUGGESTION_PENDING_CAP_DEFAULT = 5;
/** Claves de 023 (T3618, admin 1.15.1 APPROVED): tope global de sugerencias por mes (defecto 500, 1..1 000 000) y limite personal por mes (defecto 5, 1..100). */
export const SUGGESTION_GLOBAL_MONTHLY_DEFAULT = 500;
export const SUGGESTION_GLOBAL_MONTHLY_RANGE = { min: 1, max: 1_000_000 } as const;
export const SUGGESTION_USER_MONTHLY_DEFAULT = 5;
export const SUGGESTION_USER_MONTHLY_RANGE = { min: 1, max: 100 } as const;
/** Version vigente del aviso: desde E1 (D22-19) es la del aviso UNIFICADO `ai-1` (los endpoints por pantalla son alias del consentimiento unico). */
export const SUGGESTIONS_NOTICE_VERSION = AI_NOTICE_VERSION;
/** Cabecera por defecto cuando `suggestions.header_text` esta vacio o ilegible (texto de presentacion, sin dato personal). */
export const SUGGESTION_HEADER_DEFAULT_TEXT = 'Cuéntanos qué te falta o qué podemos mejorar. Leemos todo lo que nos escribes.';
/** Retencion del texto y del vector (D22-14, REQ-SUG22-012): constante en codigo, no parametro de `/admin`. */
export const SUGGESTION_RETENTION_MONTHS = 12;
export const PUBLIC_TITLE_MAX_CHARS = 120;
/** Descripcion publica curada (suggestions 0.4.0, REQ-SUG22-016): una sola linea de 1..300 caracteres. */
export const PUBLIC_DESCRIPTION_MAX_CHARS = 300;
export const OPERATOR_NAME_MAX_CHARS = 80;
export const OPERATOR_MESSAGE_MAX_CHARS = 600;
export const OPERATOR_POSITION_MAX = 1000;
/** Dia civil de los cupos (D22-09). */
export const SUGGESTION_QUOTA_DAY_TIMEZONE = 'America/Bogota';

/** Caracteres de control C0/C1 salvo tabulacion y saltos de linea. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/;

export type TextCheck = { readonly ok: true; readonly text: string } | { readonly ok: false };

/** Texto de la sugerencia: cadena no vacia tras recortar, <= 1000 caracteres y sin caracteres de control (ERR-SUG-INVALID si falla). */
export function validateSuggestionText(raw: unknown): TextCheck {
  if (typeof raw !== 'string') return { ok: false };
  const text = raw.trim();
  if (text.length === 0 || text.length > SUGGESTION_TEXT_MAX_CHARS || CONTROL.test(text)) return { ok: false };
  return { ok: true, text };
}

export type TitleCheck = { readonly ok: true; readonly title: string | null } | { readonly ok: false };

/** Titulo publico curado: 1..120 recortado; `null` lo retira de la zona publica. */
export function validatePublicTitle(raw: unknown): TitleCheck {
  if (raw === null) return { ok: true, title: null };
  if (typeof raw !== 'string') return { ok: false };
  const title = raw.trim();
  if (title.length === 0 || title.length > PUBLIC_TITLE_MAX_CHARS || CONTROL.test(title)) return { ok: false };
  return { ok: true, title };
}

// eslint-disable-next-line no-control-regex
const ANY_CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** Descripcion publica curada: 1..300 recortada, UNA SOLA LINEA (sin saltos ni controles); `null` la retira. Texto escrito por el administrador, nunca derivado del texto del autor (INV-022-003). */
export function validatePublicDescription(raw: unknown): TitleCheck {
  if (raw === null) return { ok: true, title: null };
  if (typeof raw !== 'string') return { ok: false };
  const text = raw.trim();
  if (text.length === 0 || text.length > PUBLIC_DESCRIPTION_MAX_CHARS || ANY_CONTROL.test(text)) return { ok: false };
  return { ok: true, title: text };
}

export interface OperatorInputValue {
  readonly name: string;
  readonly message: string;
  readonly position: number;
  readonly active: boolean;
}
export type OperatorInputCheck = { readonly ok: true; readonly value: OperatorInputValue } | { readonly ok: false };

const OPERATOR_KEYS = new Set(['name', 'message', 'position', 'active']);

/** Alta de personaje de presentacion: SOLO nombre, mensaje, orden y activo (decision 10: ningun campo de identidad; cualquier otra clave se rechaza). */
export function validateOperatorInput(raw: unknown): OperatorInputCheck {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false };
  const o = raw as Record<string, unknown>;
  if (Object.keys(o).some((k) => !OPERATOR_KEYS.has(k))) return { ok: false };
  const name = typeof o.name === 'string' ? o.name.trim() : '';
  const message = typeof o.message === 'string' ? o.message.trim() : '';
  if (name.length < 1 || name.length > OPERATOR_NAME_MAX_CHARS || CONTROL.test(name)) return { ok: false };
  if (message.length < 1 || message.length > OPERATOR_MESSAGE_MAX_CHARS || CONTROL.test(message)) return { ok: false };
  const position = o.position === undefined ? 0 : o.position;
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > OPERATOR_POSITION_MAX) return { ok: false };
  const active = o.active === undefined ? true : o.active;
  if (typeof active !== 'boolean') return { ok: false };
  return { ok: true, value: { name, message, position, active } };
}
