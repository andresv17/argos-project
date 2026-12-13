/**
 * T3112/T3113 y T3132/T3133 (021, Bloques O e I-bis, [GH:#139]): migraciones ADITIVAS `0053_admin_credentials.sql` / `0049_admin_credentials.sql` (3 tablas) y `0054_admin_profiles.sql` /
 * `0050_admin_profiles.sql` (1 tabla) — solo CREATE, sin ALTER/UPDATE/DROP/INSERT, sin clave foranea, filas existentes intactas — y los repositorios `adminCredentials` y `adminProfiles` en memoria y
 * SQLite con el mismo comportamiento (la paridad estatica PostgreSQL vive en `schema-parity.spec.ts`; la viva se OMITE sin `TEST_DATABASE_URL` y no cuenta como verde).
 *
 * @implements REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-010, NFR-021-008, NFR-021-009, INV-021-009, EDGE-021-027, EDGE-021-031
 */
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import type { AdminCredentialRecord } from '../../../src/application/ports/admin-credential.port.ts';
import type { AdminProfileRecord } from '../../../src/application/ports/admin-profile.port.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { DEFAULT_MIGRATIONS_DIR, IN_MEMORY_DATABASE, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';

const PG_DIR = new URL('../../../src/infrastructure/persistence/postgres/migrations/', import.meta.url);
const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

const code = (sql: string): string => sql.replace(/--[^\n]*/g, '');
const T0 = '2026-12-04T10:00:00.000Z';
const T1 = '2026-12-04T10:05:00.000Z';
const A1 = '10000000-0000-4000-8000-000000000001';
const A2 = '10000000-0000-4000-8000-000000000002';
const HASH = (n: number): string => String(n).repeat(64).slice(0, 64);

