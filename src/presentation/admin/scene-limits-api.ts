/**
 * Cliente del portal /admin para los limites de escenas (feature 017, T2415; `scene-limits.openapi.yaml` 0.1.0): `GET /api/admin/scene-limits` (lista y ETag de toda la lista),
 * `PUT /api/admin/scene-limits/{key}` con `If-Match` y `X-Argos-Request`, y `POST /api/admin/scene-limits/preview` (solo lectura). Cada respuesta se valida en forma y solo se
 * conservan los campos del contrato.
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, SC-017-012, SC-017-015
 */
import { isLimitKey, type LimitItemView, type LimitPreview, type SceneLimitsList } from './scene-limits-view.ts';

export type LimitOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'PRECONDITION' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'COST_CAP'; readonly fits: number | null }
  | { readonly kind: 'FAILED' };

export interface LimitsLoaded {
  readonly list: SceneLimitsList;
  readonly etag: string;
}

const BASE = '/api/admin/scene-limits';
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isIsoOrNull = (v: unknown): v is string | null => v === null || (typeof v === 'string' && !Number.isNaN(Date.parse(v)));

export function parseLimitItem(raw: unknown): LimitItemView | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (!isLimitKey(r.key)) return null;
  const okValue = (v: unknown): v is number | string => isInt(v) || typeof v === 'string';
  if (!okValue(r.value) || !okValue(r.defaultValue)) return null;
  if (typeof r.unit !== 'string' || typeof r.scope !== 'string' || typeof r.description !== 'string' || typeof r.writable !== 'boolean') return null;
  if (!(r.min === null || isInt(r.min)) || !(r.max === null || isInt(r.max))) return null;
  if (!isIsoOrNull(r.lastEditedAt) || !(r.lastEditedBy === null || typeof r.lastEditedBy === 'string')) return null;
  return { key: r.key, value: r.value, defaultValue: r.defaultValue, unit: r.unit, scope: r.scope, description: r.description, min: r.min, max: r.max, lastEditedAt: r.lastEditedAt, lastEditedBy: r.lastEditedBy, writable: r.writable };
}

export function parseLimitsList(body: unknown): SceneLimitsList | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  if (!Array.isArray(b.items) || b.items.length > 12 || !Array.isArray(b.imagesFit) || typeof b.activeModel !== 'string') return null;
  if (!isInt(b.monthSpendMicroUsd) || !isInt(b.monthlyCapMicroUsd)) return null;
  const items: LimitItemView[] = [];
  for (const raw of b.items) {
    const item = parseLimitItem(raw);
    if (item === null) return null;
    items.push(item);
  }
  const imagesFit: { model: string; costMicroUsd: number; fits: number }[] = [];
  for (const raw of b.imagesFit) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { model, costMicroUsd, fits } = raw as Record<string, unknown>;
    if (typeof model !== 'string' || !isInt(costMicroUsd) || !isInt(fits)) return null;
    imagesFit.push({ model, costMicroUsd, fits });
  }
  return { items, imagesFit, activeModel: b.activeModel, monthSpendMicroUsd: b.monthSpendMicroUsd, monthlyCapMicroUsd: b.monthlyCapMicroUsd };
}

export function parseLimitPreview(body: unknown): LimitPreview | null {
  if (typeof body !== 'object' || body === null) return null;
  const b = body as Record<string, unknown>;
  if (typeof b.accepted !== 'boolean' || !isInt(b.fits) || !isInt(b.globalQuotaMax) || !isInt(b.capacityMicroUsd) || !isInt(b.monthlyCapMicroUsd)) return null;
  return { accepted: b.accepted, fits: b.fits, globalQuotaMax: b.globalQuotaMax, capacityMicroUsd: b.capacityMicroUsd, monthlyCapMicroUsd: b.monthlyCapMicroUsd };
}

async function call<T>(path: string, init: RequestInit, parse: (body: unknown, response: Response) => T | null): Promise<LimitOutcome<T>> {
  try {
    const response = await fetch(path, { ...init, credentials: 'same-origin' });
    if (response.status === 200) {
      const value = parse(await response.json(), response);
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    if (response.status === 401 || response.status === 404) return { kind: 'SESSION_LOST' };
    if (response.status === 412) return { kind: 'PRECONDITION' };
    if (response.status === 422) {
      const body = await response.json().then((b: unknown) => (typeof b === 'object' && b !== null ? (b as { code?: unknown; fits?: unknown }) : {}), () => ({}) as { code?: unknown; fits?: unknown });
      if (body.code === 'ERR-ADMIN-SCENE-COST-CAP-EXCEEDED') return { kind: 'COST_CAP', fits: isInt(body.fits) ? body.fits : null };
      return { kind: 'INVALID' };
    }
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

export const fetchSceneLimits = (): Promise<LimitOutcome<LimitsLoaded>> =>
  call(BASE, { method: 'GET', headers: { Accept: 'application/json' } }, (body, response) => {
    const list = parseLimitsList(body);
    const etag = response.headers.get('etag');
    return list === null || etag === null ? null : { list, etag };
  });

export const updateSceneLimit = (key: string, value: number | string, etag: string): Promise<LimitOutcome<LimitItemView>> =>
  call(`${BASE}/${encodeURIComponent(key)}`, { method: 'PUT', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'If-Match': etag, 'X-Argos-Request': '1' }, body: JSON.stringify({ value }) }, (body) => parseLimitItem(body));

export const previewSceneLimit = (key: string, value: number | string): Promise<LimitOutcome<LimitPreview>> =>
  call(`${BASE}/preview`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Argos-Request': '1' }, body: JSON.stringify({ key, value }) }, (body) => parseLimitPreview(body));
