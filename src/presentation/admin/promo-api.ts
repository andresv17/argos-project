/**
 * Cliente de /admin para visitas por fuente y QR promocionales (015, Bloque G, T2095; REQ-PUB15-004). `GET /api/admin/promo/visits?from&to` (sin umbral, VR-4) y `POST /api/admin/promo/qr` con `X-Argos-Request`.
 * Cada respuesta se valida en forma y solo se conservan los campos del contrato. `SESSION_LOST`: 401/404 uniforme; `INVALID`: 422; `FAILED`: red, 429, 5xx o forma inesperada.
 *
 * @implements REQ-PUB15-004
 */
export interface VisitRow {
  readonly src: string;
  readonly total: number;
}
export interface PromoQr {
  readonly url: string;
  readonly qrSvg: string;
}
export type PromoOutcome<T> =
  | { readonly kind: 'OK'; readonly value: T }
  | { readonly kind: 'SESSION_LOST' }
  | { readonly kind: 'FORBIDDEN' }
  | { readonly kind: 'INVALID' }
  | { readonly kind: 'FAILED' };

const BASE = '/api/admin/promo';

export function parseVisitRows(body: unknown): readonly VisitRow[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const { rows } = body as { rows?: unknown };
  if (!Array.isArray(rows) || rows.length > 200) return null;
  const out: VisitRow[] = [];
  for (const raw of rows) {
    if (typeof raw !== 'object' || raw === null) return null;
    const { src, total } = raw as Record<string, unknown>;
    if (typeof src !== 'string' || src === '' || src.length > 24 || typeof total !== 'number' || !Number.isInteger(total) || total < 0) return null;
    out.push({ src, total });
  }
  return out;
}

export function parsePromoQr(body: unknown): PromoQr | null {
  if (typeof body !== 'object' || body === null) return null;
  const { url, qrSvg } = body as Record<string, unknown>;
  if (typeof url !== 'string' || url.length < 8 || url.length > 106 || typeof qrSvg !== 'string' || qrSvg.length < 20 || qrSvg.length > 20000) return null;
  return { url, qrSvg };
}

async function call<T>(path: string, init: RequestInit, parse: (body: unknown) => T | null): Promise<PromoOutcome<T>> {
  try {
    const response = await fetch(path, { ...init, credentials: 'same-origin' });
    if (response.status === 200) {
      const value = parse(await response.json());
      return value === null ? { kind: 'FAILED' } : { kind: 'OK', value };
    }
    if (response.status === 401 || response.status === 404) return { kind: 'SESSION_LOST' };
    if (response.status === 403) return { kind: 'FORBIDDEN' };
    if (response.status === 422) return { kind: 'INVALID' };
    return { kind: 'FAILED' };
  } catch {
    return { kind: 'FAILED' };
  }
}

export const fetchVisits = (from: string, to: string): Promise<PromoOutcome<readonly VisitRow[]>> =>
  call(`${BASE}/visits?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`, { method: 'GET', headers: { Accept: 'application/json' } }, parseVisitRows);

export const createPromoQr = (src: string): Promise<PromoOutcome<PromoQr>> =>
  call(`${BASE}/qr`, { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Argos-Request': '1' }, body: JSON.stringify({ src }) }, parsePromoQr);
