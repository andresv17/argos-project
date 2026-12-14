/**
 * Medidas del calendario propio de `DateField` (Feature 024, Bloque H, T4066, `[GH:#195]`, REQ-UXS24-004). Fuente única de las anchuras que usa `CalendarDialog.tsx` y que prueba T4067:
 * la grilla de 7 columnas debe caber en la tarjeta a cualquier ancho de pantalla (antes, desde 640 px la tarjeta de 21 rem medía menos que 7 celdas de 48 px más el relleno y el
 * `overflow-y-auto` recortaba el borde derecho). Funciones puras, sin DOM.
 *
 * @implements REQ-UXS24-004
 */

/** Ancho de celda de día (px): 44 bajo 360 px de pantalla, 48 desde 360 (D-J1 de 017). */
export function dayCellPx(viewportPx: number): number {
  return viewportPx >= 360 ? 48 : 44;
}

/** Relleno horizontal total de la tarjeta (px): `p-1` (8) bajo 640 px, `sm:p-3` (24) desde 640 px. */
export function panelPaddingPx(viewportPx: number): number {
  return viewportPx >= 640 ? 24 : 8;
}

/** Ancho de la tarjeta (px): hoja inferior de ancho completo bajo 640 px; desde 640 px, `sm:w-[23.5rem]` (376 px) acotada al viewport. */
export function panelWidthPx(viewportPx: number): number {
  return viewportPx >= 640 ? Math.min(376, viewportPx) : viewportPx;
}

/** Ancho que necesita la grilla (7 celdas + relleno) a un viewport dado. */
export function gridNeededPx(viewportPx: number): number {
  return 7 * dayCellPx(viewportPx) + panelPaddingPx(viewportPx);
}

/** ¿Cabe la grilla completa, sin recorte a derecha ni izquierda, en la tarjeta? */
export function calendarFits(viewportPx: number): boolean {
  return gridNeededPx(viewportPx) <= panelWidthPx(viewportPx);
}

/** Desplazamiento horizontal (px) que lleva una tarjeta de `panelPx` dentro de un contenedor `[left, right]` (viewport o ancestro con `overflow`): 0 si ya cabe. */
export function clampShiftPx(left: number, panelPx: number, containerLeft: number, containerRight: number): number {
  if (panelPx >= containerRight - containerLeft) return containerLeft - left;
  if (left < containerLeft) return containerLeft - left;
  if (left + panelPx > containerRight) return containerRight - (left + panelPx);
  return 0;
}
