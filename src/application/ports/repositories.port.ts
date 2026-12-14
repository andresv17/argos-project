/**
 * Puertos de repositorio. Todas las operaciones devuelven Promise. Los repositorios solo
 * se obtienen dentro de `UnitOfWorkPort.runInTransaction`, de modo que toda lectura y escritura es transaccional.
 * Ninguna lista garantiza orden: los casos de uso ordenan con las reglas de dominio (INV-SORT-001, REQ-PET-005,
 * INV-HOUSE-005).
 *
 * @implements INV-ARCH-004, INV-ARCH-005, INV-PET-003, REQ-VIN8-003
 */

import type { AccountStatus } from '../../domain/account/account-status.ts';
import type { AvatarFocus, MediaKind } from '../../domain/media/index.ts';
import type { ShareLinkAuditRepositoryPort, ShareLinkPetRepositoryPort, ShareLinkRepositoryPort } from './share-link.port.ts';
import type { PetProfile } from '../../domain/pet/pet-invariants.ts';
import type { Household, HouseholdInvitation, UserSelfProfile } from '../../generated/index.ts';
import type { AuditEntry } from '../../generated/v31/index.ts';
import type { LegacyHouseholdMember } from '../../domain/households/household-policies.ts';
import type { SessionRecord } from '../../domain/auth/auth-policies.ts';
import type { PetRecordCollections } from '../../domain/pet/pet-invariants.ts';
import type { RecordModule, RecordOf } from '../../domain/records/record-invariants.ts';
import type { SceneEmailQuotaRepository } from './scene-email-quota.port.ts';
import type { AssistantTurnRepository } from './ai-assistant-turns.port.ts';
import type { AdminQuotaResetLogRepository } from './admin-quota-reset-log.port.ts';
import type { UserActivityRepository } from './user-activity.port.ts';
import type { RegistrationSummaryStateRepository } from './registration-summary-state.port.ts';
import type { UsageCounterRepository } from './usage-counter.port.ts';
import type { UserExistenceTraceRepository } from './user-existence-trace.port.ts';
import type { AiConsentRepository, AiUsageRepository } from './ai-usage.port.ts';
import type { SuggestionGroupRepository, SuggestionOperatorRepository, SuggestionRepository } from './suggestions.port.ts';
import type { SceneConsentRepository, SceneRepository } from './scene-repositories.port.ts';
import type { AuthIdentityRepositoryPort, OAuthFlowStateRepositoryPort } from './auth-identity.port.ts';
import type { AboutContentRepositoryPort } from './about.port.ts';
import type { CoOwnerRepositoryPort, CoOwnerUnresolvedRepositoryPort, OwnerRequestRepositoryPort } from './co-ownership.port.ts';
import type { IpRateEventRepositoryPort } from './ip-rate-events.port.ts';
import type { DisputeEvidenceRepositoryPort } from './dispute-evidence.port.ts';
import type { CareLogRepositoryPort, CareRoutineRepositoryPort, CaregiverAccessRepositoryPort } from './care.port.ts';
import type { PromoVisitRepositoryPort } from './promo-visit.port.ts';
import type { EmailInvitationRepositoryPort } from './email-invitation.port.ts';
import type { EmailVerificationRepositoryPort } from './email-verification.port.ts';
import type { PasswordResetRepositoryPort } from './password-reset.port.ts';
import type { EmailSubscriptionRepositoryPort, EmailSuppressionRepositoryPort, NotificationEmailRepositoryPort } from './notification-email.port.ts';
import type { NotificationRepositoryPort } from './notification.port.ts';
import type { CareLinkAuditRepositoryPort, CareLinkRepositoryPort, CareLinkRoutineOptInRepositoryPort } from './care-link.port.ts';
import type { EmergencyCardRepositoryPort, EmergencyConsentRepositoryPort } from './emergency.port.ts';
import type { FinderContactRepositoryPort } from './finder-contact.port.ts';
import type { CareActionPhotoRepositoryPort } from './care-action-photo.port.ts';
import type { AdminCredentialRepositoryPort } from './admin-credential.port.ts';
import type { AdminProfileRepositoryPort } from './admin-profile.port.ts';
import type { AdminNotificationReadRepositoryPort } from './admin-notification-read.port.ts';
import type { AdminAuditRepositoryPort, AdminDelegateRepositoryPort, AdminFlowStateRepositoryPort, AdminIdentityRepositoryPort, AdminParameterRepositoryPort, AdminSessionRepositoryPort, RegistrationDecisionRepositoryPort } from './admin.port.ts';

