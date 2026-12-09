/**
 * Módulo puro de Sugerencias del portal (022, Bloque F, #34, T3315): textos APROBADOS (inbox de #34 y prototipo T3302 firmado por Neo el 2026-12-08), aviso de proveedor `suggestions-1`
 * (variaciones 2.B de `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md`, aprobado), mensajes por código de error (sin códigos ni jerga), contador de caracteres y validación previa.
 * Sin DOM, sin red, sin reloj. El texto del usuario, el del operador y los títulos públicos se pintan SIEMPRE como texto (REQ-SUG22-013).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-022-003
 */
import { SUGGESTIONS_AI_LEGAL_LEAD, SUGGESTIONS_AI_REQUIRED_REASON } from './ai-consent-view.ts';
import { SuggestionsApiError, SUGGESTIONS_DISABLED_CODE } from './suggestions-api.ts';

/** Versión vigente del aviso de sugerencias (propósito `SUGGESTIONS`); el servidor comunica la suya en `config` y, si difiere, la interfaz pide recargar. */
export const SUGGESTIONS_NOTICE_VERSION = 'ai-1';
export const SUGGESTIONS_NAV_LABEL = 'Deja tu sugerencia';
export const SUGGESTIONS_ROUTE = '/sugerencias';

export const SUGGESTIONS_TITLE = 'Sugerencias';
/** Título sobre la foto de cabecera (orden de Neo, #34); solo se muestra con foto. */
export const SUGGESTIONS_TEAM_TITLE = 'Nuestro equipo de trabajo';
export const SUGGESTION_LABEL = 'Deja tu sugerencia';
export const SUGGESTION_HELP = (max: number): string => `Máximo ${max} caracteres.`;
export const SUGGESTION_SEND = 'Enviar';
export const SUGGESTION_RETRY = 'Reintentar';
export const SUGGESTION_SEND_ANOTHER = 'Enviar otra sugerencia';
export const SUGGESTION_CLASSIFIED_AS = 'Clasificado como:';
export const SUGGESTION_SENT_SR = 'Sugerencia enviada.';
export const SUGGESTION_EMPTY_ERROR = 'Escribe tu sugerencia antes de enviar.';
export const SUGGESTION_SEND_FAILED = 'No pudimos enviar tu sugerencia. Tu texto sigue aquí; inténtalo de nuevo en un momento.';
export const SUGGESTION_LOAD_FAILED = 'No hemos podido cargar las sugerencias. Inténtalo de nuevo en unos minutos.';
export const SUGGESTION_INVALID_TEXT = 'Tu sugerencia tiene caracteres que no podemos guardar. Revisa el texto e inténtalo de nuevo.';
export const SUGGESTION_NOTICE_OUTDATED_TEXT = 'El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.';
export const SUGGESTION_CONSENT_FIRST = SUGGESTIONS_AI_REQUIRED_REASON;
export const SUGGESTION_DAILY_REASON = 'La caja se activa de nuevo mañana.';
export const SUGGESTION_PENDING_REASON = 'Cuando se libere un cupo podrás escribir otra.';
export const SUGGESTION_ALT_HEADER = 'Foto del equipo de Tipi';

/** Fotos ESTATICAS por defecto (public/suggestions/, servidas como los logos y tipografias): cabecera y operadores iniciales por nombre. Si el panel de administración sube una foto, esa las reemplaza. */
export const DEFAULT_HEADER_PHOTO = '/suggestions/header.jpeg';
const DEFAULT_OPERATOR_PHOTOS: Readonly<Record<string, string>> = { mara: '/suggestions/mara.jpeg', munchies: '/suggestions/munchies.jpeg', pancho: '/suggestions/pancho.jpeg', mota: '/suggestions/mota.jpeg' };
export const defaultOperatorPhoto = (name: string): string | null => DEFAULT_OPERATOR_PHOTOS[name.trim().toLowerCase()] ?? null;
/** Cadena de fuentes de una foto: la personalizada (si hay) y luego la estatica por defecto (si hay); cada fallo de carga avanza a la siguiente; sin mas, no se pinta. */
export const photoSources = (custom: string | null, fallback: string | null): readonly string[] => [...(custom === null ? [] : [custom]), ...(fallback === null ? [] : [fallback])];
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

/** Cupo diario visible (valor del servidor): lo enviado cuenta aunque luego se borre la sugerencia. */
export const dailyQuotaNote = (limit: number): string => `${plural(limit, 'sugerencia', 'sugerencias')} al día`;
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
  /** 403 `ERR-SUG-AI-CONSENT-REQUIRED`: falta activar la IA (la pantalla vuelve a bloquear la caja). */
  | { readonly kind: 'CONSENT'; readonly text: string }
  | { readonly kind: 'GENERIC'; readonly text: string; readonly retry: true };

/** Traduce un error de envío a lo que ve la persona (sin códigos): límites con su texto del inbox, texto inválido, apagado (sección oculta) o fallo genérico con «Reintentar». */
export function sendFailureView(error: unknown, config: { readonly dailyLimit: number; readonly pendingCap: number }): SendFailure {
  if (error instanceof SuggestionsApiError) {
    if (error.code === SUGGESTIONS_DISABLED_CODE) return { kind: 'DISABLED' };
    if (error.code === 'ERR-SUG-DAILY-LIMIT') return { kind: 'QUOTA', state: 'DAILY', text: dailyLimitText(error.limit ?? config.dailyLimit) };
    if (error.code === 'ERR-SUG-PENDING-CAP') return { kind: 'QUOTA', state: 'PENDING', text: pendingCapText(error.limit ?? config.pendingCap) };
    if (error.code === 'ERR-SUG-AI-CONSENT-REQUIRED') return { kind: 'CONSENT', text: SUGGESTIONS_AI_REQUIRED_REASON };
    if (error.code === 'ERR-SUG-INVALID') return { kind: 'INVALID', text: SUGGESTION_INVALID_TEXT };
  }
  return { kind: 'GENERIC', text: SUGGESTION_SEND_FAILED, retry: true };
}

/** E1 (D22-18, D22-19): Sugerencias ya no tiene aviso, aceptación ni retiro propios; solo explica que falta activar la IA y abre el aviso único `ai-1` (`ai-notice-unified.md` §3, textos copiados en `ai-consent-view.ts`). */
export const SUGGESTIONS_NOTICE_LEGAL_LEAD = SUGGESTIONS_AI_LEGAL_LEAD;
/** «Borrar» en «Mis sugerencias» (C5.3; REQ-SUG22-018). Textos de la confirmación PENDIENTES /sati (no están en el aviso aprobado). */
export const SUGGESTION_DELETE = 'Borrar';
export const SUGGESTION_DELETE_CONFIRM_TITLE = '¿Borrar esta sugerencia?';
export const SUGGESTION_DELETE_CONFIRM_BODY = 'Se borrarán tu sugerencia y lo que la IA derivó de ella. Esto no se puede deshacer.';
export const SUGGESTION_DELETE_CONFIRM_YES = 'Sí, borrar';
export const SUGGESTION_DELETE_FAILED = 'No hemos podido borrar tu sugerencia ahora. Inténtalo de nuevo en unos minutos.';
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
