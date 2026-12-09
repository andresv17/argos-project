/**
 * T3330/T3331 (022, F2): clasificador sincrono de Sugerencias con driver `fake` (REAL NO VERIFICADO). Sin consentimiento vigente (D22-16), fallo, JSON invalido, tiempo de 6 s o driver real sin
 * `ai.embedding_model` -> `Otro` / grupo propio / `UNCLASSIFIED` SIN reintento; una peticion parecida se une al grupo existente; la carga util no lleva nombre, correo ni identificadores (INV-022-001);
 * escritura condicionada (cuenta o grupo borrados durante la llamada no se resucitan); el costo cuenta en el tope USD y los vectores obsoletos se recalculan con textos vivos.
 *
 * @implements REQ-SUG22-004, REQ-SUG22-005, INV-022-001, INV-022-006, INV-022-007, INV-022-009, EDGE-022-015
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AiAssistantPort, AssistantModelRequest, AssistantModelResult } from '../../../src/application/ports/ai-assistant.port.ts';
import { reconcileSuggestionGroups } from '../../../src/application/use-cases/suggestion-retention.ts';
import type { AiServices } from '../../../src/application/use-cases/use-case-support.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { FakeEmbedding } from '../../../src/infrastructure/adapters/fake-embedding.adapter.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createApi, type Api } from '../api/api-harness.ts';

let api: Api;
afterEach(async () => {
  vi.useRealTimers();
  await api?.close();
});

const NOW = '2026-11-05T12:00:00.000Z';
const OP = '11111111-1111-4111-8111-111111111111';
interface Setup {
  andres: string;
  maria: string;
  assistant: FakeAiAssistant;
  embedding: FakeEmbedding;
}
async function setup(opts: { realDriver?: boolean; assistant?: AiAssistantPort; embedding?: FakeEmbedding; noEmbedding?: boolean; embeddingLocal?: boolean } = {}): Promise<Setup> {
  const assistant = new FakeAiAssistant({ capturePayloads: true });
  const embedding = opts.embedding ?? new FakeEmbedding({ capturePayloads: true });
  const ai: AiServices = { assistant: opts.assistant ?? assistant, ...(opts.noEmbedding === true ? {} : { embedding }), ...(opts.embeddingLocal === true ? { embeddingLocal: true } : {}), realDriver: opts.realDriver ?? false, noticeVersion: 'ai-1', timeoutSeconds: 8 };
  api = await createApi(canonicalState(), { ai });
  await api.deps.uow.runInTransaction(async (r) => {
    await r.adminParameters.compareAndSet('suggestions.enabled', 'prueba', { value: 'true', updatedAt: NOW }, await r.adminParameters.find('suggestions.enabled'));
    for (const [key, value] of [['suggestions.daily_limit', '20'], ['suggestions.pending_cap', '50']] as const) await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: NOW }, await r.adminParameters.find(key));
    await r.suggestionOperators.insert({ id: OP, name: 'Equipo', message: 'Gracias.', photoObjectId: null, position: 1, active: true, createdAt: NOW });
  });
  return { andres: await api.login('andres'), maria: await api.login('maria.v'), assistant, embedding };
}
const consent = (cookie: string) => api.call('POST', '/api/suggestions/consent', { cookie, body: { noticeVersion: 'ai-1' }, csrf: true, contract: false });
const send = (cookie: string, text: string) => api.call('POST', '/api/suggestions', { cookie, body: { text }, csrf: true, contract: false });
const groups = () => api.deps.uow.runInTransaction((r) => r.suggestionGroups.listByStatuses(['Pending Review', 'Planned', 'In Progress', 'Duplicate / Grouped', 'Done', 'Declined']));
const analysis = (r: { json: unknown }): string => (r.json as { analysis: string }).analysis;

describe('clasificador F2 con fake', () => {
  it('[E1, REQ-SUG22-017] sin consentimiento de IA vigente: 403 ERR-SUG-AI-CONSENT-REQUIRED, nada se guarda, sin llamadas al proveedor ni consumo de cupo', async () => {
    const s = await setup();
    const r = await send(s.andres, 'Quiero un boton para exportar');
    expect([r.status, (r.json as { code?: string }).code]).toEqual([403, 'ERR-SUG-AI-CONSENT-REQUIRED']);
    expect(s.embedding.calls).toHaveLength(0);
    expect(s.assistant.calls).toHaveLength(0);
    expect(await groups()).toHaveLength(0);
  });

  it('[REQ-SUG22-004] con consentimiento: ANALYZED, categoría del catálogo, título corto y vector guardado; la carga útil solo trae el texto (sin nombre, correo ni ids)', async () => {
    const s = await setup();
    await consent(s.andres);
    const r = await send(s.andres, 'Hay una falla al abrir la pantalla de vacunas');
    expect(analysis(r)).toBe('ANALYZED');
    const [group] = await groups();
    expect(group).toMatchObject({ category: 'Error / Falla', classificationStatus: 'DONE' });
    expect(group!.embedding).toHaveLength(32);
    expect(group!.title!.length).toBeLessThanOrEqual(120);
    const userId = (await api.deps.uow.runInTransaction((rep) => rep.users.findByUsername('andres')))!.id;
    const wire = JSON.stringify([s.embedding.calls, s.assistant.calls]);
    expect(wire).toContain('falla al abrir');
    expect(wire).not.toContain(userId);
    expect(wire).not.toMatch(/andres|maria|@|userId/i);
    expect(s.embedding.calls[0]!.model).toBe('text-multilingual-embedding-002');
  });

  it('una petición parecida de otra persona se une al grupo existente: el grupo propio sin autores se borra y la demanda sube', async () => {
    const s = await setup();
    await consent(s.andres);
    await consent(s.maria);
    await send(s.andres, 'Quiero modo oscuro en la aplicacion nueva funcion');
    const second = await send(s.maria, 'Quiero modo oscuro en la aplicacion nueva funcion');
    expect(analysis(second)).toBe('ANALYZED');
    const all = await groups();
    expect(all).toHaveLength(1);
    const count = await api.deps.uow.runInTransaction((r) => r.suggestions.countInGroup(all[0]!.id));
    expect(count).toBe(2);
  });

  it('[EDGE-022-005] fallo del proveedor, JSON inválido y fallo de embedding: NOT_ANALYZED, UNCLASSIFIED y SIN reintento (1 sola llamada)', async () => {
    const s = await setup();
    await consent(s.andres);
    for (const text of ['FALLO-PROVEEDOR uno', 'RESPUESTA-INVALIDA dos']) {
      const r = await send(s.andres, text);
      expect(analysis(r), text).toBe('NOT_ANALYZED');
    }
    expect(s.assistant.calls).toHaveLength(2);
    const r = await send(s.andres, 'FALLO-EMBEDDING tres');
    expect(analysis(r)).toBe('NOT_ANALYZED');
    expect(s.assistant.calls).toHaveLength(2);
    expect((await groups()).every((g) => g.classificationStatus === 'UNCLASSIFIED' && g.category === 'Otro' && g.embedding === null)).toBe(true);
  });

  it('presupuesto de 6 s: si el proveedor no responde, se aborta y la sugerencia queda UNCLASSIFIED (sin reintento)', async () => {
    let calls = 0;
    let started: () => void = () => {};
    const called = new Promise<void>((resolve) => {
      started = resolve;
    });
    const hanging: AiAssistantPort = {
      complete: (req: AssistantModelRequest) => {
        calls += 1;
        started();
        return new Promise<AssistantModelResult>((resolve) => req.signal.addEventListener('abort', () => resolve({ ok: false }), { once: true }));
      },
    };
    const s = await setup({ assistant: hanging });
    await consent(s.andres);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pending = send(s.andres, 'Algo que el proveedor nunca contesta');
    await called;
    await vi.advanceTimersByTimeAsync(6100);
    const r = await pending;
    expect([r.status, analysis(r)]).toEqual([201, 'NOT_ANALYZED']);
    expect(calls).toBe(1);
    expect((await groups())[0]).toMatchObject({ classificationStatus: 'UNCLASSIFIED', category: 'Otro' });
  });

  it('driver real con la fila de ai.embedding_model ilegible usa el defecto de Neo; sin puerto de embeddings: no se llama a nadie', async () => {
    const s = await setup({ realDriver: true });
    await consent(s.andres);
    await setParam('ai.embedding_model', 'Texto Invalido');
    expect(analysis(await send(s.andres, 'Una idea'))).toBe('ANALYZED');
    expect(s.embedding.calls[0]?.model).toBe('text-multilingual-embedding-002');
    const t = await setup({ noEmbedding: true });
    await consent(t.andres);
    expect(analysis(await send(t.andres, 'Otra idea'))).toBe('NOT_ANALYZED');
  });

  it('[#34] con consentimiento la respuesta trae «category» (solo si ANALYZED); sin consentimiento se omite', async () => {
    const s = await setup();
    const sin = await send(s.andres, 'Quiero un boton para exportar');
    expect(Object.keys(sin.json as object)).not.toContain('category');
    await consent(s.andres);
    const r = await send(s.andres, 'Hay una falla al abrir la pantalla de vacunas');
    expect((r.json as { category?: string }).category).toBe('Error / Falla');
  });

  it('[#34] driver real con embeddings LOCALES: con el tope por defecto (5 USD) clasifica sin llamar a un proveedor de embeddings', async () => {
    const s = await setup({ realDriver: true, embeddingLocal: true });
    await consent(s.andres);
    const r = await send(s.andres, 'Hay una falla al abrir la pantalla de vacunas');
    expect([analysis(r), (r.json as { category?: string }).category]).toEqual(['ANALYZED', 'Error / Falla']);
  });

  it('escritura condicionada: si la sugerencia se borra durante la llamada no se resucita nada, pero el costo se cuenta', async () => {
    const inner = new FakeAiAssistant();
    const wiping: AiAssistantPort = {
      complete: async (req) => {
        await api.deps.uow.runInTransaction(async (r) => {
          const gone = await r.suggestions.deleteAll();
          await reconcileSuggestionGroups(r, gone);
        });
        return inner.complete(req);
      },
    };
    const s = await setup({ assistant: wiping });
    await consent(s.andres);
    const r = await send(s.andres, 'Quiero una nueva funcion para compartir');
    expect(analysis(r)).toBe('NOT_ANALYZED');
    expect(await groups()).toEqual([]);
    expect(await api.deps.uow.runInTransaction((rep) => rep.aiUsage.costOfMonth('2026-11'))).toBeGreaterThan(0);
  });

  it('re-embedding: un grupo con vector de otra dimensión se recalcula con los textos VIVOS del grupo', async () => {
    const s = await setup();
    await consent(s.andres);
    await send(s.andres, 'FALLO-PROVEEDOR texto vivo del primer grupo');
    const [first] = await groups();
    await api.deps.uow.runInTransaction((r) => r.suggestionGroups.update({ ...first!, embedding: [1, 0, 0, 0], updatedAt: NOW }));
    await send(s.andres, 'Otra idea distinta sobre vacunas');
    const refreshed = (await groups()).find((g) => g.id === first!.id)!;
    expect(refreshed.embedding).toHaveLength(32);
    expect(JSON.stringify(s.embedding.calls)).toContain('texto vivo del primer grupo');
  });

  const setParam = (key: string, value: string) =>
    api.deps.uow.runInTransaction(async (r) => {
      await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: NOW }, await r.adminParameters.find(key));
    });

  it('[B-02] tope USD excedido: sin llamadas y NOT_ANALYZED; con driver real y el tope por defecto agotado tampoco se llama', async () => {
    const s = await setup();
    await consent(s.andres);
    await setParam('ai.monthly_usd_cap', '1');
    await api.deps.uow.runInTransaction((r) => r.aiUsage.addCost('ASSISTANT', api.clock.todayIsoDate(), 1_500_000));
    expect(analysis(await send(s.andres, 'Una idea con el tope agotado'))).toBe('NOT_ANALYZED');
    expect(s.embedding.calls).toHaveLength(0);
    expect(s.assistant.calls).toHaveLength(0);
    const t = await setup({ realDriver: true });
    await consent(t.andres);
    await api.deps.uow.runInTransaction((r) => r.aiUsage.addCost('ASSISTANT', api.clock.todayIsoDate(), 5_000_000));
    expect(analysis(await send(t.andres, 'Una idea con driver real'))).toBe('NOT_ANALYZED');
    expect(t.embedding.calls).toHaveLength(0);
  });

  it('[B-01] pasado el presupuesto la respuesta tardía no escribe resultado ni suma costo y no hay rechazo sin atender', async () => {
    let late: (r: AssistantModelResult) => void = () => {};
    let started: () => void = () => {};
    const called = new Promise<void>((resolve) => {
      started = resolve;
    });
    const slow: AiAssistantPort = {
      complete: () => {
        started();
        return new Promise<AssistantModelResult>((resolve) => {
          late = resolve;
        });
      },
    };
    const s = await setup({ assistant: slow });
    await consent(s.andres);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const pending = send(s.andres, 'Una funcion nueva que tarda');
    await called;
    await vi.advanceTimersByTimeAsync(6100);
    const r = await pending;
    vi.useRealTimers();
    const before = await api.deps.uow.runInTransaction((rep) => rep.aiUsage.costOfMonth('2026-11'));
    late({ ok: true, text: JSON.stringify({ category: 'Otro', groupId: null, title: 'tarde' }), costMicros: 999_999 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(analysis(r)).toBe('NOT_ANALYZED');
    expect((await groups())[0]).toMatchObject({ classificationStatus: 'UNCLASSIFIED', title: expect.not.stringContaining('tarde') });
    expect(await api.deps.uow.runInTransaction((rep) => rep.aiUsage.costOfMonth('2026-11'))).toBe(before);
  });
});

