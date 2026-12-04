/**
 * País de origen para ordenar el selector de indicativo (020, T2795; REQ-LOC20-003, REQ-LOC20-004, INV-020-004, EDGE-020-005). Lee SOLO el valor de la cabecera `CF-IPCountry` de Cloudflare: nunca la dirección
 * IP (ni `request.ip` ni `X-Forwarded-For`). El valor debe ser `^[A-Z]{2}$`; `XX` (desconocido) y `T1` (Tor) se descartan. Módulo puro y sin estado: no registra ni persiste nada.
 *
 * @implements REQ-LOC20-004, INV-020-004, EDGE-020-005
 */
export const COUNTRY_HEADER = 'cf-ipcountry';
const COUNTRY_CODE = /^[A-Z]{2}$/;
const DISCARDED: ReadonlySet<string> = new Set(['XX', 'T1']);

/** `null` si la cabecera falta, viene repetida (arreglo), no tiene la forma o es `XX`/`T1`. */
export function parseCountryHint(header: unknown): string | null {
  if (typeof header !== 'string') return null;
  const value = header.trim();
  return COUNTRY_CODE.test(value) && !DISCARDED.has(value) ? value : null;
}
