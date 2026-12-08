/**
 * Listas cerradas del proveedor del asistente (022, REQ-IAD22-008, D22-10, D22-14, D22-15, NFR-022-006): region UNICA `us-central1` (propia del asistente, distinta de la de la escena) y forma
 * cerrada del identificador de modelo. El modelo es un parametro de catalogo (`ai.model`) cuyo valor lo decide Neo; aqui solo se valida su forma (anti-SSRF: se interpola en la ruta).
 * PROHIBIDO cualquier host que no sea el regional de Vertex AI: no hay adaptador a la Gemini API de clave (`generativelanguage`) para datos de usuario.
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-14, D22-15, INV-022-010, NFR-022-004
 */
export const AI_ALLOWED_LOCATIONS: readonly string[] = ['us-central1'];
export const AI_VERTEX_LOCATION = 'us-central1';
/** Identificador de modelo Gemini: minusculas, digitos, punto y guion; sin barras ni dos puntos. */
export const AI_MODEL_PATTERN = /^gemini-[a-z0-9][a-z0-9.-]{1,60}$/;

export const isAllowedAiLocation = (value: unknown): value is string => typeof value === 'string' && AI_ALLOWED_LOCATIONS.includes(value);
export const isSafeAiModel = (value: unknown): value is string => typeof value === 'string' && AI_MODEL_PATTERN.test(value) && !value.includes('..');
