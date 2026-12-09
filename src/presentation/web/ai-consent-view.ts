/**
 * Módulo puro del consentimiento ÚNICO de IA (022, Bloque I, E1; T3441; D22-19): textos del aviso `ai-1` copiados de `specs/022-integracion-llm-ia-pulido/ai-notice-unified.md` (diseño `APPROVED` por Neo 2026-12-09:
 * §1 cuerpo del aviso, §2 dónde se muestra y confirmación de retiro; los tres párrafos de proveedor son los de `ai-notice-retention.md` §2.A). NO PUBLICADO en producción: queda «pendiente de revisión jurídica» (J1–J5, T3453, D22-21).
 * Los textos marcados `PENDIENTE /sati` NO están en el documento aprobado: son adaptaciones mínimas de sus frases para que la interfaz funcione y esperan copia de `/sati`. Sin DOM, sin red, sin reloj.
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-020, REQ-IAD22-021, REQ-IAD22-022, REQ-IAD22-023, EDGE-022-020, EDGE-022-021, SC-022-012
 */

/** Versión vigente del aviso unificado (`ai-consent` 0.1.0); el servidor responde 400 `ERR-AI-NOTICE-OUTDATED` con otra. */
export const AI_NOTICE_VERSION = 'ai-1';
/**
 * Valores por defecto del servicio (N mensajes y D días, parametrizables en /admin). El aviso muestra los VIGENTES del servidor cuando se conocen (`GET /api/pets/{petId}/assistant/history` devuelve `maxTurns` y `retentionDays`,
 * `ai-assistant` 0.4.0); mientras no se conozcan muestra estos defectos. Ningún endpoint SIN mascota los expone (`ai-consent` 0.1.0 es cerrado): ver la enmienda aditiva en DRAFT
 * `specs/022-integracion-llm-ia-pulido/contracts/ai-consent-0.2.0-notice-limits.amendment.md`.
 */
export const AI_NOTICE_DEFAULT_TURNS = 10;
export const AI_NOTICE_DEFAULT_DAYS = 30;

/** Últimos valores vigentes leídos del servidor (solo memoria de la pestaña; nada va al almacenamiento del navegador). */
let knownLimits: { turns: number; days: number } = { turns: AI_NOTICE_DEFAULT_TURNS, days: AI_NOTICE_DEFAULT_DAYS };
const validCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1;
export function setAiNoticeLimits(limits: { readonly turns: number; readonly days: number }): void {
  if (validCount(limits.turns) && validCount(limits.days)) knownLimits = { turns: limits.turns, days: limits.days };
}
export const currentAiNoticeLimits = (): { readonly turns: number; readonly days: number } => knownLimits;
/** Solo para pruebas: vuelve a los defectos. */
export function resetAiNoticeLimits(): void {
  knownLimits = { turns: AI_NOTICE_DEFAULT_TURNS, days: AI_NOTICE_DEFAULT_DAYS };
}

export const AI_NOTICE_TITLE = 'Funciones de inteligencia artificial de Tipi';
export const AI_NOTICE_LEGAL_PENDING = 'Pendiente de revisión jurídica: este aviso no se publica en producción hasta resolverla.';

export interface AiNoticeParagraph {
  readonly lead: string | null;
  readonly text: string;
}

