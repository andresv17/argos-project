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
