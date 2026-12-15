/**
 * Repositorios SQLite detrás de los puertos de aplicación. Solo se usan dentro de
 * `SqliteUnitOfWork.runInTransaction`.
 * - Cada fila guarda el objeto del contrato en `data` (JSON) y repite en columnas las claves y referencias.
 * - Frontera validada (INV-ARCH-004): al escribir y al leer, el objeto se valida con los validadores generados y las
 *   columnas deben coincidir con el objeto. Un dato inválido o corrupto produce ERR-INTERNAL-UNEXPECTED controlado
 *   (F4): la transacción se descarta y la aplicación sigue en pie.
 * - INV-AUTH-003: el hash de la contraseña va en su columna, nunca en `data`; el token de sesión se guarda como
 *   SHA-256, nunca en claro.
 * - `pets.save` y `households.saveMembership` usan UPSERT (no `INSERT OR REPLACE`), para que reemplazar una mascota
 *   no dispare el borrado en cascada de sus registros.
 *
 * - Mascotas (0003): species, species_other, neutered, microchip_id y birth_date_is_estimate repiten el objeto en columnas
 *   (CHECK de las 8 especies y de speciesOther solo con OTHER; microchip único en todo el sistema por el índice parcial
 *   `pets_microchip_global` (0008, REQ-PET4-001): su violación llega como `UNIQUE constraint failed: pets.microchip_id` y el caso de uso la
 *   mapea sin propagar el objeto de error del driver); weights.weight_grams guarda
 *   el peso en gramos enteros (ADR-002-09). La lectura comprueba que las columnas coinciden con `data`.
 *
 * @implements INV-ARCH-004, INV-ARCH-005, INV-AUTH-003, INV-PET-005, INV-HOUSE-003, INV-PET2-001, INV-REC2-002, ERR-INTERNAL-UNEXPECTED
 */

import { NO_PASSWORD_SENTINEL } from '../../../domain/auth/password-sentinel.ts';
import { sqliteEmailVerificationRepository } from './sqlite-email-verification-repository.ts';
import { sqlitePasswordResetRepository } from './sqlite-password-reset-repository.ts';
import { sqliteNotificationEmailRepository } from './sqlite-notification-email-repository.ts';
import { sqliteEmailSubscriptionRepository, sqliteEmailSuppressionRepository } from './sqlite-email-lists-repository.ts';
import { sqliteEmailInvitationRepository } from './sqlite-email-invitation-repository.ts';
import { createHash } from 'node:crypto';
import {
  DomainError,
  validateHousehold,
  type Household,
  type UserPublicProfile,
} from '../../../generated/index.ts';
// 3.1.0 (feature 004): el `username` admite mayúsculas (REQ-LOG-002); el top-level generado sigue en 3.0.0.
import { validateUserPublicProfile, type AuditEntry } from '../../../generated/v31/index.ts';
import { orderPetsForSummary } from '../../../domain/summary/clinical-summary.ts';
import { isStoredPetProfile, type LifeStatus, type PetProfile } from '../../../domain/pet/pet-invariants.ts';
import { sqliteSceneEmailQuotaRepository } from './sqlite-scene-email-quota.ts';
import { sqliteUserExistenceTraceRepository } from './sqlite-user-existence-trace.ts';
import { sqliteRegistrationSummaryStateRepository } from './sqlite-registration-summary-024.ts';
import { sqliteUsageCounterRepository } from './sqlite-usage-counter-024.ts';
import { sqliteAdminQuotaResetLogRepository, sqliteUserActivityRepository } from './sqlite-admin-users-024.ts';
import { sqliteAiAssistantTurnRepository, sqliteAiConsentRepository, sqliteAiUsageRepository } from './sqlite-ai-repositories.ts';
import { sqliteSuggestionGroupRepository, sqliteSuggestionOperatorRepository, sqliteSuggestionRepository } from './sqlite-suggestion-repositories.ts';
import { sqliteSceneConsentRepository, sqliteSceneRepository } from './sqlite-scene-repositories.ts';
import { adminCredentialRepository, adminProfileRepository } from './sqlite-admin-credential-repository.ts';
import { adminNotificationReadRepository } from './sqlite-admin-notification-read-repository.ts';
import { aboutContentRepository, adminAuditRepository, adminDelegateRepository, adminFlowRepository, adminIdentityRepository, adminParameterRepository, adminSessionRepository, registrationRepository } from './sqlite-admin-repositories.ts';
import type {
  AuditLogRepositoryPort,
  ConfirmationTokenRepositoryPort,
  HouseholdRepositoryPort,
  InvitationRecord,
  InvitationRepositoryPort,
  LoginAttemptRepositoryPort,
  MedicalRecordRepositoryPort,
  PetAssignmentRecord,
  PetAssignmentRepositoryPort,
  PetRepositoryPort,
  RateLimitRepositoryPort,
  RepositorySet,
  SessionRepositoryPort,
  UserAccount,
  UserRepositoryPort,
  MediaDeletionEntry,
  MediaDeletionQueuePort,
  PetMediaRecord,
  PetMediaRepositoryPort,
} from '../../../application/ports/repositories.port.ts';
import { ShareLinkIdempotencyConflictError, type ShareAuditRecord, type ShareAuditEventType, type ShareLinkAuditRepositoryPort, type ShareLinkPetRepositoryPort, type ShareLinkRepositoryPort } from '../../../application/ports/share-link.port.ts';
import type { ShareLinkRecord, ShareScope } from '../../../domain/sharing/share-link.ts';
import { isLegacyHouseholdMember, isOwnerRow, type LegacyHouseholdMember } from '../../../domain/households/household-policies.ts';
import type { SessionRecord } from '../../../domain/auth/auth-policies.ts';
import type {
  AuthIdentityRecord,
  AuthIdentityRepositoryPort,
  AuthProvider,
  OAuthFlowIntent,
  OAuthFlowPhase,
  OAuthFlowStateRecord,
  OAuthFlowStateRepositoryPort,
} from '../../../application/ports/auth-identity.port.ts';
import type { PetRecordCollections } from '../../../domain/pet/pet-invariants.ts';
import { compareHistoricalRecords } from '../../../domain/sorting/deterministic-sorter.ts';
import { STORED_RECORD_CHECKS, revisionOf, type RecordModule, type RecordOf } from '../../../domain/records/record-invariants.ts';
import { weightKgToGrams } from '../../../domain/records/weight-limits.ts';
import { isCanonicalUtcTimestamp } from '../../../domain/sorting/deterministic-sorter.ts';
import { parseAccountStatus, type AccountStatus } from '../../../domain/account/account-status.ts';
import { sqliteDisputeEvidenceRepository, sqliteIpRateEventRepository } from './sqlite-chip-repositories.ts';
import { sqlitePromoVisitRepository } from './sqlite-promo-visit-repository.ts';
import { sqliteNotificationRepository } from './sqlite-notification-repository.ts';
import { sqliteCareLinkAuditRepository, sqliteCareLinkRepository, sqliteCareLinkRoutineOptInRepository } from './sqlite-care-link-repositories.ts';
import { sqliteCareLogRepository, sqliteCareRoutineRepository, sqliteCaregiverAccessRepository } from './sqlite-care-repositories.ts';
import { sqliteFinderContactRepository } from './sqlite-finder-contact-repository.ts';
import { sqliteCareActionPhotoRepository } from './sqlite-care-action-photo-repository.ts';
import { sqliteEmergencyCardRepository, sqliteEmergencyConsentRepository } from './sqlite-emergency-repositories.ts';
import { sqliteCoOwnerRepository, sqliteCoOwnerUnresolvedRepository, sqliteOwnerRequestRepository, sqliteOwnershipOps } from './sqlite-ownership-repositories.ts';
import { focusFromColumns } from '../../../domain/media/avatar-focus.ts';
import type Database from 'better-sqlite3';
import type { SqliteDatabase } from './sqlite-database.ts';

type Check<T> = (value: unknown) => value is T;

/** Tabla de cada módulo de registros y su validador generado. */
const RECORD_TABLES: { readonly [M in RecordModule]: { readonly table: string; readonly check: Check<RecordOf<M>> } } = {
  weights: { table: 'weights', check: STORED_RECORD_CHECKS.weights },
  bodyMeasurements: { table: 'body_measurements', check: STORED_RECORD_CHECKS.bodyMeasurements },
  vaccinations: { table: 'vaccinations', check: STORED_RECORD_CHECKS.vaccinations },
  dewormings: { table: 'dewormings', check: STORED_RECORD_CHECKS.dewormings },
  medicalVisits: { table: 'medical_visits', check: STORED_RECORD_CHECKS.medicalVisits },
  customParameters: { table: 'custom_parameters', check: STORED_RECORD_CHECKS.customParameters },
};
const RECORD_MODULE_NAMES = Object.keys(RECORD_TABLES) as RecordModule[];

export const isSessionRecord: Check<SessionRecord> = (value): value is SessionRecord => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  const timestamp = (x: unknown) => typeof x === 'string' && isCanonicalUtcTimestamp(x);
  return (
    Object.keys(v).sort().join(',') === 'createdAt,lastActivityAt,revokedAt,userId' &&
    typeof v['userId'] === 'string' &&
    timestamp(v['createdAt']) &&
    timestamp(v['lastActivityAt']) &&
    (v['revokedAt'] === null || timestamp(v['revokedAt']))
  );
};
const isStringArray: Check<string[]> = (value): value is string[] => Array.isArray(value) && value.every((x) => typeof x === 'string');

/** Estado de cuenta leído de la columna `account_status`; un valor fuera de la máquina es dato corrupto (la restricción CHECK lo impide). */
export function accountStatusOf(value: unknown, userId: string): AccountStatus {
  const status = parseAccountStatus(value);
  if (status === null) throw corruptData('users', userId);
  return status;
}

/**
 * Dato persistido inválido o corrupto (F4).
 * @implements ERR-INTERNAL-UNEXPECTED
 */
export function corruptData(_table: string, _key: string): DomainError {
  return new DomainError('ERR-INTERNAL-UNEXPECTED', 'Dato persistido inválido; la transacción se descarta.');
}

/** Serializa un objeto validado; si no cumple el contrato, no se escribe. */
function encode<T>(_table: string, _key: string, value: T, check: Check<T>): string {
  if (!check(value)) throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Dato persistido inválido; la transacción se descarta.');
  return JSON.stringify(value);
}

/** Parsea y valida `data`; `columns` comprueba que las columnas coinciden con el objeto. */
function decode<T>(table: string, key: string, raw: unknown, check: Check<T>, columns: (value: T) => boolean = () => true): T {
  let value: unknown;
  try {
    value = JSON.parse(String(raw));
  } catch {
    throw corruptData(table, key);
  }
  if (!check(value) || !columns(value)) throw corruptData(table, key);
  return value;
}

/**
 * Serializa un registro validado: `data` NO lleva `revision` (la columna es la autoridad, D-16 A); el registro se valida con ella (0 si falta).
 * @implements REQ-BOR-005
 */
export function encodeRecord<T extends { readonly id: string }>(_table: string, record: T, check: Check<T>): { readonly data: string; readonly revision: number } {
  const revision = revisionOf(record);
  const complete = { ...record, revision };
  if (!check(complete)) throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Dato persistido inválido; la transacción se descarta.');
  const { revision: _revision, ...stored } = complete;
  return { data: JSON.stringify(stored), revision };
}

