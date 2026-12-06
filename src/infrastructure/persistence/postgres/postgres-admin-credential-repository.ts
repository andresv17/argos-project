/**
 * Repositorios PostgreSQL del acceso de administrador con contraseña y del perfil propio (feature 021, Bloques O e I-bis; migraciones 0049 y 0050). Paridad con SQLite:
 * `sqlite-admin-credential-repository.ts`. Consultas con parámetros enlazados; la huella y los hashes nunca se interpolan ni salen en un mensaje de error.
 *
 * @implements REQ-ADM21-005, REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, EDGE-021-027, EDGE-021-031, EDGE-021-032
 */

import type { AdminCredentialRecord, AdminCredentialRepositoryPort } from '../../../application/ports/admin-credential.port.ts';
import type { AdminProfileRecord, AdminProfileRepositoryPort } from '../../../application/ports/admin-profile.port.ts';
import { NO_PASSWORD_SENTINEL } from '../../../domain/auth/password-sentinel.ts';
import type { PoolClientLike } from './postgres-database.ts';

type Row = Record<string, unknown>;
const nullable = (value: unknown): string | null => (value === null || value === undefined ? null : String(value));

const CREDENTIAL_COLUMNS = 'admin_id, username, username_lower, password_hash, must_change_password, password_changed_at, role, status, person_id, created_by_admin_id, created_at, updated_at';
const toCredential = (row: Row): AdminCredentialRecord => ({
  adminId: String(row['admin_id']),
  username: String(row['username']),
  usernameLower: String(row['username_lower']),
  passwordHash: String(row['password_hash']),
  mustChangePassword: Number(row['must_change_password']) === 1,
  passwordChangedAt: nullable(row['password_changed_at']),
  role: String(row['role']),
  status: String(row['status']),
  personId: nullable(row['person_id']),
  createdByAdminId: String(row['created_by_admin_id']),
  createdAt: String(row['created_at']),
  updatedAt: String(row['updated_at']),
});

const SESSION_COLUMNS = 'token_hash, admin_id, created_at, last_activity_at, revoked_at';

export function adminCredentialRepository(client: PoolClientLike): AdminCredentialRepositoryPort {
  return {
    async insertIfAbsent(r) {
      const result = await client.query(`INSERT INTO admin_credentials (${CREDENTIAL_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) ON CONFLICT DO NOTHING`, [
        r.adminId, r.username, r.usernameLower, r.passwordHash, r.mustChangePassword ? 1 : 0, r.passwordChangedAt, r.role, r.status, r.personId, r.createdByAdminId, r.createdAt, r.updatedAt,
      ]);
      return (result.rowCount ?? 0) === 1;
    },
    async findByUsernameLower(usernameLower) {
      const { rows } = await client.query(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials WHERE username_lower = $1`, [usernameLower]);
      return rows[0] === undefined ? null : toCredential(rows[0]);
    },
    async findByAdminId(adminId) {
      const { rows } = await client.query(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials WHERE admin_id = $1`, [adminId]);
      return rows[0] === undefined ? null : toCredential(rows[0]);
    },
    async list(limit) {
      const { rows } = await client.query(`SELECT ${CREDENTIAL_COLUMNS} FROM admin_credentials ORDER BY created_at, admin_id LIMIT $1`, [limit]);
      return rows.map(toCredential);
    },
    async findPersonId(adminId) {
      const { rows } = await client.query('SELECT person_id FROM admin_credentials WHERE admin_id = $1', [adminId]);
      return rows[0] === undefined ? null : nullable(rows[0]['person_id']);
    },
    async replacePassword(adminId, expectedHash, next) {
      const result = await client.query('UPDATE admin_credentials SET password_hash = $1, must_change_password = $2, password_changed_at = $3, updated_at = $4 WHERE admin_id = $5 AND password_hash = $6', [
        next.passwordHash, next.mustChangePassword ? 1 : 0, next.passwordChangedAt, next.updatedAt, adminId, expectedHash,
      ]);
      return (result.rowCount ?? 0) === 1;
    },
    async setStatus(adminId, to, updatedAt) {
      const result = await client.query('UPDATE admin_credentials SET status = $1, updated_at = $2 WHERE admin_id = $3', [to, updatedAt, adminId]);
      return (result.rowCount ?? 0) === 1;
    },
    async anonymizeDisabledBefore(disabledBefore, now, onlyAdminId, excludeAdminIds) {
      // Una sola sentencia: la CTE bloquea y lee las filas (con su usuario ANTIGUO) y el UPDATE las anonimiza; el SELECT final devuelve lo leido antes de escribir.
      const { rows } = await client.query(
        `WITH retirable AS (
           SELECT admin_id, username_lower FROM admin_credentials WHERE status = 'DISABLED' AND updated_at < $1 AND password_hash <> $2 AND ($4::text IS NULL OR admin_id = $4::text) AND NOT (admin_id = ANY($5::text[])) FOR UPDATE
         ), retired AS (
           UPDATE admin_credentials c SET username = 'retirado-' || c.admin_id, username_lower = 'retirado-' || c.admin_id, password_hash = $2, person_id = NULL, updated_at = $3
           FROM retirable r WHERE c.admin_id = r.admin_id RETURNING c.admin_id
         )
         SELECT r.admin_id, r.username_lower FROM retirable r JOIN retired d ON d.admin_id = r.admin_id ORDER BY r.admin_id`,
        [disabledBefore, NO_PASSWORD_SENTINEL, now, onlyAdminId ?? null, [...(excludeAdminIds ?? [])]],
      );
      return rows.map((row) => ({ adminId: String(row['admin_id']), formerUsernameLower: String(row['username_lower']) }));
    },
    async insertSession(r) {
      await client.query(`INSERT INTO admin_credential_sessions (${SESSION_COLUMNS}) VALUES ($1, $2, $3, $4, $5)`, [r.tokenHash, r.adminId, r.createdAt, r.lastActivityAt, r.revokedAt]);
    },
    async findSessionByTokenHash(tokenHash) {
      const { rows } = await client.query(`SELECT ${SESSION_COLUMNS} FROM admin_credential_sessions WHERE token_hash = $1`, [tokenHash]);
      const row = rows[0];
      return row === undefined
        ? null
        : { tokenHash: String(row['token_hash']), adminId: String(row['admin_id']), createdAt: String(row['created_at']), lastActivityAt: String(row['last_activity_at']), revokedAt: nullable(row['revoked_at']) };
    },
    async touchSession(tokenHash, lastActivityAt) {
      await client.query('UPDATE admin_credential_sessions SET last_activity_at = $1 WHERE token_hash = $2 AND revoked_at IS NULL', [lastActivityAt, tokenHash]);
    },
    async revokeSession(tokenHash, revokedAt) {
      const result = await client.query('UPDATE admin_credential_sessions SET revoked_at = $1 WHERE token_hash = $2 AND revoked_at IS NULL', [revokedAt, tokenHash]);
      return (result.rowCount ?? 0) === 1;
    },
    async revokeOtherSessions(adminId, keepTokenHash, revokedAt) {
      const result = await client.query('UPDATE admin_credential_sessions SET revoked_at = $1 WHERE admin_id = $2 AND revoked_at IS NULL AND token_hash <> $3', [revokedAt, adminId, keepTokenHash ?? '']);
      return result.rowCount ?? 0;
    },
    async purgeSessionsCreatedBefore(cutoff) {
      const result = await client.query('DELETE FROM admin_credential_sessions WHERE created_at <= $1', [cutoff]);
      return result.rowCount ?? 0;
    },
    async deleteSessionsByAdminId(adminId) {
      const result = await client.query('DELETE FROM admin_credential_sessions WHERE admin_id = $1', [adminId]);
      return result.rowCount ?? 0;
    },
    async listFailures(usernameLower) {
      const { rows } = await client.query('SELECT failed_at FROM admin_credential_attempts WHERE username_lower = $1 ORDER BY failed_at', [usernameLower]);
      return rows.map((row) => String(row['failed_at']));
    },
    async replaceFailures(usernameLower, next) {
      await client.query('DELETE FROM admin_credential_attempts WHERE username_lower = $1', [usernameLower]);
      for (const failedAt of next) await client.query('INSERT INTO admin_credential_attempts (username_lower, failed_at) VALUES ($1, $2)', [usernameLower, failedAt]);
    },
    async purgeFailuresBefore(cutoff) {
      const result = await client.query('DELETE FROM admin_credential_attempts WHERE failed_at < $1', [cutoff]);
      return result.rowCount ?? 0;
    },
  };
}

