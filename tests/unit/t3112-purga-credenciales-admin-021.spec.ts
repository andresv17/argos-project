import { describe, expect, it } from 'vitest';
import { purgeAdminCredentialData } from '../../src/application/use-cases/maintenance-use-cases.ts';
import { IN_MEMORY_DATABASE, openSqliteDatabase } from '../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { SqliteUnitOfWork } from '../../src/infrastructure/persistence/sqlite/sqlite-unit-of-work.ts';

/** H-RAMA-021O-03 (021, Bloque O): la rutina de mantenimiento purga sesiones e intentos caducados del acceso con contrasena; solo filas caducadas y nunca `admin_credentials`/`admin_profiles`. */
const NOW = '2026-12-04T12:00:00.000Z';
const OLD = '2026-12-04T10:00:00.000Z';
const FRESH = '2026-12-04T11:55:00.000Z';
const ID = '11111111-1111-4111-8111-111111111111';

describe('[H-RAMA-021O-03] mantenimiento purga el acceso de administrador con contrasena', () => {
  it('borra sesiones de mas de 30 min y fallos fuera de la ventana; conserva lo vigente y las cuentas', async () => {
    const db = openSqliteDatabase(IN_MEMORY_DATABASE);
    const uow = new SqliteUnitOfWork(db);
    await uow.runInTransaction(async (r) => {
      const sess = (hash: string, createdAt: string) => ({ tokenHash: hash.repeat(64).slice(0, 64), adminId: ID, createdAt, lastActivityAt: createdAt, revokedAt: null });
      await r.adminCredentials.insertSession(sess('a', OLD));
      await r.adminCredentials.insertSession(sess('b', FRESH));
      await r.adminCredentials.replaceFailures('ana', [OLD, FRESH]);
    });
    const result = await purgeAdminCredentialData({ uow, clock: { nowIsoTimestamp: () => NOW } } as never);
    expect(result.sessionsPurged).toBe(1);
    expect(result.attemptsPurged).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM admin_credential_sessions').get() as { n: number }).n).toBe(1);
    expect(db.prepare('SELECT failed_at FROM admin_credential_attempts').all()).toEqual([{ failed_at: FRESH }]);
    db.close();
  });
});
