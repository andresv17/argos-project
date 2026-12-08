/**
 * Módulo puro del asistente de IA del dueño (022, Bloque E, #27; T3270 ficha y T3279 Manada): textos APROBADOS por Neo (prototipos T3260 y T3278 firmados; aviso `assistant-1` con cuerpo ampliado y
 * texto de copias de `specs/022-integracion-llm-ia-pulido/ai-notice-retention.md`, aprobados el 2026-12-07), mensajes por código de error (sin códigos ni jerga), turnos que viven SOLO en la
 * memoria del cliente (máx. 6, nunca los rechazados) y validación previa de la pregunta. Sin DOM, sin red, sin reloj.
 *
 * H-08 CERRADO (Neo, 2026-12-08, §3.2 de `ai-notice-retention.md`): copias de respaldo 14 días, registros 30 días, historial de recuperación de Neon 6 horas; la versión del aviso sigue `assistant-1`.
 * `pendingNoticeMarkers()` sigue reportando cualquier marcador `[X-nn PENDIENTE…]` futuro para que ninguna publicación lo pase por alto. N-5 también está cerrado (Neon `aws-us-east-2`, Ohio, EE. UU.).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-013, REQ-IAD22-014, INV-022-007
 */

/** Versión vigente del aviso (T3281, decisión 1 de Neo); el servidor comunica la suya en `getAssistantStatus` y, si difiere, la interfaz pide recargar. */
export const ASSISTANT_NOTICE_VERSION = 'assistant-2';

export type AssistantScope = 'PET' | 'HERD';

export interface NoticeLine {
  readonly lead: string;
  readonly text: string;
}

export const ASSISTANT_NOTICE_TITLE = 'Antes de empezar: aviso de privacidad';
/** Aviso corto de pantalla (`ai-notice-retention.md` §6.1, aprobado por Neo): dos líneas; el detalle vive en Términos y Condiciones y Política de Privacidad. */
export const ASSISTANT_NOTICE_INTRO = 'Para responderte, Tipi envía un resumen clínico de tu mascota, sin nombres, a Google (Vertex AI) y no guarda tus preguntas ni las respuestas.';
export const ASSISTANT_NOTICE_LEGAL_LEAD = 'Es orientativo y no sustituye al veterinario. Más detalle en los';
export const NOTICE_LEGAL_LINKS = {
  terms: { label: 'Términos y Condiciones', to: '/terminos' },
  privacy: { label: 'Política de Privacidad', to: '/privacidad' },
} as const;
export const NOTICE_ACCEPT = 'Acepto y quiero preguntar';

