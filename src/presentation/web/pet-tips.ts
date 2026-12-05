/**
 * Textos de ayuda de «URL del avatar» y «Microchip» en el formulario de mascota (021, T3058; GH:#148; REQ-PRF21-003) y regla de lectura de la ubicación/Tipi (T3061; REQ-PRF21-004, EDGE-021-021).
 * Módulo puro, sin React ni red.
 *
 * @implements REQ-PRF21-003, REQ-PRF21-004, EDGE-021-021
 */
export const AVATAR_URL_TIP = 'Enlace externo opcional a una foto. Tipi lo guarda como enlace: no se muestra como imagen directa, se abre en una pestaña nueva.';
export const MICROCHIP_TIP = 'Número de 15 dígitos del chip de tu mascota. Lo encuentras en su carné de vacunación o lo lee tu veterinario con un lector. En Tipi sirve para identificarla si se pierde.';

/**
 * La ubicación y los Tipis de una mascota salen de `GET /pets/{petId}/assignments`, que el servidor solo concede a quien puede asignarla (`ASSIGN_PET_TO_HOUSEHOLDS`, `permissions.assignPetToHouseholds`).
 * Sin ese permiso no se renderiza la etiqueta ni se hace la petición: no se amplían roles ni payloads (DD-21-02).
 */
export function canReadPetLocation(permissions: { readonly assignPetToHouseholds?: boolean } | undefined): boolean {
  return permissions?.assignPetToHouseholds === true;
}
