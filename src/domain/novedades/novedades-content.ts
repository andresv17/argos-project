/**
 * Contenido de las novedades (feature 023, Bloque J, T3712; REQ-NOV23-002): importa `content/novedades.json` de forma estatica (empaquetado por Vite y esbuild; sin fetch, sin API, sin tabla).
 * El Dockerfile copia `content/` antes del build. La version mas reciente debe coincidir con `package.json` (prueba de alineacion, REQ-NOV23-005, EDGE-023-012).
 *
 * @implements REQ-NOV23-002, REQ-NOV23-005, EDGE-023-012, REQ-NOV24-002, REQ-NOV24-003, SC-024-011
 */
import raw from '../../../content/novedades.json';
import type { NovedadEntry } from './novedades.ts';

/** De la mas nueva a la mas antigua. */
export const NOVEDADES: readonly NovedadEntry[] = raw as readonly NovedadEntry[];

/** Ultima version publicada en el contenido (`null` si no hay entradas). */
export const LATEST_NOVEDAD_VERSION: string | null = NOVEDADES[0]?.version ?? null;
