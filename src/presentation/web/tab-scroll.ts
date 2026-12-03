/**
 * Estabilidad del scroll al cambiar de pestaña de la ficha (T2814, REQ-CLI20-003, AD-20-18): el panel nuevo puede ser más corto y el
 * navegador recorta el scroll (la página «salta» arriba). Se conserva el `scrollY` previo y se garantiza una altura mínima igual a la anterior.
 * Lógica pura; el montaje (listeners y efectos) vive en `PetDashboard`.
 *
 * @implements REQ-CLI20-003, AD-20-18
 */
export interface TabScrollPlan {
  /** Altura mínima (px) del contenedor para que la página no se acorte; `null` si no hace falta. */
  readonly minHeight: number | null;
  /** `scrollY` a restaurar; `null` si ya está donde estaba. */
  readonly restoreScrollY: number | null;
}

export function planTabScroll(input: { readonly previousScrollY: number; readonly currentScrollY: number; readonly previousHeight: number; readonly naturalHeight: number }): TabScrollPlan {
  const minHeight = input.previousHeight > input.naturalHeight ? input.previousHeight : null;
  const restoreScrollY = input.previousScrollY > 0 && Math.abs(input.currentScrollY - input.previousScrollY) > 0.5 ? input.previousScrollY : null;
  return { minHeight, restoreScrollY };
}
