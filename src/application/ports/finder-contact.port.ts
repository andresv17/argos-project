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
  /** Reservado a la vista del dueno (marcar como leido; contrato 0.2.0 pendiente). */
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
  /** Anula `limit_key` en las filas creadas antes del corte (la ventana ya paso); devuelve cuantas. */
  clearLimitKeysBefore(cutoffExclusive: string): Promise<number>;
}
