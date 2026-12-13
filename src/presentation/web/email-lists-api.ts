/**
 * Cliente de las listas de correo y de la baja en un clic (feature 023, Bloque F, R4, T3764; contrato `email-subscriptions` 0.1.0, REQ-INV23-021, REQ-INV23-023). Sin almacenamiento del navegador; nunca recibe ni muestra correos.
 * Las dos llamadas publicas (`validateUnsubscribe`, `unsubscribe`) no tocan la sesion ni la actividad y llevan el token SOLO en el cuerpo JSON (nunca en la URL); las de Mi cuenta son con sesion.
 *
 * @implements REQ-INV23-021, REQ-INV23-023
 */
import { notifyActivity } from './activity.ts';
import type { components } from '../../generated/v46/api/openapi-types.ts';

export const EMAIL_LISTS_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

export class EmailListsApiError extends Error {
  constructor(readonly code: string, readonly status: number) {
    super(`${code}:${status}`);
    this.name = 'EmailListsApiError';
  }
}

export type UnsubscribeTopic = components['schemas']['UnsubscribeTopic'];
export type EmailSubscriptions = components['schemas']['EmailSubscriptions'];

export interface EmailListsApi {
  getSubscriptions(): Promise<EmailSubscriptions>;
  putSubscriptions(novedades: boolean): Promise<EmailSubscriptions>;
  /** Publica: valida el token y devuelve solo el tema; no da de baja. */
  validateUnsubscribe(token: string): Promise<UnsubscribeTopic>;
  /** Publica: baja idempotente (204). */
  unsubscribe(token: string): Promise<void>;
}

async function sendJson<T>(fetchImpl: typeof fetch, method: 'GET' | 'PUT' | 'POST', path: string, options: { readonly body?: unknown; readonly session: boolean }): Promise<T> {
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      headers: { 'X-Argos-Request': '1', ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }),
    });
  } catch {
    throw new EmailListsApiError(EMAIL_LISTS_UNEXPECTED_CODE, 0);
  }
  if (!response.ok) {
    let code = EMAIL_LISTS_UNEXPECTED_CODE;
    try {
      const problem = (await response.json()) as { code?: unknown };
      if (typeof problem.code === 'string') code = problem.code;
    } catch {
      // Cuerpo no JSON: se informa como inesperado con el estado HTTP real.
    }
    throw new EmailListsApiError(code, response.status);
  }
  if (options.session) notifyActivity();
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    throw new EmailListsApiError(EMAIL_LISTS_UNEXPECTED_CODE, response.status);
  }
}

export function createEmailListsApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): EmailListsApi {
  return {
    getSubscriptions: () => sendJson<EmailSubscriptions>(fetchImpl, 'GET', '/api/account/email-subscriptions', { session: true }),
    putSubscriptions: (novedades) => sendJson<EmailSubscriptions>(fetchImpl, 'PUT', '/api/account/email-subscriptions', { body: { lists: { NOVEDADES: novedades } }, session: true }),
    validateUnsubscribe: async (token) => (await sendJson<{ topic: UnsubscribeTopic }>(fetchImpl, 'POST', '/api/email/unsubscribe/validate', { body: { token }, session: false })).topic,
    unsubscribe: (token) => sendJson<void>(fetchImpl, 'POST', '/api/email/unsubscribe', { body: { token }, session: false }),
  };
}
