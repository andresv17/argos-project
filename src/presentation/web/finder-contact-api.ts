/**
 * Cliente HTTP del contacto del lector del QR (Feature 023, Bloque G, T3656, [GH:#141]; `emergency-finder-contact` 0.2.0 APPROVED).
 * - Envio PUBLICO `POST /api/emergency/{token}/finder-contact`: sin cookie, sin referente, sin cache; el token solo vive en la ruta. 202 / 404 uniforme / 413-422 / 429 (ERR-RATE-LIMITED, tambien el tope diario).
 * - Vista del titular: `GET /pets/{petId}/finder-contacts` (envoltorio `{contacts}`), `POST .../{contactId}/read` (idempotente) y `DELETE .../{contactId}` (definitivo). Sesion y `X-Argos-Request`.
 * Nada del contenido del lector se registra ni se refleja en los errores.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-002, REQ-QRC23-005, INV-023-005, SC-023-007
 */
import { notifyActivity } from './activity.ts';

export interface FinderContactBody {
  readonly displayName: string;
  readonly contact: string;
  readonly note?: string;
}

export type FinderSendResult =
  | { readonly kind: 'OK' }
  | { readonly kind: 'NOT_FOUND' }
  | { readonly kind: 'INVALID'; readonly field: 'displayName' | 'contact' | 'note' | null }
  | { readonly kind: 'RATE_LIMITED' }
  | { readonly kind: 'ERROR' };

export type FinderContactSender = (token: string, body: FinderContactBody) => Promise<FinderSendResult>;

export async function sendFinderContact(token: string, body: FinderContactBody, fetchImpl: typeof fetch = (...args) => fetch(...args)): Promise<FinderSendResult> {
  let response: Response;
  try {
    response = await fetchImpl(`/api/emergency/${encodeURIComponent(token)}/finder-contact`, {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    return { kind: 'ERROR' };
  }
  if (response.status === 202) return { kind: 'OK' };
  if (response.status === 404) return { kind: 'NOT_FOUND' };
  if (response.status === 429) return { kind: 'RATE_LIMITED' };
  if (response.status === 422) {
    let field: 'displayName' | 'contact' | 'note' | null = null;
    try {
      const problem = (await response.json()) as { field?: unknown; errors?: unknown };
      const candidate = typeof problem.field === 'string' ? problem.field : null;
      if (candidate === 'displayName' || candidate === 'contact' || candidate === 'note') field = candidate;
    } catch {
      // cuerpo no JSON: error generico del formulario
    }
    return { kind: 'INVALID', field };
  }
  return { kind: 'ERROR' };
}

export interface FinderContactItem {
  readonly id: string;
  readonly displayName: string;
  readonly contact: string;
  readonly note?: string;
  readonly createdAt: string;
  readonly readAt: string | null;
}

export class FinderContactsApiError extends Error {
  constructor(public readonly status: number) {
    super(`finder-contacts ${status}`);
    this.name = 'FinderContactsApiError';
  }
}

export interface FinderContactsApi {
  list(petId: string): Promise<readonly FinderContactItem[]>;
  markRead(petId: string, contactId: string): Promise<{ readonly id: string; readonly readAt: string }>;
  remove(petId: string, contactId: string): Promise<void>;
}

export function createFinderContactsApi(fetchImpl: typeof fetch = (...args) => fetch(...args), baseUrl = '/api'): FinderContactsApi {
  async function send(path: string, method: string): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(`${baseUrl}${path}`, { method, headers: { 'X-Argos-Request': '1', ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: '{}' } : {}) });
    } catch {
      throw new FinderContactsApiError(0);
    }
    if (!response.ok) throw new FinderContactsApiError(response.status);
    notifyActivity();
    return response;
  }
  const base = (petId: string): string => `/pets/${encodeURIComponent(petId)}/finder-contacts`;
  return {
    async list(petId) {
      const body = (await (await send(base(petId), 'GET')).json()) as { contacts?: readonly FinderContactItem[] };
      return Array.isArray(body.contacts) ? body.contacts : [];
    },
    async markRead(petId, contactId) {
      return (await (await send(`${base(petId)}/${encodeURIComponent(contactId)}/read`, 'POST')).json()) as { id: string; readAt: string };
    },
    async remove(petId, contactId) {
      await send(`${base(petId)}/${encodeURIComponent(contactId)}`, 'DELETE');
    },
  };
}
