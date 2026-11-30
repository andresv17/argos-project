/**
 * Fuente promocional de una visita (feature 015, Bloque G, T2094; REQ-PUB15-003, REQ-PUB15-004, Q15-13, D-G1). PURO: sin E/S ni reloj.
 * - Lista blanca vigente = clave `public.promo_sources` (hasta 20 fuentes distintas); `OTRAS` está reservada: no se configura ni se ofrece para QR.
 * - Una fuente fuera de la lista (inválida o retirada) cuenta en `OTRAS` y su valor crudo NUNCA se guarda ni se devuelve (INV-PUB15-001).
 * - Filas de «visitas por fuente»: una por fuente configurada (en el orden de la lista, con total 0), luego las históricas retiradas con visitas (alfabético) y `OTRAS` solo con visitas; máximo 200.
 *
 * @implements REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001
 */
import { PROMO_OTHERS_BUCKET } from './feature-015-limits.ts';

export const PROMO_VISITS_MAX_ROWS = 200;

export interface PromoSourceTotal {
  readonly src: string;
  readonly total: number;
}

/** Fuente a contar: la propia si está en la lista blanca; si no, la cubeta `OTRAS`. */
export const classifyPromoSource = (raw: string, allowed: readonly string[]): string => (allowed.includes(raw) ? raw : PROMO_OTHERS_BUCKET);

/** Totales por fuente en el orden del contrato (`VisitsBySource.rows`). */
export function promoVisitRows(rows: readonly { readonly src: string; readonly count: number }[], configured: readonly string[]): PromoSourceTotal[] {
  const totals = new Map<string, number>();
  for (const row of rows) totals.set(row.src, (totals.get(row.src) ?? 0) + row.count);
  const listed = configured.map((src) => ({ src, total: totals.get(src) ?? 0 }));
  const retired = [...totals.entries()]
    .filter(([src, total]) => total > 0 && src !== PROMO_OTHERS_BUCKET && !configured.includes(src))
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([src, total]) => ({ src, total }));
  const others = totals.get(PROMO_OTHERS_BUCKET) ?? 0;
  return [...listed, ...retired, ...(others > 0 ? [{ src: PROMO_OTHERS_BUCKET, total: others }] : [])].slice(0, PROMO_VISITS_MAX_ROWS);
}
