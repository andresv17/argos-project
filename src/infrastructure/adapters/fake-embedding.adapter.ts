/**
 * Embeddings SIMULADOS y deterministas (022, F2, T3331): bolsa de palabras hasheada a 32 dimensiones y normalizada, sin red ni SDK. Textos parecidos dan coseno alto; el mismo texto, el mismo vector.
 * Disparador de prueba: un texto con `FALLO-EMBEDDING` falla. El espia `calls` guarda la carga util solo con `capturePayloads` (pruebas de INV-022-001).
 *
 * @implements REQ-SUG22-004, INV-022-001
 */
import type { EmbeddingPort, EmbeddingRequest, EmbeddingResult } from '../../application/ports/embedding.port.ts';

export const FAKE_EMBEDDING_DIMENSIONS = 32;
const COST_MICROS = 10;

export class FakeEmbedding implements EmbeddingPort {
  readonly calls: { readonly text: string; readonly model: string }[] = [];
  /** Pruebas: obliga el siguiente resultado (consumido una vez). */
  forceNext: EmbeddingResult | null = null;
  constructor(private readonly options: { readonly capturePayloads?: boolean; readonly dimensions?: number } = {}) {}

  async embed(request: EmbeddingRequest): Promise<EmbeddingResult> {
    this.calls.push(this.options.capturePayloads === true ? { text: request.text, model: request.model } : { text: '', model: request.model });
    if (this.forceNext !== null) {
      const forced = this.forceNext;
      this.forceNext = null;
      return forced;
    }
    if (request.signal.aborted || request.text.includes('FALLO-EMBEDDING')) return { ok: false };
    const dims = this.options.dimensions ?? FAKE_EMBEDDING_DIMENSIONS;
    const vector = new Array<number>(dims).fill(0);
    for (const word of request.text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)) {
      let h = 2166136261;
      for (const ch of word) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619) >>> 0;
      vector[h % dims] = (vector[h % dims] ?? 0) + 1;
    }
    const norm = Math.sqrt(vector.reduce((s, x) => s + x * x, 0)) || 1;
    return { ok: true, vector: vector.map((x) => x / norm), costMicros: COST_MICROS };
  }
}
