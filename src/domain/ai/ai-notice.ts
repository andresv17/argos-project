/**
 * Version vigente del aviso UNIFICADO de IA (022, E1; REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-020, D22-19): `ai-1` (`ai-notice-unified.md`), un solo consentimiento para Escenas, Asistente y Sugerencias
 * (proposito `AI` de `ai_consents`). Sustituye a `assistant-2` y `suggestions-2`, que NO se reutilizan (cambio material: «no guardamos tus preguntas» ya no es cierto). El servidor solo conoce la VERSION (el texto
 * lo sirve el cliente, como en la escena) y un cambio de version re-solicita el consentimiento a todos.
 *
 * @implements REQ-IAD22-006, REQ-IAD22-012, REQ-IAD22-020
 */
export const AI_NOTICE_VERSION = 'ai-1';
/** Proposito del consentimiento unico en `ai_consents`. */
export const AI_CONSENT_PURPOSE = 'AI' as const;
