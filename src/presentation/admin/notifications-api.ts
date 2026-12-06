/**
 * Cliente del portal /admin para el estado «leído» persistente de la campana (021, T3161; GH:#139; REQ-ADM21-015, INV-021-014, EDGE-021-033). Habla solo con `/api/admin/notifications/*`
 * (cookie propia `argos_admin_session`, mismo origen): `GET /read-state` (claves leídas del administrador de la sesión) y `PUT /read` (1..200 eventos, con `X-Argos-Request`). El sujeto es
 * SIEMPRE el de la sesión: ni la ruta, ni la consulta ni el cuerpo llevan identificador de administrador. Cada respuesta se valida en forma; sin almacenamiento del navegador.
 *
 * @implements REQ-ADM21-015, INV-021-014
 */
import type { Outcome } from './registrations-api.ts';

export interface ReadEventInput {
  readonly key: string;
  readonly createdAt: string;
}

const BASE = '/api/admin/notifications';
/** Misma forma que `AdminNotificationEventKey` del contrato `admin-notifications`. */
export const EVENT_KEY = /^(?:REGISTRATION|DISPUTE):[A-Za-z0-9_-]+$/;
const MAX_KEY = 80;

export const isEventKey = (key: unknown): key is string => typeof key === 'string' && key.length >= 3 && key.length <= MAX_KEY && EVENT_KEY.test(key);

export function parseReadState(body: unknown): readonly string[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { readKeys } = body as { readKeys?: unknown };
  if (!Array.isArray(readKeys)) return null;
  const keys: string[] = [];
  for (const key of readKeys) {
    if (!isEventKey(key)) return null;
    keys.push(key);
  }
  return keys;
}

export function parseMarked(body: unknown): number | null {
  if (typeof body !== 'object' || body === null) return null;
  const { marked } = body as { marked?: unknown };
  return typeof marked === 'number' && Number.isInteger(marked) && marked >= 0 ? marked : null;
}

async function call<T>(path: string, init: RequestInit, parse: (body: unknown) => T | null): Promise<Outcome<T>> {
  try {
    const response = await fetch(path, { ...init, credentials: 'same-origin' });
    if (response.status === 200) {
      const value = parse(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    // El 404 uniforme (sin sesión de administración o vencida) es sesión perdida; el resto (403 origen, 422, 5xx) es un fallo recuperable.
    return response.status === 404 ? { kind: 'SESSION_LOST' } : { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

export const fetchReadState = (): Promise<Outcome<readonly string[]>> => call(`${BASE}/read-state`, { method: 'GET', headers: { Accept: 'application/json' } }, parseReadState);

export const markEventsRead = (events: readonly ReadEventInput[]): Promise<Outcome<number>> =>
  call(`${BASE}/read`, { method: 'PUT', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Argos-Request': '1' }, body: JSON.stringify({ events }) }, parseMarked);
