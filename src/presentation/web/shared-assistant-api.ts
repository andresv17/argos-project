/**
 * Cliente PÚBLICO del asistente del veterinario por enlace (022, Bloque G, #28; contrato `ai-assistant` 0.3.0): `GET /api/shared/{token}/assistant/status` y `POST /api/shared/{token}/assistant`. SIN cookie
 * (`credentials: 'omit'`), SIN `X-Argos-Request` (no hay CSRF en la superficie pública), sin referente y sin caché. Cualquier 404 del status (token inválido, enlace sin autoridad o función apagada) oculta la
 * sección. Nada se guarda: ni la pregunta ni la respuesta pasan por el almacenamiento del navegador; el token solo viaja en la ruta.
 *
 * @implements REQ-VET22-001, REQ-VET22-003, REQ-VET22-004, REQ-VET22-005, INV-022-004
 */
export interface SharedAssistantStatusData {
  readonly noticeVersion: string;
  readonly quota: { readonly dailyLimit: number; readonly remaining: number; readonly resetsAt: string };
  readonly limits: { readonly maxQuestionChars: number; readonly maxTurns: number };
}
export interface SharedAssistantAnswerData {
  readonly answer: string;
  readonly refused: boolean;
  readonly remainingQuota: number;
}
export type SharedAssistantFailure = 'HIDDEN' | 'QUOTA' | 'UNAVAILABLE' | 'INVALID' | 'FAILED';
export type SharedAssistantResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly failure: SharedAssistantFailure };

export interface SharedAssistantApi {
  status(token: string): Promise<SharedAssistantResult<SharedAssistantStatusData>>;
  ask(token: string, question: string, turns: readonly { readonly question: string; readonly answer: string }[]): Promise<SharedAssistantResult<SharedAssistantAnswerData>>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const path = (token: string): string => `/api/shared/${encodeURIComponent(token)}/assistant`;
const BASE_INIT = { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' } as const satisfies RequestInit;

function parseStatus(raw: unknown): SharedAssistantStatusData | null {
  if (!isRecord(raw) || raw['enabled'] !== true || typeof raw['noticeVersion'] !== 'string') return null;
  const q = raw['quota'];
  const l = raw['limits'];
  if (!isRecord(q) || !isRecord(l) || !isCount(q['dailyLimit']) || !isCount(q['remaining']) || typeof q['resetsAt'] !== 'string' || !isCount(l['maxQuestionChars']) || !isCount(l['maxTurns'])) return null;
  return { noticeVersion: raw['noticeVersion'], quota: { dailyLimit: q['dailyLimit'], remaining: q['remaining'], resetsAt: q['resetsAt'] }, limits: { maxQuestionChars: l['maxQuestionChars'], maxTurns: l['maxTurns'] } };
}
function parseAnswer(raw: unknown): SharedAssistantAnswerData | null {
  if (!isRecord(raw) || typeof raw['answer'] !== 'string' || typeof raw['refused'] !== 'boolean' || !isCount(raw['remainingQuota'])) return null;
  return { answer: raw['answer'], refused: raw['refused'], remainingQuota: raw['remainingQuota'] };
}

export function createSharedAssistantApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): SharedAssistantApi {
  return {
    async status(token) {
      try {
        const response = await fetchImpl(`${path(token)}/status`, { ...BASE_INIT, method: 'GET', headers: { Accept: 'application/json' } });
        if (response.status === 404 || response.status === 429) return { ok: false, failure: 'HIDDEN' };
        const value = response.status === 200 ? parseStatus(await response.json()) : null;
        return value === null ? { ok: false, failure: 'FAILED' } : { ok: true, value };
      } catch {
        return { ok: false, failure: 'FAILED' };
      }
    },
    async ask(token, question, turns) {
      try {
        const response = await fetchImpl(path(token), { ...BASE_INIT, method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ question, ...(turns.length === 0 ? {} : { turns }) }) });
        if (response.status === 200) {
          const value = parseAnswer(await response.json());
          return value === null ? { ok: false, failure: 'FAILED' } : { ok: true, value };
        }
        if (response.status === 404) return { ok: false, failure: 'HIDDEN' };
        if (response.status === 429) return { ok: false, failure: 'QUOTA' };
        if (response.status === 503) return { ok: false, failure: 'UNAVAILABLE' };
        if (response.status === 422) return { ok: false, failure: 'INVALID' };
        return { ok: false, failure: 'FAILED' };
      } catch {
        return { ok: false, failure: 'FAILED' };
      }
    },
  };
}
