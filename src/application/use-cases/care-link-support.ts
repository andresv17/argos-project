/** @implements EDGE-015-021 */
/**
 * Piezas comunes del enlace temporal de cuidador (Feature 015, Bloque E, GH #90): hash del token, presentación, traza interna y revocaciones automáticas
 * (salida del creador, EDGE-015-019, y fallecimiento de la mascota, INV-ENL15-007) para llamarlas DENTRO de la transacción que cambia la titularidad o el estado de vida.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-008, INV-ENL15-006, INV-ENL15-007, EDGE-015-019
 */
import { isOwnerOfPet } from '../../domain/access/pet-ownership.ts';
import { sha256Hex } from '../../domain/audit/sha256.ts';
import { deriveCareLinkState } from '../../domain/care/care-link.ts';
import type { CareLinkRevokeReason } from '../../domain/care/care-link-lifecycle.ts';
import type { CareLinkRecord } from '../ports/care-link.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { dropCareLinkNotices } from './notification-retention.ts';

/** SHA-256 hexadecimal del token; se calcula SIEMPRE, también para un valor ausente o mal formado (sin cortocircuito observable). */
export const hashCareLinkToken = (token: unknown): string => sha256Hex(typeof token === 'string' ? token : '');

/** `CareLink` del contrato: sin token ni hash. */
export function presentCareLink(link: CareLinkRecord, now: string): Record<string, unknown> {
  return { id: link.id, petId: link.petId, label: link.label, state: deriveCareLinkState(link, now), createdAt: link.createdAt, expiresAt: link.expiresAt, revokedAt: link.revokedAt };
}

/** Traza interna `REVOKED` de los enlaces revocados (solo `care_links.id`; idempotente por enlace y evento). */
export async function recordRevoked(repositories: RepositorySet, links: readonly CareLinkRecord[], revocation: { readonly revokedAt: string; readonly revokedByUserId: string | null; readonly reason: CareLinkRevokeReason }): Promise<void> {
  for (const link of links) {
    await repositories.careActionPhotos.capPurgeForLink(link.id, revocation.revokedAt); // 023 I (T3695, D23-12): la foto del cuidador termina con el enlace; el barrido borra fila y objeto
    await repositories.careLinkAudit.record({ linkId: link.id, event: 'REVOKED', petId: link.petId, actorUserId: revocation.revokedByUserId, occurredAt: revocation.revokedAt, expiresAt: link.expiresAt, revokeReason: revocation.reason });
  }
  await dropCareLinkNotices(repositories, links); // 016 REQ-RET16-003: fin del Modo Cuidador; el aviso programado de un enlace revocado deja de tener sentido
}

/**
 * Tras cualquier cambio de titularidad (salida, sucesión, cesión, remoción): los enlaces ACTIVOS cuyo creador ya no es titular activo (principal o co-propietario ACTIVE) se revocan con `CREATOR_LEFT`
 * en la misma transacción y con traza `REVOKED` sin autor (EDGE-015-019, INV-ENL15-007). Un creador que sigue siendo titular conserva los suyos.
 */
export async function revokeCareLinksOfNonOwners(repositories: RepositorySet, petId: string, now: string): Promise<void> {
  const state = await repositories.pets.findOwnership(petId);
  if (state === null) return;
  const coOwners = await repositories.coOwners.listByPet(petId);
  const creators = new Set<string>();
  for (const link of await repositories.careLinks.listByPet(petId)) {
    if (link.createdByUserId !== null && deriveCareLinkState(link, now) === 'ACTIVE' && !isOwnerOfPet(link.createdByUserId, { ownerUserId: state.ownerUserId, coOwners })) creators.add(link.createdByUserId);
  }
  const revocation = { revokedAt: now, revokedByUserId: null, reason: 'CREATOR_LEFT' } as const;
  for (const creator of [...creators].sort()) await recordRevoked(repositories, await repositories.careLinks.revokeActiveOfCreatorOnPet(petId, creator, revocation), revocation);
}

/** Fallecimiento (hook de 007, misma transacción): todos los enlaces ACTIVOS de la mascota se revocan con `PET_DECEASED`, sin autor (INV-ENL15-007, MAG-E-08). */
export async function revokeCareLinksOfDeceasedPet(repositories: RepositorySet, petId: string, now: string): Promise<void> {
  const revocation = { revokedAt: now, revokedByUserId: null, reason: 'PET_DECEASED' } as const;
  await recordRevoked(repositories, await repositories.careLinks.revokeActiveOfPet(petId, revocation, now), revocation);
}
