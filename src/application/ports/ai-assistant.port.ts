/**
 * Puerto del asistente de IA del dueno (022, Bloque E, REQ-IAD22-008, INV-022-001). La carga util es una LISTA CERRADA de campos: prompt de sistema fijo, bloque de usuario ya delimitado por
 * el dominio (`buildAssistantPrompt`), tope de tokens de salida y senal de aborto. No existe ningun campo de identificador (usuario, mascota, hogar, nombre, correo): el tipo no lo admite.
 * El adaptador real (Vertex AI por REST, regiones de la lista cerrada del dominio, `global` por defecto, inactivo hasta el acta de T3275) y el `fake` viven en `infrastructure/`. Todo es `Promise` (INV-ARCH-005).
 *
 * Reglas para todo adaptador: el prompt y la respuesta no se persisten, no se registran en logs ni trazas, no salen en errores ni se hashean; el resultado fallido no lleva cuerpo ni mensaje
 * del proveedor (INV-022-006, INV-022-004).
 *
 * @implements REQ-IAD22-002, REQ-IAD22-008, REQ-IAD22-012, INV-022-001, INV-022-004, INV-022-006, INV-ARCH-005, SC-022-008
 */

export interface AssistantModelRequest {
  readonly system: string;
  readonly user: string;
  readonly maxOutputTokens: number;
  readonly signal: AbortSignal;
}

/** Claves exactas de la carga util: una prueba de tipos y de ejecucion las fija (INV-022-001). */
export const ASSISTANT_MODEL_REQUEST_KEYS = ['system', 'user', 'maxOutputTokens', 'signal'] as const;

export type AssistantModelResult =
  /** `text` es la salida del modelo SIN validar (el dominio la valida contra el esquema cerrado); `costMicros` es el costo estimado en micro-USD para el tope USD. */
  | { readonly ok: true; readonly text: string; readonly costMicros: number }
  | { readonly ok: false };

export interface AiAssistantPort {
  complete(request: AssistantModelRequest): Promise<AssistantModelResult>;
}