/**
 * Lectura tolerante de un parámetro adicional (REQ-SIN-001, REQ-PAR17-004, EDGE-017-004): los guardados antes de 004 no traen `symptomType` ni `severity` y los anteriores a 017 no traen `occurredTime`;
 * se leen con null (sin inventar la hora a partir de `recordedAt` ni de `createdAt`). La hora vive solo en `data`: sin columna ni DDL (AD-17-05).
 */
function tolerantParameterFields(value: Record<string, unknown>): Record<string, null> {
  const missing: Record<string, null> = {};
  for (const field of ['symptomType', 'severity', 'occurredTime']) if (!(field in value)) missing[field] = null;
  return missing;
}

/** Une la columna `revision` al objeto guardado para validarlo y devolverlo completo (D-16 A). */
export function withRevision(table: string, key: string, raw: unknown, revision: unknown): unknown {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      throw corruptData(table, key);
    }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value) || typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0) throw corruptData(table, key);
  return { ...(value as Record<string, unknown>), ...(table === 'custom_parameters' ? tolerantParameterFields(value as Record<string, unknown>) : {}), revision };
}

/** Parámetro de lista para `IN (SELECT value FROM json_each(?))`. */
const list = (values: readonly string[]) => JSON.stringify([...values]);

/** SHA-256 hexadecimal del token de sesión (INV-AUTH-003). */
export const sessionTokenHash = (token: string) => createHash('sha256').update(token, 'utf8').digest('hex');

interface UserRow {
  readonly id: string;
  readonly username: string;
  readonly password_hash: string;
  readonly email: string | null;
  readonly preferred_language: string;
  readonly timezone: string;
  readonly email_verified_at: string | null;
  readonly adult_declared_at: string | null;
  readonly adult_notice_version: string | null;
  readonly terms_accepted_at: string | null;
  readonly terms_version: string | null;
  /** 023 (#169, REQ-AUT23-005): fecha de nacimiento `YYYY-MM-DD`; columna propia, solo la escribe `insert`. */
  readonly birth_date: string | null;
  /** 023 (T3579): clave temporal; columnas propias, solo las escribe `setTemporaryPasswordState`. */
  readonly must_change_password: number;
  readonly temporary_password_issued_at: string | null;
  /** 023 (REQ-AUT23-012): fuente del correo principal; columna propia. */
  readonly primary_email_source: string;
  readonly account_status: string;
  /** Teléfono E.164 (012 #32, columna propia; no vive en `data`). */
  readonly phone: string | null;
  readonly data: string;
}
interface SessionRow {
  readonly user_id: string;
  readonly created_at: string | null;
  readonly last_activity_at: string | null;
  readonly revoked_at: string | null;
  readonly data: string;
}
interface InvitationRow {
  readonly id: string;
  readonly household_id: string;
  readonly invitee_username: string;
  readonly invitee_user_id: string | null;
  readonly invited_by_user_id: string;
  readonly role_on_join: string;
  readonly status: string;
  readonly created_at: string;
  readonly responded_at: string | null;
  readonly invite_channel: string;
}
interface AssignmentRow {
  readonly pet_id: string;
  readonly household_id: string;
  readonly assigned_by_user_id: string | null;
  readonly assigned_at: string;
}
interface KeyedRow {
  readonly id: string;
  readonly owner_user_id: string;
  readonly data: string;
}
interface PetRow extends KeyedRow {
  readonly species: string;
  readonly species_other: string | null;
  readonly neutered: number | null;
  readonly microchip_id: string | null;
  readonly birth_date_is_estimate: number;
  /** 0014 (REQ-FAL7-001): `data` repite estado y fecha (cruzados con las columnas); `version` solo vive en la columna (autoridad del If-Match, EDGE-007-009). */
  readonly life_status: string;
  readonly deceased_at: string | null;
  readonly biography: string | null;
  readonly version: number;
}
interface RecordRow {
  readonly id: string;
  readonly pet_id: string;
  readonly data: string;
  /** Revisión del registro (D-16 A): la columna es la autoridad; `data` no la repite. */
  readonly revision: number;
  /** Solo en `weights` (ADR-002-09). */
  readonly weight_grams?: number;
}
interface ModuleStatements {
  readonly byPet: Database.Statement<[string], RecordRow>;
  readonly insert: Database.Statement<(string | number)[]>;
  readonly removeForPet: Database.Statement<[string]>;
  readonly update: Database.Statement<unknown[]>;
  readonly removeOne: Database.Statement<[string, string]>;
}
interface MembershipRow {
  readonly membership_id: string;
  readonly household_id: string;
  readonly user_id: string;
  readonly status: string;
  readonly first_joined_at: string | null;
  readonly data: string;
}