/** Usuario persistido: perfil propio (con correo, idioma y zona horaria) más el hash de su contraseña (INV-AUTH-003: nunca en claro). */
export interface UserAccount extends UserSelfProfile {
  readonly passwordHash: string;
  /**
   * Instante en que Google verificó el correo (feature 008, REQ-SSO8-003). Ausente = correo sin verificar (toda cuenta heredada, EDGE-008-036). Solo lo fija `insert`;
   * `update` NUNCA lo modifica.
   */
  readonly emailVerifiedAt?: string;
  /**
   * Estado de aprobación (009, STATE-ACCT9-001). Ausente = `ACTIVE` (toda cuenta heredada y toda cuenta de prueba previa a 009); el registro la crea `PENDING` de forma explícita.
   * Solo `insert` lo fija; `update` NUNCA lo modifica (lo cambia la decisión atómica de T1247).
   */
  readonly accountStatus?: AccountStatus;
  /**
   * Declaración de mayoría de edad (010, REQ-MEN10-001): instante (reloj inyectado) y versión SemVer del texto aceptado. Ausentes = cuenta anterior a 010 (REQ-MEN10-002, sin
   * declaración retroactiva). Solo `insert` los fija; `update` NUNCA los modifica. Sin fecha de nacimiento ni documento (REQ-MEN10-003).
   */
  readonly adultDeclaredAt?: string;
  readonly adultNoticeVersion?: string;
  /**
   * Aceptación de Términos y Condiciones (021, #149, REQ-REG21-003): instante (reloj del servidor) y versión SemVer del paquete legal (valor del servidor). Ambos presentes o ambos ausentes
   * (CHECK de par); ausentes = cuenta anterior a 021 (sin relleno retroactivo). Solo `insert` los fija; `update` NUNCA los modifica. Sin IP ni agente de usuario.
   */
  readonly termsAcceptedAt?: string;
  readonly termsVersion?: string;
  /**
   * Fecha de nacimiento `YYYY-MM-DD` (023, #169, REQ-AUT23-005, D23-04): columna propia de `users` (NO vive en `users.data`); solo la fija `setBirthDate` (opcional, `PUT /account/birth-date`; el alta ya no la trae); `update` NUNCA la
   * modifica. Ausente = cuenta anterior a 023 (sin relleno retroactivo). Dato personal solo de la cuenta viva: ninguna vista, log ni auditoría la lleva (INV-023-001; `toSelfProfile` no la incluye).
   */
  readonly birthDate?: string;
  /**
   * 023 (T3579, auth-registration 0.5.0, D23-10 A): clave temporal emitida por un administrador. `mustChangePassword` (columna `users.must_change_password`; presente solo si es `true`) restringe la sesion al cambio de contrasena;
   * `temporaryPasswordIssuedAt` (instante de emision) fija la caducidad de 24 h. Columnas propias (NO viven en `users.data`); solo las cambia `setTemporaryPasswordState`; `insert` y `update` NUNCA las modifican.
   */
  readonly mustChangePassword?: true;
  readonly temporaryPasswordIssuedAt?: string;
  /**
   * Teléfono E.164 de la cuenta (012, Bloque D, REQ-QR12-001): columna propia de `users` (NO vive en `users.data`); ausente = sin teléfono. `insert` y `update` NUNCA lo modifican: solo `setPhone`.
   * Solo la cuenta titular lo ve; no entra en `toSelfProfile` ni en ninguna vista.
   */
  readonly phone?: string;
  /**
   * Fuente del correo principal elegido por el titular (023, REQ-AUT23-012): columna propia de `users` (fuera de `users.data`); ausente = `LOCAL`. `insert` y `update` NUNCA la modifican: solo `setPrimaryEmailSource`.
   */
  readonly primaryEmailSource?: 'LOCAL' | 'GOOGLE';
}

export interface UserRepositoryPort {
  findById(userId: string): Promise<UserAccount | null>;
  /**
   * Lee el usuario y toma el candado del propietario hasta el final de la transacción (`SELECT … FOR UPDATE` en Postgres; en SQLite
   * y en memoria el candado de la transacción ya es de escritura). Va ANTES que el de la mascota (REQ-BOR-005, ADR-004-05).
   */
  findByIdForUpdate(userId: string): Promise<UserAccount | null>;
  /**
   * Búsqueda por username SIN distinguir mayúsculas (`LOWER(username)`; el índice único `users_username_lower` garantiza a lo sumo una
   * cuenta, INV-LOG-001, REQ-LOG-002). El valor guardado conserva la capitalización con que se registró.
   */
  findByUsername(username: string): Promise<UserAccount | null>;
  /**
   * Cuentas cuyo correo coincide con `normalizedEmail` (recortado y en minúsculas) sin distinguir mayúsculas (`LOWER(email)`). El correo NO es
   * único (002): devuelve hasta 2 filas, de modo que quien llama distingue «una sola cuenta» de «ambiguo» (REQ-LOG-001, EDGE-007).
   */
  listByEmail(normalizedEmail: string): Promise<UserAccount[]>;
  /**
   * Titular VERIFICADO del correo (`email_verified_at` no nulo, sin distinguir mayúsculas), o null. Un índice único parcial garantiza a lo sumo uno (REQ-VIN8-003,
   * INV-VIN8-001); `listByEmail` no sirve para esto porque devuelve a lo sumo 2 filas y podría ocultar al titular verificado entre cuentas sin verificar.
   */
  findVerifiedByEmail(normalizedEmail: string): Promise<UserAccount | null>;
  /**
   * 023 (D23-19, INV-023-010): cierto si el correo normalizado ya es `users.email` O `auth_identities.email` de una cuenta distinta de `exceptUserId` (`null` = ninguna excepción). El mismo correo en las dos
   * columnas de la MISMA cuenta es válido. En PostgreSQL toma antes un bloqueo consultivo transaccional por correo (dos altas simultáneas se serializan); en SQLite la transacción ya serializa las escrituras.
   * Sustituye a `releaseUnverifiedEmail` (D8-14), retirado: ningún flujo borra ni sobrescribe el correo de otra cuenta (INV-023-009).
   */
  isEmailInUse(normalizedEmail: string, exceptUserId: string | null): Promise<boolean>;
  /** 023 (REQ-AUT23-011): marca el correo local como verificado (`email_verified_at`) si aún no lo está; `update` nunca lo modifica. Falla si el usuario no existe. */
  markEmailVerified(userId: string, verifiedAt: string): Promise<void>;
  /** 023 (BAJA-3 /trinity T3805, D23-19): limpia `email_verified_at` al cambiar el correo local (la dirección nueva no hereda la verificación de la anterior); `update` nunca lo modifica. Falla si el usuario no existe. */
  clearEmailVerification(userId: string): Promise<void>;
  /** 023 (REQ-AUT23-012): fija la fuente del correo principal. Falla si el usuario no existe. */
  setPrimaryEmailSource(userId: string, source: 'LOCAL' | 'GOOGLE'): Promise<void>;
  /** 023 E2 (D23-23, REQ-AUT23-014): fija (`YYYY-MM-DD` ya validada) o borra (`null`) la fecha de nacimiento opcional; `insert` y `update` nunca la modifican. Falla si el usuario no existe. */
  setBirthDate(userId: string, birthDate: string | null): Promise<void>;
  /** 023 (T3579): marca la clave actual como temporal emitida en `issuedAt` (`must_change_password = true`) o limpia ambos (`null`). Falla si el usuario no existe. `insert` y `update` nunca lo modifican. */
  setTemporaryPasswordState(userId: string, issuedAt: string | null): Promise<void>;
  /**
   * 024 (T3974, T24-01, EDGE-024-029): fija la PRIMERA contrasena local con `UPDATE ... SET password_hash = ? WHERE id = ? AND password_hash = '!no-password!'` (el centinela de `NO_PASSWORD_SENTINEL`); `true` si cambio exactamente 1 fila,
   * `false` si la cuenta ya tenia contrasena (perdio la carrera) o no existe. No toca otras columnas.
   */
  setFirstPasswordHash(userId: string, passwordHash: string): Promise<boolean>;
  /**
   * Usernames (capitalización guardada) cuyo `LOWER(username)` empieza por `lowerPrefix`, ordenados por `LOWER(username)` y limitados a `limit`
   * (autocompletado de colaboradores, REQ-INV8-001). El prefijo ya viene validado (`[A-Za-z0-9._-]{3,30}`) y en minúsculas; el `_` NO es comodín.
   */
  searchUsernamesByPrefix(lowerPrefix: string, limit: number): Promise<string[]>;
  /** Igual que `searchUsernamesByPrefix` pero solo cuentas `ACTIVE` (015, Q15-03: PENDING y REJECTED nunca se sugieren); el filtro va en el almacén, no en memoria. */
  searchActiveUsernamesByPrefix(lowerPrefix: string, limit: number): Promise<string[]>;
  listByIds(userIds: readonly string[]): Promise<UserAccount[]>;
  /** Falla si el id o el username ya existen. */
  insert(user: UserAccount): Promise<void>;
  /** Reemplaza perfil y hash del usuario con ese id (el username no cambia). Falla si no existe. REQ-ACC-001, REQ-AUTH2-003. */
  update(user: UserAccount): Promise<void>;
  /** Borra la fila del usuario (B9 (j) de STATE-ACCOUNT-DELETE-001). */
  delete(userId: string): Promise<void>;
  /**
   * Estado de la foto de perfil (`avatar_version`, `avatar_object_id`; feature 011, #78, REQ-PRF11-001); null si el usuario no existe. Sin tabla ni puerto nuevo (MIF-011-02): son columnas de `users`
   * y NO viven en `users.data`, de modo que `update` (perfil) no puede revertirlas.
   */
  findAvatar(userId: string): Promise<AvatarState | null>;
  /** Cambia la foto: `avatar_version = avatar_version + 1` y `avatar_object_id = :objectId` en una sola sentencia y devuelve el estado nuevo (la versión solo crece). Falla si el usuario no existe. */
  replaceAvatar(userId: string, objectId: string, focus: AvatarFocus | null): Promise<AvatarState>;
  /** Quita la foto: `avatar_object_id = NULL` y el foco `NULL`; `avatar_version` NO cambia ni se reinicia. */
  clearAvatar(userId: string): Promise<void>;
  /** 021 Bloque N (REQ-PRF21-007): fija SOLO el foco (`avatar_focus_x/y`) sin tocar versión ni objeto y devuelve el estado; `null` si el usuario no existe o no tiene foto. */
  setAvatarFocus(userId: string, focus: AvatarFocus): Promise<AvatarState | null>;
  /** Fija o borra (`null`) el teléfono E.164 ya normalizado por el dominio (012, REQ-QR12-001). Falla si el usuario no existe. */
  setPhone(userId: string, phone: string | null): Promise<void>;
  /**
   * Filas de cualquier tabla que referencian al usuario por id (mascotas, hogares, membresías, sesiones, invitaciones,
   * token, eventos de frecuencia) más su propia fila. Postcondición B10: 0 tras eliminar la cuenta.
   */
  countReferences(userId: string): Promise<number>;
}

