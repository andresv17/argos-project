/**
 * Repositorios SQLite del acceso de administrador con contraseña y del perfil propio (feature 021, Bloques O e I-bis; migraciones 0053 y 0054). Sentencias preparadas con parámetros enlazados;
 * la huella y los hashes nunca se interpolan ni salen en un mensaje de error. Paridad con Postgres: `postgres-admin-credential-repository.ts`.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, EDGE-021-027, EDGE-021-031, EDGE-021-032
 */

import type { AdminCredentialRecord, AdminCredentialRepositoryPort } from '../../../application/ports/admin-credential.port.ts';
import type { AdminProfileRecord, AdminProfileRepositoryPort } from '../../../application/ports/admin-profile.port.ts';
import type { AdminSessionRecord } from '../../../application/ports/admin.port.ts';
import { NO_PASSWORD_SENTINEL } from '../../../domain/auth/password-sentinel.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface CredentialRow {
  readonly admin_id: string;
  readonly username: string;
  readonly username_lower: string;
  readonly password_hash: string;
  readonly must_change_password: number;
  readonly password_changed_at: string | null;
  readonly role: string;
  readonly status: string;
  readonly person_id: string | null;
  readonly created_by_admin_id: string;
  readonly created_at: string;
  readonly updated_at: string;
}

