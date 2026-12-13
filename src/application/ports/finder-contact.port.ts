/**
 * Puerto de `pet_finder_contacts` (Feature 023, Bloque G, T3653, [GH:#141]; migracion PG 0067 / SQLite 0071): contactos que deja el lector del QR. Solo se obtiene dentro de `UnitOfWorkPort.runInTransaction`.
 * Mismo contrato en memoria, SQLite y PostgreSQL. `limitKey` es un HMAC (nunca la IP en claro) y solo vive mientras dura la ventana del limitador.
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004, INV-023-005
 */

export interface FinderContactRecord {
  readonly id: string;
  readonly petId: string;
  readonly displayName: string;
  readonly contact: string;
  readonly note: string | null;
  readonly createdAt: string;
  /** `createdAt` + 45 dias (D23-14). */
  readonly expiresAt: string;
  /** Estado leido COMPARTIDO por todos los titulares de la mascota (contrato 0.2.0); `null` = nuevo. */
  readonly readAt: string | null;
  /** HMAC hex (64) de IP + token; `null` tras la ventana del limitador. */
  readonly limitKey: string | null;
}

export interface FinderContactRepositoryPort {
  insert(record: FinderContactRecord): Promise<void>;
  /** `created_at` de los envios con esa clave a partir de `sinceInclusive` (ascendente): el limitador cuenta y calcula `Retry-After` con ellos. */
  listCreatedAtByLimitKeySince(limitKey: string, sinceInclusive: string): Promise<string[]>;
  /** Contactos vigentes (`expires_at` > `now`) de la mascota, del mas reciente al mas antiguo. */
  listByPet(petId: string, now: string): Promise<FinderContactRecord[]>;
  /** Borra por lotes los contactos con `expires_at` <= `now`; devuelve cuantos. */
  purgeExpired(now: string, limit: number): Promise<number>;
  /** Un contacto vigente de ESA mascota (`expires_at` > `now`) o `null` (no existe, otra mascota, borrado o purgado). */
  findForPet(petId: string, contactId: string, now: string): Promise<FinderContactRecord | null>;
  /** Fija `read_at` solo si aun es `null` (idempotente: repetir no lo cambia); devuelve el `read_at` final o `null` si la fila no existe. */
  markRead(petId: string, contactId: string, at: string): Promise<string | null>;
  /** Borrado definitivo del contacto de esa mascota; `true` si existia. NO devuelve cupo del tope diario. */
  deleteForPet(petId: string, contactId: string): Promise<boolean>;
  /** Contactos aceptados de la mascota en el dia natural `day` (`YYYY-MM-DD`, America/Bogota): contador propio, no un COUNT de filas vivas. */
  acceptedOnDay(petId: string, day: string): Promise<number>;
  /** Suma 1 al contador del dia (alta o incremento). */
  bumpDay(petId: string, day: string): Promise<void>;
  /** Borra los contadores de dias anteriores a `dayExclusive`; devuelve cuantos. */
  purgeDaysBefore(dayExclusive: string): Promise<number>;
  /** Anula `limit_key` en las filas creadas antes del corte (la ventana ya paso); devuelve cuantas. */
  clearLimitKeysBefore(cutoffExclusive: string): Promise<number>;
}