/** §1 de `ai-notice-unified.md`, párrafo por párrafo (los marcadores [N] y [D] se sustituyen por los valores). */
export function aiNoticeParagraphs(turns: number = knownLimits.turns, days: number = knownLimits.days): readonly AiNoticeParagraph[] {
  return [
    { lead: null, text: 'Si lo aceptas, podrás usar tres funciones que usan inteligencia artificial de un proveedor externo, Google (Vertex AI): Escenas, el Asistente IA y las Sugerencias.' },
    {
      lead: 'Qué sale hacia Google.',
      text: 'Para el Asistente, un resumen clínico de la mascota (sin su nombre propio ni el tuyo) y tu pregunta. Para Sugerencias, el texto de tu sugerencia (sin tu nombre ni tu correo). Para Escenas, lo que ya describe el aviso de Escenas. Nunca tu nombre, tu correo ni datos de otras mascotas.',
    },
    {
      lead: 'Qué guardamos de tus preguntas al Asistente.',
      text: `Tipi guarda en sus servidores tus preguntas y las respuestas del Asistente, separadas por mascota, para que veas la conversación cuando vuelvas. Se conservan hasta ${turns} mensajes o ${days} días, lo que se cumpla primero, y luego se borran solas. También se borran cuando retiras este consentimiento, eliminas tu cuenta o dejas de tener acceso a esa mascota (por ejemplo, si sales del hogar o te quitan el acceso, o la mascota se elimina o se transfiere: en ese momento se borra la conversación de esa mascota), y puedes borrarlas tú cuando quieras. Se guardan en Tipi, no en tu navegador.`,
    },
    {
      lead: 'Qué guardamos de tus sugerencias.',
      text: 'Tipi guarda tu sugerencia y un vector numérico derivado durante 12 meses o hasta que elimines tu cuenta. El equipo la ve sin tu nombre ni tu correo. Si retiras tu consentimiento, tus sugerencias ya enviadas se conservan hasta 12 meses, salvo que las borres o elimines tu cuenta; lo que la IA derivó de ellas (el vector y el título automático) se elimina. Puedes borrar tus sugerencias cuando quieras.',
    },
    {
      lead: 'Copias de seguridad:',
      text: 'si borras tus preguntas o eliminas tu cuenta, el dato puede seguir en las copias de seguridad de la base de datos durante hasta 14 días después de ese borrado. El proveedor de la base de datos conserva además un historial de cambios de hasta 6 horas para poder recuperar la base ante un fallo. Transcurridos esos plazos, el dato ya no se conserva en Tipi ni en sus copias.',
    },
    { lead: 'Entrenamiento.', text: 'Según la documentación oficial de Google Cloud, Google no usa estos datos para entrenar ni ajustar sus modelos sin tu permiso previo ni el de Tipi. Tipi no ha dado ese permiso.' },
    { lead: 'Registros del proveedor.', text: 'Google puede registrar las preguntas y respuestas para detectar abusos y conservarlas hasta 90 días en la misma región donde se procesan.' },
    { lead: 'Dónde se procesa y se guarda.', text: 'El procesamiento de la inteligencia artificial lo realiza Google en la ubicación «global» de Google Cloud, sin región ni país fijos. Tipi guarda sus propios datos en Estados Unidos (Ohio).' },
    { lead: 'No sustituye al veterinario.', text: 'Las respuestas del Asistente son orientativas.' },
    {
      lead: 'Es opcional.',
      text: 'Si no aceptas, el resto de Tipi funciona igual; las tres funciones de IA quedarán desactivadas. Puedes activarlas o retirar tu consentimiento cuando quieras en Mi perfil › Inteligencia artificial. Si el aviso cambia, te lo volveremos a pedir.',
    },
  ];
}

/** Casilla única de §1 y §2 (registro y primer acceso con Google): nunca premarcada, separada de Términos y Condiciones. */
export const AI_CHECKBOX_LABEL = 'Quiero activar las funciones de IA de Tipi (Escenas, Asistente y Sugerencias)';
export const AI_CHECKBOX_LINK = 'Ver aviso';
/** Botón «Acepto» del aviso único para usuarios existentes (§2). */
export const AI_NOTICE_ACCEPT = 'Acepto';
/** Botón del §3 (Sugerencias sin consentimiento): abre el aviso único. */
export const AI_ACTIVATE = 'Activar funciones de IA';
export const AI_CLOSE = 'Cerrar';

/** Texto de Sugerencias sin consentimiento (§3, copia exacta). */
export const SUGGESTIONS_AI_REQUIRED_REASON = 'Para enviar una sugerencia necesitas activar las funciones de IA. Tus sugerencias se clasifican y agrupan con inteligencia artificial para que el equipo las atienda mejor.';
/** `SUGGESTIONS_NOTICE_LEGAL_LEAD` nuevo (§3, copia exacta). */
export const SUGGESTIONS_AI_LEGAL_LEAD = 'Las sugerencias se clasifican y agrupan con inteligencia artificial, por eso necesitas activar las funciones de IA. Más detalle en los';

