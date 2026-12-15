/**
 * 024 (orden de Neo): clic en la pestaña activa = recarga como una web normal, y la página queda ARRIBA del todo.
 * - La URL se navega SIN `#fragmento`: navegar a la misma URL con ancla no recarga, solo mueve al ancla.
 * - `scrollRestoration = 'manual'` evita que el navegador restaure la posición de scroll tras la recarga.
 *
 * @implements REQ-NAV24-003
 */
export function withoutFragment(url: string): string {
  const at = url.indexOf('#');
  return at === -1 ? url : url.slice(0, at);
}

export function reloadAtTop(url: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.history.scrollRestoration = 'manual';
  } catch {
    /* entornos sin soporte: se sigue con scrollTo */
  }
  window.scrollTo(0, 0);
  window.location.assign(withoutFragment(url));
}

/** 024 (orden de Neo): en la barra superior, el enlace de la página actual NO recarga: solo sube al inicio, sin navegación completa. */
export function scrollToTop(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo(0, 0);
}

/**
 * 024 (orden de Neo): pulsar en la barra superior el enlace de la página en la que ya estás sube al inicio sin recargar
 * (react-router trata navegar a la ruta actual como un no-op). Mismo destino = mismo pathname y misma búsqueda, sin fragmento.
 */
export function isSameRoute(to: string, current: { readonly pathname: string; readonly search: string }): boolean {
  const target = new URL(withoutFragment(to), 'http://argos.invalid');
  return target.pathname === current.pathname && target.search === current.search;
}

/** Manejador de clic: si el destino es la ruta actual, cancela el no-op de react-router y sube al inicio (sin recargar); si no, no hace nada (navegación normal). */
export function reloadIfSameRoute(
  event: { readonly defaultPrevented?: boolean; readonly button?: number; readonly metaKey?: boolean; readonly ctrlKey?: boolean; readonly shiftKey?: boolean; readonly altKey?: boolean; preventDefault(): void },
  to: string,
  current: { readonly pathname: string; readonly search: string },
): boolean {
  if (event.defaultPrevented || (event.button ?? 0) !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (!isSameRoute(to, current)) return false;
  event.preventDefault();
  scrollToTop();
  return true;
}
