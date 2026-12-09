/**
 * Listas cerradas del proveedor del asistente (022, REQ-IAD22-008, D22-10, D22-14, D22-15, NFR-022-006): regiones cerradas (`us-central1` y, con interruptor de codigo, `global`; propias del asistente, distintas de las de la escena) y forma
 * cerrada del identificador de modelo. El modelo es un parametro de catalogo (`ai.model`) cuyo valor lo decide Neo; aqui solo se valida su forma (anti-SSRF: se interpola en la ruta).
 * `global` (orden de Neo, Nivel 2, 2026-12-09, precedente D9-27 de escenas): solo la cadena exacta `global`, detras de `AI_GLOBAL_LOCATION_ENABLED`, con host global sin prefijo de region (literal solo en el adaptador)
 * y SIN garantia de residencia regional (el aviso y la Politica de Privacidad lo dicen). PROHIBIDO cualquier host que no sea el de Vertex AI (regional o `global`): no hay adaptador a la Gemini API de clave (`generativelanguage`) para datos de usuario.
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-14, D22-15, INV-022-010, NFR-022-004
 */
export const AI_ALLOWED_LOCATIONS: readonly string[] = ['us-central1'];
/**
 * Interruptor de CODIGO (no clave de `platform_parameters` ni del catalogo de /admin), como `SCENE_GLOBAL_LOCATION_ENABLED`: con `false` la region `global` se rechaza en cualquier forma y el
 * adaptador no puede alcanzar el host global. Orden de Neo 2026-12-09: `true` (los modelos 3.x de Vertex AI responden 200 en `global`, verificado por Neo con gcloud).
 */
export const AI_GLOBAL_LOCATION_ENABLED = true as boolean;
/** Region que usa el asistente (composicion): `global`, donde Neo verifico `gemini-3.1-flash-lite` y `gemini-3.5-flash-lite` (200 OK). */
export const AI_VERTEX_LOCATION = 'global';
/** Identificador de modelo Gemini: minusculas, digitos, punto y guion; sin barras ni dos puntos. */
export const AI_MODEL_PATTERN = /^gemini-[a-z0-9][a-z0-9.-]{1,60}$/;

export const isAllowedAiLocation = (value: unknown): value is string => typeof value === 'string' && (AI_ALLOWED_LOCATIONS.includes(value) || (AI_GLOBAL_LOCATION_ENABLED && value === 'global'));
export const isSafeAiModel = (value: unknown): value is string => typeof value === 'string' && AI_MODEL_PATTERN.test(value) && !value.includes('..');
