/**
 * Clasificador SINCRONO de Sugerencias (022, F2, T3331; AD-22-06, AD-22-08; REQ-SUG22-004, REQ-SUG22-005, REQ-SUG22-012, INV-022-001, INV-022-006, INV-022-009, EDGE-022-015). Corre tras guardar la
 * sugerencia, con presupuesto de 6 s y SIN reintento: sin consentimiento vigente de `SUGERENCIAS` (D22-16), sin puerto/modelo de embeddings, sin tope USD, fallo, tiempo o JSON invalido la sugerencia queda
 * `Otro` / grupo propio / `UNCLASSIFIED`. Solo viaja el texto (y los titulos de los candidatos): nunca nombre, correo, identificador ni mascotas. La escritura es CONDICIONADA: en la misma transaccion
 * se comprueba que la sugerencia y su grupo siguen existiendo (cuenta o grupo borrados durante la llamada no se resucitan). El costo estimado cuenta en el tope USD (`SUGGESTIONS`).
 * Con driver real y `ai.embedding_model` sin fijar NO se llama a nadie. Los vectores de otra dimension (otro `ai.embedding_model`) se recalculan con los textos VIVOS del grupo; nunca desde texto borrado.
 *
 * @implements REQ-SUG22-004, REQ-SUG22-005, REQ-SUG22-012, INV-022-001, INV-022-006, INV-022-009, EDGE-022-015, EDGE-022-005
 */
import {
  CLASSIFIER_BUDGET_MS,
  CLASSIFIER_MAX_OUTPUT_TOKENS,
  CLASSIFIER_REEMBED_MAX,
  CLASSIFIER_SYSTEM,
  buildClassifierUser,
  isStaleEmbedding,
  parseClassification,
  scanWindow,
  topCandidates,
  type ClassifierGroup,
} from '../../domain/suggestions/suggestion-classifier.ts';
import { SUGGESTIONS_NOTICE_VERSION } from '../../domain/suggestions/suggestion-limits.ts';
import type { AiParameters } from '../../domain/ai/ai-parameters.ts';
import type { SuggestionCategory } from '../../domain/suggestions/suggestion-groups.ts';
import type { SuggestionGroupRow } from '../ports/suggestions.port.ts';
import { readAiParameters } from './ai-assistant-use-cases.ts';
import { reconcileSuggestionGroups } from './suggestion-retention.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export interface ClassifyInput {
  readonly suggestionId: string;
  readonly userId: string;
  readonly text: string;
  /** Grupo propio recien creado para la sugerencia. */
  readonly groupId: string;
}
export type ClassifyOutcome = 'ANALYZED' | 'NOT_ANALYZED';
/** Resultado con la categoria elegida (solo si `ANALYZED`); el portal la muestra como «Clasificado como: …». */
export interface ClassifyResult {
  readonly outcome: ClassifyOutcome;
  readonly category: SuggestionCategory | null;
}
const NOT_ANALYZED: ClassifyResult = { outcome: 'NOT_ANALYZED', category: null };

const OPEN_STATUSES = ['Pending Review', 'Planned', 'In Progress'] as const;
const FAKE_MODEL = 'fake-embedding';

const usdAllows = async (spent: () => Promise<number>, params: AiParameters, realDriver: boolean): Promise<boolean> => {
  if (params.monthlyUsdCapMicros === null) return !realDriver;
  return (await spent()) < params.monthlyUsdCapMicros;
};

