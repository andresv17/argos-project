/**
 * Custodia en MEMORIA del token del enlace temporal (Feature 015, Bloque E, T2058; D5, INV-ENL15-010, M-2 de /trinity). El token llega en el fragmento `/c/#<token>`; se lee una vez, se guarda
 * en una variable del módulo (se pierde al recargar: recargar = reabrir el enlace) y se borra del historial con `history.replaceState`. Nunca va a `localStorage`, `sessionStorage`, IndexedDB,
 * cookies ni a una URL de la que quede rastro. Las dependencias se inyectan para probarlo sin navegador.
 *
 * @implements INV-ENL15-010, REQ-ENL15-007
 */
export interface TokenLocation {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}
export interface TokenHistory {
  replaceState(data: unknown, unused: string, url?: string | URL | null): void;
}

/** El esquema documenta 256 como máximo del cuerpo; más largo no puede ser un token: se resuelve en local como enlace inactivo sin llamar al servidor. */
export const MAX_TOKEN_CHARS = 256;

let held: string | null = null;

/**
 * Lee el fragmento una sola vez, lo retiene en memoria y limpia el hash del historial. Una segunda llamada (p. ej. el doble montaje de React en desarrollo) devuelve el token ya retenido.
 * Sin fragmento y sin token retenido devuelve `null` («Falta el enlace»).
 */
export function captureLinkToken(location: TokenLocation, history: TokenHistory): string | null {
  const raw = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  if (raw !== '') {
    held = raw;
    history.replaceState(null, '', `${location.pathname}${location.search}`);
  }
  return held;
}

/** Olvida el token (cierre de la pantalla o prueba). */
export function forgetLinkToken(): void {
  held = null;
}