export interface SessionRepositoryPort {
  findByToken(token: string): Promise<SessionRecord | null>;
  /** Inserta o reemplaza la sesión del token. */
  save(token: string, session: SessionRecord): Promise<void>;
  /**
   * Revoca (revokedAt = ahora) las sesiones vigentes del usuario salvo la del token dado y devuelve cuántas revocó
   * (REQ-AUTH2-003: las demás sesiones; la actual se conserva).
   */
  revokeOthers(userId: string, keepToken: string, nowIsoTimestamp: string): Promise<number>;
  /** Sesión por el SHA-256 hex de su token (el valor de `sessions.token_hash`); `null` si no existe. No renueva ni modifica nada (REQ-VIN8-004). */
  findByTokenHash(tokenHash: string): Promise<SessionRecord | null>;
  /** Igual que `revokeOthers`, pero la sesión conservada se identifica por su hash (el callback de Google no tiene el token en claro). */
  revokeOthersByTokenHash(userId: string, keepTokenHash: string, nowIsoTimestamp: string): Promise<number>;
  /** Borra todas las sesiones del usuario, incluida la actual (B9 (h)). */
  deleteByUser(userId: string): Promise<void>;
  /**
   * Instante de la última petición autenticada del usuario: el mayor `last_activity_at` de sus sesiones (vigentes, vencidas o revocadas, mientras el mantenimiento no las purgue); `null` si no conserva ninguna (feature 012,
   * REQ-OWN12-009: fuente de `target_last_active_at`, fijada en T1627; derivada de lectura, sin columna nueva en `users`).
   */
  findLastActivityOfUser(userId: string): Promise<string | null>;
  /**
   * Estado de aprobación de la cuenta dueña de la sesión (009, la guarda exige `ACTIVE`, REQ-APR9-001); `null` si la cuenta no existe. Vive aquí y no en `users` para que la guarda
   * decida sin cargar el perfil ni mezclarse con las lecturas de cuentas de la ruta.
   */
  findOwnerAccountStatus(userId: string): Promise<AccountStatus | null>;
  /**
   * 023 (T3579, auth-registration 0.5.0): `null` si la cuenta dueña NO tiene clave temporal vigente (sesion normal); `{ issuedAt }` si `must_change_password` es true (sesion restringida; `issuedAt` fija la caducidad de 24 h).
   * Lectura ligera por PK: la guarda la consulta en cada peticion autenticada.
   */
  findOwnerPasswordRestriction(userId: string): Promise<{ readonly issuedAt: string | null } | null>;
}