const CREDENTIAL_COLUMNS = 'admin_id, username, username_lower, password_hash, must_change_password, password_changed_at, role, status, person_id, created_by_admin_id, created_at, updated_at';
const toCredential = (row: CredentialRow): AdminCredentialRecord => ({
  adminId: row.admin_id,
  username: row.username,
  usernameLower: row.username_lower,
  passwordHash: row.password_hash,
  mustChangePassword: row.must_change_password === 1,
  passwordChangedAt: row.password_changed_at,
  role: row.role,
  status: row.status,
  personId: row.person_id,
  createdByAdminId: row.created_by_admin_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

interface SessionRow {
  readonly token_hash: string;
  readonly admin_id: string;
  readonly created_at: string;
  readonly last_activity_at: string;
  readonly revoked_at: string | null;
}

export function adminCredentialRepository(db: SqliteDatabase): AdminCredentialRepositoryPort {
  const insert = db.prepare(`INSERT INTO admin_credentials (${CREDENTIAL_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`);
  const byName = db.prepare<[string], CredentialRow>(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials WHERE username_lower = ?`);
  const byId = db.prepare<[string], CredentialRow>(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials WHERE admin_id = ?`);
  const listAll = db.prepare<[number], CredentialRow>(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials ORDER BY created_at, admin_id LIMIT ?`);
  const person = db.prepare<[string], { person_id: string | null }>('SELECT person_id FROM admin_credentials WHERE admin_id = ?');
  const replace = db.prepare('UPDATE admin_credentials SET password_hash = ?, must_change_password = ?, password_changed_at = ?, updated_at = ? WHERE admin_id = ? AND password_hash = ?');
  const status = db.prepare('UPDATE admin_credentials SET status = ?, updated_at = ? WHERE admin_id = ?');
  const retirable = db.prepare<[string, string, string | null, string | null], { admin_id: string; username_lower: string }>("SELECT admin_id, username_lower FROM admin_credentials WHERE status = 'DISABLED' AND updated_at < ? AND password_hash <> ? AND (? IS NULL OR admin_id = ?)");
  const retire = db.prepare('UPDATE admin_credentials SET username = ?, username_lower = ?, password_hash = ?, person_id = NULL, updated_at = ? WHERE admin_id = ?');

  const insertSession = db.prepare('INSERT INTO admin_credential_sessions (token_hash, admin_id, created_at, last_activity_at, revoked_at) VALUES (?, ?, ?, ?, ?)');
  const sessionByHash = db.prepare<[string], SessionRow>('SELECT token_hash, admin_id, created_at, last_activity_at, revoked_at FROM admin_credential_sessions WHERE token_hash = ?');
  const touch = db.prepare('UPDATE admin_credential_sessions SET last_activity_at = ? WHERE token_hash = ? AND revoked_at IS NULL');
  const revoke = db.prepare('UPDATE admin_credential_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL');
  const revokeOthers = db.prepare('UPDATE admin_credential_sessions SET revoked_at = ? WHERE admin_id = ? AND revoked_at IS NULL AND token_hash <> ?');
  const purgeSessions = db.prepare('DELETE FROM admin_credential_sessions WHERE created_at <= ?');
  const removeSessions = db.prepare('DELETE FROM admin_credential_sessions WHERE admin_id = ?');

  const failures = db.prepare<[string], { failed_at: string }>('SELECT failed_at FROM admin_credential_attempts WHERE username_lower = ? ORDER BY failed_at');
  const clearFailures = db.prepare('DELETE FROM admin_credential_attempts WHERE username_lower = ?');
  const addFailure = db.prepare('INSERT INTO admin_credential_attempts (username_lower, failed_at) VALUES (?, ?)');
  const purgeFailures = db.prepare('DELETE FROM admin_credential_attempts WHERE failed_at < ?');

  return {
    async insertIfAbsent(r) {
      return insert.run(r.adminId, r.username, r.usernameLower, r.passwordHash, r.mustChangePassword ? 1 : 0, r.passwordChangedAt, r.role, r.status, r.personId, r.createdByAdminId, r.createdAt, r.updatedAt).changes === 1;
    },
    async findByUsernameLower(usernameLower) {
      const row = byName.get(usernameLower);
      return row === undefined ? null : toCredential(row);
    },
    async findByAdminId(adminId) {
      const row = byId.get(adminId);
      return row === undefined ? null : toCredential(row);
    },
    async list(limit) {
      return listAll.all(limit).map(toCredential);
    },
    async findPersonId(adminId) {
      return person.get(adminId)?.person_id ?? null;
    },
    async replacePassword(adminId, expectedHash, next) {
      return replace.run(next.passwordHash, next.mustChangePassword ? 1 : 0, next.passwordChangedAt, next.updatedAt, adminId, expectedHash).changes === 1;
    },
    async setStatus(adminId, to, updatedAt) {
      return status.run(to, updatedAt, adminId).changes === 1;
    },
    async anonymizeDisabledBefore(disabledBefore, now, onlyAdminId, excludeAdminIds) {
      const rows = retirable.all(disabledBefore, NO_PASSWORD_SENTINEL, onlyAdminId ?? null, onlyAdminId ?? null).filter((row) => excludeAdminIds?.includes(row.admin_id) !== true);
      for (const row of rows) {
        const alias = `retirado-${row.admin_id}`;
        retire.run(alias, alias, NO_PASSWORD_SENTINEL, now, row.admin_id);
      }
      return rows.map((row) => ({ adminId: row.admin_id, formerUsernameLower: row.username_lower }));
    },
    async insertSession(record: AdminSessionRecord) {
      insertSession.run(record.tokenHash, record.adminId, record.createdAt, record.lastActivityAt, record.revokedAt);
    },
    async findSessionByTokenHash(tokenHash) {
      const row = sessionByHash.get(tokenHash);
      return row === undefined ? null : { tokenHash: row.token_hash, adminId: row.admin_id, createdAt: row.created_at, lastActivityAt: row.last_activity_at, revokedAt: row.revoked_at };
    },
    async touchSession(tokenHash, lastActivityAt) {
      touch.run(lastActivityAt, tokenHash);
    },
    async revokeSession(tokenHash, revokedAt) {
      return revoke.run(revokedAt, tokenHash).changes === 1;
    },
    async revokeOtherSessions(adminId, keepTokenHash, revokedAt) {
      return revokeOthers.run(revokedAt, adminId, keepTokenHash ?? '').changes;
    },
    async purgeSessionsCreatedBefore(cutoff) {
      return purgeSessions.run(cutoff).changes;
    },
    async deleteSessionsByAdminId(adminId) {
      return removeSessions.run(adminId).changes;
    },
    async listFailures(usernameLower) {
      return failures.all(usernameLower).map((row) => row.failed_at);
    },
    async replaceFailures(usernameLower, next) {
      clearFailures.run(usernameLower);
      for (const failedAt of next) addFailure.run(usernameLower, failedAt);
    },
    async purgeFailuresBefore(cutoff) {
      return purgeFailures.run(cutoff).changes;
    },
  };
}

interface ProfileRow {
  readonly admin_id: string;
  readonly display_name: string | null;
  readonly language: string;
  readonly time_zone: string | null;
  readonly notify_pending_registrations: number;
  readonly notify_open_disputes: number;
  readonly avatar_version: number;
  readonly avatar_object_id: string | null;
  readonly version: number;
  readonly created_at: string;
  readonly updated_at: string;
}

const PROFILE_COLUMNS = 'admin_id, display_name, language, time_zone, notify_pending_registrations, notify_open_disputes, avatar_version, avatar_object_id, version, created_at, updated_at';
const toProfile = (row: ProfileRow): AdminProfileRecord => ({
  adminId: row.admin_id,
  displayName: row.display_name,
  language: row.language,
  timeZone: row.time_zone,
  notifyPendingRegistrations: row.notify_pending_registrations === 1,
  notifyOpenDisputes: row.notify_open_disputes === 1,
  avatarVersion: row.avatar_version,
  avatarObjectId: row.avatar_object_id,
  version: row.version,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export function adminProfileRepository(db: SqliteDatabase): AdminProfileRepositoryPort {
  const byId = db.prepare<[string], ProfileRow>(`SELECT ${PROFILE_COLUMNS} FROM admin_profiles WHERE admin_id = ?`);
  const insert = db.prepare(`INSERT INTO admin_profiles (${PROFILE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`);
  const remove = db.prepare('DELETE FROM admin_profiles WHERE admin_id = ?');
  const replace = db.prepare(
    'UPDATE admin_profiles SET display_name = ?, language = ?, time_zone = ?, notify_pending_registrations = ?, notify_open_disputes = ?, avatar_version = ?, avatar_object_id = ?, version = ?, updated_at = ? WHERE admin_id = ? AND version = ?',
  );
  const find = async (adminId: string): Promise<AdminProfileRecord | null> => {
    const row = byId.get(adminId);
    return row === undefined ? null : toProfile(row);
  };
  return {
    find,
    findForUpdate: find, // la transacción de SQLite ya sostiene el candado de escritura
    async insertIfAbsent(r) {
      return insert.run(r.adminId, r.displayName, r.language, r.timeZone, r.notifyPendingRegistrations ? 1 : 0, r.notifyOpenDisputes ? 1 : 0, r.avatarVersion, r.avatarObjectId, r.version, r.createdAt, r.updatedAt).changes === 1;
    },
    async deleteByAdminId(adminId) {
      return remove.run(adminId).changes === 1;
    },
    async replace(next, expectedVersion) {
      return (
        replace.run(next.displayName, next.language, next.timeZone, next.notifyPendingRegistrations ? 1 : 0, next.notifyOpenDisputes ? 1 : 0, next.avatarVersion, next.avatarObjectId, expectedVersion + 1, next.updatedAt, next.adminId, expectedVersion).changes === 1
      );
    },
  };
}
