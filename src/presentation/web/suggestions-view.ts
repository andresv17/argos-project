/**
 * Módulo puro de Sugerencias del portal (022, Bloque F, #34, T3315): textos APROBADOS (inbox de #34 y prototipo T3302 firmado por Neo el 2026-12-08), aviso de proveedor `suggestions-1`
 * (variaciones 2.B de `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md`, aprobado), mensajes por código de error (sin códigos ni jerga), contador de caracteres y validación previa.
 * Sin DOM, sin red, sin reloj. El texto del usuario, el del operador y los títulos públicos se pintan SIEMPRE como texto (REQ-SUG22-013).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-022-003
 */
import { ASSISTANT_NOTICE_SECTIONS, ASSISTANT_NOTICE_TITLE, NOTICE_CLOSING } from './assistant-view.ts';
import { SuggestionsApiError, SUGGESTIONS_DISABLED_CODE } from './suggestions-api.ts';

/** Versión vigente del aviso de sugerencias (propósito `SUGGESTIONS`); el servidor comunica la suya en `config` y, si difiere, la interfaz pide recargar. */
export const SUGGESTIONS_NOTICE_VERSION = 'suggestions-1';
export const SUGGESTIONS_NAV_LABEL = 'Deja tu sugerencia';
export const SUGGESTIONS_ROUTE = '/sugerencias';

export const SUGGESTIONS_TITLE = 'Sugerencias';
export const SUGGESTION_LABEL = 'Deja tu sugerencia';
export const SUGGESTION_HELP = (max: number): string => `Máximo ${max} caracteres.`;
export const SUGGESTION_SEND = 'Enviar';
export const SUGGESTION_RETRY = 'Reintentar';
export const SUGGESTION_SEND_ANOTHER = 'Enviar otra sugerencia';
export const SUGGESTION_SENT_SR = 'Sugerencia enviada.';
export const SUGGESTION_EMPTY_ERROR = 'Escribe tu sugerencia antes de enviar.';
export const SUGGESTION_SEND_FAILED = 'No pudimos enviar tu sugerencia. Tu texto sigue aquí; inténtalo de nuevo en un momento.';
export const SUGGESTION_LOAD_FAILED = 'No hemos podido cargar las sugerencias. Inténtalo de nuevo en unos minutos.';
export const SUGGESTION_INVALID_TEXT = 'Tu sugerencia tiene caracteres que no podemos guardar. Revisa el texto e inténtalo de nuevo.';
export const SUGGESTION_NOTICE_OUTDATED_TEXT = 'El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.';
export const SUGGESTION_DAILY_REASON = 'La caja se activa de nuevo mañana.';
export const SUGGESTION_PENDING_REASON = 'Cuando se libere un cupo podrás escribir otra.';
export const SUGGESTION_ALT_HEADER = 'Foto del equipo de Tipi';
export const operatorAlt = (name: string): string => `Foto de ${name}`;

export const ROADMAP_TITLE = 'En esto estamos trabajando';
export const ROADMAP_STAGE: Readonly<Record<'Planned' | 'In Progress', string>> = { Planned: 'Planeada', 'In Progress': 'En curso' };

/** Contador visible (`n / max`) y su equivalente para lector. */
export const counterText = (n: number, max: number): string => `${n} / ${max}`;
export const counterSr = (n: number, max: number): string => `${n} de ${max} caracteres`;
/** Aviso ámbar «Te quedan N caracteres» desde 900 (no solo color); `null` por debajo. */
export const counterWarning = (n: number, max: number): string | null => {
  if (max < 1 || n < Math.min(900, max)) return null;
  const left = Math.max(max - n, 0);
  return `Te quedan ${left} ${left === 1 ? 'carácter' : 'caracteres'}`;
};
/** Anuncio `role=status` solo en 900 y en el máximo (sin spam por pulsación). */
export const counterAnnouncement = (n: number, max: number): string | null => (n === Math.min(900, max) || n === max ? counterWarning(n, max) : null);

const plural = (n: number, one: string, many: string): string => (n === 1 ? `${n} ${one}` : `${n} ${many}`);

/** Límite diario (texto aprobado del inbox; `N` = cupo diario). */
export const dailyLimitText = (limit: number): string => `¡Uf! Hoy ya enviaste ${plural(limit, 'sugerencia', 'sugerencias')} y nuestros operadores se fueron a comerse su pollito. Vuelve mañana para enviarnos más ideas.`;
/** Tope de pendientes (texto aprobado del inbox; `N` = tope). */
export const pendingCapText = (cap: number): string => `Ya tienes ${plural(cap, 'sugerencia', 'sugerencias')} en la bandeja de revisión de nuestros operadores. Apenas el equipo revise alguna, se te liberará espacio para enviar una nueva.`;

/** Estado del formulario según los cupos restantes: `DAILY` y `PENDING` bloquean el campo con su razón. */
export type QuotaState = { readonly kind: 'OPEN' } | { readonly kind: 'DAILY'; readonly text: string; readonly reason: string } | { readonly kind: 'PENDING'; readonly text: string; readonly reason: string };
export function quotaState(c: { readonly dailyLimit: number; readonly dailyRemaining: number; readonly pendingCap: number; readonly pendingRemaining: number }): QuotaState {
  if (c.dailyRemaining <= 0) return { kind: 'DAILY', text: dailyLimitText(c.dailyLimit), reason: SUGGESTION_DAILY_REASON };
  if (c.pendingRemaining <= 0) return { kind: 'PENDING', text: pendingCapText(c.pendingCap), reason: SUGGESTION_PENDING_REASON };
  return { kind: 'OPEN' };
}