export interface LoginAttemptRepositoryPort {
  /** Instantes de los fallos registrados para el identificador normalizado, en minúsculas (INV-AUTH-005, REQ-LOG-001). */
  listFailures(username: string): Promise<string[]>;
  replaceFailures(username: string, failures: readonly string[]): Promise<void>;
  /** Borra la entrada del username (la elimina de la cuenta, REQ-ACC-002). */
  deleteFailures(username: string): Promise<void>;
}

/** Token de confirmación de respaldo (REQ-ACC-002 (5)): una fila por usuario; se guarda solo el SHA-256. */
export interface ConfirmationTokenRepositoryPort {
  /** El token nuevo reemplaza al anterior del mismo usuario. */
  replaceForUser(userId: string, tokenHash: string, createdAt: string, expiresAt: string): Promise<void>;
  /**
   * Consumo condicional (B3): marca usedAt = ahora donde tokenHash y userId coinciden, usedAt es nulo y
   * expiresAt > ahora. true si afectó exactamente 1 fila.
   */
  consume(userId: string, tokenHash: string, nowIsoTimestamp: string): Promise<boolean>;
  deleteForUser(userId: string): Promise<void>;
}

/** `CO_OWNER_INVITE` y `OWNER_REQUEST`: ámbitos propios de la co-propiedad (012, B-4; migraciones 0035 SQLite / 0031 PostgreSQL). */
export type RateLimitScope = 'EXPORT' | 'INVITE' | 'MICROCHIP_DUPLICATE' | 'CO_OWNER_INVITE' | 'OWNER_REQUEST' | 'QR_CARD_MUTATION' | 'QR_PRIVATE_WRITE' | 'INVITEE_SEARCH_DAILY_USER' | 'INVITEE_SEARCH_DAILY_IP';

export interface RateLimitEvent {
  readonly id: string;
  readonly scope: RateLimitScope;
  readonly userId: string;
  readonly occurredAt: string;
}

/** Eventos de límite de frecuencia (ADR-002-12). */
export interface RateLimitRepositoryPort {
  record(event: RateLimitEvent): Promise<void>;
  /** Eventos del ámbito y del usuario con occurredAt estrictamente posterior a `sinceExclusive`. */
  countSince(scope: RateLimitScope, userId: string, sinceExclusive: string): Promise<number>;
  deleteForUser(userId: string): Promise<void>;
  /** Mantenimiento (012 #32, SC-012-121): borra los eventos de esos ámbitos anteriores al corte; devuelve cuántos. */
  purgeScopesBefore(scopes: readonly RateLimitScope[], cutoffExclusive: string): Promise<number>;
  /**
   * Tope diario por IP del autocompletado de co-propiedad (015, C6, EDGE-015-055): ámbito `INVITEE_SEARCH_DAILY_IP` con `subject_ip_hmac` (HMAC con clave de 64 hex; la IP NUNCA va en claro) y
   * `subject_user_id` nulo. El HMAC incluye el día civil de Bogotá, así que no correlaciona entre días.
   */
  recordIpEvent(event: { readonly id: string; readonly ipHmac: string; readonly occurredAt: string }): Promise<void>;
  countIpEventsSince(ipHmac: string, sinceExclusive: string): Promise<number>;
}

/** Invitación a un hogar (REQ-HOUSE2-001): `inviteeUserId` nulo es una invitación inerte (el username no existía). */
export interface InvitationRecord extends HouseholdInvitation {
  readonly inviteeUserId: string | null;
  /**
   * Origen de la invitación (021, REQ-CAD21-001, EDGE-021-014): campo explícito, no la etiqueta de texto `por correo …`. `EMAIL` caduca a los 30 días si sigue INVITED; `USERNAME` no caduca.
   */
  readonly inviteChannel: InviteChannel;
}

export type InviteChannel = 'EMAIL' | 'USERNAME';

export interface InvitationRepositoryPort {
  /** La invitación INVITED del hogar para ese username (sin distinguir mayúsculas, REQ-LOG-002), o null. */
  findOpen(householdId: string, inviteeUsername: string): Promise<InvitationRecord | null>;
  /** Inserta o reemplaza por invitationId. Una segunda INVITED del mismo (hogar, username) se rechaza (INV-HOUSE-003). */
  save(invitation: InvitationRecord): Promise<void>;
  /** Invitaciones INVITED dirigidas al usuario (inviteeUserId), por createdAt y householdId ASC. Las inertes (sin usuario) nunca salen. */
  listOpenForUser(userId: string): Promise<InvitationRecord[]>;
  listByHousehold(householdId: string): Promise<InvitationRecord[]>;
  /** Borra las invitaciones emitidas o recibidas por el usuario. */
  deleteForUser(userId: string): Promise<void>;
  deleteForHousehold(householdId: string): Promise<void>;
  /**
   * Caducidad (021, REQ-CAD21-001/002): borrado duro de toda invitación `INVITED` de canal `EMAIL` (con cuenta resuelta o no) con `createdAt <= cutoffInclusive`. No toca estados terminales ni el canal `USERNAME`.
   * Borra como mucho `limit` filas (un lote; el llamador abre una UoW por lote y repite mientras devuelva `limit`). Devuelve los ids borrados (solo para borrar sus notificaciones; nunca se registran).
   */
  purgeEmailInvitedBefore(cutoffInclusive: string, limit: number): Promise<string[]>;
}

