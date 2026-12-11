/**
 * Cliente HTTP del centro de notificaciones (Feature 016; `contracts/openapi/notifications.openapi.yaml` 0.1.2). Bloque E (T2254, GH #96): `GET`/`PUT /api/notifications/preferences`; Bloque F (T2274, GH #87): la bandeja (`createNotificationsApi`). Se usa `fetch` propio (como
 * `media-api.ts`) porque el cliente tipado de la SPA se genera del OpenAPI de la 002. `X-Argos-Request: 1` va en TODA petición (INV-AUTH-007). Los errores llegan como `NotificationApiError` con el `code` del
 * catálogo (o `ERR-INTERNAL-UNEXPECTED` ante un fallo de red, estado 0) y `Retry-After` en segundos si el servidor lo envió. 
 * El sondeo de 60 s envía `X-Argos-Renewal: 1` SOLO en `GET /summary` (contrato 0.1.2, como `media-api.ts`) y entonces NO cuenta como actividad; la carga inicial, la apertura y las acciones van sin la cabecera.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, INV-AUTH-007, INV-AUTH2-002, NFR-016-005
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

const NOTIFICATION_UNEXPECTED_CODE = 'ERR-INTERNAL-UNEXPECTED';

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

/** `NotificationTarget` del contrato (la presentación no importa `generated/v40`): destino enumerado, nunca una URL. */
export type NotificationTarget =
  | { readonly kind: 'SOLICITUDES'; readonly ref: string | null }
  | { readonly kind: 'PET' | 'PET_CARE' | 'PET_RECORDS' | 'PET_ALBUM' | 'PET_QR' | 'HOUSEHOLD'; readonly ref: string }
  | { readonly kind: 'ACCOUNT_NOTIFICATIONS'; readonly ref: null };
/** `NotificationParams` del contrato: solo texto plano, todos opcionales. */
export interface NotificationParams {
  readonly petName?: string;
  readonly actorLabel?: string;
  readonly routineName?: string;
  readonly occurredAt?: string;
}
/** `Notification` del contrato. `type` queda como `string`: un tipo nuevo del servidor se muestra con el texto genérico. */
export interface Notification {
  readonly id: string;
  readonly category: 'ACTION_REQUIRED' | 'CAREGIVER' | 'ACTIVITY' | 'HEALTH_QR';
  readonly type: string;
  readonly target: NotificationTarget;
  readonly params: NotificationParams;
  readonly createdAt: string;
  readonly readAt: string | null;
}
export interface NotificationPage {
  readonly items: readonly Notification[];
  readonly nextCursor: string | null;
}
export interface NotificationSummary {
  readonly unread: number;
  readonly pendingAction: number;
  readonly attention: number;
}
export type NotificationSection = 'pending' | 'recent';

/** Cliente de la bandeja. `markRead` devuelve `'PURGED'` ante `404 ERR-NOT16-NOT-FOUND` (éxito silencioso, EDGE-016-037). */
export interface NotificationsApi {
  /** `renewal: true` es el sondeo de 60 s: envía `X-Argos-Renewal: 1` y NO cuenta como actividad (INV-AUTH2-002). */
  summary(options?: { readonly renewal?: boolean }): Promise<NotificationSummary>;
  list(query: { readonly section: NotificationSection; readonly limit?: number; readonly cursor?: string }): Promise<NotificationPage>;
  markRead(id: string): Promise<'READ' | 'PURGED'>;
  markAllRead(): Promise<{ readonly marked: number }>;
}

export interface NotificationPreferencesApi {
  get(): Promise<NotificationPreferences>;
  put(update: NotificationPreferencesUpdate): Promise<NotificationPreferences>;
}

const PREFERENCES_PATH = '/api/notifications/preferences';
const NOT_FOUND_CODE = 'ERR-NOT16-NOT-FOUND';