/** Marcadores `[X-nn PENDIENTE…]` que aún lleva el texto publicado del aviso y de las copias. Hoy: ninguno (H-08 y N-5 cerrados). */
export function pendingNoticeMarkers(): readonly string[] {
  const text = JSON.stringify([ASSISTANT_NOTICE_INTRO, ASSISTANT_NOTICE_LEGAL_LEAD]);
  return [...new Set([...text.matchAll(/\[([A-Z]-?\d+) PENDIENTE/g)].map((m) => m[1]!))];
}

export const ASSISTANT_DISCLAIMER = 'Las respuestas del asistente son orientativas y no sustituyen al veterinario.';
export const ASSISTANT_SEND = 'Enviar pregunta';
export const ASSISTANT_RETRY = 'Reintentar';
export const ASSISTANT_WITHDRAW = 'Retirar mi consentimiento';
export const WITHDRAW_CONFIRM_TITLE = '¿Retirar tu consentimiento?';
export const WITHDRAW_CONFIRM_BODY = 'Dejarás de poder preguntar al asistente hasta que vuelvas a aceptar el aviso. Tus preguntas no se guardan, así que no hay nada que borrar.';
export const WITHDRAW_CONFIRM_YES = 'Sí, retirar';
export const WITHDRAW_FAILED = 'No hemos podido retirar tu consentimiento ahora. Inténtalo de nuevo en unos minutos.';
export const LOAD_FAILED_TEXT = 'No hemos podido cargar el asistente. Inténtalo de nuevo en unos minutos.';
export const NOTICE_OUTDATED_TEXT = 'El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.';
export const EMPTY_BEFORE_CONSENT = 'Aún no hay mensajes. Cuando aceptes el aviso, puedes empezar.';
export const CONSENT_REASON = 'Acepta el aviso de arriba para poder escribir.';
export const TYPING_TEXT = 'El asistente está preparando la respuesta…';
export const ASSISTANT_LOG_LABEL = 'Conversación con el asistente';
export const ASSISTANT_NAME_LABEL = 'Asistente IA';
export const YOU_LABEL = 'Tú';

export const placeholderQuestion = (): string => 'Por ejemplo: ¿cómo va su peso este año?';
export const questionLabel = (petName: string | null): string => (petName === null ? 'Tu pregunta' : `Tu pregunta sobre ${petName}`);
export const questionHint = (petName: string | null): string => (petName === null ? 'Elige una mascota arriba para poder escribir.' : `Máximo 500 caracteres. Solo respondo sobre ${petName}: su historial, peso, vacunas y evolución.`);
export const panelHeading = (scope: AssistantScope, petName: string | null): string => (scope === 'HERD' ? 'Asistente IA de la Manada' : `Pregúntale al asistente sobre ${petName ?? 'tu mascota'}`);

export function quotaLine(remaining: number, limit: number): string {
  const lead = remaining === 1 ? `Te queda 1 de ${limit} pregunta hoy.` : `Te quedan ${remaining} de ${limit} preguntas hoy.`;
  return remaining === 0 ? lead : `${lead} Se reinician mañana a las 00:00.`;
}

export function quotaExhaustedTexts(scope: AssistantScope, petName: string | null, limit: number): { readonly title: string; readonly body: string; readonly hint: string } {
  const history = scope === 'HERD' ? 'el historial de tus mascotas sigue a tu disposición en sus fichas' : `el historial de ${petName ?? 'tu mascota'} sigue a tu disposición en «Historial / archivos»`;
  return {
    title: 'Hoy ya has hecho todas tus preguntas',
    body: `El asistente descansa hasta mañana a las 00:00 y entonces vuelves a tener tus ${limit} preguntas. Mientras tanto, ${history}.`,
    hint: 'Vuelve mañana a partir de las 00:00 para hacer otra pregunta.',
  };
}

export function refusalTexts(petName: string): { readonly answer: string; readonly note: string } {
  return {
    answer: `De eso no sé, ¡yo solo entiendo de ${petName}! Pregúntame por su peso, sus vacunas o cómo le fue en su última visita, y te ayudo encantado.`,
    note: 'Esta pregunta no ha gastado ninguna de tus preguntas de hoy.',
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
  selectHint: 'Pregunto sobre una sola mascota cada vez. Si cambias de mascota, la conversación empieza de cero.',
  noneChosenLog: 'Elige una mascota para empezar la conversación.',
  noEligibleTitle: 'Todavía no hay ninguna mascota sobre la que preguntar',
  noEligibleBody: 'El asistente solo responde sobre mascotas de las que puedes ver el historial clínico. Cuando tengas acceso a alguna, aparecerá aquí.',
  noEligibleSelectHint: 'No hay mascotas disponibles.',
  noEligibleQuestionHint: 'No hay ninguna mascota elegida.',
  switched: (name: string): string => `Has cambiado a ${name}. La conversación anterior se ha vaciado y empezamos de cero.`,
  goneTitle: (name: string): string => `Ya no puedes ver el historial de ${name}`,
  goneBody: 'Hemos vaciado la conversación. Elige otra mascota para seguir preguntando.',
} as const;

export interface Turn {
  readonly question: string;
  readonly answer: string;
  readonly refused: boolean;
}

/** Turnos que viajan al servidor: los últimos 6 y NUNCA los rechazos; solo `{ question, answer }` (contrato `AssistantTurn`). */
export function trimTurns(turns: readonly Turn[]): ReadonlyArray<{ readonly question: string; readonly answer: string }> {
  return turns
    .filter((t) => !t.refused)
    .slice(-6)
    .map((t) => ({ question: t.question, answer: t.answer }));
}

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;
export type DraftCheck = { readonly ok: true; readonly question: string } | { readonly ok: false };
export function validateDraft(raw: string): DraftCheck {
  const question = raw.trim();
  return question.length === 0 || question.length > 500 || CONTROL.test(question) ? { ok: false } : { ok: true, question };
}
export const QUESTION_INVALID_TEXT = 'Escribe una pregunta de hasta 500 caracteres para el asistente.';

export type AskErrorKind = 'UNAVAILABLE' | 'QUOTA' | 'DISABLED' | 'PET_GONE' | 'CONSENT' | 'NOTICE_OUTDATED' | 'FORBIDDEN' | 'QUESTION' | 'RATE_LIMITED';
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
export function askErrorView(failure: AskFailure, petName: string | null, scope: AssistantScope, dailyLimit: number): AskErrorView {
  const unavailable: AskErrorView = { kind: 'UNAVAILABLE', title: 'No hemos podido responder ahora', body: 'El asistente no está disponible en este momento. Tu pregunta sigue en el campo; prueba de nuevo en unos minutos.', retry: true };
  switch (failure.code) {
    case 'ERR-AI-QUOTA-EXCEEDED': {
      const q = quotaExhaustedTexts(scope, petName, dailyLimit);
      return { kind: 'QUOTA', title: q.title, body: q.body, retry: false };
    }
    case 'ERR-AI-DISABLED': {
      const d = disabledTexts(scope, petName);
      return { kind: 'DISABLED', title: d.title, body: d.body, retry: false };
    }
    case 'ERR-PET-NOT-FOUND':
      return { kind: 'PET_GONE', title: HERD_TEXT.goneTitle(petName ?? 'la mascota'), body: HERD_TEXT.goneBody, retry: false };
    case 'ERR-AI-CONSENT-REQUIRED':
      return { kind: 'CONSENT', title: ASSISTANT_NOTICE_TITLE, body: 'Antes de preguntar, acepta el aviso sobre el proveedor de inteligencia artificial que responde por nosotros.', retry: false };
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
