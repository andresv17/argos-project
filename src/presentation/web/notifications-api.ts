/**
 * Cliente HTTP del centro de notificaciones (Feature 016; `contracts/openapi/notifications.openapi.yaml` 0.1.2). Bloque E (T2254, GH #96): solo `GET`/`PUT /api/notifications/preferences`. Se usa `fetch` propio (como
 * `media-api.ts`) porque el cliente tipado de la SPA se genera del OpenAPI de la 002. `X-Argos-Request: 1` va en TODA petición (INV-AUTH-007). Los errores llegan como `NotificationApiError` con el `code` del
 * catálogo (o `ERR-INTERNAL-UNEXPECTED` ante un fallo de red, estado 0) y `Retry-After` en segundos si el servidor lo envió. El Bloque F añade aquí la bandeja y el sondeo.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, INV-AUTH-007, NFR-016-005
 */
import { notifyActivity } from './activity.ts';

/** `NotificationPreferences` del contrato: las tres categorías configurables y `actionRequired` siempre `true` (solo lectura). */
export interface NotificationPreferences {
  readonly caregiver: boolean;
  readonly activity: boolean;
  readonly healthQr: boolean;
  readonly actionRequired: true;
}
/** `NotificationPreferencesUpdate`: las tres claves; `actionRequired` se OMITE (nunca se envía `false`). */
export interface NotificationPreferencesUpdate {
  readonly caregiver: boolean;
  readonly activity: boolean;
  readonly healthQr: boolean;
}

export const NOTIFICATION_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

/** Error de la API de notificaciones: `code` del catálogo, estado HTTP (0 sin respuesta) y `Retry-After` en segundos (`null` si no vino o no es un entero). */
export class NotificationApiError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    public readonly retryAfterSeconds: number | null = null,
  ) {
    super(code);
    this.name = 'NotificationApiError';
  }
}

export interface NotificationPreferencesApi {
  get(): Promise<NotificationPreferences>;
  put(update: NotificationPreferencesUpdate): Promise<NotificationPreferences>;
}

const PREFERENCES_PATH = '/api/notifications/preferences';

export function createNotificationPreferencesApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): NotificationPreferencesApi {
  async function send(method: 'GET' | 'PUT', body?: NotificationPreferencesUpdate): Promise<NotificationPreferences> {
    let response: Response;
    try {
      response = await fetchImpl(PREFERENCES_PATH, {
        method,
        headers: { 'X-Argos-Request': '1', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new NotificationApiError(NOTIFICATION_UNEXPECTED_CODE, 0);
    }
    if (!response.ok) {
      let code = NOTIFICATION_UNEXPECTED_CODE;
      try {
        const problem = (await response.json()) as { code?: unknown };
        if (typeof problem.code === 'string') code = problem.code;
      } catch {
        // Cuerpo no JSON (error del transporte): se informa como inesperado con el estado HTTP real.
      }
      const retry = Number(response.headers.get('retry-after'));
      throw new NotificationApiError(code, response.status, Number.isInteger(retry) && retry >= 0 && response.headers.has('retry-after') ? retry : null);
    }
    notifyActivity();
    try {
      return (await response.json()) as NotificationPreferences;
    } catch {
      throw new NotificationApiError(NOTIFICATION_UNEXPECTED_CODE, response.status);
    }
  }
  return {
    get: () => send('GET'),
    put: (update) => send('PUT', update),
  };
}
