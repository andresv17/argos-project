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
  // nosemgrep: tests.security.sast-rules.argos-no-process-env-outside-config — bandera DEV de Vite (import.meta.env, no process.env) solo para el texto del almacén de desarrollo
  return (import.meta as { readonly env?: { readonly DEV?: boolean } }).env?.DEV === true;
}

export type HouseholdPhotoProbe = 'AVAILABLE' | 'GONE' | 'UNKNOWN';

/**
 * 021 (ajuste de Neo 2026-12-05): solo en desarrollo, tras saber por la API que hay foto, se comprueba por la MISMA ruta propia (sigue la 302 hacia `/__dev/media/<clave>`) si el objeto
 * aún existe en el almacén en memoria. 404 final = `GONE` (el servidor se reinició y el almacén se vació); 2xx = `AVAILABLE`; cualquier otro estado o un fallo de red = `UNKNOWN` (no se oculta una
 * foto que pudiera existir; la lectura real fallida se explica al pulsar «Ver foto»). Sin cambio de servidor ni de contrato; el cuerpo se descarta en cuanto llegan las cabeceras.
 */
export async function probeHouseholdPhoto(src: string, fetchImpl: typeof fetch = (...args) => fetch(...args)): Promise<HouseholdPhotoProbe> {
  try {
    const response = await fetchImpl(src, { method: 'GET', credentials: 'same-origin', headers: { 'X-Argos-Request': '1' } });
    void response.body?.cancel().catch(() => undefined);
    if (response.ok) return 'AVAILABLE';
    return response.status === 404 ? 'GONE' : 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}
