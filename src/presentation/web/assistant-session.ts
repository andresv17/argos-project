/**
 * Conversación del asistente de IA en memoria del cliente (022, T3270/T3279; REQ-IAD22-013, REQ-IAD22-014, INV-022-001/002, INV-022-007): estado puro de turnos, borrador y fallo, derivado POR MASCOTA
 * (con otra mascota la conversación se ve vacía aunque el estado aún guarde la anterior: nada cruza), y `askOnce`, que valida la pregunta, pide a UNA mascota (el servidor arma el contexto con el historial guardado, E1) y descarta (`STALE`)
 * la respuesta que llega tras cambiar de mascota. El historial viene del SERVIDOR (`api.history`); aquí solo se muestra en memoria. Nada va al almacenamiento del navegador ni a registros.
 *
 * @implements REQ-IAD22-001, REQ-IAD22-013, REQ-IAD22-014, INV-022-001, INV-022-002, INV-022-007
 */
import { AssistantApiError, type AssistantApi, type AssistantStatusData } from './assistant-api.ts';
import { QUESTION_INVALID_TEXT, askErrorView, validateDraft, type AskErrorView, type AssistantScope, type Turn } from './assistant-view.ts';

export interface Conversation {
  readonly petId: string | null;
  readonly turns: readonly Turn[];
  readonly draft: string;
  readonly failure: AskErrorView | null;
  readonly fieldError: string | null;
}

export const emptyConversation = (petId: string | null): Conversation => ({ petId, turns: [], draft: '', failure: null, fieldError: null });

/** La conversación de la mascota actual: la guardada si es de ella; si no, una vacía (REQ-IAD22-014: nunca viajan turnos de una mascota a otra). */
export const conversationFor = (conv: Conversation, petId: string | null): Conversation => (conv.petId === petId ? conv : emptyConversation(petId));

export type AskOutcome =
  | { readonly kind: 'INVALID'; readonly conv: Conversation }
  /** La mascota cambió mientras se esperaba: el resultado se descarta sin tocar nada. */
  | { readonly kind: 'STALE' }
  | { readonly kind: 'ANSWERED'; readonly conv: Conversation; readonly remaining: number }
  /** `remaining`: 0 con cuota agotada; `null` = la cuota no cambió (el fallo no la gasta). */
  | { readonly kind: 'FAILED'; readonly conv: Conversation; readonly failure: AskErrorView; readonly remaining: number | null };

/** 023 (M1): tras una respuesta, el estado (cupo mensual incluido) se relee del servidor en vez de recalcular su regla en el cliente; si la reconsulta falla devuelve `null` y quien llama conserva el ultimo estado conocido. */
export async function refreshStatus(api: Pick<AssistantApi, 'status'>): Promise<AssistantStatusData | null> {
  try {
    return await api.status();
  } catch {
    return null;
  }
}

export interface AskInput {
  readonly pet: { readonly id: string; readonly name: string };
  readonly scope: AssistantScope;
  /** Conversación de ESTA mascota (usar `conversationFor`), con el borrador a enviar. */
  readonly conv: Conversation;
  readonly dailyLimit: number;
  /** 023 (T3535): limite mensual y su fecha de renovacion para el texto del 429 mensual. */
  readonly monthly?: { readonly limit: number; readonly resetsLabel: string };
  /** 023 (T3618, ai-assistant 0.5.2): periodo de la cuota personal y su fecha de reinicio para el texto del 429 de cupo. */
  readonly window?: { readonly period: import('./assistant-view.ts').QuotaPeriod; readonly resetsLabel: string };
  readonly currentPetId: () => string | null;
}

export async function askOnce(api: AssistantApi, input: AskInput): Promise<AskOutcome> {
  const { pet, scope, dailyLimit, monthly, currentPetId } = input;
  const window = input.window;
  const conv = conversationFor(input.conv, pet.id);
  const check = validateDraft(conv.draft);
  if (!check.ok) return { kind: 'INVALID', conv: { ...conv, fieldError: QUESTION_INVALID_TEXT } };
  try {
    const answer = await api.ask(pet.id, check.question);
    if (currentPetId() !== pet.id) return { kind: 'STALE' };
    return {
      kind: 'ANSWERED',
      conv: { petId: pet.id, turns: [...conv.turns, { question: check.question, answer: answer.turn?.answer ?? answer.answer, refused: answer.turn?.refused ?? answer.refused }], draft: '', failure: null, fieldError: null },
      remaining: answer.remainingQuota,
    };
  } catch (error) {
    if (currentPetId() !== pet.id) return { kind: 'STALE' };
    const err = error instanceof AssistantApiError ? error : new AssistantApiError('ERR-INTERNAL-UNEXPECTED', 0);
    const failure = askErrorView({ code: err.code, status: err.status, ...(err.scope === undefined ? {} : { scope: err.scope }) }, pet.name, scope, dailyLimit, monthly, window);
    const next: Conversation = failure.kind === 'PET_GONE' ? emptyConversation(null) : { ...conv, failure, fieldError: failure.kind === 'QUESTION' ? failure.body : null };
    return { kind: 'FAILED', conv: next, failure, remaining: failure.kind === 'QUOTA' ? 0 : null };
  }
}