export interface PetRepositoryPort {
  findById(petId: string): Promise<PetProfile | null>;
  /**
   * Lee la mascota y toma su candado hasta el final de la transacción (`SELECT … FOR UPDATE` en Postgres; `BEGIN IMMEDIATE` ya es el
   * candado en SQLite y las transacciones de memoria van en serie). Toda mutación de registros, medios o avatar lo toma primero
   * (REQ-BOR-005, INV-REG-003).
   */
  findByIdForUpdate(petId: string): Promise<PetProfile | null>;
  listByOwners(ownerUserIds: readonly string[]): Promise<PetProfile[]>;
  /** Inserta o reemplaza por id. NO toca las columnas de avatar: un `PATCH` de la mascota no puede revertir el avatar (INV-AVA-001). */
  save(pet: PetProfile): Promise<void>;
  delete(petId: string): Promise<void>;
  /**
   * `avatarVersion` de la API de cada mascota existente en UNA lectura: `avatar_version` si `avatar_object_id` no es nulo y `null` en otro caso
   * (REQ-AVA-001). Las mascotas inexistentes no aparecen en el mapa.
   */
  findAvatarVersions(petIds: readonly string[]): Promise<ReadonlyMap<string, number | null>>;
  /** Estado del avatar de la mascota (`avatar_version`, `avatar_object_id`); null si la mascota no existe. */
  findAvatar(petId: string): Promise<AvatarState | null>;
  /**
   * Cambia el avatar: `avatar_version = avatar_version + 1` y `avatar_object_id = :objectId` en una sola sentencia y devuelve el estado nuevo
   * (INV-AVA-001: la versión solo crece). Falla si la mascota no existe.
   */
  replaceAvatar(petId: string, objectId: string, focus: AvatarFocus | null): Promise<AvatarState>;
  /** Quita el avatar: `avatar_object_id = NULL` y el foco `NULL`; `avatar_version` NO cambia ni se reinicia (INV-AVA-001). */
  clearAvatar(petId: string): Promise<void>;
  /** 021 Bloque N (REQ-PRF21-007): fija SOLO el foco sin tocar versión ni objeto y devuelve el estado; `null` si la mascota no existe o no tiene avatar. */
  setAvatarFocus(petId: string, focus: AvatarFocus): Promise<AvatarState | null>;
  /** 021 Bloque N: `avatarFocus` de la API de cada mascota con avatar en UNA lectura (`null` si no hay avatar o es anterior a 021). */
  findAvatarFocuses(petIds: readonly string[]): Promise<ReadonlyMap<string, AvatarFocus | null>>;
  /**
   * Lleva `avatar_version` a `max(actual, version)` sin tocar `avatar_object_id`: la importación por reemplazo recrea la fila de la mascota y debe
   * conservar la versión de la existente con el mismo `id` para que la caché `?v=` no sirva una imagen antigua (REQ-IMP-001, INV-AVA-001).
   */
  raiseAvatarVersion(petId: string, version: number): Promise<void>;
  /** Principal y `ownership_version` de la mascota sin tomar candado (REQ-OWN12-004); null si no existe. */
  findOwnership(petId: string): Promise<OwnershipState | null>;
  /**
   * Como `findOwnership` pero con el bloqueo de la fila de la mascota (`SELECT … FOR UPDATE` en PostgreSQL con `lock_timeout` = `OWNERSHIP_LOCK_TIMEOUT_MS`, que vencido lanza `ERR-OWN12-RETRYABLE`;
   * `BEGIN IMMEDIATE` ya es el candado en SQLite y las transacciones de memoria van en serie, REQ-OWN12-011). Primera lectura de toda transición de propiedad, DESPUÉS de autorizar.
   */
  findOwnershipForUpdate(petId: string): Promise<OwnershipState | null>;
  /**
   * `UPDATE pets SET owner_user_id = :nuevo, ownership_version = ownership_version + 1 WHERE id = :id AND owner_user_id = :esperado AND ownership_version = :leída` (REQ-OWN12-011);
   * devuelve las filas afectadas (0 = otra transición se adelantó). Mantiene `data.ownerUserId` coherente con la columna.
   */
  compareAndSetOwner(petId: string, expectedOwnerUserId: string, expectedOwnershipVersion: number, newOwnerUserId: string): Promise<number>;
  /** `ownership_version + 1` sin cambiar el principal (entra o sale un co-propietario, se ejecuta una acción), condicionado a la versión leída; devuelve las filas afectadas. */
  bumpOwnershipVersion(petId: string, expectedOwnershipVersion: number): Promise<number>;
  /**
   * Mascota que tiene ese microchip entre TODAS las filas (fallecidas incluidas), sin depender del predicado de un índice (INV-CHP12-002): el comprobador único de unicidad y reserva
   * (`chip-uniqueness.ts`, T1646) es el único consumidor. `null` si ningún registro lo tiene.
   */
  findMicrochipHolder(microchipId: string): Promise<{ readonly petId: string; readonly ownerUserId: string } | null>;
}

/** Principal actual y versión de propiedad de la mascota (`pets.owner_user_id`, `pets.ownership_version`). */
export interface OwnershipState {
  readonly ownerUserId: string;
  readonly ownershipVersion: number;
}

/** Avatar de la mascota: la versión nunca decrece; `objectId` nulo = sin avatar (REQ-AVA-001). */
export interface AvatarState {
  readonly version: number;
  readonly objectId: string | null;
  /** 021 Bloque N: punto de encuadre; `null` = centrado (fotos anteriores a 021 y sin foco). */
  readonly focus: AvatarFocus | null;
}

/** Metadatos de un archivo o foto (`pet_media`, REQ-GCS-005): sin clave de objeto, sin hash y sin autoría; la clave se deriva (INV-ARC-003). */
export interface PetMediaRecord {
  readonly id: string;
  readonly petId: string;
  readonly kind: MediaKind;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly originalName: string;
  readonly createdAt: string;
}

