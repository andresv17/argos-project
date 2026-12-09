/**
 * Cliente HTTP del consentimiento ÚNICO de IA (022, E1; contrato `ai-consent` 0.1.0): `GET /api/ai-consent`, `POST /api/ai-consent` y `POST /api/ai-consent/withdraw`. `fetch` propio con `X-Argos-Request`; del error solo se
 * conserva el `code`. Sin almacenamiento del navegador.
 *
 * @implements REQ-IAD22-020, REQ-IAD22-022, REQ-IAD22-023, INV-AUTH-007
 */
import { notifyActivity } from './activity.ts';
import { AI_NOTICE_VERSION, type AiConsentData } from './ai-consent-view.ts';

export class AiConsentApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code);
    this.name = 'AiConsentApiError';
  }
}

export interface AiConsentApi {
  get(): Promise<AiConsentData>;
  grant(): Promise<AiConsentData>;
  withdraw(): Promise<AiConsentData>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function parse(raw: unknown): AiConsentData | null {
  if (!isRecord(raw) || raw['purpose'] !== 'AI' || typeof raw['noticeVersion'] !== 'string' || typeof raw['granted'] !== 'boolean') return null;
  const at = raw['grantedAt'];
  const eff = raw['effective'];
  if ((at !== null && typeof at !== 'string') || !isRecord(eff) || typeof eff['SCENES'] !== 'boolean' || typeof eff['ASSISTANT'] !== 'boolean' || typeof eff['SUGGESTIONS'] !== 'boolean') return null;
  return { purpose: 'AI', noticeVersion: raw['noticeVersion'], granted: raw['granted'], grantedAt: at, effective: { SCENES: eff['SCENES'], ASSISTANT: eff['ASSISTANT'], SUGGESTIONS: eff['SUGGESTIONS'] } };
}

export function createAiConsentApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): AiConsentApi {
  async function call(path: string, method: 'GET' | 'POST', body?: unknown): Promise<AiConsentData> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, { method, headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    } catch {
      throw new AiConsentApiError('ERR-INTERNAL-UNEXPECTED', 0);
    }
    if (!response.ok) {
      let code = 'ERR-INTERNAL-UNEXPECTED';
      try {
        const problem = (await response.json()) as { code?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
      } catch {
        // Cuerpo no JSON: inesperado con el estado real.
      }
      throw new AiConsentApiError(code, response.status);
    }
    notifyActivity();
    let value: AiConsentData | null = null;
    try {
      value = parse(await response.json());
    } catch {
      value = null;
    }
    if (value === null) throw new AiConsentApiError('ERR-INTERNAL-UNEXPECTED', response.status);
    return value;
  }
  return {
    get: () => call('/ai-consent', 'GET'),
    grant: () => call('/ai-consent', 'POST', { noticeVersion: AI_NOTICE_VERSION }),
    withdraw: () => call('/ai-consent/withdraw', 'POST', { noticeVersion: AI_NOTICE_VERSION }),
  };
}