describe('migraciones 0049/0053 (credenciales) y 0050/0054 (perfiles): aditivas y solo CREATE', () => {
  const files: ReadonlyArray<readonly [string, string, number]> = [
    ['sqlite 0053', join(DEFAULT_MIGRATIONS_DIR, '0053_admin_credentials.sql'), 3],
    ['postgres 0049', fileURLToPath(new URL('0049_admin_credentials.sql', PG_DIR)), 3],
    ['sqlite 0054', join(DEFAULT_MIGRATIONS_DIR, '0054_admin_profiles.sql'), 1],
    ['postgres 0050', fileURLToPath(new URL('0050_admin_profiles.sql', PG_DIR)), 1],
  ];
  it.each(files)('[NFR-021-009][NFR-021-008] %s: solo CREATE TABLE/INDEX, sin ALTER/UPDATE/DROP/INSERT/DELETE ni claves foraneas ni datos', (_name, path, tables) => {
    const sql = code(readFileSync(path, 'utf8'));
    expect(sql.match(/\bCREATE TABLE\b/g)).toHaveLength(tables);
    for (const forbidden of [/\bALTER\b/i, /\bUPDATE\b/i, /\bDROP\b/i, /\bINSERT\b/i, /\bDELETE\b/i, /\bREFERENCES\b/i, /\bFOREIGN KEY\b/i, /\bDEFAULT\b/i]) expect(sql).not.toMatch(forbidden);
    expect(sql).not.toMatch(/password\s+TEXT/i); // solo la huella (`password_hash`), nunca la contrasena
  });

  it('la numeracion es la reservada: SQLite 0053/0054 y PostgreSQL 0049/0050, sin colisiones ni huecos', () => {
    const sqlite = readdirSync(DEFAULT_MIGRATIONS_DIR).sort();
    const pg = readdirSync(fileURLToPath(PG_DIR)).sort();
    for (const list of [sqlite, pg]) expect(new Set(list.map((n) => n.slice(0, 4))).size).toBe(list.length);
    // 023: la numeracion se comprueba por prefijo, no por posicion desde el final (la 023 anade migraciones despues de la 0056).
    const named = (list: string[], prefixes: string[]): string[] => prefixes.map((p) => list.find((n) => n.startsWith(`${p}_`)) ?? `(falta ${p})`);
    expect(named(sqlite, ['0052', '0053', '0054'])).toEqual(['0052_avatar_focus.sql', '0053_admin_credentials.sql', '0054_admin_profiles.sql']); // la 0055 (admin_notification_reads, 021 P) la cubre t3156
    expect(named(pg, ['0048', '0049', '0050'])).toEqual(['0048_avatar_focus.sql', '0049_admin_credentials.sql', '0050_admin_profiles.sql']);
    expect(sqlite.find((n) => n.startsWith('0054_'))).toBe('0054_admin_profiles.sql');
  });

  it('[NFR-021-009] sobre una base anterior las filas existentes de administracion quedan intactas y las tablas nuevas nacen vacias', () => {
    const cache = join(process.cwd(), 'node_modules', '.cache');
    mkdirSync(cache, { recursive: true });
    const dir = mkdtempSync(join(cache, 'argos-t3112-'));
    dirs.push(dir);
    const upTo = join(dir, 'previas');
    mkdirSync(upTo);
    for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR).filter((n) => n < '0053')) writeFileSync(join(upTo, name), readFileSync(join(DEFAULT_MIGRATIONS_DIR, name), 'utf8'));
    const path = join(dir, 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: upTo });
    legacy.prepare("INSERT INTO admin_identities (admin_id, provider, provider_subject, email, created_at) VALUES (?, 'GOOGLE', 'sub-1', 'a@example.test', ?)").run(A1, T0);
    legacy.close();
    const db = openSqliteDatabase(path);
    expect(db.prepare('SELECT admin_id, email FROM admin_identities').all()).toEqual([{ admin_id: A1, email: 'a@example.test' }]);
    for (const table of ['admin_credentials', 'admin_credential_sessions', 'admin_credential_attempts', 'admin_profiles']) expect(db.prepare(`SELECT count(*) FROM ${table}`).pluck().get()).toBe(0);
    db.close();
  });

  it('CHECK de SQLite: usuario 3..64 en minusculas coherente, rol y estado cerrados, temporal sin fecha de cambio solo con must_change, hash de sesion de 64, idioma es y foto coherente', () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const cred = (over: Partial<Record<string, string | number | null>> = {}) => {
      const row = { admin_id: A1, username: 'Ana', username_lower: 'ana', password_hash: 'h', must_change_password: 1, password_changed_at: null, role: 'OPERATOR', status: 'ACTIVE', person_id: null, created_by_admin_id: A2, created_at: T0, updated_at: T0, ...over };
      return db.prepare('INSERT INTO admin_credentials VALUES (@admin_id, @username, @username_lower, @password_hash, @must_change_password, @password_changed_at, @role, @status, @person_id, @created_by_admin_id, @created_at, @updated_at)').run(row);
    };
    expect(() => cred({ username: 'ab', username_lower: 'ab' })).toThrow(/CHECK/);
    expect(() => cred({ username: 'Ana', username_lower: 'Ana' })).toThrow(/CHECK/);
    expect(() => cred({ role: 'ROOT' })).toThrow(/CHECK/);
    expect(() => cred({ status: 'BORRADO' })).toThrow(/CHECK/);
    expect(() => cred({ must_change_password: 0 })).toThrow(/CHECK/);
    expect(cred({ must_change_password: 0, password_changed_at: T1 }).changes).toBe(1);
    expect(() => cred({ admin_id: A2 })).toThrow(/UNIQUE/); // mismo usuario sin distinguir mayusculas
    expect(() => db.prepare('INSERT INTO admin_credential_sessions VALUES (?, ?, ?, ?, NULL)').run('corto', A1, T0, T0)).toThrow(/CHECK/);
    const profile = (over: Partial<Record<string, string | number | null>> = {}) =>
      db.prepare('INSERT INTO admin_profiles VALUES (@admin_id, @display_name, @language, @time_zone, @a, @b, @avatar_version, @avatar_object_id, @version, @created_at, @updated_at)').run({ admin_id: A1, display_name: null, language: 'es', time_zone: null, a: 1, b: 1, avatar_version: 0, avatar_object_id: null, version: 1, created_at: T0, updated_at: T0, ...over });
    expect(() => profile({ language: 'en' })).toThrow(/CHECK/);
    expect(() => profile({ display_name: '' })).toThrow(/CHECK/);
    expect(() => profile({ avatar_object_id: A2, avatar_version: 0 })).toThrow(/CHECK/);
    expect(() => profile({ version: 0 })).toThrow(/CHECK/);
    expect(profile().changes).toBe(1);
    db.close();
  });
});

