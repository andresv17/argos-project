/**
 * Puerto de `care_action_photos` y `care_action_photo_daily` (Feature 023, Bloque I, T3693/T3694/T3695, [GH:#112]; migracion PG 0074 / SQLite 0078): foto opcional del cuidador como evidencia de una accion de cuidado.
 * Mismo contrato en memoria, SQLite y PostgreSQL; solo se obtiene dentro de `UnitOfWorkPort.runInTransaction`. Filas en camelCase. Sin datos personales en el contador diario.
 *
 * @implements REQ-FOT23-001, REQ-FOT23-002, REQ-FOT23-003, REQ-FOT23-005, INV-023-006, EDGE-023-011
 */

export type CareActionPhotoUploader = 'ACCOUNT' | 'LINK';

export interface CareActionPhotoRecord {
  readonly id: string;
  /** Id del registro de cuidado (`care_log_entries.id`, el `actionId` del contrato): UNIQUE, 1 foto por accion. */
  readonly careLogEntryId: string;
  readonly petId: string;
  /** `care/<petId>/photo/<objectId>`. */
  readonly objectKey: string;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly uploadedBy: CareActionPhotoUploader;
  /** `user:<id>` | `link:<id>`: acceso de cuidador que autorizo la subida y ambito del contador diario. */
  readonly careAccessRef: string;
  readonly uploadedByUserId: string | null;
  readonly uploadedByLinkId: string | null;
  readonly createdAt: string;
  /** `hard_purge_at` del esquema = `purgeAfter` del contrato. */
  readonly purgeAfter: string;
}

/** Lo minimo del registro de cuidado que decide si se puede adjuntar una foto (lectura de `care_log_entries`). */
export interface CareActionRef {
  readonly id: string;
  readonly petId: string;
  readonly status: 'DONE' | 'SKIPPED';
  readonly performedByUserId: string | null;
  readonly performedByLinkId: string | null;
  readonly performedAt: string;
  readonly revertedAt: string | null;
}

export interface CareActionPhotoRepositoryPort {
  /** Registro de cuidado por id (sin conocer la mascota); `null` si no existe. */
  findActionRef(actionId: string): Promise<CareActionRef | null>;
  /** Foto de esa accion (vigente o por purgar) o `null`. */
  findByAction(actionId: string): Promise<CareActionPhotoRecord | null>;
  /** La violacion del UNIQUE de la accion lanza la violacion del motor (la ruta ya comprobo `findByAction`; es la defensa ante la carrera). */
  insert(record: CareActionPhotoRecord): Promise<void>;
  /** Fotos con `purgeAfter` > `now` de la mascota, mas recientes primero; `actionIds` ausente = todas; maximo `limit`. */
  listLiveByPet(petId: string, now: string, actionIds: readonly string[] | null, limit: number): Promise<CareActionPhotoRecord[]>;
  /** `true` si alguna fila usa esa clave de objeto (la conciliacion de huerfanos). */
  existsByObjectKey(objectKey: string): Promise<boolean>;
  /** Recalculo al revocar: `purgeAfter = min(purgeAfter, at)` en las fotos subidas por ese enlace. Devuelve cuantas cambio. */
  capPurgeForLink(linkId: string, at: string): Promise<number>;
  /** Recalculo al revocar o acotar el acceso de cuidador de una cuenta a esa mascota: `purgeAfter = min(purgeAfter, at)`. Devuelve cuantas cambio. */
  capPurgeForUserOnPet(userId: string, petId: string, at: string): Promise<number>;
  /** Claves de objeto de todas las fotos subidas por esa cuenta (baja de cuenta: entran en la cola de borrado junto con la cascada de filas; MEDIA-1 de /rama T3699). */
  listObjectKeysByUser(userId: string): Promise<string[]>;
  /** Filas con `purgeAfter` <= `now`, hasta `limit` (mas antiguas primero). */
  listDue(now: string, limit: number): Promise<CareActionPhotoRecord[]>;
  /** Borra las filas por id; devuelve cuantas. */
  deleteByIds(ids: readonly string[]): Promise<number>;
  /** Fotos aceptadas en el ambito (`user:<id>` | `link:<id>`) el dia civil `day` (`YYYY-MM-DD`, America/Bogota): contador propio. */
  uploadedOnDay(scope: string, day: string): Promise<number>;
  /** Suma 1 al contador del dia (alta o incremento). */
  /**
   * Suma 1 de forma ATOMICA: con `limit`, solo si el contador del ambito y dia es < `limit` (B-3 de /rama-trinity T3698: la cuota por usuario no admite la carrera entre mascotas distintas, cuyo candado es por mascota).
   * Devuelve `false` (sin sumar) si el cupo ya esta lleno. Sin `limit`, siempre suma.
   */
  bumpDay(scope: string, day: string, limit?: number): Promise<boolean>;
  /** Borra los contadores de dias anteriores a `dayExclusive`; devuelve cuantos. */
  purgeDaysBefore(dayExclusive: string): Promise<number>;
}
