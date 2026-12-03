/**
 * Origen de la miniatura de «Ver foto del hogar» (020, T2714; REQ-UXM20-003). La CSP de producción solo admite el host del bucket en `img-src` (no en `connect-src`), así que la
 * miniatura se pide como `<img>` por la ruta propia (302 firmada) y nunca con `fetch`. Lógica pura.
 *
 * @implements REQ-UXM20-003
 */
import { householdPhotoPath } from './scene-view.ts';

/** Ruta propia de la foto del hogar para la miniatura; con `tag` lleva la versión de caché. */
export function householdThumbSrc(householdId: string, tag: string | null): string {
  return tag === null ? `/api/households/${householdId}/photo` : householdPhotoPath(householdId, tag);
}