export async function classifySuggestion(deps: ApplicationDeps, input: ClassifyInput): Promise<ClassifyResult> {
  const ai = deps.ai;
  const embedding = ai?.embedding;
  if (ai === undefined || embedding === undefined) return NOT_ANALYZED;
  const today = deps.clock.todayIsoDate();
  // 1) Lectura: consentimiento vigente (D22-16), modelo, tope USD y grupos abiertos con vector.
  const pre = await deps.uow.runInTransaction(async (r) => {
    if ((await r.aiConsents.find(input.userId, 'SUGGESTIONS', SUGGESTIONS_NOTICE_VERSION)) === null) return null;
    const params = await readAiParameters(r);
    // Con embeddings LOCALES (sin red) el modelo simulado basta aun con driver real; con un puerto remoto sigue haciendo falta `ai.embedding_model`.
    const model = params.embeddingModel ?? (ai.realDriver && ai.embeddingLocal !== true ? null : FAKE_MODEL);
    if (model === null) return null;
    if (!(await usdAllows(() => r.aiUsage.costOfMonth(today.slice(0, 7)), params, ai.realDriver))) return null;
    const groups = (await r.suggestionGroups.listByStatuses(OPEN_STATUSES)).filter((g) => g.mergedInto === null && g.id !== input.groupId && g.embedding !== null);
    return { params, model, groups };
  });
  if (pre === null) return NOT_ANALYZED;
  // 2) Llamadas con presupuesto total de 6 s y sin reintento.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLASSIFIER_BUDGET_MS);
  let cost = 0;
  /** B-01: tras el presupuesto la parte tardia de `work` no puede escribir `result`, `cost` ni `refreshed` (se congelan). */
  let frozen = false;
  const refreshed = new Map<string, readonly number[]>();
  let result: ReturnType<typeof parseClassification> = null;
  let vector: readonly number[] | null = null;
  try {
    const work = (async (): Promise<void> => {
      const own = await embedding.embed({ text: input.text, model: pre.model, signal: controller.signal });
      if (!own.ok || frozen) return;
      cost += own.costMicros;
      vector = own.vector;
      let stale = 0;
      const window: ClassifierGroup[] = [];
      for (const g of scanWindow(pre.groups as SuggestionGroupRow[])) {
        let vec = g.embedding;
        if (isStaleEmbedding(vec, own.vector.length) && stale < CLASSIFIER_REEMBED_MAX) {
          stale += 1;
          const live = await deps.uow.runInTransaction((r) => r.suggestions.listByGroups([g.id]));
          const joined = live.map((s) => s.body).join('\n').slice(0, 2000);
          if (joined.length > 0) {
            const again = await embedding.embed({ text: joined, model: pre.model, signal: controller.signal });
            if (frozen) return;
            if (again.ok) {
              cost += again.costMicros;
              vec = again.vector;
              refreshed.set(g.id, again.vector);
            }
          }
        }
        window.push({ id: g.id, title: g.title, embedding: vec, createdAt: g.createdAt });
      }
      const candidates = topCandidates(own.vector, window);
      const out = await ai.assistant.complete({ system: CLASSIFIER_SYSTEM, user: buildClassifierUser(input.text, candidates), maxOutputTokens: CLASSIFIER_MAX_OUTPUT_TOKENS, signal: controller.signal });
      if (!out.ok || frozen) return;
      cost += out.costMicros;
      result = parseClassification(out.text, candidates);
    })();
    work.catch(() => {}); // B-01: un rechazo tardio de `work` nunca queda sin atender
    await Promise.race([work, new Promise<void>((resolve) => controller.signal.addEventListener('abort', () => resolve(), { once: true }))]);
  } catch {
    result = null;
  } finally {
    clearTimeout(timer);
    frozen = true;
  }
  // 3) Escritura CONDICIONADA en una transaccion: el costo cuenta siempre; el resultado solo si la sugerencia y su grupo siguen vivos.
  const final = result as ReturnType<typeof parseClassification>;
  return deps.uow.runInTransaction(async (r) => {
    if (cost > 0) await r.aiUsage.addCost('SUGGESTIONS', today, cost);
    for (const [id, vec] of refreshed) {
      const g = await r.suggestionGroups.find(id);
      if (g !== null) await r.suggestionGroups.update({ ...g, embedding: [...vec] });
    }
    if (final === null || vector === null) return NOT_ANALYZED;
    const suggestion = await r.suggestions.find(input.suggestionId);
    const own = suggestion === null ? null : await r.suggestionGroups.find(input.groupId);
    if (suggestion === null || suggestion.userId !== input.userId || own === null || suggestion.groupId !== input.groupId) return NOT_ANALYZED;
    const now = deps.clock.nowIsoTimestamp();
    const target = final.groupId === null ? null : await r.suggestionGroups.find(final.groupId);
    if (target !== null && target.mergedInto === null) {
      // Misma peticion que un grupo existente: la sugerencia se une a el (la demanda se deriva de usuarios distintos) y su grupo propio, ya sin autores, se borra completo.
      await r.suggestions.moveToGroup(suggestion.id, target.id);
      await reconcileSuggestionGroups(r, [own.id]);
      return { outcome: 'ANALYZED', category: final.category };
    }
    await r.suggestionGroups.update({ ...own, category: final.category, title: final.title ?? own.title, embedding: [...vector], classificationStatus: 'DONE', updatedAt: now });
    return { outcome: 'ANALYZED', category: final.category };
  });
}