export interface PetMediaRepositoryPort {
  /** Falla si el id ya existe o si la mascota no existe (clave foránea). */
  insert(media: PetMediaRecord): Promise<void>;
  /** El medio con ese id SOLO si pertenece a la mascota; null en otro caso. */
  findById(petId: string, mediaId: string): Promise<PetMediaRecord | null>;
  /** Página de la mascota (y del tipo, o de ambos si `kind` es null) ordenada por `(createdAt DESC, id DESC)` (INV-ALB-001) más el `total` del filtro. */
  listPage(petId: string, kind: MediaKind | null, limit: number, offset: number): Promise<{ readonly items: PetMediaRecord[]; readonly total: number }>;
  /** Número de filas de la mascota de ese tipo (`PHOTO` = álbum, `FILE` = archivos clínicos); 0 si no hay ninguna o la mascota no existe (REQ-ALB5-002). */
  countByPetAndKind(petId: string, kind: MediaKind): Promise<number>;
  /**
   * Suma de `size_bytes` de todas las mascotas del propietario legal más la foto de los hogares que posee (`households.owner_user_id`); el avatar y las escenas no
   * cuentan (REQ-ARC-005; enmienda MINOR (c) de N2-06, REQ-ESC6-018). Quien sube la foto del hogar no es el que la consume: cuenta el propietario del hogar.
   */
  countBytesOfOwner(ownerUserId: string): Promise<number>;
  /** Borra la fila de esa mascota con ese id; true si existía. */
  remove(petId: string, mediaId: string): Promise<boolean>;
  /** Objetos que se borrarían: filas de `pet_media` más avatares no nulos de esas mascotas (vista previa de importación, D-15 A). */
  countObjectsOfPets(petIds: readonly string[]): Promise<number>;
  /**
   * El medio con ese id SOLO si pertenece a alguna de esas mascotas (UNA consulta; ruta pública de archivos del enlace, REQ-VET-009, INV-005-001); null en
   * otro caso, también con la lista vacía.
   */
  findInPets(petIds: readonly string[], mediaId: string): Promise<PetMediaRecord | null>;
}

export type MediaDeletionReason = 'INTENT' | 'DELETE';

/** Fila de `media_deletion_queue`: solo claves con UUID (INV-ARC-003), sin datos personales. */
export interface MediaDeletionEntry {
  readonly objectKey: string;
  readonly reason: MediaDeletionReason;
  readonly enqueuedAt: string;
  readonly attempts: number;
}

/** Cola de borrado de objetos de GCS (REQ-GCS-004, REQ-GCS-006): GCS no participa de la transacción de base de datos. */
export interface MediaDeletionQueuePort {
  /** Inserta la clave; si ya existe, `DELETE` sustituye a `INTENT` y un `INTENT` nunca degrada un `DELETE`. */
  enqueue(objectKey: string, reason: MediaDeletionReason, enqueuedAt: string): Promise<void>;
  /**
   * Encola con `DELETE` la clave derivada de cada medio de la mascota y la de su avatar (si lo hay) y devuelve esas claves; es lo primero que
   * se hace al eliminar la mascota, la cuenta o importar por reemplazo (REQ-GCS-004).
   */
  enqueueObjectsOfPet(petId: string, enqueuedAt: string): Promise<string[]>;
  findByKey(objectKey: string): Promise<MediaDeletionEntry | null>;
  /** Hasta `limit` filas por `(enqueuedAt, objectKey)` ascendente. */
  listPending(limit: number): Promise<MediaDeletionEntry[]>;
  /** Borra la fila (idempotente). */
  remove(objectKey: string): Promise<void>;
  /** Suma 1 a `attempts` (sin tope, REQ-GCS-004). */
  recordFailure(objectKey: string): Promise<void>;
  /** Convierte en `DELETE` los `INTENT` con `enqueuedAt` estrictamente anterior al corte (REQ-GCS-006) y devuelve cuántos. */
  promoteStaleIntents(olderThanExclusive: string): Promise<number>;
  /** Filas con `enqueuedAt` estrictamente anterior al corte (alerta a las 48 h, REQ-GCS-004); solo un conteo. */
  countOlderThan(cutoffExclusive: string): Promise<number>;
}

export interface MedicalRecordRepositoryPort {
  /** Las 6 colecciones de la mascota; vacías si no tiene registros. */
  listForPet(petId: string): Promise<PetRecordCollections>;
  /**
   * petId del registro con ese id en cualquiera de los 6 módulos, o null si no existe. Lo usa la importación de
   * respaldo para detectar IDs de registro que pertenecen a otro usuario (INV-BACKUP-001).
   */
  findPetIdOfRecord(recordId: string): Promise<string | null>;
  /** Falla si el id ya existe en el módulo. */
  add<M extends RecordModule>(module: M, record: RecordOf<M>): Promise<void>;
  /** Reemplaza el registro con ese id (REQ-REC2-003). Falla si no existe en el módulo. */
  replace<M extends RecordModule>(module: M, record: RecordOf<M>): Promise<void>;
  /** Borra el registro de la mascota con ese id; devuelve false si no existía (REQ-REC2-003). */
  remove(module: RecordModule, petId: string, recordId: string): Promise<boolean>;
  deleteForPet(petId: string): Promise<void>;
}

export interface HouseholdRepositoryPort {
  findById(householdId: string): Promise<Household | null>;
  insert(household: Household): Promise<void>;
  /** Borra el hogar y todas sus membresías; las mascotas no se tocan (REQ-HOUSE-004). */
  deleteWithMemberships(householdId: string): Promise<void>;
  listMemberships(householdId: string): Promise<LegacyHouseholdMember[]>;
  /** Todas las membresías (cualquier estado) de cualquiera de los usuarios, sin duplicados. */
  listMembershipsOfUsers(userIds: readonly string[]): Promise<LegacyHouseholdMember[]>;
  /** Inserta o reemplaza por membershipId. */
  saveMembership(membership: LegacyHouseholdMember): Promise<void>;
  /** Borra las membresías (cualquier estado) del usuario en todos los hogares (REQ-ACC-002). */
  deleteMembershipsOfUser(userId: string): Promise<void>;
  /** Cambia el propietario del hogar (TRANSFER_OWNERSHIP, INV-HOUSE2-001). Falla si el hogar no existe. */
  updateOwner(householdId: string, ownerUserId: string): Promise<void>;
}

/** Asignación de una mascota a un hogar (REQ-HOUSE2-003; tabla pet_assignments). */
export interface PetAssignmentRecord {
  readonly petId: string;
  readonly householdId: string;
  /** Quien asignó la mascota (REQ-OWN12-007); `null` tras la supresión de su cuenta (FK `ON DELETE SET NULL`, NFR-012-009). */
  readonly assignedByUserId: string | null;
  readonly assignedAt: string;
}