/** Validación previa sin llamar al servidor: vacío o solo espacios. */
export const validateBeforeSend = (text: string): string | null => (text.trim().length === 0 ? SUGGESTION_EMPTY_ERROR : null);

export type SendFailure =
  | { readonly kind: 'QUOTA'; readonly state: 'DAILY' | 'PENDING'; readonly text: string }
  | { readonly kind: 'INVALID'; readonly text: string }
  | { readonly kind: 'DISABLED' }
  | { readonly kind: 'GENERIC'; readonly text: string; readonly retry: true };

/** Traduce un error de envío a lo que ve la persona (sin códigos): límites con su texto del inbox, texto inválido, apagado (sección oculta) o fallo genérico con «Reintentar». */
export function sendFailureView(error: unknown, config: { readonly dailyLimit: number; readonly pendingCap: number }): SendFailure {
  if (error instanceof SuggestionsApiError) {
    if (error.code === SUGGESTIONS_DISABLED_CODE) return { kind: 'DISABLED' };
    if (error.code === 'ERR-SUG-DAILY-LIMIT') return { kind: 'QUOTA', state: 'DAILY', text: dailyLimitText(error.limit ?? config.dailyLimit) };
    if (error.code === 'ERR-SUG-PENDING-CAP') return { kind: 'QUOTA', state: 'PENDING', text: pendingCapText(error.limit ?? config.pendingCap) };
    if (error.code === 'ERR-SUG-INVALID') return { kind: 'INVALID', text: SUGGESTION_INVALID_TEXT };
  }
  return { kind: 'GENERIC', text: SUGGESTION_SEND_FAILED, retry: true };
}

/** Aviso de proveedor `suggestions-1` (2.B): mismos bloques de entrenamiento, registros y lugar que el del asistente; sin la frase del veterinario. */
export const SUGGESTIONS_NOTICE_TITLE = ASSISTANT_NOTICE_TITLE;
export const SUGGESTIONS_NOTICE_INTRO = 'Tipi envía el texto de tu sugerencia (sin tu nombre ni tu correo) a Google (Vertex AI) para clasificarla y agruparla con otras parecidas.';
export const SUGGESTIONS_NOTICE_SECTIONS: readonly { readonly lead: string; readonly text: string }[] = [
  { lead: 'Qué guardamos.', text: 'Tipi guarda tu sugerencia (texto) y un vector numérico derivado de ella durante 12 meses o hasta que elimines tu cuenta; luego se borra. El equipo de Tipi la ve sin tu nombre ni tu correo.' },
  ...ASSISTANT_NOTICE_SECTIONS.filter((s) => ['Entrenamiento.', 'Registros del proveedor.', 'Dónde se procesa y se guarda.'].includes(s.lead)),
  { lead: 'Si no aceptas.', text: 'Si no aceptas, puedes enviar tu sugerencia igual; solo no se analizará con inteligencia artificial.' },
];
export const SUGGESTIONS_NOTICE_CLOSING = NOTICE_CLOSING;
/** PROPUESTA de /keymaker (a confirmar por Neo): el botón de aceptar, el estado aceptado y el retiro no tienen texto aprobado en 2.B. */
export const SUGGESTIONS_NOTICE_ACCEPT = 'Acepto el análisis con inteligencia artificial';
export const SUGGESTIONS_CONSENT_ON = 'Aceptaste el aviso: tus nuevas sugerencias se analizan con inteligencia artificial.';
export const SUGGESTIONS_CONSENT_OFF = 'No has aceptado el aviso: puedes enviar tu sugerencia igual, pero no se analizará con inteligencia artificial.';
export const SUGGESTIONS_WITHDRAW = 'Retirar mi consentimiento';
export const SUGGESTIONS_WITHDRAW_CONFIRM_TITLE = '¿Retirar tu consentimiento?';
export const SUGGESTIONS_WITHDRAW_CONFIRM_BODY = 'Tus próximas sugerencias se guardarán sin análisis con inteligencia artificial. Las que ya enviaste no se borran.';
export const SUGGESTIONS_WITHDRAW_CONFIRM_YES = 'Sí, retirar';
export const SUGGESTIONS_WITHDRAW_FAILED = 'No hemos podido retirar tu consentimiento ahora. Inténtalo de nuevo en unos minutos.';
export const SUGGESTIONS_CONSENT_FAILED = 'No hemos podido guardar tu respuesta al aviso ahora. Inténtalo de nuevo en unos minutos.';

/** Mis sugerencias (derivada (g)): rótulo del estado del grupo efectivo. «Planeada» y «En curso» son los rótulos aprobados; el resto es PROPUESTA de /keymaker (a confirmar). */
export const MY_SUGGESTIONS_TITLE = 'Tus sugerencias';
export const MY_STATUS_LABEL: Readonly<Record<string, string>> = {
  'Pending Review': 'En revisión',
  'Duplicate / Grouped': 'Agrupada con otras',
  Planned: 'Planeada',
  'In Progress': 'En curso',
  Done: 'Hecha',
  Declined: 'Descartada',
};
export const statusLabel = (status: string): string => MY_STATUS_LABEL[status] ?? 'En revisión';

/** Texto de cabecera listo para pintar: sin invisibles (U+00AD, U+200B-U+200D, U+2060, U+FEFF), espacios no separables y saltos de linea como espacio simple. */
export const normalizeHeaderText = (raw: string): string =>
  raw
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[\u00a0\u202f\r\n\t]+/g, ' ')
    .replace(/ {2,}/g, ' ')
    .trim();
