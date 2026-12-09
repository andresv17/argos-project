/**
 * Cliente HTTP de Sugerencias del portal (022, Bloque F, #34, T3315; contrato `suggestions` 0.1.0/0.2.0): configuración, envío, mis sugerencias, consentimiento de proveedor (leer, aceptar, retirar) y
 * zona pública «En esto estamos trabajando». `fetch` propio (como `assistant-api.ts`): el cliente tipado de la SPA no declara estas rutas. `X-Argos-Request` en toda petición (INV-AUTH-007).
 * Función apagada = 404 uniforme (`code = SUGGESTIONS_DISABLED_CODE`): la interfaz oculta la sección por completo. Del error solo se conserva el `code` y, en los 429, `limit` y `resetsAt`:
 * nunca el detalle del servidor. NADA se guarda en el navegador: ni el texto ni las URLs firmadas de las fotos (se piden en cada visita; vencen).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, INV-AUTH-007
 */
import { notifyActivity } from './activity.ts';

export const SUGGESTIONS_DISABLED_CODE = 'SUGGESTIONS-DISABLED';
export const SUGGESTIONS_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

export interface SuggestionsConfigData {
  readonly headerText: string;
  readonly headerPhotoUrl: string | null;
  readonly textMaxChars: number;
  readonly dailyLimit: number;
  readonly dailyRemaining: number;
  readonly pendingCap: number;
  readonly pendingRemaining: number;
  readonly resetsAt: string;
  readonly noticeVersion: string;
}
export interface SuggestionSentData {
  readonly id: string;
  readonly createdAt: string;
  readonly operator: { readonly name: string; readonly photoUrl: string | null; readonly message: string };
  readonly analysis: 'ANALYZED' | 'NOT_ANALYZED';
  /** Solo con `ANALYZED` (campo opcional aditivo): categoria elegida por la IA; se pinta como texto. */
  readonly category?: string | null;
  readonly dailyRemaining: number;
  readonly pendingRemaining: number;
}
export interface SuggestionsConsentData {
  readonly purpose: 'SUGGESTIONS';
  readonly noticeVersion: string;
  readonly granted: boolean;
  readonly grantedAt: string | null;
}
export interface MySuggestionData {
  readonly id: string;
  readonly text: string;
  readonly createdAt: string;
  readonly status: string;
}
export interface RoadmapItemData {
  readonly publicTitle: string;
  /** Descripcion curada por el administrador (0.4.0); solo texto, ausente si no hay. */
  readonly publicDescription?: string;
  readonly category: string;
  readonly status: 'Planned' | 'In Progress';
}

export class SuggestionsApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly limit?: number,
    public readonly resetsAt?: string,
  ) {
    super(code);
    this.name = 'SuggestionsApiError';
  }
}

