/**
 * Fallecimiento de la mascota revoca todos sus enlaces temporales en la misma transacción (Feature 015, Bloque E, hook de 007).
 *
 * @implements REQ-ENL15-005, MAG-E-08, INV-ENL15-007
 */
import type { Transactional } from './care-link-lifecycle.ts';

export interface PetDeceasedPorts extends Transactional {
  markDeceased(tx: unknown, petId: string): Promise<void>;
  revokeActiveLinks(tx: unknown, input: { petId: string; reason: string; now: string }): Promise<number>;
}

/** Marca el fallecimiento y revoca (`PET_DECEASED`, sin autor) los enlaces ACTIVE de la mascota; si algo falla, nada se confirma. */
export async function revokeAllLinksOnPetDeceased(ports: PetDeceasedPorts, input: { petId: string; now: string }): Promise<{ revoked: number }> {
  return ports.transaction(async (tx) => {
    await ports.markDeceased(tx, input.petId);
    const revoked = await ports.revokeActiveLinks(tx, { petId: input.petId, reason: 'PET_DECEASED', now: input.now });
    return { revoked };
  });
}
