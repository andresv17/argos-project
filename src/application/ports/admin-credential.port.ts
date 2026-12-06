/**
 * Puerto del acceso de administrador con usuario y contraseña (feature 021, Bloque O, `[GH:#139]`; anexo `admin-credentials-annex.md` §2; migraciones SQLite 0053 / PostgreSQL 0049): tres tablas
 * propias y aditivas (`admin_credentials`, `admin_credential_sessions`, `admin_credential_attempts`), sin clave foránea (INV-ADM9-002). Solo se guarda la HUELLA scrypt de la contraseña y el
 * SHA-256 del identificador de sesión; la contraseña (temporal o no) nunca se persiste ni sale por estos repositorios (INV-021-009). Todas las escrituras corren dentro de la transacción de la
 * unidad de trabajo; las que compiten son compare-and-set.
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, EDGE-021-025, EDGE-021-026, EDGE-021-027, EDGE-021-029
 */

import type { AdminSessionRecord } from './admin.port.ts';

export interface AdminCredentialRecord {
  /** UUID v4 de `IdGeneratorPort`; el MISMO `admin_id` de `admin_identities` para el raíz con contraseña (DD-21-22). */
  readonly adminId: string;
  readonly username: string;
  /** `lower(username)`: clave de unicidad (EDGE-021-027) y de intentos fallidos. */
  readonly usernameLower: string;
  /** `scrypt$N$r$p$sal$hash`; NUNCA la contraseña. */
  readonly passwordHash: string;
  /** `true` mientras siga la temporal (DD-21-24). */
  readonly mustChangePassword: boolean;
  /** `null` mientras siga la temporal. */
  readonly passwordChangedAt: string | null;
  /** Rol CRUDO de la base: se interpreta con `parsePlatformRole` (falla cerrada). */
  readonly role: string;
  /** Estado CRUDO de la base: se interpreta con `parseAdminCredentialStatus` (falla cerrada). */
  readonly status: string;
  /** Identificador de control dual generado al crear (como en 4e86357); `null` = sin asignar. */
  readonly personId: string | null;
  readonly createdByAdminId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface AdminCredentialRepositoryPort {
  /** Inserta si no existen ni el `admin_id` ni el usuario (sin distinguir mayúsculas): `true` si insertó (`ON CONFLICT DO NOTHING`). */
  insertIfAbsent(record: AdminCredentialRecord): Promise<boolean>;
  findByUsernameLower(usernameLower: string): Promise<AdminCredentialRecord | null>;
  findByAdminId(adminId: string): Promise<AdminCredentialRecord | null>;
  /** Cuentas con contraseña por `created_at` y `admin_id`, hasta `limit` (lista de `/admin`; nunca expone la huella). */
  list(limit: number): Promise<AdminCredentialRecord[]>;
  /** Identificador de control dual o `null`. */
  findPersonId(adminId: string): Promise<string | null>;
  /** Compare-and-set por la huella vigente: cambia huella, `must_change_password`, `password_changed_at` y `updated_at`; `false` si otra escritura ganó. */
  replacePassword(adminId: string, expectedHash: string, next: { readonly passwordHash: string; readonly mustChangePassword: boolean; readonly passwordChangedAt: string | null; readonly updatedAt: string }): Promise<boolean>;
  /** Cambia `status` (conserva huella y `must_change_password`, EDGE-021-029); `true` si la fila existía. */
  setStatus(adminId: string, status: 'ACTIVE' | 'DISABLED', updatedAt: string): Promise<boolean>;
  /**
   * Baja definitiva (T-RET-1, DD-21-33): anonimiza las cuentas `DISABLED` con `updated_at` ANTERIOR a `disabledBefore` que aun no lo estan (la idempotencia la decide el centinela del hash,
   * no el usuario). Conserva `admin_id`, rol, estado, creador, fechas y `must_change_password`; fija `username`/`username_lower` = `retirado-<admin_id completo>` (45 caracteres, DD-21-37), huella = centinela,
   * `person_id = NULL` y `updated_at = now`. Devuelve, por cuenta, el `admin_id` y el usuario ANTIGUO en minusculas (para borrar sus intentos). Nunca toca cuentas `ACTIVE`.
   * `onlyAdminId` (T-RET-2, supresion a peticion DD-21-36): limita la baja a ese `admin_id` (sin el, todas las que cumplan el corte).
   * `excludeAdminIds` (H-RAMA-02, DD-21-35): `admin_id` que NUNCA se anonimizan (los administradores raiz); vacio o ausente = ninguno.
   */
  anonymizeDisabledBefore(disabledBefore: string, now: string, onlyAdminId?: string, excludeAdminIds?: readonly string[]): Promise<ReadonlyArray<{ readonly adminId: string; readonly formerUsernameLower: string }>>;

  insertSession(record: AdminSessionRecord): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<AdminSessionRecord | null>;
  /** Renueva la actividad solo si la sesión no está revocada. */
  touchSession(tokenHash: string, lastActivityAt: string): Promise<void>;
  /** Compare-and-set: marca `revokedAt` si seguía vigente. */
  revokeSession(tokenHash: string, revokedAt: string): Promise<boolean>;
  /** Marca como revocadas las demás sesiones vigentes del administrador (conserva la de `keepTokenHash`) y devuelve cuántas. */
  revokeOtherSessions(adminId: string, keepTokenHash: string | null, revokedAt: string): Promise<number>;
  purgeSessionsCreatedBefore(cutoff: string): Promise<number>;
  /** Borra TODAS las sesiones del administrador (deshabilitar corta de inmediato) y devuelve cuántas. */
  deleteSessionsByAdminId(adminId: string): Promise<number>;

  /** Instantes de los fallos de la clave (ventana deslizante la decide el dominio, como `login_attempts`). */
  listFailures(usernameLower: string): Promise<string[]>;
  replaceFailures(usernameLower: string, failures: readonly string[]): Promise<void>;
  /** Borra los fallos anteriores a `cutoff` y devuelve cuántos. */
  purgeFailuresBefore(cutoff: string): Promise<number>;
}
