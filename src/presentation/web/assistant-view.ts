/**
 * Módulo puro del asistente de IA del dueño (022, Bloque E, #27; T3270 ficha y T3279 Manada): textos APROBADOS por Neo (prototipos T3260 y T3278 firmados; aviso `assistant-1` con cuerpo ampliado y
 * texto de copias de `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md`, aprobados el 2026-12-07), mensajes por código de error (sin códigos ni jerga), turnos que viven SOLO en la
 * memoria del cliente (máx. 6, nunca los rechazados) y validación previa de la pregunta. Sin DOM, sin red, sin reloj.
 *
 * H-08 CERRADO (Neo, 2026-12-08, §3.2 de `ai-notice-retention.md`): copias de respaldo 14 días, registros 30 días, historial de recuperación de Neon 6 horas; la versión del aviso sigue `assistant-1`.
 * `pendingNoticeMarkers()` sigue reportando cualquier marcador `[X-nn PENDIENTE…]` futuro para que ninguna publicación lo pase por alto. N-5 también está cerrado (Neon `aws-us-east-2`, Ohio, EE. UU.).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-013, REQ-IAD22-014, INV-022-007, REQ-CUP23-003, REQ-CUP23-004
 */
import { MONTH_NAMES } from './date-calendar.ts';

/** Versión vigente del aviso (T3281, decisión 1 de Neo); el servidor comunica la suya en `getAssistantStatus` y, si difiere, la interfaz pide recargar. */
export const ASSISTANT_NOTICE_VERSION = 'ai-1';

export type AssistantScope = 'PET' | 'HERD';

export interface NoticeLine {
  readonly lead: string;
  readonly text: string;
}

export const ASSISTANT_NOTICE_TITLE = 'Antes de empezar: aviso de privacidad';
/** Aviso corto de pantalla (`ai-notice-retention.md` §6.1, aprobado por Neo): dos líneas; el detalle vive en Términos y Condiciones y Política de Privacidad. */
/** Aviso corto del asistente del VETERINARIO por enlace (sin cuenta; no guarda nada y no cambia con E1): solo lo usa `SharedAssistant`. */
export const ASSISTANT_NOTICE_INTRO = 'Para responderte, Tipi envía un resumen clínico de tu mascota, sin nombres, a Google (Vertex AI) y no guarda tus preguntas ni las respuestas.';
export const ASSISTANT_NOTICE_LEGAL_LEAD = 'Es orientativo y no sustituye al veterinario. Más detalle en los';
export const NOTICE_LEGAL_LINKS = {
  terms: { label: 'Términos y Condiciones', to: '/terminos' },
  privacy: { label: 'Política de Privacidad', to: '/privacidad' },
} as const;

