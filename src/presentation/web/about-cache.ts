/**
 * Caché en memoria de «Acerca de» (022, T3235; GH:#155; REQ-PUL22-004, EDGE-022-002, INV-021-004). Reutiliza `swr-cache` (solo memoria del módulo, sin almacenamiento persistente):
 * la segunda apertura pinta el texto guardado al instante y siempre revalida contra `GET /api/about` (que responde con `ETag` y 304), de modo que una edición hecha desde la consola de gestión se
 * refleja tras la revalidación. La página es pública: la clave es la constante `public` (no hay usuario). `bindSessionToCache` la vacía al cerrar sesión o cambiar de cuenta.
 * La consola de gestión es otra entrada (documento y bundle aparte), así que su memoria nunca comparte este módulo.
 *
 * @implements REQ-PUL22-004, EDGE-022-002, INV-021-004, SC-022-004
 */
import { swrRead, type SwrCache, type SwrResult } from './swr-cache.ts';

export const ABOUT_CACHE_USER = 'public';
export const ABOUT_RESOURCE = '/api/about';

export function readAboutSwr<T>(args: { readonly cache: SwrCache; readonly fetcher: () => Promise<T>; readonly onData: (value: T, from: 'cache' | 'network') => void }): Promise<SwrResult> {
  return swrRead({ cache: args.cache, userId: ABOUT_CACHE_USER, resource: ABOUT_RESOURCE, fetcher: args.fetcher, onData: args.onData });
}