export interface SuggestionsApi {
  config(): Promise<SuggestionsConfigData>;
  send(text: string): Promise<SuggestionSentData>;
  getConsent(): Promise<SuggestionsConsentData>;
  grantConsent(noticeVersion: string): Promise<SuggestionsConsentData>;
  withdrawConsent(noticeVersion: string): Promise<SuggestionsConsentData>;
  /** Mis sugerencias (primera página, las más recientes): texto, fecha y estado del grupo efectivo. */
  mine(): Promise<readonly MySuggestionData[]>;
  roadmap(): Promise<readonly RoadmapItemData[]>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const urlOrNull = (v: unknown): string | null | undefined => (v === null ? null : typeof v === 'string' ? v : undefined);

function parseConfig(raw: unknown): SuggestionsConfigData | null {
  if (!isRecord(raw)) return null;
  const photo = urlOrNull(raw['headerPhotoUrl']);
  if (typeof raw['headerText'] !== 'string' || photo === undefined || !isCount(raw['textMaxChars']) || !isCount(raw['dailyLimit']) || !isCount(raw['dailyRemaining'])) return null;
  if (!isCount(raw['pendingCap']) || !isCount(raw['pendingRemaining']) || typeof raw['resetsAt'] !== 'string' || typeof raw['noticeVersion'] !== 'string') return null;
  return { headerText: raw['headerText'], headerPhotoUrl: photo, textMaxChars: raw['textMaxChars'], dailyLimit: raw['dailyLimit'], dailyRemaining: raw['dailyRemaining'], pendingCap: raw['pendingCap'], pendingRemaining: raw['pendingRemaining'], resetsAt: raw['resetsAt'], noticeVersion: raw['noticeVersion'] };
}
function parseSent(raw: unknown): SuggestionSentData | null {
  if (!isRecord(raw) || typeof raw['id'] !== 'string' || typeof raw['createdAt'] !== 'string' || !isRecord(raw['operator'])) return null;
  const op = raw['operator'];
  const photo = urlOrNull(op['photoUrl']);
  if (typeof op['name'] !== 'string' || typeof op['message'] !== 'string' || photo === undefined) return null;
  if ((raw['analysis'] !== 'ANALYZED' && raw['analysis'] !== 'NOT_ANALYZED') || !isCount(raw['dailyRemaining']) || !isCount(raw['pendingRemaining'])) return null;
  return { id: raw['id'], createdAt: raw['createdAt'], operator: { name: op['name'], photoUrl: photo, message: op['message'] }, analysis: raw['analysis'], category: raw['analysis'] === 'ANALYZED' && typeof raw['category'] === 'string' && raw['category'].length > 0 && raw['category'].length <= 40 ? raw['category'] : null, dailyRemaining: raw['dailyRemaining'], pendingRemaining: raw['pendingRemaining'] };
}
function parseConsent(raw: unknown): SuggestionsConsentData | null {
  if (!isRecord(raw) || raw['purpose'] !== 'SUGGESTIONS' || typeof raw['noticeVersion'] !== 'string' || typeof raw['granted'] !== 'boolean') return null;
  const at = raw['grantedAt'];
  if (at !== null && typeof at !== 'string') return null;
  return { purpose: 'SUGGESTIONS', noticeVersion: raw['noticeVersion'], granted: raw['granted'], grantedAt: at };
}
function parseMine(raw: unknown): readonly MySuggestionData[] | null {
  if (!isRecord(raw) || !Array.isArray(raw['items'])) return null;
  const items: MySuggestionData[] = [];
  for (const item of raw['items']) {
    if (!isRecord(item) || typeof item['id'] !== 'string' || typeof item['text'] !== 'string' || typeof item['createdAt'] !== 'string' || typeof item['status'] !== 'string') return null;
    items.push({ id: item['id'], text: item['text'], createdAt: item['createdAt'], status: item['status'] });
  }
  return items;
}
function parseRoadmap(raw: unknown): readonly RoadmapItemData[] | null {
  if (!isRecord(raw) || !Array.isArray(raw['items'])) return null;
  const items: RoadmapItemData[] = [];
  for (const item of raw['items']) {
    if (!isRecord(item) || typeof item['publicTitle'] !== 'string' || typeof item['category'] !== 'string' || (item['status'] !== 'Planned' && item['status'] !== 'In Progress')) return null;
    const description = item['publicDescription'];
    items.push({ publicTitle: item['publicTitle'], ...(typeof description === 'string' && description.length > 0 && description.length <= 300 ? { publicDescription: description } : {}), category: item['category'], status: item['status'] });
  }
  return items;
}

export function createSuggestionsApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): SuggestionsApi {
  async function send(path: string, method: string, body?: unknown): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new SuggestionsApiError(SUGGESTIONS_UNEXPECTED_CODE, 0);
    }
    if (!response.ok) {
      // 404 sin problema = función apagada (404 uniforme, text/plain): la interfaz oculta la sección.
      if (response.status === 404) throw new SuggestionsApiError(SUGGESTIONS_DISABLED_CODE, 404);
      let code = SUGGESTIONS_UNEXPECTED_CODE;
      let limit: number | undefined;
      let resetsAt: string | undefined;
      try {
        const problem = (await response.json()) as { code?: unknown; limit?: unknown; resetsAt?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
        if (isCount(problem.limit)) limit = problem.limit;
        if (typeof problem.resetsAt === 'string') resetsAt = problem.resetsAt;
      } catch {
        // Cuerpo no JSON: se informa como inesperado con el estado real.
      }
      throw new SuggestionsApiError(code, response.status, limit, resetsAt);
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
    if (value === null) throw new SuggestionsApiError(SUGGESTIONS_UNEXPECTED_CODE, response.status);
    return value;
  }
  return {
    async config() {
      return read(await send('/suggestions/config', 'GET'), parseConfig);
    },
    async send(text) {
      return read(await send('/suggestions', 'POST', { text }), parseSent);
    },
    async getConsent() {
      return read(await send('/suggestions/consent', 'GET'), parseConsent);
    },
    async grantConsent(noticeVersion) {
      return read(await send('/suggestions/consent', 'POST', { noticeVersion }), parseConsent);
    },
    async withdrawConsent(noticeVersion) {
      return read(await send('/suggestions/consent/withdraw', 'POST', { noticeVersion }), parseConsent);
    },
    async mine() {
      return read(await send('/suggestions/mine?limit=10', 'GET'), parseMine);
    },
    async roadmap() {
      return read(await send('/suggestions/roadmap', 'GET'), parseRoadmap);
    },
  };
}