/** Marcadores `[X-nn PENDIENTE…]` que aún lleva el texto publicado del aviso y de las copias. Hoy: ninguno (H-08 y N-5 cerrados). */
export function pendingNoticeMarkers(): readonly string[] {
  const text = JSON.stringify([ASSISTANT_AI_REQUIRED, HISTORY_CLEAR, HISTORY_CLEARED]);
  return [...new Set([...text.matchAll(/\[([A-Z]-?\d+) PENDIENTE/g)].map((m) => m[1]!))];
}

export const ASSISTANT_DISCLAIMER = 'Las respuestas del asistente son orientativas y no sustituyen al veterinario.';
export const ASSISTANT_SEND = 'Enviar pregunta';
export const ASSISTANT_RETRY = 'Reintentar';
/** Sin consentimiento de IA (E1): la pantalla ya no tiene aviso ni retiro propios; explica que falta activar la IA y abre el aviso único. Copia PENDIENTE /sati (adaptación mínima de `ai-notice-unified.md` §3). */
export const ASSISTANT_AI_REQUIRED = 'Para usar el Asistente IA necesitas activar las funciones de IA.';
/** «Borrar mi historial» (derivada (h) de `ai-assistant` 0.4.0; texto PENDIENTE /sati). */
export const HISTORY_CLEAR = 'Borrar mi historial';
export const HISTORY_CLEARED = 'Historial borrado.';
export const HISTORY_CLEAR_FAILED = 'No hemos podido borrar tu historial ahora. Inténtalo de nuevo en unos minutos.';
export const LOAD_FAILED_TEXT = 'No hemos podido cargar el asistente. Inténtalo de nuevo en unos minutos.';
export const NOTICE_OUTDATED_TEXT = 'El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.';
export const EMPTY_BEFORE_CONSENT = 'Aún no hay mensajes. Cuando actives las funciones de IA, puedes empezar.';
export const CONSENT_REASON = 'Activa las funciones de IA para poder escribir.';
export const TYPING_TEXT = 'El asistente está preparando la respuesta…';
export const ASSISTANT_LOG_LABEL = 'Conversación con el asistente';
export const ASSISTANT_NAME_LABEL = 'Asistente IA';
export const YOU_LABEL = 'Tú';

export const placeholderQuestion = (): string => 'Por ejemplo: ¿cómo va su peso este año?';
export const questionLabel = (petName: string | null): string => (petName === null ? 'Tu pregunta' : `Tu pregunta sobre ${petName}`);
export const questionHint = (petName: string | null): string => (petName === null ? 'Elige una mascota arriba para poder escribir.' : `Máximo 500 caracteres. Solo respondo sobre ${petName}: su historial, peso, vacunas y evolución.`);
export const panelHeading = (scope: AssistantScope, petName: string | null): string => (scope === 'HERD' ? 'Asistente IA de la Manada' : `Pregúntale al asistente sobre ${petName ?? 'tu mascota'}`);

/**
 * «Tu disponibilidad» (023, T3535, REQ-CUP23-003; prototipo T3531 firmado por Neo): dos filas, «Hoy» y «Este mes», con el mismo patron que Escena (cuanto queda y cuando se renueva, hora de Bogota).
 * El estado se dice con texto «Agotado», no solo con color. Sin cifras de plataforma ni de otras personas (REQ-CUP23-004).
 */
export const AVAILABILITY_TITLE = 'Tu disponibilidad';
/** Periodo de la cuota personal (`quota.period` de ai-assistant 0.5.2 = `ai.global_quota_period`). */
export type QuotaPeriod = 'DAY' | 'WEEK' | 'MONTH';
/** Palabra de ventana W (ai-assistant 0.5.2 (f)): «hoy» | «esta semana» | «este mes». Prohibido «hoy» o «mañana» con periodo distinto de DAY. */
export const periodWord = (period: QuotaPeriod): string => (period === 'DAY' ? 'hoy' : period === 'WEEK' ? 'esta semana' : 'este mes');
/** Rotulo de la fila del periodo y primera palabra del titulo del cupo agotado. */
export const periodLabel = (period: QuotaPeriod): 'Hoy' | 'Esta semana' | 'Este mes' => (period === 'DAY' ? 'Hoy' : period === 'WEEK' ? 'Esta semana' : 'Este mes');
/** Fecha de reinicio R sin la hora (ai-assistant 0.5.2 (f)): DAY «mañana», WEEK «el lunes», MONTH «el 1 de <mes>» (de `resetsAt`, ver `monthResetLabel`). */
export function periodResetLabel(period: QuotaPeriod, resetsAt?: string): string {
  if (period === 'DAY') return 'mañana';
  if (period === 'WEEK') return 'el lunes';
  return monthResetLabel(resetsAt ?? '');
}
/** Estado D del prototipo T3531 (REQ-CUP23-004): limite de TODA la plataforma alcanzado; sin cifras globales ni de otras personas. Version DAY; ver `globalCapNotice`. */
export const GLOBAL_CAP_NOTICE = 'El asistente llegó hoy a su límite de consultas para todos. Vuelve mañana a las 00:00.';
/** Aviso de tope global por periodo (ai-assistant 0.5.2 (f)); DAY es identico a `GLOBAL_CAP_NOTICE`. */
export const globalCapNotice = (period: QuotaPeriod, resetsLabel: string): string => `El asistente llegó ${periodWord(period)} a su límite de consultas para todos. Vuelve ${resetsLabel} a las 00:00.`;
/** Aviso de tope global segun la ventana que bloquea (ai-assistant 0.5.3 (i)): W y R salen de `globalCapWindow`; MONTH usa la fecha del mes (`monthResetsLabel`), DAY|WEEK la del periodo. Sin ventana (servidor 0.5.2) cae al periodo de la cuota. */
export function globalCapNoticeFor(window: QuotaPeriod | null | undefined, quota: Pick<QuotaView, 'period' | 'monthResetsLabel' | 'periodResetsLabel'>): string {
  const w: QuotaPeriod = window ?? quota.period ?? 'DAY';
  return globalCapNotice(w, w === 'MONTH' ? quota.monthResetsLabel : (quota.periodResetsLabel ?? periodResetLabel(w)));
}
export interface QuotaView {
  /** Limite por PERIODO (nombre heredado de 0.1.0: con WEEK o MONTH no es diario). */
  readonly dailyLimit: number;
  readonly remaining: number;
  readonly monthlyLimit: number;
  readonly monthlyRemaining: number;
  /** «el 1 de enero» (derivado de `monthlyResetsAt` del servidor). */
  readonly monthResetsLabel: string;
  /** Ventana de la cuota personal (`quota.period`); ausente = DAY. */
  readonly period?: QuotaPeriod;
  /** Reinicio de la ventana del periodo («mañana», «el lunes», «el 1 de enero»); ausente = el del periodo sin fecha. */
  readonly periodResetsLabel?: string;
}
export interface AvailabilityRow {
  readonly label: 'Hoy' | 'Esta semana' | 'Este mes' | 'Tope del mes';
  readonly text: string;
  readonly exhausted: boolean;
}
/** `resetsAt` diario del servidor (medianoche de Bogota del dia siguiente, `YYYY-MM-DDT05:00:00.000Z`) -> «el 1 de <mes siguiente>». */
export function monthResetLabel(dailyResetsAt: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T/.exec(dailyResetsAt);
  if (match === null) return 'el día 1 del mes siguiente';
  // Hoy es el dia anterior al reinicio: si el reinicio cae en dia 1, hoy es el ultimo dia del mes anterior y el mes que viene es el del reinicio; si no, es el siguiente. Sin `Date` (REQ-UI-002).
  const resetMonth = Number(match[2]);
  const next = Number(match[3]) === 1 ? resetMonth : resetMonth + 1;
  return `el 1 de ${MONTH_NAMES[(next - 1) % 12]!}`;
}
const questionsOf = (n: number): string => (n === 1 ? '1 pregunta' : `${n} preguntas`);
export function availabilityRows(q: QuotaView): readonly AvailabilityRow[] {
  const period = q.period ?? 'DAY';
  const word = periodWord(period);
  const reset = q.periodResetsLabel ?? periodResetLabel(period);
  const monthExhausted = q.monthlyRemaining === 0;
  const periodExhausted = q.remaining === 0;
  const left = (remaining: number, limit: number): string => `${remaining === 1 ? 'Te queda' : 'Te quedan'} ${remaining} de ${limit} ${limit === 1 ? 'pregunta' : 'preguntas'}`;
  const label = periodLabel(period);
  const first: AvailabilityRow = periodExhausted
    ? { label, text: `Agotado. Hiciste tus ${questionsOf(q.dailyLimit)} de ${word}. Vuelves a preguntar ${reset} a las 00:00.`, exhausted: true }
    : monthExhausted
      ? { label, text: `${left(q.remaining, q.dailyLimit)}, pero el límite del mes ya se cumplió.`, exhausted: false }
      : { label, text: `${left(q.remaining, q.dailyLimit)}. Se renuevan ${reset} a las 00:00.`, exhausted: false };
  // Con periodo MONTH conviven dos filas de mes: la del tope mensual se rotula «Tope del mes» para no repetir «Este mes» (0.5.2 (g)).
  const monthLabel = period === 'MONTH' ? 'Tope del mes' : 'Este mes';
  const month: AvailabilityRow = monthExhausted
    ? { label: monthLabel, text: `Agotado. Hiciste tus ${questionsOf(q.monthlyLimit)} de este mes. Vuelves a preguntar ${q.monthResetsLabel} a las 00:00.`, exhausted: true }
    : { label: monthLabel, text: `${left(q.monthlyRemaining, q.monthlyLimit)}. Se renuevan ${q.monthResetsLabel} a las 00:00.`, exhausted: false };
  return [first, month];
}

/** Cupo mensual agotado (023, T3534/T3535): mismo patron que el diario, con la fecha de renovacion del mes. */
export function monthlyExhaustedTexts(scope: AssistantScope, petName: string | null, limit: number, resetsLabel: string): { readonly title: string; readonly body: string; readonly hint: string } {
  const history = scope === 'HERD' ? 'el historial de tus mascotas sigue a tu disposición en sus fichas' : `el historial de ${petName ?? 'tu mascota'} sigue a tu disposición en «Historial / archivos»`;
  return {
    title: 'Este mes ya has hecho todas tus preguntas',
    body: `El asistente descansa hasta ${resetsLabel} a las 00:00 y entonces vuelves a tener tus ${limit} preguntas del mes. Mientras tanto, ${history}.`,
    hint: `Vuelve ${resetsLabel} a partir de las 00:00 para hacer otra pregunta.`,
  };
}

export function quotaLine(remaining: number, limit: number, period: QuotaPeriod = 'DAY', resetsLabel: string = periodResetLabel(period)): string {
  const lead = remaining === 1 ? `Te queda 1 de ${limit} pregunta ${periodWord(period)}.` : `Te quedan ${remaining} de ${limit} preguntas ${periodWord(period)}.`;
  return remaining === 0 ? lead : `${lead} Se reinician ${resetsLabel} a las 00:00.`;
}

export function quotaExhaustedTexts(scope: AssistantScope, petName: string | null, limit: number, period: QuotaPeriod = 'DAY', resetsLabel: string = periodResetLabel(period)): { readonly title: string; readonly body: string; readonly hint: string } {
  const history = scope === 'HERD' ? 'el historial de tus mascotas sigue a tu disposición en sus fichas' : `el historial de ${petName ?? 'tu mascota'} sigue a tu disposición en «Historial / archivos»`;
  return {
    title: `${periodLabel(period)} ya has hecho todas tus preguntas`,
    body: `El asistente descansa hasta ${resetsLabel} a las 00:00 y entonces vuelves a tener tus ${limit} preguntas. Mientras tanto, ${history}.`,
    hint: `Vuelve ${resetsLabel} a partir de las 00:00 para hacer otra pregunta.`,
  };
}

export function refusalTexts(petName: string, period: QuotaPeriod = 'DAY'): { readonly answer: string; readonly note: string } {
  return {
    answer: `De eso no sé, ¡yo solo entiendo de ${petName}! Pregúntame por su peso, sus vacunas o cómo le fue en su última visita, y te ayudo encantado.`,
    note: `Esta pregunta no ha gastado ninguna de tus preguntas de ${periodWord(period)}.`,
  };
}

export function disabledTexts(scope: AssistantScope, petName: string | null): { readonly title: string; readonly body: string; readonly action: string } {
  const data = scope === 'HERD' ? 'el historial de tus mascotas' : `el historial de ${petName ?? 'tu mascota'}`;
  return { title: 'El asistente no está disponible por ahora', body: `El equipo de Tipi lo ha desactivado temporalmente. Tus datos y ${data} no se ven afectados.`, action: 'Preguntar al asistente' };
}

/** Manada: textos de selector, sin selección, cambio de mascota, cero elegibles y mascota ya no accesible (T3278, aprobados). */
export const HERD_TEXT = {
  selectLabel: '¿Sobre qué mascota quieres preguntar?',
  selectPlaceholder: 'Elige una mascota',
  selectHint: 'Pregunto sobre una sola mascota cada vez. Si cambias de mascota, verás la conversación de esa mascota.', // E1: historial por mascota en el servidor (copia PENDIENTE /sati)
  noneChosenLog: 'Elige una mascota para empezar la conversación.',
  noEligibleTitle: 'Todavía no hay ninguna mascota sobre la que preguntar',
  noEligibleBody: 'El asistente solo responde sobre mascotas de las que puedes ver el historial clínico. Cuando tengas acceso a alguna, aparecerá aquí.',
  noEligibleSelectHint: 'No hay mascotas disponibles.',
  noEligibleQuestionHint: 'No hay ninguna mascota elegida.',
  switched: (name: string): string => `Has cambiado a ${name}. Aquí está su conversación.`, // E1 (copia PENDIENTE /sati)
  goneTitle: (name: string): string => `Ya no puedes ver el historial de ${name}`,
  goneBody: 'Hemos vaciado la conversación. Elige otra mascota para seguir preguntando.',
} as const;

export interface Turn {
  readonly question: string;
  readonly answer: string;
  readonly refused: boolean;
}

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;
export type DraftCheck = { readonly ok: true; readonly question: string } | { readonly ok: false };
export function validateDraft(raw: string): DraftCheck {
  const question = raw.trim();
  return question.length === 0 || question.length > 500 || CONTROL.test(question) ? { ok: false } : { ok: true, question };
}
export const QUESTION_INVALID_TEXT = 'Escribe una pregunta de hasta 500 caracteres para el asistente.';

export type AskErrorKind = 'UNAVAILABLE' | 'QUOTA' | 'MONTHLY_QUOTA' | 'DISABLED' | 'PET_GONE' | 'CONSENT' | 'NOTICE_OUTDATED' | 'FORBIDDEN' | 'QUESTION' | 'RATE_LIMITED';
export interface AskErrorView {
  readonly kind: AskErrorKind;
  readonly title: string;
  readonly body: string;
  /** `true`: se ofrece «Reintentar» (la llamada falló y no gastó cuota). */
  readonly retry: boolean;
}
export interface AskFailure {
  readonly code: string;
  readonly status: number;
  readonly scope?: 'USER' | 'GLOBAL';
}

/** Mensaje de un fallo al preguntar: sin códigos, cifras del proveedor ni jerga. Lo desconocido cae a «No hemos podido responder ahora». */
export function askErrorView(failure: AskFailure, petName: string | null, scope: AssistantScope, dailyLimit: number, monthly?: { readonly limit: number; readonly resetsLabel: string }, window?: { readonly period: QuotaPeriod; readonly resetsLabel: string }): AskErrorView {
  const unavailable: AskErrorView = { kind: 'UNAVAILABLE', title: 'No hemos podido responder ahora', body: 'El asistente no está disponible en este momento. Tu pregunta sigue en el campo; prueba de nuevo en unos minutos.', retry: true };
  switch (failure.code) {
    case 'ERR-AI-QUOTA-EXCEEDED': {
      const q = quotaExhaustedTexts(scope, petName, dailyLimit, window?.period ?? 'DAY', window?.resetsLabel);
      return { kind: 'QUOTA', title: q.title, body: q.body, retry: false };
    }
    case 'ERR-AI-MONTHLY-QUOTA-EXCEEDED': {
      const q = monthlyExhaustedTexts(scope, petName, monthly?.limit ?? 0, monthly?.resetsLabel ?? 'el día 1 del mes siguiente');
      return { kind: 'MONTHLY_QUOTA', title: q.title, body: q.body, retry: false };
    }
    case 'ERR-AI-DISABLED': {
      const d = disabledTexts(scope, petName);
      return { kind: 'DISABLED', title: d.title, body: d.body, retry: false };
    }
    case 'ERR-PET-NOT-FOUND':
      return { kind: 'PET_GONE', title: HERD_TEXT.goneTitle(petName ?? 'la mascota'), body: HERD_TEXT.goneBody, retry: false };
    case 'ERR-AI-CONSENT-REQUIRED':
      return { kind: 'CONSENT', title: ASSISTANT_NOTICE_TITLE, body: ASSISTANT_AI_REQUIRED, retry: false };
    case 'ERR-AI-NOTICE-OUTDATED':
      return { kind: 'NOTICE_OUTDATED', title: ASSISTANT_NOTICE_TITLE, body: NOTICE_OUTDATED_TEXT, retry: false };
    case 'ERR-ACC-FORBIDDEN':
      return { kind: 'FORBIDDEN', title: 'No puedes preguntar sobre esta mascota', body: 'Tu rol en el hogar no incluye ver su historial clínico.', retry: false };
    case 'ERR-AI-QUESTION-INVALID':
      return { kind: 'QUESTION', title: 'Revisa tu pregunta', body: QUESTION_INVALID_TEXT, retry: false };
    case 'ERR-RATE-LIMITED':
      return { kind: 'RATE_LIMITED', title: 'Vas muy rápido', body: 'Has hecho muchas peticiones seguidas. Espera un momento y vuelve a intentarlo.', retry: false };
    default:
      return unavailable;
  }
}
