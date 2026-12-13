import { copyFileSync, mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bootGov, type Gov } from '../../fixtures/admin-governance-015.ts';
import { ELENA, IDENTITY_PASSWORDS, REFERENCE_NOW } from '../../fixtures/identity-fixtures.ts';
import { DEFAULT_MIGRATIONS_DIR, openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { purgeUserExistenceTrace } from '../../../src/application/use-cases/user-existence-trace-maintenance.ts';
import { purgeAfterOf, reservedUntilOf, usernameKeyOf } from '../../../src/domain/account/user-existence-trace.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3573 / T3574 / T3586 (Feature 023, Bloque C, [GH:#164]; contrato admin-users 0.1.0 APPROVED por Neo): traza minima de usuarios (`user_existence_trace`), purga a los 36 meses y reserva del nombre de usuario.
 * REQ-USR23-004, REQ-USR23-005, REQ-USR23-013, INV-023-002, INV-023-004, EDGE-023-006, EDGE-023-017.
 */
let api: Api | null = null;
let gov: Gov | null = null;
afterEach(async () => {
  await api?.close();
  await gov?.api.close();
  api = null;
  gov = null;
});

const PHRASE = 'ELIMINAR MI CUENTA';
interface TraceRow {
  id: string;
  username_pseudonym: string;
  username_key: string;
  requested_at: string;
  accepted_at: string | null;
  removed_at: string | null;
  deletion_channel: string | null;
  deletion_reason: string | null;
  reserved_until: string | null;
  purge_after: string | null;
}
const traceOf = (a: Api, key: string): TraceRow | undefined => a.db.prepare('SELECT * FROM user_existence_trace WHERE username_key = ?').get(key) as TraceRow | undefined;
const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'nueva@outlook.com', adultDeclaration: true, termsAccepted: true, ...overrides });

async function deleteElena(a: Api): Promise<void> {
  const cookie = await a.login('elena.solo');
  const token = await a.issueConfirmationToken(ELENA);
  const done = await a.call('POST', '/api/account/deletion', { cookie, body: { confirmationPhrase: PHRASE, password: IDENTITY_PASSWORDS['elena.solo'], backupConfirmationToken: token } });
  expect(done.status).toBe(204);
}

describe('T3573 la baja voluntaria deja una traza minima [REQ-USR23-004, INV-023-002, EDGE-023-006]', () => {
  it('INV-023-002, REQ-USR23-004: una fila Inactivo con canal SELF_PORTAL, fecha de baja y purge_after = baja + 36 meses; sin correo ni id de cuenta', async () => {
    api = await createIdentityApi();
    await deleteElena(api);
    const rows = api.db.prepare('SELECT * FROM user_existence_trace').all() as TraceRow[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ username_pseudonym: 'elena.solo', username_key: 'elena.solo', deletion_channel: 'SELF_PORTAL', removed_at: REFERENCE_NOW, deletion_reason: null, reserved_until: reservedUntilOf(REFERENCE_NOW), purge_after: purgeAfterOf(REFERENCE_NOW) });
    expect(purgeAfterOf('2026-11-11T12:00:00.000Z')).toBe('2029-11-11T12:00:00.000Z');
    // 0.1.3: la reserva es baja + 30 dias, separada del historial (36 meses); la baja voluntaria no guarda motivo.
    expect(reservedUntilOf('2026-11-11T12:00:00.000Z')).toBe('2026-12-11T12:00:00.000Z');
    expect(Object.keys(rows[0]!).sort()).toEqual(['accepted_at', 'deletion_channel', 'deletion_reason', 'id', 'purge_after', 'removed_at', 'requested_at', 'reserved_until', 'username_key', 'username_pseudonym']);
    expect(JSON.stringify(rows[0])).not.toContain(ELENA);
    expect(JSON.stringify(rows[0])).not.toMatch(/@/);
  });
});

describe('T3586 reserva del nombre 30 dias, historial 36 meses y barrido [REQ-USR23-013, REQ-USR23-005, INV-023-004, EDGE-023-017]', () => {
  it('EDGE-023-017, REQ-USR23-005, REQ-USR23-013: el nombre eliminado (con otras mayusculas) se rechaza igual que uno ocupado; tras vencer purge_after y barrer, queda libre', async () => {
    api = await createIdentityApi();
    await deleteElena(api);
    const occupied = await api.call('POST', '/api/auth/register', { body: registration({ username: 'Vieja.Cuenta', email: 'a1@outlook.com' }), contract: false });
    const reserved = await api.call('POST', '/api/auth/register', { body: registration({ username: 'ELENA.Solo', email: 'a2@outlook.com' }), contract: false });
    expect([problemOf(occupied), problemOf(reserved)]).toEqual([{ status: 409, code: 'ERR-AUTH-USERNAME-TAKEN' }, { status: 409, code: 'ERR-AUTH-USERNAME-TAKEN' }]);
    expect({ ...(reserved.json as object), instance: '' }).toEqual({ ...(occupied.json as object), instance: '' });
    expect(api.db.prepare("SELECT count(*) FROM users WHERE lower(username) = 'elena.solo'").pluck().get()).toBe(0);

    // Antes de vencer, el barrido no libera nada.
    expect(await purgeUserExistenceTrace(api.deps)).toBe(0);
    api.db.prepare("UPDATE user_existence_trace SET purge_after = '2026-11-11T11:59:59.000Z'").run();
    expect(await purgeUserExistenceTrace(api.deps)).toBe(1);
    expect(api.db.prepare('SELECT count(*) FROM user_existence_trace').pluck().get()).toBe(0);
    const free = await api.call('POST', '/api/auth/register', { body: registration({ username: 'ELENA.Solo', email: 'a2@outlook.com' }), contract: false });
    expect(free.status).toBe(201);
  });

  it('0.1.3 (D23-05 b): vencida la reserva de 30 dias el nombre queda libre aunque la fila historica siga (36 meses); el alta nueva abre una fila viva y el historial acumula filas por nombre', async () => {
    api = await createIdentityApi();
    await deleteElena(api);
    const removed = traceOf(api, 'elena.solo')!;
    expect(removed.reserved_until).toBe(reservedUntilOf(REFERENCE_NOW));
    expect(removed.purge_after).toBe(purgeAfterOf(REFERENCE_NOW));
    // Un instante antes del fin de la reserva: aun ocupado. Se vence moviendo `reserved_until` al pasado; el historial NO se toca.
    api.db.prepare("UPDATE user_existence_trace SET reserved_until = '2026-11-11T11:59:59.000Z'").run();
    const free = await api.call('POST', '/api/auth/register', { body: registration({ username: 'ELENA.Solo', email: 'a2@outlook.com' }), contract: false });
    expect(free.status).toBe(201);
    // La fila historica sigue ahi (purge_after intacto) aunque la reserva ya no la proteja.
    expect(traceOf(api, 'elena.solo')).toMatchObject({ id: removed.id, removed_at: REFERENCE_NOW, purge_after: purgeAfterOf(REFERENCE_NOW) });
  });

  it('la clave normalizada quita acentos y mayusculas (la reserva no es una igualdad exacta)', () => {
    expect(usernameKeyOf('Élena.Sólo')).toBe('elena.solo');
    expect(usernameKeyOf('MARÍA_v')).toBe('maria_v');
  });
});