export interface PetAssignmentRepositoryPort {
  listByHousehold(householdId: string): Promise<PetAssignmentRecord[]>;
  listByPet(petId: string): Promise<PetAssignmentRecord[]>;
  /** Inserta o reemplaza por (petId, householdId). */
  save(assignment: PetAssignmentRecord): Promise<void>;
  /** Borra la asignación (petId, householdId) si existe. */
  remove(petId: string, householdId: string): Promise<void>;
  deleteForHousehold(householdId: string): Promise<void>;
  deleteForPet(petId: string): Promise<void>;
}

/**
 * Almacén de la tabla `audit_log` (REQ-AUD-001, ADR-002-05). Solo inserta y seudonimiza: ni lectura de negocio, ni
 * actualización, ni borrado (la purga de retención es de mantenimiento, T266). Lo usa `AuditLogPort`.
 */
export interface AuditLogRepositoryPort {
  insert(entry: AuditEntry): Promise<void>;
  /** Sustituye `userId` por `hmac` en `executor_user_id` y en `entity_id` de todas las filas donde aparezca. */
  pseudonymizeUser(userId: string, hmac: string): Promise<void>;
  /**
   * Eventos de la entidad con alguno de esos tipos de mutación y `timestamp` estrictamente posterior al corte (012 #32: avisos derivados `lastChange` y `criticalAllergiesChange`). Solo lectura de
   * tipo, actor y fecha; la auditoría no guarda contenido. Sin orden garantizado.
   */
  listEvents(entityType: string, entityId: string, mutationTypes: readonly string[], sinceExclusive: string): Promise<AuditEventRow[]>;
  /** Mantenimiento (012 #32): borra las filas de esos tipos con `timestamp` anterior al corte (auditoría `EMERGENCY_*` a 90 días); devuelve cuántas. */
  purgeMutationTypesBefore(mutationTypes: readonly string[], cutoffExclusive: string): Promise<number>;
}

/** Lo que la ficha QR lee de la auditoría: tipo de mutación, quien ejecutó (o su seudónimo / `SYSTEM`) y el instante. */
export interface AuditEventRow {
  readonly mutationType: string;
  readonly executorUserId: string;
  readonly timestamp: string;
}

