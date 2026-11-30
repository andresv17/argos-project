/**
 * Cifras públicas de confianza (feature 015, Bloque G, T2094; REQ-PUB15-002, INV-PUB15-002, Q15-12, VR-1). PURO: sin E/S ni reloj.
 * - El umbral se compara sobre el conteo BRUTO de cada métrica por separado; bajo el umbral la métrica es `null`.
 * - Sobre el umbral, el valor se redondea A LA BAJA con paso 10 (`floor(bruto / 10) * 10`); el redondeo nunca convierte un valor válido en `null`.
 * Esta función es lo único que ve el bruto: lo que se guarda en la caché y se responde es su resultado.
 *
 * @implements REQ-PUB15-002, INV-PUB15-002
 */
import { PUBLIC_STATS_ROUNDING_STEP } from './feature-015-limits.ts';

export interface PublicStatsView {
  readonly owners: number | null;
  readonly pets: number | null;
}

export interface RawPublicCounts {
  readonly owners: number;
  readonly pets: number;
}

/** Valor público de una métrica: `null` bajo el umbral (comparado sobre el bruto); si no, redondeo a la baja de paso 10. */
export const publicMetricOf = (raw: number, threshold: number): number | null => (raw >= threshold ? Math.floor(raw / PUBLIC_STATS_ROUNDING_STEP) * PUBLIC_STATS_ROUNDING_STEP : null);

/** Respuesta ya filtrada de `getPublicStats`: solo dos claves, sin el bruto. */
export const toPublicStats = (raw: RawPublicCounts, threshold: number): PublicStatsView => ({ owners: publicMetricOf(raw.owners, threshold), pets: publicMetricOf(raw.pets, threshold) });
