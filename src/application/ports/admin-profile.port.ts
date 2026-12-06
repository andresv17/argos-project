/**
 * Puerto del perfil propio del administrador (feature 021, Bloque I-bis, `[GH:#139]`; DD-21-18; migraciones SQLite 0054 / PostgreSQL 0050): tabla `admin_profiles` sin clave foránea (INV-ADM9-002)
 * con nombre visible, preferencias y la foto propia. El sujeto es siempre el `admin_id` de la sesión (INV-021-012); la clave del objeto de la foto se DERIVA de `admin_id` y `avatar_object_id` y
 * nunca sale en una respuesta (INV-021-013). `version` alimenta el ETag y solo sube con cada escritura.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, INV-021-012, INV-021-013, EDGE-021-031, EDGE-021-032
 */

export interface AdminProfileRecord {
  readonly adminId: string;
  readonly displayName: string | null;
  /** Único idioma vigente (`es`); el campo reserva la extensión. */
  readonly language: string;
  readonly timeZone: string | null;
  readonly notifyPendingRegistrations: boolean;
  readonly notifyOpenDisputes: boolean;
  /** Contador de versión de la foto: no baja al quitarla; la vista solo lo muestra si hay objeto. */
  readonly avatarVersion: number;
  /** UUID v4 del objeto vigente o `null` sin foto. */
  readonly avatarObjectId: string | null;
  /** Versión de la fila (ETag); empieza en 1. */
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminProfileRepositoryPort {
  find(adminId: string): Promise<AdminProfileRecord | null>;
  /** `SELECT ... FOR UPDATE` en PostgreSQL; el resto, igual que `find`. */
  findForUpdate(adminId: string): Promise<AdminProfileRecord | null>;
  /** Inserta la primera fila (`ON CONFLICT DO NOTHING`); `true` si insertó. */
  insertIfAbsent(record: AdminProfileRecord): Promise<boolean>;
  /** Compare-and-set por `version`: reemplaza los campos mutables y fija `version = expectedVersion + 1`; `false` si otra escritura ganó. */
  replace(next: AdminProfileRecord, expectedVersion: number): Promise<boolean>;
  /** Baja definitiva (T-RET-1, DD-21-34): borra la fila del administrador; `true` si existia (idempotente: `false` la segunda vez). */
  deleteByAdminId(adminId: string): Promise<boolean>;
}