/** PENDIENTE /sati: §2 dice que Asistente y Escenas «solo explican que falta activar la IA y enlazan al aviso único» sin copia; se adapta la frase de §3. */
export const ASSISTANT_AI_REQUIRED_REASON = 'Para usar el Asistente IA necesitas activar las funciones de IA.';
export const AI_BANNER_TEXT = 'Activa las funciones de IA de Tipi (Escenas, Asistente y Sugerencias).'; // PENDIENTE /sati: copia del aviso para usuarios existentes (§2 solo fija el botón «Acepto»).

/** «Mi perfil › Inteligencia artificial» (§2). */
export const AI_PROFILE_HEADING = 'Inteligencia artificial';
export const AI_PROFILE_ON = 'Funciones de IA activas';
export const AI_PROFILE_OFF = 'Funciones de IA desactivadas';
export const AI_PROFILE_SINCE = (isoDate: string): string => `desde el ${isoDate}`;
export const AI_PROFILE_ACTIVATE = 'Activar';
export const AI_PROFILE_WITHDRAW = 'Retirar mi consentimiento';
export const AI_PROFILE_RETENTION_LINK = 'Cuánto tiempo se conservan tus datos';
export const AI_PROFILE_FAILED = 'No hemos podido guardar el cambio ahora. Inténtalo de nuevo en unos minutos.'; // PENDIENTE /sati (mensaje de error genérico)
export const AI_OUTDATED_TEXT = 'El aviso cambió mientras lo leías. Recarga la página para leer la versión vigente.';

/** Confirmación de retiro (§2, copia exacta). */
export const AI_WITHDRAW_TITLE = 'Vas a retirar tu consentimiento de IA.';
export const AI_WITHDRAW_BODY =
  'Al confirmar: (1) se borran tus preguntas y respuestas del Asistente, de todas tus mascotas; (2) se borran las imágenes que Escenas generó para ti y se desactiva Escenas; (3) se elimina lo que la IA derivó de tus sugerencias (el vector y el título automático). Se conserva el texto de tus sugerencias ya enviadas hasta 12 meses, salvo que las borres o elimines tu cuenta, y la fecha en que retiraste el consentimiento, mientras tengas cuenta. Las copias de seguridad pueden conservar los datos borrados hasta 14 días; el historial de recuperación de la base, hasta 6 horas. Para volver a usar las funciones de IA tendrás que aceptar de nuevo.';
export const AI_WITHDRAW_YES = 'Sí, retirar';
export const AI_WITHDRAW_CANCEL = 'Cancelar';

/** Enlace de «Cuánto tiempo se conservan tus datos» (la matriz vive en la Política de Privacidad). */
export const AI_RETENTION_LINK_TO = '/privacidad';

export interface AiConsentData {
  readonly purpose: 'AI';
  readonly noticeVersion: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
  readonly effective: { readonly SCENES: boolean; readonly ASSISTANT: boolean; readonly SUGGESTIONS: boolean };
  /** `ai-consent` 0.2.0: N vigente (1..50). */
  readonly historyMaxTurns: number;
  /** `ai-consent` 0.2.0: D vigente (1..365). */
  readonly historyRetentionDays: number;
}

/** Cuerpo extra del alta cuando la casilla está marcada; sin marcar no se envía nada (no bloquea el registro). */
export function registerAiFields(accepted: boolean): { readonly aiConsentAccepted: true; readonly aiNoticeVersion: string } | Record<string, never> {
  return accepted ? { aiConsentAccepted: true, aiNoticeVersion: AI_NOTICE_VERSION } : {};
}

/** Fecha corta (`YYYY-MM-DD`) de `grantedAt` para «desde el …». */
export const grantedDay = (grantedAt: string | null): string | null => (grantedAt === null ? null : grantedAt.slice(0, 10));
