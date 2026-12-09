/**
 * Adaptador de embeddings Vertex AI `:predict` (022, orden de Neo 2026-12-09): URL fija us-central1, modelo de lista cerrada, carga util solo con el texto, token local o de metadata, fallo cerrado sin cuerpo del
 * proveedor y composicion real. SIN red: `fetch` simulado. NO VERIFICADO EN VIVO.
 *
 * @implements REQ-SUG22-004, INV-022-001, NFR-022-006
 */
import { describe, expect, it, vi } from 'vitest';
import { VertexEmbedding } from '../../../src/infrastructure/adapters/vertex-embedding.adapter.ts';
import { AI_EMBEDDING_MODELS, isSafeEmbeddingModel } from '../../../src/domain/ai/ai-provider.ts';

const ok = (values: unknown, tokens = 10): Response => new Response(JSON.stringify({ predictions: [{ embeddings: { values, statistics: { token_count: tokens, truncated: false } } }] }), { status: 200 });
const make = (fetchImpl: typeof fetch, extra: object = {}): VertexEmbedding => new VertexEmbedding({ projectId: 'argos-proj-123', timeoutSeconds: 5, fetch: fetchImpl, getAccessToken: async () => 'tok-local', ...extra });
const req = (model: string, text = 'Quiero un boton para exportar'): { text: string; model: string; signal: AbortSignal } => ({ text, model, signal: new AbortController().signal });

describe('vertex-embedding (fetch simulado)', () => {
  it('lista cerrada: solo los dos modelos de Neo', () => {
    expect(AI_EMBEDDING_MODELS).toEqual(['text-multilingual-embedding-002', 'gemini-embedding-001']);
    for (const m of AI_EMBEDDING_MODELS) expect(isSafeEmbeddingModel(m)).toBe(true);
    for (const m of ['text-embedding-005', 'x/../y', 'https://evil', '', null]) expect(isSafeEmbeddingModel(m)).toBe(false);
  });

  it.each(AI_EMBEDDING_MODELS)('%s: URL us-central1 fija, POST, token Bearer, carga util solo con el texto', async (model) => {
    const f = vi.fn(async () => ok([0.1, 0.2, 0.3], 20));
    const r = await make(f as unknown as typeof fetch, { getInputRate: async () => 250_000 }).embed(req(model));
    expect(r).toEqual({ ok: true, vector: [0.1, 0.2, 0.3], costMicros: 5 });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://us-central1-aiplatform.googleapis.com/v1/projects/argos-proj-123/locations/us-central1/publishers/google/models/${model}:predict`);
    expect(init.method).toBe('POST');
    expect(init.redirect).toBe('error');
    expect((init.headers as Record<string, string>)['authorization']).toBe('Bearer tok-local');
    const body = JSON.parse(init.body as string) as { instances: Array<Record<string, unknown>>; parameters: Record<string, unknown> };
    expect(body.instances).toHaveLength(1);
    expect(Object.keys(body.instances[0]!).sort()).toEqual(['content', 'task_type']);
    expect(body.instances[0]!['content']).toBe('Quiero un boton para exportar');
    expect(body.parameters).toEqual({ autoTruncate: true, outputDimensionality: 768 });
  });

  it('modelo fuera de la lista, texto vacio o senal abortada: falla cerrado SIN llamar', async () => {
    const f = vi.fn(async () => ok([1]));
    const e = make(f as unknown as typeof fetch);
    expect((await e.embed(req('text-embedding-005'))).ok).toBe(false);
    expect((await e.embed(req('gemini-embedding-001', ''))).ok).toBe(false);
    const c = new AbortController();
    c.abort();
    expect((await e.embed({ text: 'x', model: 'gemini-embedding-001', signal: c.signal })).ok).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('HTTP de error, JSON invalido, vector vacio o no numerico, red caida: { ok: false } sin cuerpo', async () => {
    for (const res of [new Response('{"error":"secreto"}', { status: 404 }), new Response('no json', { status: 200 }), ok([]), ok(['a']), ok([Number.NaN as number].map(() => 'x'))]) {
      const r = await make((async () => res) as unknown as typeof fetch).embed(req('gemini-embedding-001'));
      expect(r).toEqual({ ok: false });
    }
    const down = await make((async () => { throw new Error('boom https://x'); }) as unknown as typeof fetch).embed(req('gemini-embedding-001'));
    expect(down).toEqual({ ok: false });
  });

  it('proyecto invalido lanza al construir; toJSON no expone nada', () => {
    expect(() => new VertexEmbedding({ projectId: '../x', timeoutSeconds: 5 })).toThrow('proyecto');
    expect(JSON.stringify(make((async () => ok([1])) as unknown as typeof fetch))).toBe('{}');
  });
});