/** Una petición JSON de la API de notificaciones; `passive` = no cuenta como actividad (solo el sondeo con `X-Argos-Renewal`). */
async function sendJson<T>(fetchImpl: typeof fetch, method: 'GET' | 'PUT' | 'POST', path: string, options: { readonly body?: unknown; readonly passive?: boolean } = {}): Promise<T> {
  const { body, passive = false } = options;
  let response: Response;
  try {
    response = await fetchImpl(path, {
      method,
      headers: { 'X-Argos-Request': '1', ...(passive ? { 'X-Argos-Renewal': '1' } : {}), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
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
  if (!passive) notifyActivity();
  try {
    return (await response.json()) as T;
  } catch {
    throw new NotificationApiError(NOTIFICATION_UNEXPECTED_CODE, response.status);
  }
}

export function createNotificationPreferencesApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): NotificationPreferencesApi {
  return {
    get: () => sendJson<NotificationPreferences>(fetchImpl, 'GET', PREFERENCES_PATH),
    put: (update) => sendJson<NotificationPreferences>(fetchImpl, 'PUT', PREFERENCES_PATH, { body: update }),
  };
}

/** @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-005, REQ-NOT16-006, INV-AUTH2-002 */
export function createNotificationsApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): NotificationsApi {
  return {
    summary: (options) => sendJson<NotificationSummary>(fetchImpl, 'GET', '/api/notifications/summary', { passive: options?.renewal === true }),
    list: ({ section, limit, cursor }) => {
      const query = new URLSearchParams({ section });
      if (limit !== undefined) query.set('limit', String(limit));
      if (cursor !== undefined) query.set('cursor', cursor);
      return sendJson<NotificationPage>(fetchImpl, 'GET', `/api/notifications?${query.toString()}`);
    },
    async markRead(id) {
      try {
        await sendJson<unknown>(fetchImpl, 'POST', `/api/notifications/${encodeURIComponent(id)}/read`);
        return 'READ';
      } catch (error) {
        if (error instanceof NotificationApiError && error.status === 404 && error.code === NOT_FOUND_CODE) return 'PURGED';
        throw error;
      }
    },
    markAllRead: () => sendJson<{ readonly marked: number }>(fetchImpl, 'POST', '/api/notifications/read-all'),
  };
}

/** Temas del canal de correo (023 R3; `notification-email-preferences` 0.1.0). `ACTIVITY` no existe aquí (Cero Dead UI). */
export type EmailTopic = 'QR_CONTACT_LEFT' | 'QR_SCANNED' | 'ACTION_REQUIRED' | 'HEALTH_REMINDERS' | 'CAREGIVER';
export type EmailStatus = 'VERIFIED' | 'UNVERIFIED' | 'NO_PRIMARY_EMAIL';
export interface NotificationEmailPreferences {
  readonly emailStatus: EmailStatus;
  readonly topics: Readonly<Record<EmailTopic, boolean>>;
}
export interface NotificationEmailPreferencesApi {
  get(): Promise<NotificationEmailPreferences>;
  /** `PUT` parcial e idempotente: solo se envían los temas que cambian. */
  put(topics: Readonly<Partial<Record<EmailTopic, boolean>>>): Promise<NotificationEmailPreferences>;
}

const EMAIL_PREFERENCES_PATH = '/api/notifications/email-preferences';

/** Cliente de «Preferencias de correo» (023 R3, T3754). Sin almacenamiento del navegador; nunca recibe ni muestra correos. */
export function createNotificationEmailPreferencesApi(fetchImpl: typeof fetch = (...args) => fetch(...args)): NotificationEmailPreferencesApi {
  return {
    get: () => sendJson<NotificationEmailPreferences>(fetchImpl, 'GET', EMAIL_PREFERENCES_PATH),
    put: (topics) => sendJson<NotificationEmailPreferences>(fetchImpl, 'PUT', EMAIL_PREFERENCES_PATH, { body: { topics } }),
  };
}
