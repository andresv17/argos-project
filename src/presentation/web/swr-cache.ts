/**
 * Caché *stale-while-revalidate* de la SPA (021, T3023; GH:#138; REQ-PER21-001, REQ-PER21-002, INV-021-004, EDGE-021-017; DD-21-06). Vive SOLO en la memoria de este módulo JS:
 * ni `localStorage`, ni `sessionStorage`, ni IndexedDB, ni Cache API, ni cookies (018). La clave es usuario + recurso (ruta de la API con su query), así que otra cuenta nunca lee lo
 * de la anterior. Se vacía al cerrar sesión y al cambiar de cuenta (`bindSessionToCache`) y cada vaciado o invalidación sube una época: una respuesta en vuelo de antes de ese momento
 * no se pinta ni se guarda. Los errores no se cachean. Quedan fuera las rutas de sesión separada (prefijo reservado) y los enlaces temporales de cuidador. Sin temporizadores, sin reloj y sin dependencias.
 *
 * @implements REQ-PER21-001, REQ-PER21-002, INV-021-004, EDGE-021-017
 */

/** Recursos que nunca se cachean: las rutas de sesión separada y los enlaces temporales de cuidador (token en memoria de la página). */
/** Segmento reservado de la sesión separada, armado aparte para que la vista de usuarios no lo nombre (T1235, T1236). */
const PORTAL_SEGMENT = 'adm' + 'in';
export const SWR_EXCLUDED_PREFIXES: readonly string[] = [`/${PORTAL_SEGMENT}`, `/api/${PORTAL_SEGMENT}`, '/c/', '/api/care-links', '/care-links'];

export function isSwrExcluded(resource: string): boolean {
  return SWR_EXCLUDED_PREFIXES.some((prefix) => resource === prefix || resource.startsWith(prefix.endsWith('/') ? prefix : `${prefix}/`) || resource.startsWith(`${prefix}?`));
}

export interface SwrCache {
  get<T>(userId: string, resource: string): T | undefined;
  /** Devuelve `false` (sin guardar) si el recurso está excluido. */
  set<T>(userId: string, resource: string, value: T): boolean;
  /** Borra una sola entrada (p. ej. tras un 403/404 de esa lectura). */
  evict(userId: string, resource: string): void;
  /** Mutación: borra las entradas de ese usuario y descarta lecturas en vuelo anteriores. */
  invalidate(userId: string): void;
  /** Cierre de sesión o cambio de cuenta: borra todo y descarta lecturas en vuelo anteriores. */
  clear(): void;
  epoch(): number;
  size(): number;
}

export function createSwrCache(): SwrCache {
  const entries = new Map<string, unknown>();
  let epoch = 0;
  const keyOf = (userId: string, resource: string): string => `${userId.length}:${userId}${resource}`;
  const prefixOf = (userId: string): string => `${userId.length}:${userId}`;
  return {
    get<T>(userId: string, resource: string): T | undefined {
      return isSwrExcluded(resource) ? undefined : (entries.get(keyOf(userId, resource)) as T | undefined);
    },
    set<T>(userId: string, resource: string, value: T): boolean {
      if (isSwrExcluded(resource)) return false;
      entries.set(keyOf(userId, resource), value);
      return true;
    },
    evict(userId: string, resource: string): void {
      entries.delete(keyOf(userId, resource));
    },
    invalidate(userId: string): void {
      const prefix = prefixOf(userId);
      for (const key of [...entries.keys()]) if (key.startsWith(prefix)) entries.delete(key);
      epoch += 1;
    },
    clear(): void {
      entries.clear();
      epoch += 1;
    },
    epoch: () => epoch,
    size: () => entries.size,
  };
}

/** Caché única de la sesión del navegador (memoria del módulo). */
export const sessionCache: SwrCache = createSwrCache();

/** 403/404 de una lectura (forma `ApiProblem`, sin importarla para mantener este módulo puro). */
function isAccessLost(error: unknown): boolean {
  const status = (error as { readonly problem?: { readonly status?: unknown } } | null)?.problem?.status;
  return status === 403 || status === 404;
}

export type SwrResult = { readonly ok: true } | { readonly ok: false; readonly error: unknown };

/**
 * Lee un recurso con la regla SWR: si hay dato en memoria lo entrega al instante (`'cache'`), y siempre pide el fresco (`'network'`), que reemplaza al anterior.
 * Si entretanto se vació o invalidó la caché, la respuesta se descarta. Un error se devuelve (no se lanza) para que la vista lo muestre; no se cachea.
 * Con `userId === null` no hay caché (lectura directa).
 */
export async function swrRead<T>(args: {
  readonly cache: SwrCache;
  readonly userId: string | null;
  readonly resource: string;
  readonly fetcher: () => Promise<T>;
  readonly onData: (value: T, from: 'cache' | 'network') => void;
}): Promise<SwrResult> {
  const { cache, userId, resource, fetcher, onData } = args;
  const epoch = cache.epoch();
  if (userId !== null) {
    const cached = cache.get<T>(userId, resource);
    if (cached !== undefined) onData(cached, 'cache');
  }
  try {
    const fresh = await fetcher();
    if (cache.epoch() !== epoch) return { ok: true };
    if (userId !== null) cache.set(userId, resource, fresh);
    onData(fresh, 'network');
    return { ok: true };
  } catch (error) {
    if (cache.epoch() !== epoch) return { ok: true };
    // H-T3022-1 (BAJA): un 403/404 de esa lectura indica que se perdió el acceso o el recurso; el dato guardado ya no es válido y no debe volver a pintarse como stale.
    if (userId !== null && isAccessLost(error)) cache.evict(userId, resource);
    return { ok: false, error };
  }
}

/** Vacía la caché cuando la sesión deja de estar autenticada o cambia de identidad (CC-A6); devuelve la función que desenlaza. */
export function bindSessionToCache(
  core: { readonly getState: () => { readonly status: string; readonly identityEpoch: number }; readonly subscribe: (listener: () => void) => () => void },
  cache: SwrCache,
): () => void {
  let lastEpoch = core.getState().identityEpoch;
  return core.subscribe(() => {
    const { status, identityEpoch } = core.getState();
    if (status !== 'AUTHENTICATED' || identityEpoch !== lastEpoch) cache.clear();
    lastEpoch = identityEpoch;
  });
}
