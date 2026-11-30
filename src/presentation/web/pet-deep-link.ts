/**
 * Enlace profundo a la ficha de una mascota (`/?pet=<uuid>`, Feature 016, Bloque F, Caso B 2026-11-30; REQ-NOT16-009 «Regla ?pet=», INV-NOT16-003, EDGE-016-014). Decisiones PURAS que `PetsPage` consume:
 * validar el parámetro (solo UUID v4 en minúsculas) y localizar el contexto (`MINE` y luego cada hogar, en orden) que contiene la mascota. Sin DOM ni red propia: la carga llega por parámetro.
 *
 * @implements REQ-NOT16-009, INV-NOT16-003, EDGE-016-014
 */
import type { ContextOption, ViewContext } from './view-model.ts';

/** Nombre del parámetro de URL. */
export const PET_PARAM = 'pet';

const UUID_V4_LOWER = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** El id solo si es un UUID v4 en minúsculas; cualquier otra cosa se ignora (`null`). */
export function parsePetParam(value: string | null): string | null {
  return value !== null && UUID_V4_LOWER.test(value) ? value : null;
}

/**
 * Id del primer contexto de `options` (el orden recibido: `MINE` primero, luego los hogares) cuya lista contiene la mascota, o `null` si no aparece en ninguno (acceso perdido o mascota borrada, sin
 * distinguir causa). Un contexto que falla al cargar se trata como «no está ahí» y la búsqueda continúa.
 */
export async function locatePetContext(
  petId: string,
  options: readonly ContextOption[],
  loadCards: (context: ViewContext) => Promise<readonly { readonly profile: { readonly id: string } }[]>,
): Promise<string | null> {
  for (const option of options) {
    try {
      const cards = await loadCards(option.context);
      if (cards.some((card) => card.profile.id === petId)) return option.id;
    } catch {
      // Un contexto que no carga no impide buscar en los demás.
    }
  }
  return null;
}
