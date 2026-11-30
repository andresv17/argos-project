/**
 * Claves de catálogo del Bloque G (feature 015, T2093; D-G1 = SÍ de Neo; REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004; INV-CFG9-003). PURO: sin E/S ni reloj.
 * - `public.stats_threshold`: entero canónico `^[1-9][0-9]{1,4}$` en 10..10000 (defecto 50).
 * - `public.promo_sources`: texto canónico `src1,src2,…` (sin espacios, minúsculas, fuentes `^[a-z0-9_-]{1,24}$` distintas, 1..20, `otras` reservada, máx. 499 caracteres).
 * Sin siembra: fila ausente, ilegible o fuera de rango = defecto del código.
 *
 * @implements REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-CFG9-003
 */
import {
  PROMO_OTHERS_BUCKET,
  PROMO_SOURCES_DEFAULT,
  PROMO_SRC_MAX_DISTINCT,
  PROMO_SRC_MAX_LENGTH,
  PUBLIC_STATS_THRESHOLD_DEFAULT,
  PUBLIC_STATS_THRESHOLD_MAX,
  PUBLIC_STATS_THRESHOLD_MIN,
} from './feature-015-limits.ts';

export const PUBLIC_STATS_THRESHOLD_KEY = 'public.stats_threshold' as const;
export const PROMO_SOURCES_KEY = 'public.promo_sources' as const;
/** Largo máximo del texto canónico de la lista (20 fuentes de 24 + 19 comas = 499). */
export const PROMO_SOURCES_MAX_LENGTH = PROMO_SRC_MAX_DISTINCT * PROMO_SRC_MAX_LENGTH + (PROMO_SRC_MAX_DISTINCT - 1);

const THRESHOLD_TEXT = /^[1-9][0-9]{1,4}$/;
const SOURCE_FORMAT = new RegExp(`^[a-z0-9_-]{1,${PROMO_SRC_MAX_LENGTH}}$`);

/** Umbral entero si `raw` es el texto canónico exacto dentro del rango; si no, `null`. */
export function parsePublicStatsThreshold(raw: string): number | null {
  if (!THRESHOLD_TEXT.test(raw)) return null;
  const value = Number(raw);
  return value >= PUBLIC_STATS_THRESHOLD_MIN && value <= PUBLIC_STATS_THRESHOLD_MAX ? value : null;
}

/** Lista de fuentes si `raw` es el texto canónico exacto (formato, distintas, 1..20, `otras` reservada); si no, `null`. */
export function parsePromoSources(raw: string): readonly string[] | null {
  if (raw.length < 1 || raw.length > PROMO_SOURCES_MAX_LENGTH) return null;
  const sources = raw.split(',');
  if (sources.length > PROMO_SRC_MAX_DISTINCT) return null;
  if (!sources.every((source) => SOURCE_FORMAT.test(source) && source !== PROMO_OTHERS_BUCKET.toLowerCase())) return null;
  return new Set(sources).size === sources.length ? sources : null;
}

/** Umbral efectivo: fila ausente, ilegible o fuera de rango = defecto (INV-CFG9-003). */
export const effectivePublicStatsThreshold = (raw: string | null): number => (raw === null ? null : parsePublicStatsThreshold(raw)) ?? PUBLIC_STATS_THRESHOLD_DEFAULT;

/** Lista blanca efectiva: fila ausente o ilegible = defecto del código. */
export const effectivePromoSources = (raw: string | null): readonly string[] => (raw === null ? null : parsePromoSources(raw)) ?? (PROMO_SOURCES_DEFAULT.split(',') as readonly string[]);
