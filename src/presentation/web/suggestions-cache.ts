/**
 * Caché en memoria de sesión de «Deja tu sugerencia» (023, Bloque K, T3731; REQ-SUG23-001, REQ-SUG23-002, REQ-SUG23-003, REQ-SUG23-004, REQ-SUG23-005, INV-023-008, EDGE-023-013, EDGE-023-016).
 * Reutiliza `swr-cache` (solo memoria del módulo: ni `localStorage`, ni `sessionStorage`, ni IndexedDB, ni Cache API, ni cookies). Al volver a la pestaña la pantalla pinta al instante el último estado
 * conocido (configuración, consentimiento, «Tus sugerencias» y zona pública) y refresca en segundo plano sin bloquear. La clave es usuario + recurso; `bindSessionToCache` la vacía al cerrar sesión o
 * cambiar de cuenta y la época descarta toda lectura en vuelo anterior. El borrador de la caja NO se guarda aquí: vive en el estado del componente y se descarta al salir.
 * Con la función apagada (404 uniforme) se descarta lo del usuario y no se pinta nada desde la caché.
 *
 * @implements REQ-SUG23-001, REQ-SUG23-002, REQ-SUG23-003, REQ-SUG23-004, REQ-SUG23-005, INV-023-008, EDGE-023-013, EDGE-023-016, SC-023-011
 */
import { SuggestionsApiError, SUGGESTIONS_DISABLED_CODE } from './suggestions-api.ts';
import type { MySuggestionData, RoadmapItemData, SuggestionsApi, SuggestionsConfigData } from './suggestions-api.ts';
import { swrRead, type SwrCache } from './swr-cache.ts';

export const SUGGESTIONS_RESOURCES = {
  config: '/api/suggestions/config',
  consent: '/api/suggestions/consent',
  mine: '/api/suggestions/mine',
  roadmap: '/api/suggestions/roadmap',
} as const;

export interface SuggestionsSnapshot {
  readonly config?: SuggestionsConfigData;
  readonly granted?: boolean;
  readonly mine?: readonly MySuggestionData[];
  readonly roadmap?: readonly RoadmapItemData[];
}

/** Lo último que se conoce en memoria para este usuario (vacío si no hay usuario o es la primera visita). */
export function readSuggestionsSnapshot(cache: SwrCache, userId: string | null): SuggestionsSnapshot {
  if (userId === null) return {};
  const config = cache.get<SuggestionsConfigData>(userId, SUGGESTIONS_RESOURCES.config);
  const consent = cache.get<{ readonly granted: boolean }>(userId, SUGGESTIONS_RESOURCES.consent);
  const mine = cache.get<readonly MySuggestionData[]>(userId, SUGGESTIONS_RESOURCES.mine);
  const roadmap = cache.get<readonly RoadmapItemData[]>(userId, SUGGESTIONS_RESOURCES.roadmap);
  return {
    ...(config === undefined ? {} : { config }),
    ...(consent === undefined ? {} : { granted: consent.granted }),
    ...(mine === undefined ? {} : { mine }),
    ...(roadmap === undefined ? {} : { roadmap }),
  };
}

/** Tras enviar, aceptar el aviso o borrar, lo guardado deja de ser válido: se descarta lo del usuario y se descartan las lecturas en vuelo anteriores (época). */
export function discardSuggestionsCache(cache: SwrCache, userId: string | null): void {
  if (userId !== null) cache.invalidate(userId);
}

export function isSuggestionsDisabled(error: unknown): boolean {
  return error instanceof SuggestionsApiError && error.code === SUGGESTIONS_DISABLED_CODE;
}

export interface SuggestionsLoadHandlers {
  readonly onConfig: (value: SuggestionsConfigData, from: 'cache' | 'network') => void;
  readonly onConsent: (granted: boolean) => void;
  readonly onMine: (value: readonly MySuggestionData[]) => void;
  readonly onRoadmap: (value: readonly RoadmapItemData[]) => void;
}

/** Relee «Tus sugerencias» (tras enviar o borrar) por la caché y entrega solo lo fresco; un fallo se devuelve, no se lanza. */
export function refreshMine(args: { readonly api: SuggestionsApi; readonly cache: SwrCache; readonly userId: string | null; readonly onMine: (value: readonly MySuggestionData[]) => void }): ReturnType<typeof swrRead> {
  return swrRead({ cache: args.cache, userId: args.userId, resource: SUGGESTIONS_RESOURCES.mine, fetcher: () => args.api.mine(), onData: args.onMine });
}

/**
 * Lee configuración, consentimiento, propias y zona pública en paralelo con la regla SWR: lo guardado se entrega al instante y siempre se pide lo fresco. Solo la configuración es imprescindible:
 * si falla, se devuelve su error (la pantalla lo muestra solo si aún no hay nada pintado); el resto es complementario y un fallo no tumba la pantalla ni vacía lo pintado. Un 404 uniforme (función
 * apagada) en cualquiera de las cuatro lecturas descarta lo del usuario y se devuelve como error de la configuración.
 */
export async function loadSuggestionsScreen(args: { readonly api: SuggestionsApi; readonly cache: SwrCache; readonly userId: string | null; readonly isCancelled: () => boolean } & SuggestionsLoadHandlers): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: unknown }> {
  const { api, cache, userId, isCancelled } = args;
  const guard = <T>(fn: (value: T) => void) => (value: T): void => {
    if (!isCancelled()) fn(value);
  };
  const results = await Promise.all([
    swrRead({ cache, userId, resource: SUGGESTIONS_RESOURCES.config, fetcher: () => api.config(), onData: (v, from) => guard<SuggestionsConfigData>((c) => args.onConfig(c, from))(v) }),
    swrRead({ cache, userId, resource: SUGGESTIONS_RESOURCES.consent, fetcher: () => api.getConsent(), onData: guard((v) => args.onConsent(v.granted)) }),
    swrRead({ cache, userId, resource: SUGGESTIONS_RESOURCES.mine, fetcher: () => api.mine(), onData: guard(args.onMine) }),
    swrRead({ cache, userId, resource: SUGGESTIONS_RESOURCES.roadmap, fetcher: () => api.roadmap(), onData: guard(args.onRoadmap) }),
  ]);
  for (const result of results) {
    if (!result.ok && isSuggestionsDisabled(result.error)) {
      discardSuggestionsCache(cache, userId);
      return result;
    }
  }
  return results[0];
}
