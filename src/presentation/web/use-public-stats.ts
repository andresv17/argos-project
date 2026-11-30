/** @implements SC-015-047, EDGE-015-040 */
/**
 * Cifras públicas de confianza para `/login` (015, Bloque G, T2095; REQ-PUB15-002, INV-PUB15-002). Una sola consulta `GET /api/public/stats` sin cookie al montar; solo hay cifras si `owners` y `pets`
 * llegan ambas como enteros (si una es `null`, el bloque se oculta entero). Mientras carga, ante cualquier fallo o bajo el umbral no se muestra nada: ni esqueleto ni mensaje.
 *
 * @implements REQ-PUB15-002, INV-PUB15-002
 */
import { useEffect, useState } from 'react';

export interface PublicStats {
  readonly owners: number;
  readonly pets: number;
}

const STATS_PATH = '/api/public/stats';
const NUMBER_FORMAT = new Intl.NumberFormat('es-CO');

export const formatCount = (value: number): string => NUMBER_FORMAT.format(value);

/** `null` si la forma no es la del contrato o si alguna cifra es `null` (bajo el umbral). */
export function parsePublicStats(body: unknown): PublicStats | null {
  if (typeof body !== 'object' || body === null) return null;
  const { owners, pets } = body as { owners?: unknown; pets?: unknown };
  if (typeof owners !== 'number' || typeof pets !== 'number') return null;
  if (!Number.isInteger(owners) || !Number.isInteger(pets) || owners < 0 || pets < 0) return null;
  return { owners, pets };
}

export async function fetchPublicStats(fetchImpl: typeof fetch = (input, init) => globalThis.fetch(input, init)): Promise<PublicStats | null> {
  try {
    const response = await fetchImpl(STATS_PATH, { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } });
    if (response.status !== 200) return null;
    return parsePublicStats(await response.json());
  } catch {
    return null;
  }
}

export function usePublicStats(): PublicStats | null {
  const [stats, setStats] = useState<PublicStats | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchPublicStats().then((result) => {
      if (alive) setStats(result);
    });
    return () => {
      alive = false;
    };
  }, []);
  return stats;
}
