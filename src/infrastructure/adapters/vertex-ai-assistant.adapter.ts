/**
 * Adaptador REAL del asistente de IA por Vertex AI REST (022, T3266; REQ-IAD22-008, REQ-IAD22-012, NFR-022-006, D22-01, D22-11, D22-14, D22-15): `generateContent` por `fetch` con el token
 * OAuth2 del metadata server (patron de `vertex-scene-image-generator`, SIN SDK, SIN clave de API ni la API pública de Gemini). Host SOLO `us-central1-aiplatform.googleapis.com` o, con `AI_GLOBAL_LOCATION_ENABLED` y `global`, `aiplatform.googleapis.com` (sin prefijo); la region
 * sale de una lista cerrada propia del asistente y el modelo de una regex cerrada, relidos EN CADA llamada (parametros de catalogo). SIN reintento interno, `redirect: 'error'`, una unica
 * senal de aborto. NUNCA devuelve ni registra cuerpo del proveedor, URL, cabeceras, token, prompt ni respuesta: solo `{ok: true, text, costMicros}` o `{ok: false}`.
 * INACTIVO en produccion hasta el acta de T3275 (`ARGOS_AI_DRIVER=real` no arranca mientras `AI_REAL_DRIVER_ACTIVATED` sea `false`).
 *
 * @implements REQ-IAD22-008, REQ-IAD22-012, NFR-022-006, INV-022-004, INV-022-006
 */
import type { AiAssistantPort, AssistantModelRequest, AssistantModelResult } from '../../application/ports/ai-assistant.port.ts';
import { AI_GLOBAL_LOCATION_ENABLED, isAllowedAiLocation, isSafeAiModel } from '../../domain/ai/ai-provider.ts';
import { createMetadataTokenClient } from './metadata-token-client.ts';

const VERTEX_HOST_SUFFIX = '-aiplatform.googleapis.com';
/** Host de la region `global` (sin prefijo): alcanzable solo con `AI_GLOBAL_LOCATION_ENABLED` y la cadena exacta `global`. */
const VERTEX_GLOBAL_HOST = 'aiplatform.googleapis.com';
const PROJECT_PATTERN = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
/** Tope de lectura de la respuesta (el contrato acota la salida a 512 tokens). */
const READ_LIMIT_BYTES = 256 * 1024;
const FAILED: AssistantModelResult = { ok: false };

export interface VertexAiAssistantOptions {
  readonly projectId: string;
  /** Relectura en caliente de modelo y region (`ai.model`, region fija): un valor invalido o un fallo de lectura falla cerrado sin `fetch`. */
  readonly getParameters: () => Promise<{ readonly model: string | null; readonly location: string }>;
  readonly timeoutSeconds: number;
  /** Tarifa estimada en micro-USD por millon de tokens (entrada, salida): valores de catalogo que fija Neo; 0 hasta entonces. */
  readonly getRates?: () => Promise<{ readonly inputMicrosPerMillion: number; readonly outputMicrosPerMillion: number }>;
  readonly fetch?: typeof fetch;
  readonly getAccessToken?: (signal: AbortSignal) => Promise<string>;
  readonly now?: () => number;
}

export class VertexAiAssistant implements AiAssistantPort {
  private readonly options: VertexAiAssistantOptions;
  readonly #getAccessToken: (signal: AbortSignal) => Promise<string>;

  constructor(options: VertexAiAssistantOptions) {
    if (!PROJECT_PATTERN.test(options.projectId) || options.projectId.includes('..')) throw new Error('Configuración del adaptador de IA inválida: proyecto.');
    this.options = options;
    if (options.getAccessToken !== undefined) this.#getAccessToken = options.getAccessToken;
    else {
      const client = createMetadataTokenClient({ ...(options.fetch === undefined ? {} : { fetch: options.fetch }), ...(options.now === undefined ? {} : { now: options.now }) });
      this.#getAccessToken = (signal) => client.getAccessToken(signal);
    }
  }

  /** Ni el token ni la configuración salen en `JSON.stringify`. */
  toJSON(): Record<string, never> {
    return {};
  }

  private async resolveUrl(): Promise<string | null> {
    const { model, location } = await this.options.getParameters();
    if (!isAllowedAiLocation(location) || !isSafeAiModel(model)) return null;
    const host = AI_GLOBAL_LOCATION_ENABLED && location === 'global' ? VERTEX_GLOBAL_HOST : `${location}${VERTEX_HOST_SUFFIX}`;
    return `https://${host}/v1/projects/${this.options.projectId}/locations/${location}/publishers/google/models/${model}:generateContent`;
  }

  async complete(request: AssistantModelRequest): Promise<AssistantModelResult> {
    if (request.signal.aborted) return FAILED;
    let url: string | null;
    try {
      url = await this.resolveUrl();
    } catch {
      return FAILED;
    }
    if (url === null) return FAILED;
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: request.system }] },
      contents: [{ role: 'user', parts: [{ text: request.user }] }],
      generationConfig: { maxOutputTokens: request.maxOutputTokens, temperature: 0.2, responseMimeType: 'application/json' },
    });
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
        await response.body?.cancel().catch(() => undefined); // el cuerpo de error no se lee ni se copia
        return FAILED;
      }
      const text = await response.text();
      if (text.length > READ_LIMIT_BYTES) return FAILED;
      return await this.parse(text);
    } catch {
      return FAILED; // ni el mensaje ni la causa salen del adaptador
    } finally {
      clearTimeout(timer);
      request.signal.removeEventListener('abort', abort);
    }
  }

  private async parse(raw: string): Promise<AssistantModelResult> {
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      return FAILED;
    }
    const root = value as { candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>; usageMetadata?: { promptTokenCount?: unknown; candidatesTokenCount?: unknown } };
    const out = root.candidates?.[0]?.content?.parts?.map((p) => (typeof p.text === 'string' ? p.text : '')).join('') ?? '';
    if (out.length === 0) return FAILED;
    const tokens = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
    let costMicros = 0;
    try {
      const rates = (await this.options.getRates?.()) ?? { inputMicrosPerMillion: 0, outputMicrosPerMillion: 0 };
      costMicros = Math.ceil((tokens(root.usageMetadata?.promptTokenCount) * rates.inputMicrosPerMillion + tokens(root.usageMetadata?.candidatesTokenCount) * rates.outputMicrosPerMillion) / 1_000_000);
    } catch {
      costMicros = 0;
    }
    return { ok: true, text: out, costMicros };
  }
}

export const createVertexAiAssistant = (options: VertexAiAssistantOptions): AiAssistantPort => new VertexAiAssistant(options);
