/**
 * Puerto de embeddings de Sugerencias (022, F2, T3331; REQ-SUG22-004, INV-022-001): la carga util es una LISTA CERRADA `{text, model, signal}` — solo el texto de la sugerencia (o textos vivos del grupo),
 * nunca nombre, correo, identificador ni datos de mascotas. El adaptador real (Vertex AI) NO existe en esta etapa: `ai.embedding_model` sigue sin verificar y el driver real esta inactivo; solo hay `fake`
 * determinista. Todo es `Promise` (INV-ARCH-005). Un fallo no lleva cuerpo ni mensaje del proveedor.
 *
 * @implements REQ-SUG22-004, INV-022-001, INV-ARCH-005
 */
export interface EmbeddingRequest {
  readonly text: string;
  readonly model: string;
  readonly signal: AbortSignal;
}
export const EMBEDDING_REQUEST_KEYS = ['text', 'model', 'signal'] as const;

export type EmbeddingResult =
  | { readonly ok: true; readonly vector: readonly number[]; readonly costMicros: number }
  | { readonly ok: false };

export interface EmbeddingPort {
  embed(request: EmbeddingRequest): Promise<EmbeddingResult>;
}
