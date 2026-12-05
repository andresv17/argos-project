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

/**
 * 020 (T2713, opcion b): en desarrollo el almacen de medios es en memoria (`ARGOS_MEDIA_DRIVER=memory`) y se vacia al reiniciar; `/__dev/media/<clave>` responde 404 sin `code`
 * y el `<img>` solo avisa de que no cargo. En desarrollo se explica la causa; fuera de el devuelve `null` y se conserva el mensaje generico. Sin cambio de contrato ni de servidor.
 */
export function householdThumbFailureMessage(isDev: boolean): string | null {
  return isDev ? 'La foto ya no está disponible en el almacenamiento de desarrollo. Vuelve a subirla.' : null;
}

/** `true` solo en el servidor de desarrollo de Vite. */
export function isDevEnvironment(): boolean {
  return (import.meta as { readonly env?: { readonly DEV?: boolean } }).env?.DEV === true;
}
