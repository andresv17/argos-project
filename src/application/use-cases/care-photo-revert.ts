/**
 * Foto de la accion de cuidado al DESHACER la accion (023, Bloque I, MEDIA-2 de Neo; contrato `care-action-photo` 0.2.0 APPROVED, REQ-FOT23-003, INV-023-006).
 *
 * Sin purga por tiempo ni por fin de acceso (0.2.0): la foto sigue asociada a la accion tras el fin, la revocacion o la baja del cuidador. Solo se elimina (a) con la cascada del borrado de la mascota
 * y (b) aqui: deshacer la accion (dentro de `canRevertUntil`) retira la accion misma, y su foto con ella.
 *
 * @implements REQ-FOT23-003, INV-023-006
 */
import type { RepositorySet } from '../ports/repositories.port.ts';

/**
 * Dentro de la misma transaccion de la reversion borra la fila y encola la clave en `media_deletion_queue` (`DELETE`);
 * devuelve las claves para que el llamador borre el objeto tras el COMMIT con `purgeObjects` (si falla, la cola lo reintenta). Sin foto devuelve `[]`.
 */
export async function purgePhotoOfRevertedAction(repositories: RepositorySet, actionId: string, now: string): Promise<string[]> {
  const photo = await repositories.careActionPhotos.findByAction(actionId);
  if (photo === null) return [];
  await repositories.mediaQueue.enqueue(photo.objectKey, 'DELETE', now);
  await repositories.careActionPhotos.deleteByIds([photo.id]);
  return [photo.objectKey];
}
