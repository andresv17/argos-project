/**
 * Cliente HTTP del asistente de IA del dueño (022, Bloque E, #27; contrato `ai-assistant` 0.1.0 y 0.4.0): estado, pregunta sobre UNA mascota e historial del servidor (`GET`/`DELETE /pets/{petId}/assistant/history`). El consentimiento ya no es de esta pantalla: es el ÚNICO de `ai-consent` (`ai-consent-api.ts`). `fetch` propio (como
 * `scene-api.ts`): el cliente tipado de la SPA no declara estas rutas. Las formas se declaran aquí por la regla de capas de la presentación. `X-Argos-Request` en toda petición (INV-AUTH-007). Del error
 * solo se conserva el `code` (y `scope` en el 429 de cuota): nunca el detalle del servidor. NADA se guarda: ni la pregunta ni la respuesta pasan por el almacenamiento del navegador (INV-022-007).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-012, REQ-IAD22-013, INV-022-007, INV-AUTH-007
 */
import type { components } from '../../generated/v45/api/openapi-types.ts';
import { notifyActivity } from './activity.ts';

/** 023 (T3534/T3824): forma de `GET /assistant/status` tomada de `ai-assistant` 0.5.3 compilado (v45); incluye monthlyQuota, monthlyRemaining, quota.period y globalCapWindow. `limits` se ensancha a `number` porque el contrato los fija como constantes (500/512/6) y el cliente solo los lee del servidor. */
export type AssistantStatusData = Omit<components['schemas']['AssistantStatusDelta'], 'limits' | 'quota' | 'monthlyResetsAt'> & {
  /** `period` es requerido en ai-assistant 0.5.2+ (v45 compilado), pero el cliente tolera servidores anteriores: ausente = DAY. */
  readonly quota: Omit<components['schemas']['AssistantStatusDelta']['quota'], 'period'> & { readonly period?: 'DAY' | 'WEEK' | 'MONTH' };
  /** Inicio del mes siguiente (0.5.2+); ausente en servidores anteriores, y entonces se deriva de `quota.resetsAt`. */
  readonly monthlyResetsAt?: string;
  readonly limits: { readonly maxQuestionChars: number; readonly maxOutputTokens: number; readonly maxTurns: number };
};
export interface AssistantStoredTurnData {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
  readonly refused: boolean;
  readonly createdAt: string;
}
export interface AssistantHistoryData {
  readonly turns: readonly AssistantStoredTurnData[];
  readonly maxTurns: number;
  readonly retentionDays: number;
}
export interface AssistantAnswerData {
  readonly answer: string;
  readonly refused: boolean;
  readonly remainingQuota: number;
  /** Turno guardado en el servidor (0.4.0); ausente si no se guardó. */
  readonly turn?: AssistantStoredTurnData;
}
export const ASSISTANT_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

export class AssistantApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly scope?: 'USER' | 'GLOBAL',
  ) {
    super(code);
    this.name = 'AssistantApiError';
  }
}

