/**
 * Adaptador REAL de embeddings por Vertex AI REST `:predict` (022, orden de Neo 2026-12-09; REQ-SUG22-004, INV-022-001, NFR-022-006). Mismo patron que `vertex-ai-assistant`: `fetch` con el token OAuth2 del metadata
 * server (o el token local de desarrollo que inyecta la composicion), host y ruta FIJOS (`us-central1-aiplatform.googleapis.com`, `locations/us-central1`), modelo de lista cerrada, `redirect: 'error'`, SIN reintento.
 * Carga util: SOLO el texto ya anonimizado (`instances[0].content`); nunca identificadores ni PII. Nunca devuelve ni registra cuerpo del proveedor, URL, cabeceras ni token.
 * Formato verificado contra la documentacion publica de Google Cloud (docs.cloud.google.com/vertex-ai/generative-ai/docs/model-reference/text-embeddings-api, consultada 2026-12-09): `instances[].content`,
 * `parameters.{autoTruncate,outputDimensionality}`, respuesta `predictions[].embeddings.{values,statistics.token_count}`; `gemini-embedding-001` admite UN texto por peticion. NO VERIFICADO EN VIVO desde esta base de codigo.
 *
 * @implements REQ-SUG22-004, INV-022-001, NFR-022-006
 */
import type { EmbeddingPort, EmbeddingRequest, EmbeddingResult } from '../../application/ports/embedding.port.ts';
import { isSafeEmbeddingModel } from '../../domain/ai/ai-provider.ts';
import { createMetadataTokenClient } from './metadata-token-client.ts';

const HOST = 'us-central1-aiplatform.googleapis.com';
const LOCATION = 'us-central1';
const PROJECT_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const READ_LIMIT_BYTES = 1024 * 1024;
/** Dimension fija para ambos modelos (tope de `text-multilingual-embedding-002`): vectores comparables entre modelos y almacenamiento acotado. */
const OUTPUT_DIMENSIONS = 768;
const MAX_TEXT_CHARS = 8000;
const FAILED: EmbeddingResult = { ok: false };

export interface VertexEmbeddingOptions {
  readonly projectId: string;
  readonly timeoutSeconds: number;
  /** Tarifa estimada de entrada en micro-USD por millon de tokens (0 si no se da). */
  readonly getInputRate?: () => Promise<number>;
  readonly fetch?: typeof fetch;
  readonly getAccessToken?: (signal: AbortSignal) => Promise<string>;
  readonly now?: () => number;
}

export class VertexEmbedding implements EmbeddingPort {
  private readonly options: VertexEmbeddingOptions;
  readonly #getAccessToken: (signal: AbortSignal) => Promise<string>;

  constructor(options: VertexEmbeddingOptions) {
    if (!PROJECT_PATTERN.test(options.projectId) || options.projectId.includes('..')) throw new Error('Configuración del adaptador de embeddings inválida: proyecto.');
    this.options = options;
    if (options.getAccessToken !== undefined) this.#getAccessToken = options.getAccessToken;
    else {
      const client = createMetadataTokenClient({ ...(options.fetch === undefined ? {} : { fetch: options.fetch }), ...(options.now === undefined ? {} : { now: options.now }) });
      this.#getAccessToken = (signal) => client.getAccessToken(signal);
    }
  }

  toJSON(): Record<string, never> {
    return {};
  }

  async embed(request: EmbeddingRequest): Promise<EmbeddingResult> {
    if (request.signal.aborted || !isSafeEmbeddingModel(request.model) || request.text.length === 0 || request.text.length > MAX_TEXT_CHARS) return FAILED;
    const url = `https://${HOST}/v1/projects/${this.options.projectId}/locations/${LOCATION}/publishers/google/models/${request.model}:predict`;
    const body = JSON.stringify({ instances: [{ content: request.text, task_type: 'CLUSTERING' }], parameters: { autoTruncate: true, outputDimensionality: OUTPUT_DIMENSIONS } });
    const controller = new AbortController();
    const abort = (): void => controller.abort();
    request.signal.addEventListener('abort', abort, { once: true });
    const timer = setTimeout(abort, this.options.timeoutSeconds * 1000);
    try {
      const token = await this.#getAccessToken(controller.signal);
      if (controller.signal.aborted) return FAILED;
      const doFetch = this.options.fetch ?? globalThis.fetch;
      const response = await doFetch(url, { method: 'POST', redirect: 'error', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body, signal: controller.signal });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        return FAILED;
      }
      const text = await response.text();
      if (text.length > READ_LIMIT_BYTES) return FAILED;
      return await this.parse(text);
    } catch {
      return FAILED;
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener('abort', abort);
    }
  }

  private async parse(raw: string): Promise<EmbeddingResult> {
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return FAILED;
    }
    const emb = (value as { predictions?: Array<{ embeddings?: { values?: unknown; statistics?: { token_count?: unknown } } }> }).predictions?.[0]?.embeddings;
    const values = emb?.values;
    if (!Array.isArray(values) || values.length === 0 || values.length > 4096 || !values.every((x) => typeof x === 'number' && Number.isFinite(x))) return FAILED;
    const tokens = typeof emb?.statistics?.token_count === 'number' && Number.isFinite(emb.statistics.token_count) && emb.statistics.token_count >= 0 ? Math.floor(emb.statistics.token_count) : 0;
    let rate = 0;
    try {
      rate = (await this.options.getInputRate?.()) ?? 0;
    } catch {
      rate = 0;
    }
    return { ok: true, vector: values as number[], costMicros: Math.ceil((tokens * rate) / 1_000_000) };
  }
}

export const createVertexEmbedding = (options: VertexEmbeddingOptions): EmbeddingPort => new VertexEmbedding(options);