export interface RepositorySet {
  readonly users: UserRepositoryPort;
  readonly sessions: SessionRepositoryPort;
  readonly loginAttempts: LoginAttemptRepositoryPort;
  readonly pets: PetRepositoryPort;
  readonly records: MedicalRecordRepositoryPort;
  readonly households: HouseholdRepositoryPort;
  readonly confirmationTokens: ConfirmationTokenRepositoryPort;
  readonly rateLimits: RateLimitRepositoryPort;
  readonly invitations: InvitationRepositoryPort;
  readonly assignments: PetAssignmentRepositoryPort;
  readonly media: PetMediaRepositoryPort;
  readonly mediaQueue: MediaDeletionQueuePort;
  readonly auditLog: AuditLogRepositoryPort;
  /** Enlaces de solo lectura para el veterinario (feature 005, REQ-VET-*). */
  readonly shareLinks: ShareLinkRepositoryPort;
  /** Auditoría del enlace: creación, revocación y accesos (REQ-VET-008). */
  readonly shareAudit: ShareLinkAuditRepositoryPort;
  /** Filas `share_link_pets` del alcance `PETS` (feature 012, Bloque E, ENM-005-E). */
  readonly shareLinkPets: ShareLinkPetRepositoryPort;
  /** Escena del hogar (feature 006, ADR-006-07). Orden de candados: propietario -> mascota -> hogar -> escena (`SCENE_LOCK_ORDER`). */
  readonly scenes: SceneRepository;
  /** Consentimientos de la escena (feature 006, ADR-006-07). */
  readonly sceneConsents: SceneConsentRepository;
  /** Consumo de la cuota propia por CORREO (feature 017, AD-17-30): tabla `scene_email_quota_usage`, sin FK ni cascada. */
  readonly sceneEmailQuota: SceneEmailQuotaRepository;
  /** 022 (T3268): contadores y costo del asistente de IA (solo numeros, INV-022-004) y consentimientos del aviso de proveedor. */
  readonly aiUsage: AiUsageRepository;
  readonly aiConsents: AiConsentRepository;
  /** 022 Bloque I (T3435, D22-17): historial del asistente del dueno por (usuario, mascota); unico lugar con texto de preguntas y respuestas. */
  readonly aiAssistantTurns: AssistantTurnRepository;
  /** 023 Bloque C (T3573, D23-05): traza minima de usuarios (sin FK a `users`; 36 meses desde la baja) y directorio de /admin. */
  readonly userExistenceTrace: UserExistenceTraceRepository;
  /** 024 Bloque B (T3927, #179): historial de reinicios de cuota por usuario (sin FK a `users`; anonimizado en la baja; 36 meses). */
  readonly adminQuotaResetLog: AdminQuotaResetLogRepository;
  /** 024 Bloque F (T4015, #188, D24-12 = A): estado del resumen de solicitudes pendientes (una fila; reserva por escritura condicional). */
  readonly registrationSummaryState: RegistrationSummaryStateRepository;
  /** 024 Bloque M (T4133, #181): contadores diarios agregados de uso (solo numeros por dia y metrica; INV-024-003). */
  readonly usageCounters: UsageCounterRepository;
  /** 024 Bloque B (T3933, #179): `users.last_active_at` (escritura condicional y lectura solo para /admin). */
  readonly userActivity: UserActivityRepository;
  /** 022 Bloque F (T3311): grupos, sugerencias y personajes de presentacion; sin identidad de operador en la BD (decision 10). */
  readonly suggestionGroups: SuggestionGroupRepository;
  readonly suggestions: SuggestionRepository;
  readonly suggestionOperators: SuggestionOperatorRepository;
  /** Identidades externas de Google (feature 008, REQ-SSO8-001): ancladas en `sub`. */
  readonly authIdentities: AuthIdentityRepositoryPort;
  /** Estado del flujo OIDC de Google (feature 008, REQ-SSO8-004): un solo uso, 900 s. */
  readonly oauthFlows: OAuthFlowStateRepositoryPort;
  /** Portal de administración (feature 009, Fase 3, REQ-ADM9-*): identidad, sesión, estado del flujo OIDC y auditoría propios, sin relación con `users`. */
  readonly adminIdentities: AdminIdentityRepositoryPort;
  readonly adminSessions: AdminSessionRepositoryPort;
  readonly adminFlows: AdminFlowStateRepositoryPort;
  readonly adminAudit: AdminAuditRepositoryPort;
  /** Administradores delegados y sus roles de plataforma (feature 011, REQ-ADM11-001..007). */
  readonly adminDelegates: AdminDelegateRepositoryPort;
  /** Acceso de administrador con usuario y contraseña (feature 021, Bloque O): credenciales, sesiones y fallos propios, sin clave foránea. */
  readonly adminCredentials: AdminCredentialRepositoryPort;
  /** Perfil propio del administrador (feature 021, Bloque I-bis): nombre, preferencias y foto. */
  readonly adminProfiles: AdminProfileRepositoryPort;
  /** Estado «leido» persistente de la campana de /admin por administrador (feature 021, Bloque P): solo claves leidas, sin clave foranea. */
  readonly adminNotificationReads: AdminNotificationReadRepositoryPort;
  /** Decisión atómica de aprobación de cuentas (feature 009, T1247, REQ-APR9-003). */
  readonly registrations: RegistrationDecisionRepositoryPort;
  /** Edición de parámetros de plataforma desde `/admin` (feature 009, Fase 5a, T1264, REQ-CFG9-007). */
  readonly adminParameters: AdminParameterRepositoryPort;
  /** Sección pública «Acerca de» (feature 010, T1430, REQ-ACE10-004): singleton con compare-and-set por versión. */
  readonly aboutContent: AboutContentRepositoryPort;
  /** Co-propiedad de mascotas (feature 012, Bloque A, #22): filas de `pet_co_owners`. */
  readonly coOwners: CoOwnerRepositoryPort;
  /** Filas salientes uniformes de co-propiedad (feature 015, Bloque C, #88): `co_owner_invitation_unresolved`. */
  readonly coOwnerUnresolved: CoOwnerUnresolvedRepositoryPort;
  /** Solicitudes de propietarios (feature 012): aprobación conjunta, reclamación y disputa en una sola tabla `owner_requests`. */
  readonly ownerRequests: OwnerRequestRepositoryPort;
  /** Contadores de intentos de chip por usuario, IP y global (012 #23, T1640). */
  readonly ipRateEvents: IpRateEventRepositoryPort;
  /** Evidencia de disputas de chip (012 #23, T1641). */
  readonly disputeEvidence: DisputeEvidenceRepositoryPort;
  /** Modo Cuidador (012 #26, T1655): rutinas, registro de cumplimiento y niveles de cuidador. */
  readonly careRoutines: CareRoutineRepositoryPort;
  readonly careLog: CareLogRepositoryPort;
  readonly caregiverAccess: CaregiverAccessRepositoryPort;
  /** Enlace temporal de cuidador (015 #90, T2055): `care_links`, opt-in de medicación por rutina y traza interna (solo `care_links.id`, N-1). */
  readonly careLinks: CareLinkRepositoryPort;
  readonly careLinkOptIns: CareLinkRoutineOptInRepositoryPort;
  readonly careLinkAudit: CareLinkAuditRepositoryPort;
  /** Visitas por fuente y día (015 #111, T2093): `(src, day) -> count`, sin datos personales. */
  readonly promoVisits: PromoVisitRepositoryPort;
  /** Ficha QR de emergencia (012 #32, T1675): `pet_emergency_cards` y `pets.critical_allergies`. */
  readonly emergencyCards: EmergencyCardRepositoryPort;
  /** Consentimientos de teléfono por mascota (012 #32): `pet_emergency_phone_consents`. */
  readonly emergencyConsents: EmergencyConsentRepositoryPort;
  /** Contactos del lector del QR (023 Bloque G, T3653): `pet_finder_contacts`, retencion de 45 dias. */
  readonly finderContacts: FinderContactRepositoryPort;
  /** Foto opcional del cuidador y su contador diario (023, Bloque I, T3693; migracion PG 0074 / SQLite 0078). */
  readonly careActionPhotos: CareActionPhotoRepositoryPort;
  /** Centro de Notificaciones Tipi (016 #95, T2221): `notifications` (y, desde T2252, sus preferencias), un único puerto para los tres motores. */
  readonly notifications: NotificationRepositoryPort;
  /** Invitaciones por correo (023, Bloque F, T3626): `email_invitations`, solo hashes. */
  readonly emailInvitations: EmailInvitationRepositoryPort;
  /** Verificacion de correo por enlace (023, Bloque F, T3810): `email_verification_tokens`, solo hashes. */
  readonly emailVerifications: EmailVerificationRepositoryPort;
  /** Restablecimiento de contrasena por correo (023, Bloque F, R1, T3738): `password_reset_tokens`, solo el hash del token. */
  readonly passwordResets: PasswordResetRepositoryPort;
  /** Canal de correo de notificaciones (023, Bloque F, R3, T3752/T3753): `notification_email_preferences` (solo filas guardadas) y `notification_email_dispatch` (reserva de envio unico). */
  readonly notificationEmail: NotificationEmailRepositoryPort;
  /** Lista Novedades (023, Bloque F, R4, T3761): `email_subscriptions`. */
  readonly emailSubscriptions: EmailSubscriptionRepositoryPort;
  /** Supresion de direcciones por rebote duro o queja (023, Bloque F, R4, T3761/T3763): `email_suppressions`, solo HMAC. */
  readonly emailSuppressions: EmailSuppressionRepositoryPort;
}
