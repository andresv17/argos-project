/**
 * Retención y minimización de notificaciones (feature 016, Bloque G, T2282; `REQ-RET16-003`, `Q16-16` = B): piezas que los casos de uso de co-propiedad, hogares, Modo Cuidador y eliminación de cuenta
 * llaman DENTRO de la transacción del cambio de acceso (nunca en otra UoW): el borrado y el cambio son atómicos y la clase miembro nunca queda con filas sin acceso. Sin I/O propio ni reloj.
 *
 * - `dropNoticesWithoutAccess`: espejo físico del predicado de acceso (lo que en lectura sería un 404 se borra); ver `deleteWithoutAccessSql`.
 * - `dropCareLinkNotices`: el aviso programado `CARE_LINK_EXPIRING` de un enlace que se revoca deja de tener sentido.
 * - `anonymizeActorNotices`: actor eliminado o que sale del hogar → «Un miembro de tu Tipi» y `actor_user_id` nulo.
 *
 * @implements REQ-RET16-003, NFR-016-004, EDGE-016-002, EDGE-016-003, EDGE-016-004, EDGE-016-028, SC-016-021
 */
import { NOTIFICATION_DELETED_ACTOR_LABEL } from '../../domain/platform/feature-016-limits.ts';
import type { CareLinkRecord } from '../ports/care-link.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { careLinkNotificationRef } from './care-notifications.ts';

/** Borra los avisos del alcance a los que ya no hay acceso (misma transacción). Con varios destinatarios, uno por vez (sin índice por mascota sola). */
export async function dropNoticesWithoutAccess(repositories: RepositorySet, scope: { readonly recipientUserIds: readonly string[]; readonly petId?: string; readonly householdId?: string }): Promise<number> {
  let dropped = 0;
  for (const recipientUserId of new Set(scope.recipientUserIds)) {
    dropped += await repositories.notifications.deleteWithoutAccess({
      recipientUserId,
      ...(scope.petId === undefined ? {} : { petId: scope.petId }),
      ...(scope.householdId === undefined ? {} : { householdId: scope.householdId }),
    });
  }
  return dropped;
}

/** Mascota desasignada de un hogar: los miembros ACTIVE de ese hogar pierden los avisos de la mascota que ya no ven (quien conserva acceso por otra vía no pierde nada: el espejo lo decide). Misma transacción. */
export async function dropNoticesForUnassignedPet(repositories: RepositorySet, petId: string, householdId: string): Promise<number> {
  const members = (await repositories.households.listMemberships(householdId)).filter((m) => m.status === 'ACTIVE').map((m) => m.userId);
  return dropNoticesWithoutAccess(repositories, { recipientUserIds: members, petId });
}

/** Enlaces temporales revocados: se borra su `CARE_LINK_EXPIRING` (clave opaca, nunca el id). */
export async function dropCareLinkNotices(repositories: RepositorySet, links: readonly Pick<CareLinkRecord, 'id'>[]): Promise<void> {
  for (const link of links) await repositories.notifications.deleteByDedupeKey(`CARE_LINK_EXPIRING:${careLinkNotificationRef(link.id)}`);
}

/** Actor eliminado (`householdId = null`, ANTES de borrar la cuenta) o que sale de un hogar (`householdId`): ningún nombre suyo sigue persistido en avisos ajenos. */
export async function anonymizeActorNotices(repositories: RepositorySet, actorUserId: string, householdId: string | null): Promise<void> {
  await repositories.notifications.anonymizeActor(actorUserId, NOTIFICATION_DELETED_ACTOR_LABEL, householdId);
}
