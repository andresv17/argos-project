/**
 * Lógica pura del visor de la foto propia de /admin (021, ajuste de Neo 2026-12-05; REQ-ADM21-008): pasos de zoom acotados. Sin DOM ni red.
 *
 * @implements REQ-ADM21-008
 */
export const ZOOM_STEPS: readonly number[] = [1, 1.5, 2, 3, 4];
export const MAX_SCALE = 4;

const indexOfScale = (scale: number): number => {
  const found = ZOOM_STEPS.findIndex((step) => step >= scale);
  return found === -1 ? ZOOM_STEPS.length - 1 : found;
};

/** Siguiente paso de zoom; en el máximo se queda. */
export function zoomIn(scale: number): number {
  return ZOOM_STEPS[Math.min(indexOfScale(scale) + 1, ZOOM_STEPS.length - 1)] ?? MAX_SCALE;
}

/** Paso de zoom anterior; en 1× se queda. */
export function zoomOut(scale: number): number {
  return ZOOM_STEPS[Math.max(indexOfScale(scale) - 1, 0)] ?? 1;
}
