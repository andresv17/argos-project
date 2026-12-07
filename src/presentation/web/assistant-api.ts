/**
 * Cliente HTTP del asistente de IA del dueño (022, Bloque E, #27; contrato `ai-assistant` 0.1.0): estado, consentimiento (leer, aceptar y retirar) y pregunta sobre UNA mascota. `fetch` propio (como
 * `scene-api.ts`): el cliente tipado de la SPA no declara estas rutas. Las formas se declaran aquí por la regla de capas de la presentación. `X-Argos-Request` en toda petición (INV-AUTH-007). Del error
 * solo se conserva el `code` (y `scope` en el 429 de cuota): nunca el detalle del servidor. NADA se guarda: ni la pregunta ni la respuesta pasan por el almacenamiento del navegador (INV-022-007).
 *
 * @implements REQ-IAD22-001, REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-007, REQ-IAD22-012, REQ-IAD22-013, INV-022-007, INV-AUTH-007
 */
import { notifyActivity } from './activity.ts';

export interface AssistantStatusData {
  readonly enabled: boolean;
  readonly consentRequired: boolean;
  readonly noticeVersion: string;
  readonly quota: { readonly dailyLimit: number; readonly remaining: number; readonly resetsAt: string };
  readonly globalCapReached: boolean;
  readonly limits: { readonly maxQuestionChars: number; readonly maxOutputTokens: number; readonly maxTurns: number };
}
export interface AssistantConsentData {
  readonly purpose: 'ASSISTANT';
  readonly noticeVersion: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
}
export interface AssistantAnswerData {
  readonly answer: string;
  readonly refused: boolean;
  readonly remainingQuota: number;
}
export interface AssistantTurnBody {
  readonly question: string;
  readonly answer: string;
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
  getConsent(): Promise<AssistantConsentData>;
  grantConsent(noticeVersion: string): Promise<AssistantConsentData>;
  /** Retira el consentimiento del aviso (decisión 8 de Neo: en el propio panel). Contrato `ai-assistant` 0.2.0 (DRAFT): `POST /api/assistant/consent/withdraw`; el servidor aún no lo implementa. */
  withdrawConsent(noticeVersion: string): Promise<AssistantConsentData>;
  /** Un turno sobre UNA mascota; `turns` viaja solo si hay (memoria del cliente, REQ-IAD22-014). */
  ask(petId: string, question: string, turns: readonly AssistantTurnBody[]): Promise<AssistantAnswerData>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

function parseStatus(raw: unknown): AssistantStatusData | null {
  if (!isRecord(raw) || typeof raw['enabled'] !== 'boolean' || typeof raw['consentRequired'] !== 'boolean' || typeof raw['noticeVersion'] !== 'string' || typeof raw['globalCapReached'] !== 'boolean') return null;
  const q = raw['quota'];
  const l = raw['limits'];
  if (!isRecord(q) || !isCount(q['dailyLimit']) || !isCount(q['remaining']) || typeof q['resetsAt'] !== 'string') return null;
  if (!isRecord(l) || !isCount(l['maxQuestionChars']) || !isCount(l['maxOutputTokens']) || !isCount(l['maxTurns'])) return null;
  return {
    enabled: raw['enabled'],
    consentRequired: raw['consentRequired'],
    noticeVersion: raw['noticeVersion'],
    quota: { dailyLimit: q['dailyLimit'], remaining: q['remaining'], resetsAt: q['resetsAt'] },
    globalCapReached: raw['globalCapReached'],
    limits: { maxQuestionChars: l['maxQuestionChars'], maxOutputTokens: l['maxOutputTokens'], maxTurns: l['maxTurns'] },
  };
}
function parseConsent(raw: unknown): AssistantConsentData | null {
  if (!isRecord(raw) || raw['purpose'] !== 'ASSISTANT' || typeof raw['noticeVersion'] !== 'string' || typeof raw['granted'] !== 'boolean') return null;
  const at = raw['grantedAt'];
  if (at !== null && typeof at !== 'string') return null;
  return { purpose: 'ASSISTANT', noticeVersion: raw['noticeVersion'], granted: raw['granted'], grantedAt: at };
}
function parseAnswer(raw: unknown): AssistantAnswerData | null {
  if (!isRecord(raw) || typeof raw['answer'] !== 'string' || typeof raw['refused'] !== 'boolean' || !isCount(raw['remainingQuota'])) return null;
  return { answer: raw['answer'], refused: raw['refused'], remainingQuota: raw['remainingQuota'] };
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
    async getConsent() {
      return read(await send('/assistant/consent', 'GET'), parseConsent);
    },
    async grantConsent(noticeVersion) {
      return read(await send('/assistant/consent', 'POST', { noticeVersion }), parseConsent);
    },
    async withdrawConsent(noticeVersion) {
      return read(await send('/assistant/consent/withdraw', 'POST', { noticeVersion }), parseConsent);
    },
    async ask(petId, question, turns) {
      return read(await send(`/pets/${encodeURIComponent(petId)}/assistant`, 'POST', turns.length === 0 ? { question } : { question, turns }), parseAnswer);
    },
  };
}
