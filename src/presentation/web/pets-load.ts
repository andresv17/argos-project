/**
 * Reglas puras de carga de las vistas principales (021, T3026; GH:#138; REQ-PER21-003, REQ-PER21-004).
 *
 * @implements REQ-PER21-003, REQ-PER21-004
 */

/** El esqueleto de lista se muestra solo mientras no hay datos ni fallo de la primera lectura (con fallo queda el error, no el esqueleto). */
export const showListSkeleton = (loaded: boolean, failed: boolean): boolean => !loaded && !failed;