describe('T3573 aceptar abre la traza; rechazar no [REQ-USR23-004, D23-05 a]', () => {
  it('aprobar escribe una fila viva (accepted_at real, sin baja); rechazar no escribe ninguna; la baja completa esa misma fila', async () => {
    gov = await bootGov();
    const register = async (username: string, email: string) => {
      expect((await gov!.api.call('POST', '/api/auth/register', { body: registration({ username, email }), contract: false })).status).toBe(201);
      return (gov!.api.db.prepare('SELECT id FROM users WHERE username = ?').get(username) as { id: string }).id;
    };
    const okId = await register('aceptada.uno', 'uno@outlook.com');
    const noId = await register('rechazada.dos', 'dos@outlook.com');
    expect((await gov.call(gov.root, 'POST', `/api/admin/registrations/${okId}/approve`)).status).toBe(200);
    expect((await gov.call(gov.root, 'POST', `/api/admin/registrations/${noId}/reject`)).status).toBe(200);
    const live = traceOf(gov.api, 'aceptada.uno');
    expect(live).toMatchObject({ username_pseudonym: 'aceptada.uno', removed_at: null, deletion_channel: null, purge_after: null });
    expect(typeof live!.accepted_at).toBe('string');
    expect(traceOf(gov.api, 'rechazada.dos')).toBeUndefined();
  });
});

describe('T3573 relleno de aceptados existentes en la migracion 0063 [REQ-USR23-004, D23-05 a]', () => {
  it('las cuentas ACTIVE entran (accepted_at NULL si son previas a 0020); PENDING y REJECTED no', () => {
    const dir = mkdtempSync(join(tmpdir(), 'argos-0063-'));
    const before = join(dir, 'antes');
    mkdirSync(before);
    for (const name of readdirSync(DEFAULT_MIGRATIONS_DIR)) if (name.endsWith('.sql') && !name.startsWith('0063') && !name.startsWith('0081')) copyFileSync(join(DEFAULT_MIGRATIONS_DIR, name), join(before, name));
    const path = join(dir, 'argos.sqlite');
    const legacy = openSqliteDatabase(path, { migrationsDir: before });
    const insert = legacy.prepare('INSERT INTO users (id, username, password_hash, data, account_status, decided_at, decided_by) VALUES (?, ?, ?, ?, ?, ?, ?)');
    const data = (name: string) => JSON.stringify({ id: name, username: name, createdAt: '2026-01-02T03:04:05.000Z' });
    const admin = '00000000-0000-4000-8000-0000000000aa';
    insert.run('a0000000-0000-4000-8000-000000000001', 'Vieja.Activa', 'scrypt$ocho-caracteres', data('v'), 'ACTIVE', null, null);
    insert.run('a0000000-0000-4000-8000-000000000002', 'nueva.activa', 'scrypt$ocho-caracteres', data('n'), 'ACTIVE', '2026-06-01T00:00:00.000Z', admin);
    insert.run('a0000000-0000-4000-8000-000000000003', 'pendiente', 'scrypt$ocho-caracteres', data('p'), 'PENDING', null, null);
    insert.run('a0000000-0000-4000-8000-000000000004', 'rechazada', 'scrypt$ocho-caracteres', data('r'), 'REJECTED', '2026-06-01T00:00:00.000Z', admin);
    legacy.close();
    const migrated = openSqliteDatabase(path);
    const rows = migrated.prepare('SELECT username_pseudonym AS u, username_key AS k, requested_at AS r, accepted_at AS a, removed_at AS d, length(id) AS len FROM user_existence_trace ORDER BY k').all();
    migrated.close();
    expect(rows).toEqual([
      { u: 'nueva.activa', k: 'nueva.activa', r: '2026-01-02T03:04:05.000Z', a: '2026-06-01T00:00:00.000Z', d: null, len: 36 },
      { u: 'Vieja.Activa', k: 'vieja.activa', r: '2026-01-02T03:04:05.000Z', a: null, d: null, len: 36 },
    ]);
  });
});