export interface AssistantApi {
  status(): Promise<AssistantStatusData>;
  /** Un turno sobre UNA mascota; el servidor arma el contexto con el historial guardado (`turns` está obsoleto y NO se envía, 0.4.0). */
  ask(petId: string, question: string): Promise<AssistantAnswerData>;
  /** Historial guardado del usuario con el asistente sobre esa mascota (del servidor; nunca del navegador). */
  history(petId: string): Promise<AssistantHistoryData>;
  /** «Borrar mi historial» de esa mascota (204, idempotente). */
  clearHistory(petId: string): Promise<void>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function parseStatus(raw: unknown): AssistantStatusData | null {
  if (!isRecord(raw) || typeof raw['enabled'] !== 'boolean' || typeof raw['consentRequired'] !== 'boolean' || typeof raw['noticeVersion'] !== 'string' || typeof raw['globalCapReached'] !== 'boolean') return null;
  const q = raw['quota'];
  const l = raw['limits'];
  if (!isCount(raw['monthlyQuota']) || !isCount(raw['monthlyRemaining'])) return null;
  if (!isRecord(q) || !isCount(q['dailyLimit']) || !isCount(q['remaining']) || typeof q['resetsAt'] !== 'string') return null;
  if (!isRecord(l) || !isCount(l['maxQuestionChars']) || !isCount(l['maxOutputTokens']) || !isCount(l['maxTurns'])) return null;
  return {
    enabled: raw['enabled'],
    consentRequired: raw['consentRequired'],
    noticeVersion: raw['noticeVersion'],
    quota: { dailyLimit: q['dailyLimit'], remaining: q['remaining'], resetsAt: q['resetsAt'], ...(q['period'] === 'DAY' || q['period'] === 'WEEK' || q['period'] === 'MONTH' ? { period: q['period'] } : {}) },
    ...(typeof raw['monthlyResetsAt'] === 'string' ? { monthlyResetsAt: raw['monthlyResetsAt'] } : {}),
    globalCapReached: raw['globalCapReached'],
    ...(raw['globalCapWindow'] === 'DAY' || raw['globalCapWindow'] === 'WEEK' || raw['globalCapWindow'] === 'MONTH' || raw['globalCapWindow'] === null ? { globalCapWindow: raw['globalCapWindow'] } : {}),
    monthlyQuota: raw['monthlyQuota'],
    monthlyRemaining: raw['monthlyRemaining'],
    limits: { maxQuestionChars: l['maxQuestionChars'], maxOutputTokens: l['maxOutputTokens'], maxTurns: l['maxTurns'] },
  };
}
function parseTurn(raw: unknown): AssistantStoredTurnData | null {
  if (!isRecord(raw) || typeof raw['id'] !== 'string' || typeof raw['question'] !== 'string' || typeof raw['answer'] !== 'string' || typeof raw['refused'] !== 'boolean' || typeof raw['createdAt'] !== 'string') return null;
  return { id: raw['id'], question: raw['question'], answer: raw['answer'], refused: raw['refused'], createdAt: raw['createdAt'] };
}
function parseHistory(raw: unknown): AssistantHistoryData | null {
  if (!isRecord(raw) || !Array.isArray(raw['turns']) || !isCount(raw['maxTurns']) || !isCount(raw['retentionDays'])) return null;
  const turns: AssistantStoredTurnData[] = [];
  for (const item of raw['turns']) {
    const turn = parseTurn(item);
    if (turn === null) return null;
    turns.push(turn);
  }
  return { turns, maxTurns: raw['maxTurns'], retentionDays: raw['retentionDays'] };
}
function parseAnswer(raw: unknown): AssistantAnswerData | null {
  if (!isRecord(raw) || typeof raw['answer'] !== 'string' || typeof raw['refused'] !== 'boolean' || !isCount(raw['remainingQuota'])) return null;
  const turn = raw['turn'] === undefined ? null : parseTurn(raw['turn']);
  if (raw['turn'] !== undefined && turn === null) return null;
  return { answer: raw['answer'], refused: raw['refused'], remainingQuota: raw['remainingQuota'], ...(turn === null ? {} : { turn }) };
}

export function createAssistantApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): AssistantApi {
  async function send(path: string, method: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new AssistantApiError(ASSISTANT_UNEXPECTED_CODE, 0);
    }
    if (!response.ok) {
      let code = ASSISTANT_UNEXPECTED_CODE;
      let scope: 'USER' | 'GLOBAL' | undefined;
      try {
        const problem = (await response.json()) as { code?: unknown; scope?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
        if (problem.scope === 'USER' || problem.scope === 'GLOBAL') scope = problem.scope;
      } catch {
        // Cuerpo no JSON: se informa como inesperado con el estado real.
      }
      throw new AssistantApiError(code, response.status, scope);
    }
    notifyActivity();
    return response;
  }
  async function read<T>(response: Response, parse: (raw: unknown) => T | null): Promise<T> {
    let value: T | null = null;
    try {
      value = parse(await response.json());
    } catch {
      value = null;
    }
    if (value === null) throw new AssistantApiError(ASSISTANT_UNEXPECTED_CODE, response.status);
    return value;
  }
  return {
    async status() {
      return read(await send('/assistant/status', 'GET'), parseStatus);
    },
    async ask(petId, question) {
      return read(await send(`/pets/${encodeURIComponent(petId)}/assistant`, 'POST', { question }), parseAnswer);
    },
    async history(petId) {
      return read(await send(`/pets/${encodeURIComponent(petId)}/assistant/history`, 'GET'), parseHistory);
    },
    async clearHistory(petId) {
      await send(`/pets/${encodeURIComponent(petId)}/assistant/history`, 'DELETE');
    },
  };
}
