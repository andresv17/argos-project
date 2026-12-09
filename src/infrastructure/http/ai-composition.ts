/**
 * Composicion del asistente de IA (022, T3269): `fake` (defecto) o el adaptador Vertex AI REST. El modelo y la tarifa estimada se relen de las filas `ai.*` con cache de <= 60 s por instancia (un fallo
 * de lectura falla cerrado: sin modelo valido el adaptador real no llama). Region de la lista cerrada del dominio (`global` por defecto; `us-central1` sigue permitida).
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-10, D22-11
 */
import type { PlatformParameterRepositoryPort } from '../../application/ports/platform-parameter.port.ts';
import type { AiServices } from '../../application/use-cases/use-case-support.ts';
import { AI_NOTICE_VERSION } from '../../domain/ai/ai-notice.ts';
import { interpretAiParameters, AI_PARAMETER_KEYS, type AiParameters } from '../../domain/ai/ai-parameters.ts';
import { AI_VERTEX_LOCATION } from '../../domain/ai/ai-provider.ts';
import { FakeAiAssistant } from '../adapters/fake-ai-assistant.adapter.ts';
import { FakeEmbedding } from '../adapters/fake-embedding.adapter.ts';
import { VertexEmbedding } from '../adapters/vertex-embedding.adapter.ts';
import { VertexAiAssistant } from '../adapters/vertex-ai-assistant.adapter.ts';
import type { AiConfig } from '../config/ai-config.ts';

const CACHE_TTL_MS = 60_000;

export function composeAiServices(config: AiConfig, parameters: PlatformParameterRepositoryPort, now: () => number = () => 0, localAccessToken: string | null = null): AiServices {
  if (config.driver === 'fake') return { assistant: new FakeAiAssistant(), embedding: new FakeEmbedding(), realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: config.timeoutSeconds };
  let cached: { readonly at: number; readonly value: AiParameters } | null = null;
  const read = async (): Promise<AiParameters> => {
    const t = now();
    if (cached !== null && t - cached.at >= 0 && t - cached.at < CACHE_TTL_MS) return cached.value;
    const rows = new Map<string, string | null>();
    for (const key of AI_PARAMETER_KEYS) rows.set(key, await parameters.findValue(key));
    const value = interpretAiParameters((key) => rows.get(key));
    cached = { at: t, value };
    return value;
  };
  const assistant = new VertexAiAssistant({
    projectId: config.projectId ?? '',
    timeoutSeconds: config.timeoutSeconds,
    // Respaldo de desarrollo (nunca en produccion: el llamador pasa `null`): el token vive solo en esta clausura.
    ...(localAccessToken === null ? {} : { getAccessToken: async (): Promise<string> => localAccessToken }),
    getParameters: async () => ({ model: (await read()).model, location: AI_VERTEX_LOCATION }),
    getRates: async () => {
      const p = await read();
      return { inputMicrosPerMillion: p.costInputMicrosPerMillion, outputMicrosPerMillion: p.costOutputMicrosPerMillion };
    },
  });
  // Embeddings REALES (Vertex AI `:predict`, us-central1; orden de Neo 2026-12-09): mismo cliente de token que el asistente; solo el texto ya anonimizado que envia el clasificador (INV-022-001).
  const embedding = new VertexEmbedding({
    projectId: config.projectId ?? '',
    timeoutSeconds: config.timeoutSeconds,
    ...(localAccessToken === null ? {} : { getAccessToken: async (): Promise<string> => localAccessToken }),
    getInputRate: async () => (await read()).costInputMicrosPerMillion,
  });
  return { assistant, embedding, embeddingLocal: false, realDriver: true, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: config.timeoutSeconds };
}