/** @implements INV-ARCH-004, INV-AUTH-003, REQ-ACC-001, REQ-ACC-002, ERR-INTERNAL-UNEXPECTED */
function userRepository(db: SqliteDatabase): UserRepositoryPort {
  const select = 'SELECT id, username, password_hash, email, email_verified_at, adult_declared_at, adult_notice_version, terms_accepted_at, terms_version, birth_date, must_change_password, temporary_password_issued_at, primary_email_source, account_status, preferred_language, timezone, phone, data FROM users';
  const byId = db.prepare<[string], UserRow>(`${select} WHERE id = ?`);
  const byUsername = db.prepare<[string], UserRow>(`${select} WHERE lower(username) = lower(?)`);
  // substr y no LIKE: el `_` del username no debe actuar como comodín (REQ-INV8-001).
  const byPrefix = db.prepare<[number, string, number], { readonly username: string }>('SELECT username FROM users WHERE substr(lower(username), 1, ?) = ? ORDER BY lower(username) LIMIT ?');
  const byPrefixActive = db.prepare<[number, string, number], { readonly username: string }>("SELECT username FROM users WHERE substr(lower(username), 1, ?) = ? AND account_status = 'ACTIVE' ORDER BY lower(username) LIMIT ?");
  const byEmail = db.prepare<[string], UserRow>(`${select} WHERE lower(email) = lower(?) LIMIT 2`);
  const byIds = db.prepare<[string], UserRow>(`${select} WHERE id IN (SELECT value FROM json_each(?))`);
  const verifiedByEmail = db.prepare<[string], UserRow>(`${select} WHERE lower(email) = lower(?) AND email_verified_at IS NOT NULL LIMIT 1`);
  // 023 (D23-19): correo en uso por OTRA cuenta, como `users.email` o como `auth_identities.email` (la misma cuenta en ambas columnas es valida).
  const emailInUse = db.prepare<[string, string, string, string], { readonly n: number }>(
    'SELECT (SELECT COUNT(*) FROM users WHERE lower(email) = lower(?) AND id <> ?) + (SELECT COUNT(*) FROM auth_identities WHERE lower(email) = lower(?) AND user_id <> ?) AS n',
  );
  const clearVerification = db.prepare('UPDATE users SET email_verified_at = NULL WHERE id = ?');
  const verifyEmail = db.prepare('UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?');
  const writePrimarySource = db.prepare('UPDATE users SET primary_email_source = ? WHERE id = ?');
  const writeBirthDate = db.prepare('UPDATE users SET birth_date = ? WHERE id = ?');
  const writeTemporaryPassword = db.prepare('UPDATE users SET must_change_password = ?, temporary_password_issued_at = ? WHERE id = ?');
  const insert = db.prepare('INSERT INTO users (id, username, password_hash, data, email, preferred_language, timezone, email_verified_at, account_status, adult_declared_at, adult_notice_version, terms_accepted_at, terms_version, birth_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const update = db.prepare('UPDATE users SET password_hash = ?, data = ?, email = ?, preferred_language = ?, timezone = ? WHERE id = ? AND username = ?');
  const writeFirstPassword = db.prepare('UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ?'); // 024 (T3974): UPDATE condicional del centinela
  const remove = db.prepare('DELETE FROM users WHERE id = ?');
  // Foto de perfil (011, #78): columnas propias de `users`, fuera de `data`.
  type UserAvatarRow = { readonly avatar_version: number; readonly avatar_object_id: string | null; readonly avatar_focus_x: number | null; readonly avatar_focus_y: number | null };
  const avatarOf = db.prepare<[string], UserAvatarRow>('SELECT avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y FROM users WHERE id = ?');
  const bumpAvatar = db.prepare<[string, number | null, number | null, string], UserAvatarRow>(
    'UPDATE users SET avatar_version = avatar_version + 1, avatar_object_id = ?, avatar_focus_x = ?, avatar_focus_y = ? WHERE id = ? RETURNING avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y',
  );
  const dropAvatar = db.prepare('UPDATE users SET avatar_object_id = NULL, avatar_focus_x = NULL, avatar_focus_y = NULL WHERE id = ?');
  const focusAvatar = db.prepare<[number, number, string], UserAvatarRow>(
    'UPDATE users SET avatar_focus_x = ?, avatar_focus_y = ? WHERE id = ? AND avatar_object_id IS NOT NULL RETURNING avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y',
  );
  const writePhone = db.prepare('UPDATE users SET phone = ? WHERE id = ?');
  const references = db.prepare<[string, string, string, string, string, string, string, string, string, string, string], { readonly n: number }>(
    `SELECT (SELECT COUNT(*) FROM users WHERE id = ?)
          + (SELECT COUNT(*) FROM pets WHERE owner_user_id = ?)
          + (SELECT COUNT(*) FROM households WHERE owner_user_id = ?)
          + (SELECT COUNT(*) FROM household_members WHERE user_id = ?)
          + (SELECT COUNT(*) FROM sessions WHERE user_id = ?)
          + (SELECT COUNT(*) FROM household_invitations WHERE invited_by_user_id = ?)
          + (SELECT COUNT(*) FROM household_invitations WHERE invitee_user_id = ?)
          + (SELECT COUNT(*) FROM backup_confirmation_tokens WHERE user_id = ?)
          + (SELECT COUNT(*) FROM rate_limit_events WHERE subject_user_id = ?)
          + (SELECT COUNT(*) FROM auth_identities WHERE user_id = ?)
          + (SELECT COUNT(*) FROM oauth_flow_states WHERE user_id = ?) AS n`,
  );
  const toAccount = (row: UserRow): UserAccount => {
    const profile = decode('users', row.id, row.data, validateUserPublicProfile, (u) => u.id === row.id && u.username === row.username);
    if (typeof row.password_hash !== 'string' || row.password_hash === '') throw corruptData('users', row.id);
    if (row.preferred_language !== 'es' && row.preferred_language !== 'en' && row.preferred_language !== 'pt') throw corruptData('users', row.id);
    return {
      ...profile,
      email: row.email,
      preferredLanguage: row.preferred_language,
      timezone: row.timezone,
      passwordHash: row.password_hash,
      ...(row.email_verified_at === null ? {} : { emailVerifiedAt: row.email_verified_at }),
      ...(row.account_status === 'ACTIVE' ? {} : { accountStatus: accountStatusOf(row.account_status, row.id) }),
      ...(row.adult_declared_at === null ? {} : { adultDeclaredAt: row.adult_declared_at }),
      ...(row.adult_notice_version === null ? {} : { adultNoticeVersion: row.adult_notice_version }),
      ...(row.terms_accepted_at === null || row.terms_accepted_at === undefined ? {} : { termsAcceptedAt: row.terms_accepted_at }),
      ...(row.terms_version === null || row.terms_version === undefined ? {} : { termsVersion: row.terms_version }),
      ...(row.birth_date === null || row.birth_date === undefined ? {} : { birthDate: row.birth_date }),
      ...(row.must_change_password === 1 ? { mustChangePassword: true as const, ...(row.temporary_password_issued_at === null ? {} : { temporaryPasswordIssuedAt: row.temporary_password_issued_at }) } : {}),
      ...(row.phone === null || row.phone === undefined ? {} : { phone: row.phone }),
      ...(row.primary_email_source === 'GOOGLE' ? { primaryEmailSource: 'GOOGLE' as const } : {}),
    };
  };
  const split = (user: UserAccount) => {
    const { passwordHash, email, preferredLanguage, timezone, emailVerifiedAt: _verifiedAt, accountStatus: _status, adultDeclaredAt: _adultAt, adultNoticeVersion: _adultVersion, termsAcceptedAt: _termsAt, termsVersion: _termsVersion, birthDate: _birthDate, mustChangePassword: _mustChange, temporaryPasswordIssuedAt: _tempIssued, phone: _phone, primaryEmailSource: _primarySource, ...profile } = user;
    if (passwordHash === '') throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Usuario sin hash de contraseña; no se guarda.');
    return { passwordHash, email, preferredLanguage, timezone, data: encode<UserPublicProfile>('users', user.id, profile, validateUserPublicProfile) };
  };
  return {
    async findById(userId) {
      const row = byId.get(userId);
      return row === undefined ? null : toAccount(row);
    },
    async findByIdForUpdate(userId) {
      // BEGIN IMMEDIATE (SqliteUnitOfWork) ya tomó el candado de escritura de toda la base al abrir la transacción (REQ-BOR-005).
      const row = byId.get(userId);
      return row === undefined ? null : toAccount(row);
    },
    async findByUsername(username) {
      const row = byUsername.get(username);
      return row === undefined ? null : toAccount(row);
    },
    async searchUsernamesByPrefix(lowerPrefix, limit) {
      return byPrefix.all([...lowerPrefix].length, lowerPrefix, limit).map((row) => row.username);
    },
    async searchActiveUsernamesByPrefix(lowerPrefix, limit) {
      return byPrefixActive.all([...lowerPrefix].length, lowerPrefix, limit).map((row) => row.username);
    },
    async listByEmail(normalizedEmail) {
      return byEmail.all(normalizedEmail).map(toAccount);
    },
    async findVerifiedByEmail(normalizedEmail) {
      const row = verifiedByEmail.get(normalizedEmail);
      return row === undefined ? null : toAccount(row);
    },
    async isEmailInUse(normalizedEmail, exceptUserId) {
      const except = exceptUserId ?? '';
      return emailInUse.get(normalizedEmail, except, normalizedEmail, except)!.n > 0;
    },
    async markEmailVerified(userId, verifiedAt) {
      if (verifyEmail.run(verifiedAt, userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async clearEmailVerification(userId) {
      if (clearVerification.run(userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async setPrimaryEmailSource(userId, source) {
      if (writePrimarySource.run(source, userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async setFirstPasswordHash(userId, passwordHash) {
      return writeFirstPassword.run(passwordHash, userId, NO_PASSWORD_SENTINEL).changes === 1;
    },
    async setBirthDate(userId, birthDate) {
      if (writeBirthDate.run(birthDate, userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async setTemporaryPasswordState(userId, issuedAt) {
      if (writeTemporaryPassword.run(issuedAt === null ? 0 : 1, issuedAt, userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async listByIds(userIds) {
      return byIds.all(list(userIds)).map(toAccount);
    },
    async insert(user) {
      const { passwordHash, email, preferredLanguage, timezone, data } = split(user);
      insert.run(user.id, user.username, passwordHash, data, email, preferredLanguage, timezone, user.emailVerifiedAt ?? null, user.accountStatus ?? 'ACTIVE', user.adultDeclaredAt ?? null, user.adultNoticeVersion ?? null, user.termsAcceptedAt ?? null, user.termsVersion ?? null, user.birthDate ?? null);
    },
    async update(user) {
      const { passwordHash, email, preferredLanguage, timezone, data } = split(user);
      if (update.run(passwordHash, data, email, preferredLanguage, timezone, user.id, user.username).changes !== 1) {
        throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'El usuario no existe; no se actualiza.');
      }
    },
    async delete(userId) {
      remove.run(userId);
    },
    async findAvatar(userId) {
      const row = avatarOf.get(userId);
      return row === undefined ? null : { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async replaceAvatar(userId, objectId, focus) {
      // Una sola sentencia: la versión solo crece y el foco nuevo (o NULL) entra en la misma. Sin fila afectada, el usuario no existe.
      const row = bumpAvatar.get(objectId, focus?.x ?? null, focus?.y ?? null, userId);
      if (row === undefined) throw new Error('FOREIGN KEY constraint failed: users');
      return { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async clearAvatar(userId) {
      dropAvatar.run(userId);
    },
    async setAvatarFocus(userId, focus) {
      const row = focusAvatar.get(focus.x, focus.y, userId);
      return row === undefined ? null : { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async setPhone(userId, phone) {
      if (writePhone.run(phone, userId).changes !== 1) throw new Error('FOREIGN KEY constraint failed: users');
    },
    async countReferences(userId) {
      return references.get(userId, userId, userId, userId, userId, userId, userId, userId, userId, userId, userId)!.n;
    },
  };
}

/** @implements INV-AUTH-003, INV-AUTH2-002, REQ-AUTH2-003, ERR-INTERNAL-UNEXPECTED */
function sessionRepository(db: SqliteDatabase): SessionRepositoryPort {
  const byHash = db.prepare<[string], SessionRow>('SELECT user_id, created_at, last_activity_at, revoked_at, data FROM sessions WHERE token_hash = ?');
  const upsert = db.prepare(
    `INSERT INTO sessions (token_hash, user_id, data, created_at, last_activity_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (token_hash) DO UPDATE SET user_id = excluded.user_id, data = excluded.data, created_at = excluded.created_at,
       last_activity_at = excluded.last_activity_at, revoked_at = excluded.revoked_at`,
  );
  const ofUser = db.prepare<[string], { readonly token_hash: string; readonly data: string }>('SELECT token_hash, data FROM sessions WHERE user_id = ? AND revoked_at IS NULL');
  const revoke = db.prepare('UPDATE sessions SET revoked_at = ?, data = ? WHERE token_hash = ?');
  const removeByUser = db.prepare('DELETE FROM sessions WHERE user_id = ?');
  const lastActivity = db.prepare<[string], { last: string | null }>('SELECT MAX(last_activity_at) AS last FROM sessions WHERE user_id = ?');
  const ownerStatus = db.prepare<[string], { readonly account_status: string }>('SELECT account_status FROM users WHERE id = ?');
  const ownerRestriction = db.prepare<[string], { readonly temporary_password_issued_at: string | null }>('SELECT temporary_password_issued_at FROM users WHERE id = ? AND must_change_password = 1');
  return {
    async findByToken(token) {
      const hash = sessionTokenHash(token);
      const row = byHash.get(hash);
      return row === undefined
        ? null
        : decode(
            'sessions',
            hash.slice(0, 12),
            row.data,
            isSessionRecord,
            (s) => s.userId === row.user_id && s.createdAt === row.created_at && s.lastActivityAt === row.last_activity_at && s.revokedAt === row.revoked_at,
          );
    },
    async save(token, session) {
      const hash = sessionTokenHash(token);
      upsert.run(hash, session.userId, encode('sessions', hash.slice(0, 12), session, isSessionRecord), session.createdAt, session.lastActivityAt, session.revokedAt);
    },
    async findByTokenHash(tokenHash) {
      const row = byHash.get(tokenHash);
      return row === undefined ? null : decode('sessions', tokenHash.slice(0, 12), row.data, isSessionRecord, (s) => s.userId === row.user_id && s.createdAt === row.created_at && s.lastActivityAt === row.last_activity_at && s.revokedAt === row.revoked_at);
    },
    async revokeOthers(userId, keepToken, nowIsoTimestamp) {
      return revokeExcept(userId, sessionTokenHash(keepToken), nowIsoTimestamp);
    },
    async revokeOthersByTokenHash(userId, keepTokenHash, nowIsoTimestamp) {
      return revokeExcept(userId, keepTokenHash, nowIsoTimestamp);
    },
    async deleteByUser(userId) {
      removeByUser.run(userId);
    },
    async findLastActivityOfUser(userId) {
      return lastActivity.get(userId)?.last ?? null;
    },
    async findOwnerAccountStatus(userId) {
      const row = ownerStatus.get(userId);
      return row === undefined ? null : accountStatusOf(row.account_status, userId);
    },
    async findOwnerPasswordRestriction(userId) {
      const row = ownerRestriction.get(userId);
      return row === undefined ? null : { issuedAt: row.temporary_password_issued_at };
    },
  };
  function revokeExcept(userId: string, keep: string, nowIsoTimestamp: string): number {
    let revoked = 0;
    for (const row of ofUser.all(userId)) {
      if (row.token_hash === keep) continue;
      const session = decode('sessions', row.token_hash.slice(0, 12), row.data, isSessionRecord);
      revoke.run(nowIsoTimestamp, encode('sessions', row.token_hash.slice(0, 12), { ...session, revokedAt: nowIsoTimestamp }, isSessionRecord), row.token_hash);
      revoked += 1;
    }
    return revoked;
  }
}

/** @implements ERR-INTERNAL-UNEXPECTED */
function loginAttemptRepository(db: SqliteDatabase): LoginAttemptRepositoryPort {
  const byUsername = db.prepare<[string], { readonly failures: string }>('SELECT failures FROM login_attempts WHERE username = ?');
  const upsert = db.prepare('INSERT INTO login_attempts (username, failures) VALUES (?, ?) ON CONFLICT (username) DO UPDATE SET failures = excluded.failures');
  const remove = db.prepare('DELETE FROM login_attempts WHERE username = ?');
  return {
    async deleteFailures(username) {
      remove.run(username);
    },
    async listFailures(username) {
      const row = byUsername.get(username);
      return row === undefined ? [] : decode('login_attempts', username, row.failures, isStringArray);
    },
    async replaceFailures(username, failures) {
      upsert.run(username, encode('login_attempts', username, [...failures], isStringArray));
    },
  };
}

/** @implements INV-ARCH-004, INV-PET-005, ERR-INTERNAL-UNEXPECTED */
function petRepository(db: SqliteDatabase): PetRepositoryPort {
  const columns = 'id, owner_user_id, data, species, species_other, neutered, microchip_id, birth_date_is_estimate, life_status, deceased_at, version, biography';
  const byId = db.prepare<[string], PetRow>(`SELECT ${columns} FROM pets WHERE id = ?`);
  const byOwners = db.prepare<[string], PetRow>(`SELECT ${columns} FROM pets WHERE owner_user_id IN (SELECT value FROM json_each(?))`);
  const upsert = db.prepare(
    `INSERT INTO pets (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET owner_user_id = excluded.owner_user_id, data = excluded.data, species = excluded.species,
       species_other = excluded.species_other, neutered = excluded.neutered, microchip_id = excluded.microchip_id,
       birth_date_is_estimate = excluded.birth_date_is_estimate, life_status = excluded.life_status, deceased_at = excluded.deceased_at, biography = excluded.biography,
       version = CASE WHEN ? = 1 THEN excluded.version ELSE pets.version + 1 END`,
  );
  // INV-PET-005: ON DELETE CASCADE borra en la misma sentencia los registros de los 6 módulos.
  const remove = db.prepare('DELETE FROM pets WHERE id = ?');
  type AvatarRow = { readonly avatar_version: number; readonly avatar_object_id: string | null; readonly avatar_focus_x: number | null; readonly avatar_focus_y: number | null };
  const avatarOf = db.prepare<[string], AvatarRow>('SELECT avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y FROM pets WHERE id = ?');
  const avatarVersions = db.prepare<[string], { id: string; avatar_version: number; avatar_object_id: string | null; avatar_focus_x: number | null; avatar_focus_y: number | null }>(
    'SELECT id, avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y FROM pets WHERE id IN (SELECT value FROM json_each(?))',
  );
  const bumpAvatar = db.prepare<[string, number | null, number | null, string], AvatarRow>(
    'UPDATE pets SET avatar_version = avatar_version + 1, avatar_object_id = ?, avatar_focus_x = ?, avatar_focus_y = ? WHERE id = ? RETURNING avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y',
  );
  const dropAvatar = db.prepare('UPDATE pets SET avatar_object_id = NULL, avatar_focus_x = NULL, avatar_focus_y = NULL WHERE id = ?');
  const focusAvatar = db.prepare<[number, number, string], AvatarRow>(
    'UPDATE pets SET avatar_focus_x = ?, avatar_focus_y = ? WHERE id = ? AND avatar_object_id IS NOT NULL RETURNING avatar_version, avatar_object_id, avatar_focus_x, avatar_focus_y',
  );
  const raiseAvatar = db.prepare('UPDATE pets SET avatar_version = ? WHERE id = ? AND avatar_version < ?');
  const toPet = (row: PetRow): PetProfile => {
    const stored = decode(
      'pets',
      row.id,
      row.data,
      isStoredPetProfile,
      (p) =>
        p.id === row.id &&
        p.ownerUserId === row.owner_user_id &&
        p.species === row.species &&
        p.speciesOther === row.species_other &&
        p.neutered === (row.neutered === null ? null : row.neutered === 1) &&
        p.microchipId === row.microchip_id &&
        p.birthDateIsEstimate === (row.birth_date_is_estimate === 1) &&
        (p.lifeStatus ?? 'ALIVE') === row.life_status && // filas anteriores a 007: `data` sin los campos = ALIVE/nulo (0014)
        (p.deceasedAt ?? null) === row.deceased_at &&
        (p.biography ?? null) === row.biography, // filas anteriores a 008: `data` sin el campo = NULL (0016)
    );
    // REQ-BIO8-001: sin biografía no hay clave (la lectura de la ficha la expone como null).
    const { biography: _stored, ...rest } = stored;
    return { ...rest, lifeStatus: row.life_status as LifeStatus, deceasedAt: row.deceased_at, version: row.version, ...(row.biography === null ? {} : { biography: row.biography }) };
  };
  return {
    async findById(petId) {
      const row = byId.get(petId);
      return row === undefined ? null : toPet(row);
    },
    async findByIdForUpdate(petId) {
      // BEGIN IMMEDIATE (SqliteUnitOfWork) ya tomó el candado de escritura de toda la base al abrir la transacción (REQ-BOR-005).
      const row = byId.get(petId);
      return row === undefined ? null : toPet(row);
    },
    async listByOwners(ownerUserIds) {
      return byOwners.all(list(ownerUserIds)).map(toPet);
    },
    async save(pet) {
      // `data` no repite `version` (la columna manda); sin `version` explícita, guardar sobre una fila existente la incrementa (REQ-FAL7-011).
      const { version, ...stored } = pet;
      upsert.run(
        pet.id,
        pet.ownerUserId,
        encode('pets', pet.id, stored as PetProfile, isStoredPetProfile),
        pet.species,
        pet.speciesOther,
        pet.neutered === null ? null : pet.neutered ? 1 : 0,
        pet.microchipId,
        pet.birthDateIsEstimate ? 1 : 0,
        pet.lifeStatus ?? 'ALIVE',
        pet.deceasedAt ?? null,
        version ?? 1,
        pet.biography ?? null,
        version === undefined ? 0 : 1,
      );
    },
    async delete(petId) {
      remove.run(petId);
    },
    async findAvatarVersions(petIds) {
      const rows = avatarVersions.all(list(petIds));
      return new Map(rows.map((row) => [row.id, row.avatar_object_id === null ? null : row.avatar_version] as const));
    },
    async findAvatarFocuses(petIds) {
      const rows = avatarVersions.all(list(petIds));
      return new Map(rows.map((row) => [row.id, row.avatar_object_id === null ? null : focusFromColumns(row.avatar_focus_x, row.avatar_focus_y)] as const));
    },
    async findAvatar(petId) {
      const row = avatarOf.get(petId);
      return row === undefined ? null : { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async replaceAvatar(petId, objectId, focus) {
      // Una sola sentencia: la versión solo crece (INV-AVA-001) y el foco nuevo (o NULL) entra en la misma. Sin fila afectada, la mascota no existe.
      const row = bumpAvatar.get(objectId, focus?.x ?? null, focus?.y ?? null, petId);
      if (row === undefined) throw new Error('FOREIGN KEY constraint failed: pets');
      return { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async clearAvatar(petId) {
      dropAvatar.run(petId);
    },
    async setAvatarFocus(petId, focus) {
      const row = focusAvatar.get(focus.x, focus.y, petId);
      return row === undefined ? null : { version: row.avatar_version, objectId: row.avatar_object_id, focus: focusFromColumns(row.avatar_focus_x, row.avatar_focus_y) };
    },
    async raiseAvatarVersion(petId, version) {
      raiseAvatar.run(version, petId, version);
    },
    ...sqliteOwnershipOps(db),
  };
}

/** Clave derivada del medio (INV-ARC-003), idéntica en SQL a `mediaObjectKey` del dominio. */
const DERIVED_MEDIA_KEY = "'pets/' || pet_id || '/' || CASE kind WHEN 'FILE' THEN 'files' ELSE 'photos' END || '/' || id";

interface MediaRow {
  readonly id: string;
  readonly pet_id: string;
  readonly kind: 'FILE' | 'PHOTO';
  readonly mime: string;
  readonly size_bytes: number;
  readonly original_name: string;
  readonly created_at: string;
}

const toMedia = (row: MediaRow): PetMediaRecord => ({ id: row.id, petId: row.pet_id, kind: row.kind, mime: row.mime, sizeBytes: row.size_bytes, originalName: row.original_name, createdAt: row.created_at });

/** `pet_media` (REQ-GCS-005): solo metadatos; la clave del objeto se deriva. @implements REQ-GCS-005, INV-ALB-001, REQ-ARC-005 */
function mediaRepository(db: SqliteDatabase): PetMediaRepositoryPort {
  const columns = 'id, pet_id, kind, mime, size_bytes, original_name, created_at';
  const insert = db.prepare(`INSERT INTO pet_media (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const byId = db.prepare<[string, string], MediaRow>(`SELECT ${columns} FROM pet_media WHERE id = ? AND pet_id = ?`);
  const page = db.prepare<[string, string | null, string | null, number, number], MediaRow>(`SELECT ${columns} FROM pet_media WHERE pet_id = ? AND (? IS NULL OR kind = ?) ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`);
  const total = db.prepare<[string, string | null, string | null], { n: number }>('SELECT count(*) AS n FROM pet_media WHERE pet_id = ? AND (? IS NULL OR kind = ?)');
  const countKind = db.prepare<[string, string], { n: number }>('SELECT count(*) AS n FROM pet_media WHERE pet_id = ? AND kind = ?');
  const bytes = db.prepare<[string, string], { n: number }>('SELECT COALESCE((SELECT SUM(m.size_bytes) FROM pet_media m JOIN pets p ON p.id = m.pet_id WHERE p.owner_user_id = ?), 0) + COALESCE((SELECT SUM(h.size_bytes) FROM household_photos h JOIN households g ON g.id = h.household_id WHERE g.owner_user_id = ?), 0) AS n');
  const remove = db.prepare('DELETE FROM pet_media WHERE id = ? AND pet_id = ?');
  const inPets = db.prepare<[string, string], MediaRow>(`SELECT ${columns} FROM pet_media WHERE id = ? AND pet_id IN (SELECT value FROM json_each(?))`);
  const countMedia = db.prepare<[string, string], { n: number }>('SELECT (SELECT count(*) FROM pet_media WHERE pet_id IN (SELECT value FROM json_each(?))) + (SELECT count(*) FROM pets WHERE id IN (SELECT value FROM json_each(?)) AND avatar_object_id IS NOT NULL) AS n');
  return {
    async insert(media) {
      insert.run(media.id, media.petId, media.kind, media.mime, media.sizeBytes, media.originalName, media.createdAt);
    },
    async findById(petId, mediaId) {
      const row = byId.get(mediaId, petId);
      return row === undefined ? null : toMedia(row);
    },
    async listPage(petId, kind, limit, offset) {
      return { items: page.all(petId, kind, kind, limit, offset).map(toMedia), total: total.get(petId, kind, kind)!.n };
    },
    async countByPetAndKind(petId, kind) {
      return countKind.get(petId, kind)!.n;
    },
    async countBytesOfOwner(ownerUserId) {
      return bytes.get(ownerUserId, ownerUserId)!.n;
    },
    async remove(petId, mediaId) {
      return remove.run(mediaId, petId).changes === 1;
    },
    async countObjectsOfPets(petIds) {
      const ids = list(petIds);
      return countMedia.get(ids, ids)!.n;
    },
    async findInPets(petIds, mediaId) {
      if (petIds.length === 0) return null;
      const row = inPets.get(mediaId, list(petIds));
      return row === undefined ? null : toMedia(row);
    },
  };
}

interface ShareLinkRow {
  readonly id: string;
  readonly token_hash: string;
  readonly scope: ShareScope;
  readonly pet_id: string | null;
  readonly household_id: string | null;
  readonly created_by_user_id: string;
  readonly created_at: string;
  readonly expires_in_days: number;
  readonly expires_at: string;
  readonly revoked_at: string | null;
  readonly include_microchip: number;
  readonly include_clinical_files: number;
  readonly include_deceased_at: number;
  readonly idempotency_key: string;
  readonly pet_owner_user_id_at_creation: string | null;
}

const SHARE_LINK_COLUMNS =
  'id, token_hash, scope, pet_id, household_id, created_by_user_id, created_at, expires_in_days, expires_at, revoked_at, include_microchip, include_clinical_files, include_deceased_at, idempotency_key, pet_owner_user_id_at_creation';

const toShareLink = (row: ShareLinkRow): ShareLinkRecord => ({
  id: row.id,
  tokenHash: row.token_hash,
  scope: row.scope,
  petId: row.pet_id,
  householdId: row.household_id,
  createdByUserId: row.created_by_user_id,
  createdAt: row.created_at,
  expiresInDays: row.expires_in_days,
  expiresAt: row.expires_at,
  revokedAt: row.revoked_at,
  includeMicrochip: row.include_microchip === 1,
  includeClinicalFiles: row.include_clinical_files === 1,
  includeDeceasedAt: row.include_deceased_at === 1,
  idempotencyKey: row.idempotency_key,
  petOwnerUserIdAtCreation: row.pet_owner_user_id_at_creation,
});

/**
 * `share_links` (REQ-VET-003..005, REQ-VET-010..013): solo `token_hash`, CHECK de alcance y de caducidad, `UNIQUE (created_by_user_id, idempotency_key)`,
 * cascada por mascota, hogar y creador. En SQLite la transacción `BEGIN IMMEDIATE` ya es el candado del alcance (`lockScope` no hace nada).
 * @implements REQ-VET-003, REQ-VET-004, REQ-VET-005, REQ-VET-010, REQ-VET-012, REQ-VET-013, INV-005-005
 */
function shareLinkRepository(db: SqliteDatabase): ShareLinkRepositoryPort {
  const insert = db.prepare(`INSERT INTO share_links (${SHARE_LINK_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const byHash = db.prepare<[string], ShareLinkRow>(`SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE token_hash = ?`);
  const byId = db.prepare<[string], ShareLinkRow>(`SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE id = ?`);
  const byKey = db.prepare<[string, string], ShareLinkRow>(`SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE created_by_user_id = ? AND idempotency_key = ?`);
  const ofPet = db.prepare<[string, string, string], ShareLinkRow>(
    `SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE scope = 'PET' AND pet_id = ? AND expires_at >= ? AND (revoked_at IS NULL OR revoked_at >= ?) ORDER BY created_at DESC, id DESC`,
  );
  const ofHousehold = db.prepare<[string, string, string], ShareLinkRow>(
    `SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE scope = 'HOUSEHOLD' AND household_id = ? AND expires_at >= ? AND (revoked_at IS NULL OR revoked_at >= ?) ORDER BY created_at DESC, id DESC`,
  );
  const activePet = db.prepare<[string, string], { n: number }>(`SELECT count(*) AS n FROM share_links WHERE scope = 'PET' AND pet_id = ? AND revoked_at IS NULL AND expires_at > ?`);
  // ENM-005-E §5.5 (D12-21): el tope del hogar cuenta HOUSEHOLD y PETS de todos los creadores.
  const activeHousehold = db.prepare<[string, string], { n: number }>(`SELECT count(*) AS n FROM share_links WHERE scope IN ('HOUSEHOLD', 'PETS') AND household_id = ? AND revoked_at IS NULL AND expires_at > ?`);
  const petsOfHousehold = db.prepare<[string, string, string], ShareLinkRow>(
    `SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE scope = 'PETS' AND household_id = ? AND expires_at >= ? AND (revoked_at IS NULL OR revoked_at >= ?) ORDER BY created_at DESC, id DESC`,
  );
  const activePetsOfCreator = db.prepare<[string, string, string], ShareLinkRow>(
    `SELECT ${SHARE_LINK_COLUMNS} FROM share_links WHERE scope = 'PETS' AND household_id = ? AND created_by_user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY id`,
  );
  const revoke = db.prepare('UPDATE share_links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL AND expires_at > ?');
  const purge = db.prepare('DELETE FROM share_links WHERE expires_at < ? OR revoked_at < ?');
  const pseudonymizeSnapshot = db.prepare('UPDATE share_links SET pet_owner_user_id_at_creation = ? WHERE pet_owner_user_id_at_creation = ?');
  const all = db.prepare<[], ShareLinkRow>(`SELECT ${SHARE_LINK_COLUMNS} FROM share_links ORDER BY id`);
  return {
    async lockScope() {
      // BEGIN IMMEDIATE de la unidad de trabajo: un solo escritor a la vez
    },
    async lockLink() {
      // BEGIN IMMEDIATE de la unidad de trabajo
    },
    async listPetsByHousehold(householdId, retainedSince) {
      return petsOfHousehold.all(householdId, retainedSince, retainedSince).map(toShareLink);
    },
    async listActivePetsByCreator(householdId, createdByUserId, now) {
      return activePetsOfCreator.all(householdId, createdByUserId, now).map(toShareLink);
    },
    async insert(link) {
      try {
        insert.run(
          link.id,
          link.tokenHash,
          link.scope,
          link.petId,
          link.householdId,
          link.createdByUserId,
          link.createdAt,
          link.expiresInDays,
          link.expiresAt,
          link.revokedAt,
          link.includeMicrochip ? 1 : 0,
          link.includeClinicalFiles ? 1 : 0,
          link.includeDeceasedAt ? 1 : 0,
          link.idempotencyKey,
          link.petOwnerUserIdAtCreation,
        );
      } catch (error) {
        if (error instanceof Error && error.message.includes('share_links.idempotency_key')) throw new ShareLinkIdempotencyConflictError();
        throw error;
      }
    },
    async findByTokenHash(tokenHash) {
      const row = byHash.get(tokenHash);
      return row === undefined ? null : toShareLink(row);
    },
    async findById(id) {
      const row = byId.get(id);
      return row === undefined ? null : toShareLink(row);
    },
    async findByIdempotencyKey(userId, idempotencyKey) {
      const row = byKey.get(userId, idempotencyKey);
      return row === undefined ? null : toShareLink(row);
    },
    async listByScope(scope, scopeId, retainedSince) {
      if (scope === 'PETS') return []; // los `PETS` viven en `listPetsByHousehold` (annex §5.5)
      return (scope === 'PET' ? ofPet : ofHousehold).all(scopeId, retainedSince, retainedSince).map(toShareLink);
    },
    async countActive(scope, scopeId, now) {
      return (scope === 'PET' ? activePet : activeHousehold).get(scopeId, now)!.n;
    },
    async revoke(id, now) {
      return revoke.run(now, id, now).changes === 1;
    },
    async purge(cutoffExclusive) {
      return purge.run(cutoffExclusive, cutoffExclusive).changes;
    },
    async pseudonymizePetOwnerSnapshot(userId, pseudonym) {
      return pseudonymizeSnapshot.run(pseudonym, userId).changes;
    },
    async listAll() {
      return all.all().map(toShareLink);
    },
  };
}

/**
 * `share_link_pets` (ENM-005-E, feature 012): filas del subconjunto estático. La elegibilidad (creación) y la revalidación (cada acceso) son UNA sentencia acotada a 20 ids; la carga de los perfiles
 * es interna a la operación (un solo puerto), y el orden `(name ASC, id ASC)` es el de `REQ-PET-005`.
 * @implements REQ-VET12-001, REQ-VET12-003, INV-VET12-001, INV-VET12-002
 */
function shareLinkPetRepository(db: SqliteDatabase, pets: PetRepositoryPort): ShareLinkPetRepositoryPort {
  const insertRow = db.prepare('INSERT INTO share_link_pets (share_link_id, pet_id) VALUES (?, ?)');
  const ofLink = db.prepare<[string], { pet_id: string }>('SELECT pet_id FROM share_link_pets WHERE share_link_id = ? ORDER BY pet_id');
  const ofLinks = db.prepare<[string], { share_link_id: string; pet_id: string }>('SELECT share_link_id, pet_id FROM share_link_pets WHERE share_link_id IN (SELECT value FROM json_each(?)) ORDER BY share_link_id, pet_id');
  const ofPet = db.prepare<[string], { share_link_id: string }>('SELECT share_link_id FROM share_link_pets WHERE pet_id = ? ORDER BY share_link_id');
  const removeRow = db.prepare('DELETE FROM share_link_pets WHERE share_link_id = ? AND pet_id = ?');
  const OWNED = `(p.owner_user_id = @user OR EXISTS (SELECT 1 FROM pet_co_owners c WHERE c.pet_id = p.id AND c.user_id = @user AND c.status = 'ACTIVE'))`;
  const eligible = db.prepare<{ user: string; household: string; ids: string }, { id: string; requested: number }>(
    `SELECT p.id AS id, (p.id IN (SELECT value FROM json_each(@ids))) AS requested
       FROM pets p JOIN pet_assignments a ON a.pet_id = p.id AND a.household_id = @household
      WHERE ${OWNED}`,
  );
  const survivors = db.prepare<{ link: string; household: string; user: string }, { id: string }>(
    `SELECT p.id AS id
       FROM share_link_pets sp
       JOIN pets p ON p.id = sp.pet_id
       JOIN pet_assignments a ON a.pet_id = p.id AND a.household_id = @household
      WHERE sp.share_link_id = @link AND ${OWNED}`,
  );
  const load = async (ids: readonly string[]): Promise<PetProfile[]> => {
    const found: PetProfile[] = [];
    for (const id of ids) {
      const pet = await pets.findById(id);
      if (pet !== null) found.push(pet);
    }
    return orderPetsForSummary(found);
  };
  return {
    async insertMany(shareLinkId, petIds) {
      for (const petId of petIds) insertRow.run(shareLinkId, petId);
    },
    async listPetIds(shareLinkId) {
      return ofLink.all(shareLinkId).map((r) => r.pet_id);
    },
    async listPetIdsOfLinks(shareLinkIds) {
      const out = new Map<string, string[]>();
      for (const row of ofLinks.all(JSON.stringify(shareLinkIds))) out.set(row.share_link_id, [...(out.get(row.share_link_id) ?? []), row.pet_id]);
      return out;
    },
    async listLinkIdsByPet(petId) {
      return ofPet.all(petId).map((r) => r.share_link_id);
    },
    async deleteRow(shareLinkId, petId) {
      return removeRow.run(shareLinkId, petId).changes === 1;
    },
    async resolveEligible({ userId, householdId, petIds }) {
      const rows = eligible.all({ user: userId, household: householdId, ids: JSON.stringify(petIds) });
      return { eligible: await load(rows.filter((r) => r.requested === 1).map((r) => r.id)), hasAnyEligibleInHousehold: rows.length > 0 };
    },
    async revalidateEligible({ shareLinkId, householdId, creatorUserId }) {
      return load(survivors.all({ link: shareLinkId, household: householdId, user: creatorUserId }).map((r) => r.id));
    },
  };
}

interface ShareAuditRow {
  readonly id: string;
  readonly share_link_id: string | null;
  readonly event_type: ShareAuditEventType;
  readonly occurred_at: string;
  readonly actor_user_id: string | null;
  readonly ip_hmac: string | null;
  readonly fail_count: number;
}

/**
 * `share_link_audit` (REQ-VET-008, REQ-VET-013): sin claves foráneas; los fallos se agregan por `(ip_hmac, ventana)` con un índice único parcial.
 * @implements REQ-VET-008, REQ-VET-013, SC-005-022, SC-005-042
 */
function shareAuditRepository(db: SqliteDatabase): ShareLinkAuditRepositoryPort {
  const columns = 'id, share_link_id, event_type, occurred_at, actor_user_id, ip_hmac, fail_count';
  const insert = db.prepare(`INSERT INTO share_link_audit (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const failure = db.prepare(
    `INSERT INTO share_link_audit (${columns}) VALUES (?, NULL, 'ACCESS_FAILED', ?, NULL, ?, 1)
     ON CONFLICT (ip_hmac, occurred_at) WHERE event_type = 'ACCESS_FAILED' DO UPDATE SET fail_count = share_link_audit.fail_count + 1`,
  );
  const clear = db.prepare('UPDATE share_link_audit SET actor_user_id = NULL WHERE actor_user_id = ?');
  const purge = db.prepare('DELETE FROM share_link_audit WHERE (ip_hmac IS NULL AND occurred_at < ?) OR (ip_hmac IS NOT NULL AND occurred_at < ?)');
  const all = db.prepare<[], ShareAuditRow>(`SELECT ${columns} FROM share_link_audit ORDER BY id`);
  return {
    async insert(row) {
      insert.run(row.id, row.shareLinkId, row.eventType, row.occurredAt, row.actorUserId, row.ipHmac, row.failCount);
    },
    async recordFailure(id, ipHmac, windowStart) {
      failure.run(id, windowStart, ipHmac);
    },
    async clearActor(userId) {
      clear.run(userId);
    },
    async purge({ withoutIpBefore, withIpBefore }) {
      return purge.run(withoutIpBefore, withIpBefore).changes;
    },
    async listAll() {
      return all.all().map((r): ShareAuditRecord => ({ id: r.id, shareLinkId: r.share_link_id, eventType: r.event_type, occurredAt: r.occurred_at, actorUserId: r.actor_user_id, ipHmac: r.ip_hmac, failCount: r.fail_count }));
    },
  };
}

/** `media_deletion_queue` (REQ-GCS-004, REQ-GCS-006): sin clave foránea. @implements REQ-GCS-004, REQ-GCS-006, INV-GCS-002 */
function mediaQueueRepository(db: SqliteDatabase): MediaDeletionQueuePort {
  type QueueRow = { readonly object_key: string; readonly reason: 'INTENT' | 'DELETE'; readonly enqueued_at: string; readonly attempts: number };
  const toEntry = (row: QueueRow): MediaDeletionEntry => ({ objectKey: row.object_key, reason: row.reason, enqueuedAt: row.enqueued_at, attempts: row.attempts });
  const upsert = db.prepare(
    `INSERT INTO media_deletion_queue (object_key, reason, enqueued_at) VALUES (?, ?, ?)
     ON CONFLICT (object_key) DO UPDATE SET reason = CASE WHEN excluded.reason = 'DELETE' THEN 'DELETE' ELSE media_deletion_queue.reason END`,
  );
  const mediaKeys = db.prepare<[string], { key: string }>(`SELECT ${DERIVED_MEDIA_KEY} AS key FROM pet_media WHERE pet_id = ?`);
  const avatarKey = db.prepare<[string], { key: string }>("SELECT 'pets/' || id || '/avatar/' || avatar_object_id AS key FROM pets WHERE id = ? AND avatar_object_id IS NOT NULL");
  const carePhotoKeys = db.prepare<[string], { key: string }>('SELECT object_key AS key FROM care_action_photos WHERE pet_id = ?'); // 023 I (MEDIA-1 de /rama T3699)
  const byKey = db.prepare<[string], QueueRow>('SELECT object_key, reason, enqueued_at, attempts FROM media_deletion_queue WHERE object_key = ?');
  const pending = db.prepare<[number], QueueRow>('SELECT object_key, reason, enqueued_at, attempts FROM media_deletion_queue ORDER BY enqueued_at, object_key LIMIT ?');
  const remove = db.prepare('DELETE FROM media_deletion_queue WHERE object_key = ?');
  const failure = db.prepare('UPDATE media_deletion_queue SET attempts = attempts + 1 WHERE object_key = ?');
  const promote = db.prepare("UPDATE media_deletion_queue SET reason = 'DELETE' WHERE reason = 'INTENT' AND enqueued_at < ?");
  const older = db.prepare<[string], { n: number }>('SELECT count(*) AS n FROM media_deletion_queue WHERE enqueued_at < ?');
  return {
    async enqueue(objectKey, reason, enqueuedAt) {
      upsert.run(objectKey, reason, enqueuedAt);
    },
    async enqueueObjectsOfPet(petId, enqueuedAt) {
      const keys = [...mediaKeys.all(petId), ...avatarKey.all(petId), ...carePhotoKeys.all(petId)].map((row) => row.key);
      for (const key of keys) upsert.run(key, 'DELETE', enqueuedAt);
      return keys;
    },
    async findByKey(objectKey) {
      const row = byKey.get(objectKey);
      return row === undefined ? null : toEntry(row);
    },
    async listPending(limit) {
      return pending.all(limit).map(toEntry);
    },
    async remove(objectKey) {
      remove.run(objectKey);
    },
    async recordFailure(objectKey) {
      failure.run(objectKey);
    },
    async promoteStaleIntents(olderThanExclusive) {
      return promote.run(olderThanExclusive).changes;
    },
    async countOlderThan(cutoffExclusive) {
      return older.get(cutoffExclusive)!.n;
    },
  };
}

/** @implements INV-ARCH-004, INV-PET-005, ERR-INTERNAL-UNEXPECTED */
function recordRepository(db: SqliteDatabase): MedicalRecordRepositoryPort {
  const statements = {} as Record<RecordModule, ModuleStatements>;
  for (const module of RECORD_MODULE_NAMES) {
    const { table } = RECORD_TABLES[module];
    statements[module] = {
      byPet: db.prepare<[string], RecordRow>(`SELECT id, pet_id, data, revision${table === 'weights' ? ', weight_grams' : ''} FROM ${table} WHERE pet_id = ?`),
      insert: db.prepare<(string | number)[]>(`INSERT INTO ${table} (id, pet_id, data, revision${table === 'weights' ? ', weight_grams' : ''}) VALUES (?, ?, ?, ?${table === 'weights' ? ', ?' : ''})`),
      removeForPet: db.prepare<[string]>(`DELETE FROM ${table} WHERE pet_id = ?`),
      update: db.prepare<(string | number)[]>(`UPDATE ${table} SET data = ?, revision = ?${table === 'weights' ? ', weight_grams = ?' : ''} WHERE id = ? AND pet_id = ?`),
      removeOne: db.prepare<[string, string]>(`DELETE FROM ${table} WHERE id = ? AND pet_id = ?`),
    };
  }
  const petOfRecord = db
    .prepare<[string, string, string, string, string, string], { readonly pet_id: unknown }>(
      RECORD_MODULE_NAMES.map((m) => `SELECT pet_id FROM ${RECORD_TABLES[m].table} WHERE id = ?`).join(' UNION ALL ') + ' LIMIT 1',
    );
  return {
    async listForPet(petId) {
      const result = {} as Record<RecordModule, unknown[]>;
      for (const module of RECORD_MODULE_NAMES) {
        const { table, check } = RECORD_TABLES[module];
        result[module] = statements[module].byPet
          .all(petId)
          .map((row) =>
            decode(table, row.id, JSON.stringify(withRevision(table, row.id, row.data, row.revision)), check as Check<{ id: string; petId: string; weightKg?: number }>, (r) =>
              r.id === row.id && r.petId === row.pet_id && (table !== 'weights' || (row.weight_grams === weightKgToGrams(r.weightKg!))),
            ),
          );
      }
      // 017 (REQ-PAR17-004): fecha DESC, hora DESC (sin hora al final), createdAt DESC, id ASC; paridad con memoria y PostgreSQL.
      result['customParameters'] = (result['customParameters'] as Array<unknown>).sort(compareHistoricalRecords as never);
      return result as unknown as PetRecordCollections;
    },
    async findPetIdOfRecord(recordId) {
      const row = petOfRecord.get(recordId, recordId, recordId, recordId, recordId, recordId);
      if (row === undefined) return null;
      if (typeof row.pet_id !== 'string') throw corruptData('records', recordId);
      return row.pet_id;
    },
    async add<M extends RecordModule>(module: M, record: RecordOf<M>) {
      const { table, check } = RECORD_TABLES[module];
      const { data, revision } = encodeRecord(table, record, check as Check<RecordOf<M>>);
      const params: (string | number)[] = [record.id, record.petId, data, revision];
      if (module === 'weights') params.push(weightKgToGrams((record as RecordOf<'weights'>).weightKg));
      statements[module].insert.run(...params);
    },
    async replace<M extends RecordModule>(module: M, record: RecordOf<M>) {
      const { table, check } = RECORD_TABLES[module];
      const { data, revision } = encodeRecord(table, record, check as Check<RecordOf<M>>);
      const params: (string | number)[] = module === 'weights' ? [data, revision, weightKgToGrams((record as RecordOf<'weights'>).weightKg)] : [data, revision];
      const result = statements[module].update.run(...params, record.id, record.petId);
      if (result.changes !== 1) throw corruptData(table, record.id);
    },
    async remove(module, petId, recordId) {
      return statements[module].removeOne.run(recordId, petId).changes === 1;
    },
    async deleteForPet(petId) {
      for (const module of RECORD_MODULE_NAMES) statements[module].removeForPet.run(petId);
    },
  };
}

/** @implements INV-ARCH-004, INV-HOUSE-003, ERR-INTERNAL-UNEXPECTED */
function householdRepository(db: SqliteDatabase): HouseholdRepositoryPort {
  const byId = db.prepare<[string], KeyedRow>('SELECT id, owner_user_id, data FROM households WHERE id = ?');
  const insert = db.prepare('INSERT INTO households (id, owner_user_id, data) VALUES (?, ?, ?)');
  // C5: ON DELETE CASCADE borra las membresías del hogar en la misma sentencia; las mascotas no se tocan.
  const remove = db.prepare('DELETE FROM households WHERE id = ?');
  const membershipColumns = 'membership_id, household_id, user_id, status, first_joined_at, data';
  const membershipsOf = db.prepare<[string], MembershipRow>(`SELECT ${membershipColumns} FROM household_members WHERE household_id = ?`);
  const membershipsOfUsers = db.prepare<[string], MembershipRow>(
    `SELECT ${membershipColumns} FROM household_members WHERE user_id IN (SELECT value FROM json_each(?))`,
  );
  // INV-HOUSE-003: el índice único parcial rechaza una segunda membresía INVITED o ACTIVE del mismo par.
  // Las columnas role e is_household_owner (0004) reflejan el rol de data; el índice único household_members_one_owner depende de ellas.
  const upsertMembership = db.prepare(
    `INSERT INTO household_members (${membershipColumns}, role, is_household_owner) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (membership_id) DO UPDATE SET household_id = excluded.household_id, user_id = excluded.user_id,
       status = excluded.status, first_joined_at = excluded.first_joined_at, data = excluded.data,
       role = excluded.role, is_household_owner = excluded.is_household_owner`,
  );
  // households.data guarda ownerUserId; la columna y el JSON deben cambiar juntos (decode comprueba que coincidan).
  const updateOwner = db.prepare(`UPDATE households SET owner_user_id = ?, data = json_set(data, '$.ownerUserId', ?) WHERE id = ?`);
  const removeMembershipsOfUser = db.prepare('DELETE FROM household_members WHERE user_id = ?');
  const toHousehold = (row: KeyedRow): Household =>
    decode('households', row.id, row.data, validateHousehold, (h) => h.id === row.id && h.ownerUserId === row.owner_user_id);
  const toMembership = (row: MembershipRow): LegacyHouseholdMember =>
    decode<LegacyHouseholdMember>(
      'household_members',
      row.membership_id,
      row.data,
      isLegacyHouseholdMember,
      (m) =>
        m.membershipId === row.membership_id &&
        m.householdId === row.household_id &&
        m.userId === row.user_id &&
        m.status === row.status &&
        m.firstJoinedAt === row.first_joined_at,
    );
  return {
    async findById(householdId) {
      const row = byId.get(householdId);
      return row === undefined ? null : toHousehold(row);
    },
    async insert(household) {
      insert.run(household.id, household.ownerUserId, encode('households', household.id, household, validateHousehold));
    },
    async deleteWithMemberships(householdId) {
      remove.run(householdId);
    },
    async listMemberships(householdId) {
      return membershipsOf.all(householdId).map(toMembership);
    },
    async listMembershipsOfUsers(userIds) {
      return membershipsOfUsers.all(list(userIds)).map(toMembership);
    },
    async saveMembership(membership) {
      const data = encode('household_members', membership.membershipId, membership, isLegacyHouseholdMember);
      const owner = isOwnerRow(membership);
      const role = owner ? 'ADMIN' : membership.role === 'MEMBER' ? 'READER' : membership.role;
      upsertMembership.run(membership.membershipId, membership.householdId, membership.userId, membership.status, membership.firstJoinedAt, data, role, owner ? 1 : 0);
    },
    async deleteMembershipsOfUser(userId) {
      removeMembershipsOfUser.run(userId);
    },
    async updateOwner(householdId, ownerUserId) {
      if (updateOwner.run(ownerUserId, ownerUserId, householdId).changes !== 1) throw new Error(`households: el hogar ${householdId} no existe`);
    },
  };
}

/** @implements REQ-HOUSE2-003, ERR-INTERNAL-UNEXPECTED */
function assignmentRepository(db: SqliteDatabase): PetAssignmentRepositoryPort {
  const columns = 'pet_id, household_id, assigned_by_user_id, assigned_at';
  const ofHousehold = db.prepare<[string], AssignmentRow>(`SELECT ${columns} FROM pet_assignments WHERE household_id = ? ORDER BY pet_id`);
  const ofPet = db.prepare<[string], AssignmentRow>(`SELECT ${columns} FROM pet_assignments WHERE pet_id = ? ORDER BY household_id`);
  const upsert = db.prepare(
    `INSERT INTO pet_assignments (${columns}) VALUES (?, ?, ?, ?)
     ON CONFLICT (pet_id, household_id) DO UPDATE SET assigned_by_user_id = excluded.assigned_by_user_id, assigned_at = excluded.assigned_at`,
  );
  const remove = db.prepare('DELETE FROM pet_assignments WHERE pet_id = ? AND household_id = ?');
  const removeForHousehold = db.prepare('DELETE FROM pet_assignments WHERE household_id = ?');
  const removeForPet = db.prepare('DELETE FROM pet_assignments WHERE pet_id = ?');
  const toRecord = (row: AssignmentRow): PetAssignmentRecord => ({
    petId: row.pet_id,
    householdId: row.household_id,
    assignedByUserId: row.assigned_by_user_id,
    assignedAt: row.assigned_at,
  });
  return {
    async listByHousehold(householdId) {
      return ofHousehold.all(householdId).map(toRecord);
    },
    async listByPet(petId) {
      return ofPet.all(petId).map(toRecord);
    },
    async save(assignment) {
      upsert.run(assignment.petId, assignment.householdId, assignment.assignedByUserId, assignment.assignedAt);
    },
    async remove(petId, householdId) {
      remove.run(petId, householdId);
    },
    async deleteForHousehold(householdId) {
      removeForHousehold.run(householdId);
    },
    async deleteForPet(petId) {
      removeForPet.run(petId);
    },
  };
}

/** @implements REQ-ACC-002, INV-AUTH-003, ERR-INTERNAL-UNEXPECTED */
function confirmationTokenRepository(db: SqliteDatabase): ConfirmationTokenRepositoryPort {
  const replace = db.prepare(
    `INSERT INTO backup_confirmation_tokens (user_id, token_hash, created_at, expires_at, used_at) VALUES (?, ?, ?, ?, NULL)
     ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at, expires_at = excluded.expires_at, used_at = NULL`,
  );
  const consume = db.prepare('UPDATE backup_confirmation_tokens SET used_at = ? WHERE token_hash = ? AND user_id = ? AND used_at IS NULL AND expires_at > ?');
  const remove = db.prepare('DELETE FROM backup_confirmation_tokens WHERE user_id = ?');
  return {
    async replaceForUser(userId, tokenHash, createdAt, expiresAt) {
      replace.run(userId, tokenHash, createdAt, expiresAt);
    },
    async consume(userId, tokenHash, nowIsoTimestamp) {
      return consume.run(nowIsoTimestamp, tokenHash, userId, nowIsoTimestamp).changes === 1;
    },
    async deleteForUser(userId) {
      remove.run(userId);
    },
  };
}

/** @implements ERR-RATE-LIMITED, ERR-INTERNAL-UNEXPECTED */
function rateLimitRepository(db: SqliteDatabase): RateLimitRepositoryPort {
  const insert = db.prepare('INSERT INTO rate_limit_events (id, scope, subject_user_id, occurred_at) VALUES (?, ?, ?, ?)');
  const count = db.prepare<[string, string, string], { readonly n: number }>(
    'SELECT COUNT(*) AS n FROM rate_limit_events WHERE scope = ? AND subject_user_id = ? AND occurred_at > ?',
  );
  const remove = db.prepare('DELETE FROM rate_limit_events WHERE subject_user_id = ?');
  const purge = db.prepare('DELETE FROM rate_limit_events WHERE scope IN (SELECT value FROM json_each(?)) AND occurred_at < ?');
  const insertIp = db.prepare("INSERT INTO rate_limit_events (id, scope, subject_user_id, subject_ip_hmac, occurred_at) VALUES (?, 'INVITEE_SEARCH_DAILY_IP', NULL, ?, ?)");
  const countIp = db.prepare<[string, string], { readonly n: number }>("SELECT COUNT(*) AS n FROM rate_limit_events WHERE scope = 'INVITEE_SEARCH_DAILY_IP' AND subject_ip_hmac = ? AND occurred_at > ?");
  return {
    async recordIpEvent(event) {
      insertIp.run(event.id, event.ipHmac, event.occurredAt);
    },
    async countIpEventsSince(ipHmac, sinceExclusive) {
      return countIp.get(ipHmac, sinceExclusive)!.n;
    },
    async record(event) {
      insert.run(event.id, event.scope, event.userId, event.occurredAt);
    },
    async countSince(scope, userId, sinceExclusive) {
      return count.get(scope, userId, sinceExclusive)!.n;
    },
    async deleteForUser(userId) {
      remove.run(userId);
    },
    async purgeScopesBefore(scopes, cutoffExclusive) {
      return purge.run(list(scopes), cutoffExclusive).changes;
    },
  };
}

/** @implements REQ-HOUSE2-001, INV-HOUSE-003, ERR-INTERNAL-UNEXPECTED */
function invitationRepository(db: SqliteDatabase): InvitationRepositoryPort {
  const columns = 'id, household_id, invitee_username, invitee_user_id, invited_by_user_id, role_on_join, status, created_at, responded_at, invite_channel';
  const open = db.prepare<[string, string], InvitationRow>(`SELECT ${columns} FROM household_invitations WHERE household_id = ? AND lower(invitee_username) = lower(?) AND status = 'INVITED'`);
  const ofHousehold = db.prepare<[string], InvitationRow>(`SELECT ${columns} FROM household_invitations WHERE household_id = ?`);
  const openForUser = db.prepare<[string], InvitationRow>(
    `SELECT ${columns} FROM household_invitations WHERE invitee_user_id = ? AND status = 'INVITED' ORDER BY created_at ASC, household_id ASC`,
  );
  const upsert = db.prepare(
    `INSERT INTO household_invitations (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET household_id = excluded.household_id, invitee_username = excluded.invitee_username,
       invitee_user_id = excluded.invitee_user_id, invited_by_user_id = excluded.invited_by_user_id, role_on_join = excluded.role_on_join,
       status = excluded.status, created_at = excluded.created_at, responded_at = excluded.responded_at, invite_channel = excluded.invite_channel`,
  );
  const expiredEmail = db.prepare<[string, number], { id: string }>(
    "DELETE FROM household_invitations WHERE id IN (SELECT id FROM household_invitations WHERE invite_channel = 'EMAIL' AND status = 'INVITED' AND created_at <= ? ORDER BY created_at ASC, id ASC LIMIT ?) RETURNING id",
  );
  const removeForUser = db.prepare('DELETE FROM household_invitations WHERE invited_by_user_id = ? OR invitee_user_id = ?');
  const removeForHousehold = db.prepare('DELETE FROM household_invitations WHERE household_id = ?');
  const toRecord = (row: InvitationRow): InvitationRecord => ({
    invitationId: row.id,
    householdId: row.household_id,
    inviteeUsername: row.invitee_username,
    inviteeUserId: row.invitee_user_id,
    roleOnJoin: row.role_on_join as InvitationRecord['roleOnJoin'],
    invitedByUserId: row.invited_by_user_id,
    status: row.status as InvitationRecord['status'],
    createdAt: row.created_at,
    respondedAt: row.responded_at,
    inviteChannel: row.invite_channel as InvitationRecord['inviteChannel'],
  });
  return {
    async findOpen(householdId, inviteeUsername) {
      const row = open.get(householdId, inviteeUsername);
      return row === undefined ? null : toRecord(row);
    },
    async save(invitation) {
      upsert.run(
        invitation.invitationId,
        invitation.householdId,
        invitation.inviteeUsername,
        invitation.inviteeUserId,
        invitation.invitedByUserId,
        invitation.roleOnJoin,
        invitation.status,
        invitation.createdAt,
        invitation.respondedAt,
        invitation.inviteChannel,
      );
    },
    async listOpenForUser(userId) {
      return openForUser.all(userId).map(toRecord);
    },
    async listByHousehold(householdId) {
      return ofHousehold.all(householdId).map(toRecord);
    },
    async deleteForUser(userId) {
      removeForUser.run(userId, userId);
    },
    async deleteForHousehold(householdId) {
      removeForHousehold.run(householdId);
    },
    async purgeEmailInvitedBefore(cutoffInclusive, limit) {
      return expiredEmail.all(cutoffInclusive, limit).map((row) => row.id);
    },
  };
}

/**
 * `audit_log` (data-model §2.12): sin claves foráneas; el CHECK de la tabla rechaza valores fuera de los enums cerrados.
 * @implements REQ-AUD-001, INV-AUD-001, INV-ARCH-005
 */
function auditLogRepository(db: SqliteDatabase): AuditLogRepositoryPort {
  const insert = db.prepare(
    'INSERT INTO audit_log (id, timestamp, executor_user_id, mutation_type, entity_type, entity_id, previous_state_hash, new_state_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const events = db.prepare<[string, string, string, string], { readonly mutation_type: string; readonly executor_user_id: string; readonly timestamp: string }>(
    'SELECT mutation_type, executor_user_id, timestamp FROM audit_log WHERE entity_type = ? AND entity_id = ? AND mutation_type IN (SELECT value FROM json_each(?)) AND timestamp > ?',
  );
  const purgeTypes = db.prepare('DELETE FROM audit_log WHERE mutation_type IN (SELECT value FROM json_each(?)) AND timestamp < ?');
  const pseudonymize = db.prepare(
    'UPDATE audit_log SET executor_user_id = CASE WHEN executor_user_id = @userId THEN @hmac ELSE executor_user_id END, entity_id = CASE WHEN entity_id = @userId THEN @hmac ELSE entity_id END WHERE executor_user_id = @userId OR entity_id = @userId',
  );
  return {
    async insert(entry: AuditEntry) {
      insert.run(entry.id, entry.timestamp, entry.executorUserId, entry.mutationType, entry.entityType, entry.entityId, entry.previousStateHash, entry.newStateHash);
    },
    async pseudonymizeUser(userId, hmac) {
      pseudonymize.run({ userId, hmac });
    },
    async listEvents(entityType, entityId, mutationTypes, sinceExclusive) {
      return events
        .all(entityType, entityId, list(mutationTypes), sinceExclusive)
        .map((row) => ({ mutationType: row.mutation_type, executorUserId: row.executor_user_id, timestamp: row.timestamp }));
    },
    async purgeMutationTypesBefore(mutationTypes, cutoffExclusive) {
      return purgeTypes.run(list(mutationTypes), cutoffExclusive).changes;
    },
  };
}

interface AuthIdentityRow {
  readonly provider: AuthProvider;
  readonly provider_subject: string;
  readonly user_id: string;
  readonly created_at: string;
  readonly email: string | null;
}

/**
 * `auth_identities` (feature 008, REQ-SSO8-001): la identidad se ancla en `(provider, provider_subject)`; `INSERT … ON CONFLICT DO NOTHING` es el «inserta o recupera» atómico
 * (EDGE-008-002). El `sub` solo viaja en parámetros enlazados y nunca en un mensaje de error.
 * @implements REQ-SSO8-001, EDGE-008-002, NFR-008-004
 */
function authIdentityRepository(db: SqliteDatabase): AuthIdentityRepositoryPort {
  const columns = 'provider, provider_subject, user_id, created_at, email';
  const byEmail = db.prepare<[string], AuthIdentityRow>(`SELECT ${columns} FROM auth_identities WHERE lower(email) = lower(?)`);
  const bySubject = db.prepare<[string, string], AuthIdentityRow>(`SELECT ${columns} FROM auth_identities WHERE provider = ? AND provider_subject = ?`);
  const byUser = db.prepare<[string], AuthIdentityRow>(`SELECT ${columns} FROM auth_identities WHERE user_id = ? ORDER BY created_at, provider, provider_subject`);
  const insert = db.prepare(`INSERT INTO auth_identities (${columns}) VALUES (?, ?, ?, ?, ?) ON CONFLICT (provider, provider_subject) DO NOTHING`);
  const removeByUser = db.prepare('DELETE FROM auth_identities WHERE user_id = ? AND provider = ?'); // 024 (T3975)
  const toIdentity = (row: AuthIdentityRow): AuthIdentityRecord => ({ provider: row.provider, providerSubject: row.provider_subject, userId: row.user_id, createdAt: row.created_at, ...(row.email === null ? {} : { email: row.email }) });
  return {
    async findByEmail(normalizedEmail) {
      const row = byEmail.get(normalizedEmail);
      return row === undefined ? null : toIdentity(row);
    },
    async findBySubject(provider, providerSubject) {
      const row = bySubject.get(provider, providerSubject);
      return row === undefined ? null : toIdentity(row);
    },
    async listByUser(userId) {
      return byUser.all(userId).map(toIdentity);
    },
    async insertIfAbsent(identity) {
      return insert.run(identity.provider, identity.providerSubject, identity.userId, identity.createdAt, identity.email ?? null).changes === 1;
    },
    async deleteByUserAndProvider(userId, provider) {
      return removeByUser.run(userId, provider).changes;
    },
  };
}

interface OAuthFlowRow {
  readonly token_hash: string;
  readonly phase: OAuthFlowPhase;
  readonly intent: OAuthFlowIntent;
  readonly state: string | null;
  readonly nonce: string | null;
  readonly code_verifier: string | null;
  readonly user_id: string | null;
  readonly origin_session_hash: string | null;
  readonly pending_subject: string | null;
  readonly pending_email: string | null;
  readonly created_at: string;
  readonly expires_at: string;
  readonly consumed_at: string | null;
  readonly invitation_id: string | null;
}

/**
 * `oauth_flow_states` (feature 008, REQ-SSO8-004, ADR-008-03): estado del flujo en servidor; un solo uso por compare-and-set (`UPDATE … WHERE consumed_at IS NULL AND expires_at > ?`).
 * La forma de cada fase y de cada intención la imponen los CHECK de las migraciones 0017 y 0018 (009: intención DELETE). Ningún valor del estado sale en un mensaje de error.
 * @implements REQ-SSO8-004, REQ-SSO8-003, EDGE-008-007, NFR-008-004
 */
function oauthFlowRepository(db: SqliteDatabase): OAuthFlowStateRepositoryPort {
  const columns = 'token_hash, phase, intent, state, nonce, code_verifier, user_id, origin_session_hash, pending_subject, pending_email, created_at, expires_at, consumed_at, invitation_id';
  const insert = db.prepare(`INSERT INTO oauth_flow_states (${columns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const byHash = db.prepare<[string], OAuthFlowRow>(`SELECT ${columns} FROM oauth_flow_states WHERE token_hash = ?`);
  const consume = db.prepare('UPDATE oauth_flow_states SET consumed_at = ? WHERE token_hash = ? AND phase = ? AND consumed_at IS NULL AND expires_at > ?');
  const purge = db.prepare('DELETE FROM oauth_flow_states WHERE expires_at <= ?');
  // 009 (T1130, REQ-DEL9-001, INV-DEL9-001): prueba de titularidad = fila DELETE ya consumida y con la marca `pending_subject`; se consume eliminándola (1 fila exacta).
  const findProof = db.prepare<[string, string, string, string], OAuthFlowRow>(
    `SELECT ${columns} FROM oauth_flow_states WHERE intent = ? AND user_id = ? AND origin_session_hash = ? AND consumed_at IS NOT NULL AND pending_subject IS NOT NULL AND expires_at > ? ORDER BY consumed_at DESC, token_hash LIMIT 1`,
  );
  const markProof = db.prepare("UPDATE oauth_flow_states SET pending_subject = ? WHERE token_hash = ? AND intent = ? AND consumed_at IS NOT NULL AND pending_subject IS NULL");
  const proofsOfUser = db.prepare("DELETE FROM oauth_flow_states WHERE user_id = ? AND intent IN ('DELETE', 'CREATE_PASSWORD')");
  const consumeProof = db.prepare("DELETE FROM oauth_flow_states WHERE token_hash = ? AND intent = ? AND consumed_at IS NOT NULL AND pending_subject IS NOT NULL AND expires_at > ?");
  const toFlow = (row: OAuthFlowRow): OAuthFlowStateRecord => ({
    tokenHash: row.token_hash,
    phase: row.phase,
    intent: row.intent,
    state: row.state,
    nonce: row.nonce,
    codeVerifier: row.code_verifier,
    userId: row.user_id,
    originSessionHash: row.origin_session_hash,
    pendingSubject: row.pending_subject,
    pendingEmail: row.pending_email,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    consumedAt: row.consumed_at,
    ...(row.invitation_id === null ? {} : { invitationId: row.invitation_id }),
  });
  return {
    async insert(r) {
      insert.run(r.tokenHash, r.phase, r.intent, r.state, r.nonce, r.codeVerifier, r.userId, r.originSessionHash, r.pendingSubject, r.pendingEmail, r.createdAt, r.expiresAt, r.consumedAt, r.invitationId ?? null);
    },
    async findByTokenHash(tokenHash) {
      const row = byHash.get(tokenHash);
      return row === undefined ? null : toFlow(row);
    },
    async consume(tokenHash, nowIsoTimestamp, expectedPhase) {
      if (consume.run(nowIsoTimestamp, tokenHash, expectedPhase, nowIsoTimestamp).changes !== 1) return null;
      return toFlow(byHash.get(tokenHash)!);
    },
    async purgeExpired(nowIsoTimestamp) {
      return purge.run(nowIsoTimestamp).changes;
    },
    async findDeletionProof(userId, originSessionHash, nowIsoTimestamp, intent = 'DELETE') {
      const row = findProof.get(intent, userId, originSessionHash, nowIsoTimestamp);
      return row === undefined ? null : toFlow(row);
    },
    async markDeletionProof(tokenHash, verifiedSubject, intent = 'DELETE') {
      return markProof.run(verifiedSubject, tokenHash, intent).changes === 1;
    },
    async consumeDeletionProof(tokenHash, nowIsoTimestamp, intent = 'DELETE') {
      return consumeProof.run(tokenHash, intent, nowIsoTimestamp).changes === 1;
    },
    async deleteProofsByUser(userId) {
      return proofsOfUser.run(userId).changes;
    },
  };
}

/**
 * Los repositorios sobre una conexión. Las sentencias se preparan una vez.
 * @implements INV-ARCH-005
 */
export function createSqliteRepositories(db: SqliteDatabase): RepositorySet {
  const pets = petRepository(db);
  return {
    users: userRepository(db),
    sessions: sessionRepository(db),
    loginAttempts: loginAttemptRepository(db),
    pets,
    records: recordRepository(db),
    households: householdRepository(db),
    confirmationTokens: confirmationTokenRepository(db),
    rateLimits: rateLimitRepository(db),
    invitations: invitationRepository(db),
    assignments: assignmentRepository(db),
    media: mediaRepository(db),
    mediaQueue: mediaQueueRepository(db),
    auditLog: auditLogRepository(db),
    shareLinks: shareLinkRepository(db),
    shareAudit: shareAuditRepository(db),
    shareLinkPets: shareLinkPetRepository(db, pets),
    scenes: sqliteSceneRepository(db),
    sceneConsents: sqliteSceneConsentRepository(db),
    sceneEmailQuota: sqliteSceneEmailQuotaRepository(db),
    aiUsage: sqliteAiUsageRepository(db),
    aiConsents: sqliteAiConsentRepository(db),
    aiAssistantTurns: sqliteAiAssistantTurnRepository(db),
    userExistenceTrace: sqliteUserExistenceTraceRepository(db),
    adminQuotaResetLog: sqliteAdminQuotaResetLogRepository(db),
    registrationSummaryState: sqliteRegistrationSummaryStateRepository(db),
    usageCounters: sqliteUsageCounterRepository(db),
    userActivity: sqliteUserActivityRepository(db),
    suggestionGroups: sqliteSuggestionGroupRepository(db),
    suggestions: sqliteSuggestionRepository(db),
    suggestionOperators: sqliteSuggestionOperatorRepository(db),
    authIdentities: authIdentityRepository(db),
    oauthFlows: oauthFlowRepository(db),
    adminIdentities: adminIdentityRepository(db),
    adminSessions: adminSessionRepository(db),
    adminFlows: adminFlowRepository(db),
    adminAudit: adminAuditRepository(db),
    adminCredentials: adminCredentialRepository(db),
    adminProfiles: adminProfileRepository(db),
    adminNotificationReads: adminNotificationReadRepository(db),
    adminDelegates: adminDelegateRepository(db),
    registrations: registrationRepository(db),
    adminParameters: adminParameterRepository(db),
    aboutContent: aboutContentRepository(db),
    coOwners: sqliteCoOwnerRepository(db),
    coOwnerUnresolved: sqliteCoOwnerUnresolvedRepository(db),
    ownerRequests: sqliteOwnerRequestRepository(db),
    ipRateEvents: sqliteIpRateEventRepository(db),
    disputeEvidence: sqliteDisputeEvidenceRepository(db),
    careRoutines: sqliteCareRoutineRepository(db),
    careLog: sqliteCareLogRepository(db),
    caregiverAccess: sqliteCaregiverAccessRepository(db),
    careLinks: sqliteCareLinkRepository(db),
    careLinkOptIns: sqliteCareLinkRoutineOptInRepository(db),
    careLinkAudit: sqliteCareLinkAuditRepository(db),
    promoVisits: sqlitePromoVisitRepository(db),
    notifications: sqliteNotificationRepository(db),
    emergencyCards: sqliteEmergencyCardRepository(db),
    finderContacts: sqliteFinderContactRepository(db),
    careActionPhotos: sqliteCareActionPhotoRepository(db),
    emergencyConsents: sqliteEmergencyConsentRepository(db),
    emailInvitations: sqliteEmailInvitationRepository(db),
    emailVerifications: sqliteEmailVerificationRepository(db),
    passwordResets: sqlitePasswordResetRepository(db),
    notificationEmail: sqliteNotificationEmailRepository(db),
    emailSubscriptions: sqliteEmailSubscriptionRepository(db),
    emailSuppressions: sqliteEmailSuppressionRepository(db),
  };
}