const credential = (over: Partial<AdminCredentialRecord> = {}): AdminCredentialRecord => ({
  adminId: A1, username: 'Ana.Admin', usernameLower: 'ana.admin', passwordHash: 'scrypt$hash-1', mustChangePassword: true, passwordChangedAt: null, role: 'OPERATOR', status: 'ACTIVE', personId: 'persona-0001', createdByAdminId: A2, createdAt: T0, updatedAt: T0, ...over,
});
const profileRow = (over: Partial<AdminProfileRecord> = {}): AdminProfileRecord => ({
  adminId: A1, displayName: null, language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: true, avatarVersion: 0, avatarObjectId: null, version: 1, createdAt: T0, updatedAt: T0, ...over,
});

const ENGINES: ReadonlyArray<readonly [string, () => UnitOfWorkPort]> = [
  ['memoria', () => new InMemoryUnitOfWork(canonicalState())],
  ['SQLite', () => new SqliteUnitOfWork(openSqliteDatabase(IN_MEMORY_DATABASE))],
];

describe.each(ENGINES)('repositorios adminCredentials y adminProfiles (%s)', (_name, make) => {
  it('[EDGE-021-027] credenciales: unico por admin_id y por usuario en minusculas, busquedas, CAS de la huella y estado', async () => {
    const uow = make();
    await uow.runInTransaction(async (r) => {
      const repo = r.adminCredentials;
      expect(await repo.insertIfAbsent(credential())).toBe(true);
      expect(await repo.insertIfAbsent(credential({ adminId: A2, username: 'ANA.ADMIN' }))).toBe(false);
      expect(await repo.insertIfAbsent(credential())).toBe(false);
      expect(await repo.findByUsernameLower('ana.admin')).toEqual(credential());
      expect((await repo.findByAdminId(A1))?.username).toBe('Ana.Admin');
      expect(await repo.findByAdminId(A2)).toBeNull();
      expect(await repo.findPersonId(A1)).toBe('persona-0001');
      expect((await repo.list(10)).map((c) => c.adminId)).toEqual([A1]);
      // CAS: con la huella equivocada no cambia nada
      expect(await repo.replacePassword(A1, 'otra-huella', { passwordHash: 'x', mustChangePassword: false, passwordChangedAt: T1, updatedAt: T1 })).toBe(false);
      expect(await repo.replacePassword(A1, 'scrypt$hash-1', { passwordHash: 'scrypt$hash-2', mustChangePassword: false, passwordChangedAt: T1, updatedAt: T1 })).toBe(true);
      expect(await repo.findByAdminId(A1)).toMatchObject({ passwordHash: 'scrypt$hash-2', mustChangePassword: false, passwordChangedAt: T1, updatedAt: T1 });
      expect(await repo.setStatus(A1, 'DISABLED', T1)).toBe(true);
      expect(await repo.setStatus(A2, 'DISABLED', T1)).toBe(false);
      expect(await repo.findByAdminId(A1)).toMatchObject({ status: 'DISABLED', passwordHash: 'scrypt$hash-2', mustChangePassword: false }); // reactivar conserva huella y cambio
    });
  });

  it('sesiones por contrasena: touch solo si vigente, revocacion CAS, revokeOtherSessions conserva la actual, purga y borrado por administrador', async () => {
    const uow = make();
    await uow.runInTransaction(async (r) => {
      const repo = r.adminCredentials;
      for (const [i, admin] of [[1, A1], [2, A1], [3, A1], [4, A2]] as const) await repo.insertSession({ tokenHash: HASH(i), adminId: admin, createdAt: T0, lastActivityAt: T0, revokedAt: null });
      await repo.touchSession(HASH(1), T1);
      expect((await repo.findSessionByTokenHash(HASH(1)))?.lastActivityAt).toBe(T1);
      expect(await repo.revokeSession(HASH(2), T1)).toBe(true);
      expect(await repo.revokeSession(HASH(2), T1)).toBe(false);
      await repo.touchSession(HASH(2), '2026-12-04T11:00:00.000Z'); // revocada: no se renueva
      expect((await repo.findSessionByTokenHash(HASH(2)))?.lastActivityAt).toBe(T0);
      expect(await repo.revokeOtherSessions(A1, HASH(1), T1)).toBe(1); // solo la 3 (la 2 ya estaba revocada, la 1 es la actual, la 4 es de otro)
      expect(await repo.revokeOtherSessions(A1, HASH(1), T1)).toBe(0);
      expect((await repo.findSessionByTokenHash(HASH(1)))?.revokedAt).toBeNull();
      expect((await repo.findSessionByTokenHash(HASH(4)))?.revokedAt).toBeNull();
      expect(await repo.purgeSessionsCreatedBefore(T0)).toBe(4);
      await repo.insertSession({ tokenHash: HASH(5), adminId: A1, createdAt: T1, lastActivityAt: T1, revokedAt: null });
      expect(await repo.deleteSessionsByAdminId(A1)).toBe(1);
      expect(await repo.findSessionByTokenHash(HASH(5))).toBeNull();
    });
  });

  it('[INV-021-009] fallos de acceso: lista ordenada, reemplazo y purga; la clave es solo el usuario en minusculas', async () => {
    const uow = make();
    await uow.runInTransaction(async (r) => {
      const repo = r.adminCredentials;
      expect(await repo.listFailures('ana')).toEqual([]);
      await repo.replaceFailures('ana', [T1, T0]);
      await repo.replaceFailures('otro', [T0]);
      expect(await repo.listFailures('ana')).toEqual([T0, T1]);
      await repo.replaceFailures('ana', [T1]);
      expect(await repo.listFailures('ana')).toEqual([T1]);
      expect(await repo.purgeFailuresBefore(T1)).toBe(1); // el de `otro`
      await repo.replaceFailures('ana', []);
      expect(await repo.listFailures('ana')).toEqual([]);
    });
  });

  it('[EDGE-021-031][EDGE-021-032] perfiles: sin fila es null; insertIfAbsent unico; replace es CAS por version y la sube en uno', async () => {
    const uow = make();
    await uow.runInTransaction(async (r) => {
      const repo = r.adminProfiles;
      expect(await repo.find(A1)).toBeNull();
      expect(await repo.insertIfAbsent(profileRow())).toBe(true);
      expect(await repo.insertIfAbsent(profileRow({ displayName: 'otro' }))).toBe(false);
      expect(await repo.find(A1)).toEqual(profileRow());
      expect(await repo.replace(profileRow({ displayName: 'Ana', timeZone: 'America/Bogota', notifyOpenDisputes: false, updatedAt: T1 }), 2)).toBe(false); // version obsoleta
      expect(await repo.replace(profileRow({ displayName: 'Ana', timeZone: 'America/Bogota', notifyOpenDisputes: false, avatarVersion: 1, avatarObjectId: A2, updatedAt: T1 }), 1)).toBe(true);
      expect(await repo.findForUpdate(A1)).toEqual(profileRow({ displayName: 'Ana', timeZone: 'America/Bogota', notifyOpenDisputes: false, avatarVersion: 1, avatarObjectId: A2, version: 2, updatedAt: T1 }));
      expect(await repo.find(A2)).toBeNull(); // el sujeto es solo su fila
    });
  });
});
