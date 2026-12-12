/**
 * Fin del acceso de cuidador de una cuenta: recalculo de `purgeAfter` de sus fotos (023, Bloque I, ALTA-2 de /rama T3699, REQ-FOT23-003, D23-12, INV-023-006).
 *
 * «Acceso de cuidador» = acceso EFECTIVO que autorizo la subida: CAREGIVER ACTIVE de un hogar con la mascota asignada, nivel `BASIC_LOG` o superior, sin `care_until` vencido (o titular).
 * Termina en el primer instante en que deja de cumplirse: salida o expulsion del hogar, cambio de rol, desasignacion de la mascota, perdida de co-propiedad, baja a `VIEW_ONLY`.
 * Se llama DENTRO de la transaccion que cambio la membresia, la asignacion o el nivel, DESPUES de la mutacion (el acceso se evalua con el estado final: si otra via sigue dando acceso efectivo, no se acota).
 *
 * @implements REQ-FOT23-003, INV-023-006
 */
import type { RepositorySet } from '../ports/repositories.port.ts';
import { careAccessOf } from './care-support.ts';

/** Acota `purgeAfter` de las fotos de `userId` sobre `petId` a `now` si ya no tiene acceso efectivo de registro (titular o `BASIC_LOG`). Devuelve cuantas fotos cambio. */
export async function capPhotosIfCareAccessLost(repositories: RepositorySet, userId: string, petId: string, now: string): Promise<number> {
  const pet = await repositories.pets.findById(petId);
  if (pet === null) return 0; // la mascota ya no existe: las filas caen por la FK
  const ctx = await careAccessOf(repositories, userId, pet, now);
  if (ctx.titular || ctx.access.canLogCare) return 0;
  return repositories.careActionPhotos.capPurgeForUserOnPet(userId, petId, now);
}

/** Los CAREGIVER ACTIVE del hogar pierden (si no tienen otra via) el acceso a esa mascota: se llama tras desasignarla del hogar. */
export async function capCaregiversOfHouseholdOnPet(repositories: RepositorySet, householdId: string, petId: string, now: string): Promise<void> {
  const caregivers = (await repositories.households.listMemberships(householdId)).filter((m) => m.role === 'CAREGIVER' && m.status === 'ACTIVE');
  for (const userId of [...new Set(caregivers.map((m) => m.userId))].sort()) await capPhotosIfCareAccessLost(repositories, userId, petId, now);
}

/** Un miembro cambia de rol o sale del hogar: se revisan sus fotos en todas las mascotas asignadas al hogar. */
export async function capMemberOnHouseholdPets(repositories: RepositorySet, userId: string, petIds: readonly string[], now: string): Promise<void> {
  for (const petId of [...new Set(petIds)].sort()) await capPhotosIfCareAccessLost(repositories, userId, petId, now);
}

/**
 * MEDIA-2 (Neo, 023 Bloque I): al DESHACER una accion se purga su foto. Dentro de la misma transaccion de la reversion borra la fila y encola la clave en `media_deletion_queue` (`DELETE`);
 * devuelve las claves para que el llamador borre el objeto tras el COMMIT con `purgeObjects` (si falla, la cola lo reintenta). Sin foto devuelve `[]`.
 * @implements REQ-FOT23-003, INV-023-006
 */
export async function purgePhotoOfRevertedAction(repositories: RepositorySet, actionId: string, now: string): Promise<string[]> {
  const photo = await repositories.careActionPhotos.findByAction(actionId);
  if (photo === null) return [];
  await repositories.mediaQueue.enqueue(photo.objectKey, 'DELETE', now);
  await repositories.careActionPhotos.deleteByIds([photo.id]);
  return [photo.objectKey];
}

/** Pares (cuenta cuidadora, mascota) de un hogar ANTES de borrarlo: tras el borrado ya no hay membresias ni asignaciones que leer (H-ORC-FOT-01). */
export async function listCaregiverPetsOfHousehold(repositories: RepositorySet, householdId: string): Promise<Array<{ userId: string; petId: string }>> {
  const caregivers = [...new Set((await repositories.households.listMemberships(householdId)).filter((m) => m.role === 'CAREGIVER' && m.status === 'ACTIVE').map((m) => m.userId))].sort();
  const petIds = [...new Set((await repositories.assignments.listByHousehold(householdId)).map((a) => a.petId))].sort();
  return caregivers.flatMap((userId) => petIds.map((petId) => ({ userId, petId })));
}

/** H-ORC-FOT-01: tras borrar el hogar (membresias y asignaciones), acota las fotos de sus cuidadores que ya no tienen acceso efectivo por otra via. */
export async function capCaregiverPetPairs(repositories: RepositorySet, pairs: ReadonlyArray<{ userId: string; petId: string }>, now: string): Promise<void> {
  for (const { userId, petId } of pairs) await capPhotosIfCareAccessLost(repositories, userId, petId, now);
}