const PROFILE_COLUMNS = 'admin_id, display_name, language, time_zone, notify_pending_registrations, notify_open_disputes, avatar_version, avatar_object_id, version, created_at, updated_at';
const toProfile = (row: Row): AdminProfileRecord => ({
  adminId: String(row['admin_id']),
  displayName: nullable(row['display_name']),
  language: String(row['language']),
  timeZone: nullable(row['time_zone']),
  notifyPendingRegistrations: Number(row['notify_pending_registrations']) === 1,
  notifyOpenDisputes: Number(row['notify_open_disputes']) === 1,
  avatarVersion: Number(row['avatar_version']),
  avatarObjectId: nullable(row['avatar_object_id']),
  version: Number(row['version']),
  createdAt: String(row['created_at']),
  updatedAt: String(row['updated_at']),
});

export function adminProfileRepository(client: PoolClientLike): AdminProfileRepositoryPort {
  return {
    async find(adminId) {
      const { rows } = await client.query(`SELECT ${PROFILE_COLUMNS} FROM admin_profiles WHERE admin_id = $1`, [adminId]);
      return rows[0] === undefined ? null : toProfile(rows[0]);
    },
    async findForUpdate(adminId) {
      const { rows } = await client.query(`SELECT ${PROFILE_COLUMNS} FROM admin_profiles WHERE admin_id = $1 FOR UPDATE`, [adminId]);
      return rows[0] === undefined ? null : toProfile(rows[0]);
    },
    async insertIfAbsent(r) {
      const result = await client.query(`INSERT INTO admin_profiles (${PROFILE_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) ON CONFLICT DO NOTHING`, [
        r.adminId, r.displayName, r.language, r.timeZone, r.notifyPendingRegistrations ? 1 : 0, r.notifyOpenDisputes ? 1 : 0, r.avatarVersion, r.avatarObjectId, r.version, r.createdAt, r.updatedAt,
      ]);
      return (result.rowCount ?? 0) === 1;
    },
    async deleteByAdminId(adminId) {
      const result = await client.query('DELETE FROM admin_profiles WHERE admin_id = $1', [adminId]);
      return (result.rowCount ?? 0) === 1;
    },
    async replace(next, expectedVersion) {
      const result = await client.query(
        'UPDATE admin_profiles SET display_name = $1, language = $2, time_zone = $3, notify_pending_registrations = $4, notify_open_disputes = $5, avatar_version = $6, avatar_object_id = $7, version = $8, updated_at = $9 WHERE admin_id = $10 AND version = $11',
        [next.displayName, next.language, next.timeZone, next.notifyPendingRegistrations ? 1 : 0, next.notifyOpenDisputes ? 1 : 0, next.avatarVersion, next.avatarObjectId, expectedVersion + 1, next.updatedAt, next.adminId, expectedVersion],
      );
      return (result.rowCount ?? 0) === 1;
    },
  };
}
