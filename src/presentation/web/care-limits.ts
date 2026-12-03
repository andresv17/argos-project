/** @implements EDGE-015-016, SC-015-013 */
/**
 * Espejo de presentación de los topes del Modo cuidador (Feature 012, Bloque C, REQ-CAR12-008). La presentación no importa el dominio (INV-ARCH-004): el servidor sigue decidiendo
 * y una prueba (`t2058`) fija que estos valores coinciden con `src/domain/platform/feature-012-limits.ts`.
 */
/** Rutinas activas por mascota (`MAX_ROUTINES_PER_PET`). */
export const MAX_ROUTINES_PER_PET = 20;
/** Filas totales (versiones incluidas) por mascota (`MAX_ROUTINE_ROWS_PER_PET`). */
export const MAX_ROUTINE_ROWS_PER_PET = 100;
