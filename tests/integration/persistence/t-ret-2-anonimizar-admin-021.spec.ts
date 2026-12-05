/**
 * T-RET-2 (021, Bloque R; DD-21-36, DD-21-37, INV-021-015): `scripts/anonymize-admin.ts`, supresion a peticion de un administrador. Simulacro por defecto (sin cambios), `--apply` solo con acta
 * escrita de Neo (existente y no vacia), el usuario raiz se rechaza, y con acta valida anonimiza (alias `retirado-<admin_id completo>`) y borra perfil, intentos y sesiones, y encola la foto.
 * Memoria, SQLite y PostgreSQL real (CTE con `onlyAdminId`; solo con `TEST_DATABASE_URL`, sin ella se omite y no se da por verificada).
 * @implements REQ-ADM21-010, INV-021-015, EDGE-021-036
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminCredentialRecord } from '../../../src/application/ports/admin-credential.port.ts';
import type { AdminProfileRecord } from '../../../src/application/ports/admin-profile.port.ts';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { NO_PASSWORD_SENTINEL } from '../../../src/domain/auth/password-sentinel.ts';
import { adminAvatarObjectKey } from '../../../src/domain/media/media-keys.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { assertActa, assertAllowedTarget, assertRootEmails, parseArgs, rootEmailsFrom, runAnonymizeAdmin, type Args } from '../../../scripts/anonymize-admin.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, createSqliteConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const NOW = '2026-12-05T12:00:00.000Z';
const DAY = 86_400_000;
const at = (ms: number): string => new Date(Date.parse(NOW) + ms).toISOString();
const id = (n: number): string => `c${n}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OBJECT = 'd1000000-0000-4000-8000-000000000001';
const ROOT_EMAIL = 'raiz@example.test';
const HASH = 'scrypt$32768$8$1$c2FsdA==$aGFzaA==';

const credential = (n: number, status: 'ACTIVE' | 'DISABLED'): AdminCredentialRecord => ({
  adminId: id(n), username: `Operadora.${n}`, usernameLower: `operadora.${n}`, passwordHash: HASH, mustChangePassword: false, passwordChangedAt: at(-500 * DAY),
  role: 'OPERATOR', status, personId: `1000000${n}`, createdByAdminId: id(9), createdAt: at(-600 * DAY), updatedAt: at(-10 * DAY),
});
const profile = (n: number): AdminProfileRecord => ({
  adminId: id(n), displayName: `Nombre ${n}`, language: 'es', timeZone: 'America/Bogota', notifyPendingRegistrations: true, notifyOpenDisputes: false,
  avatarVersion: 3, avatarObjectId: OBJECT, version: 4, createdAt: at(-600 * DAY), updatedAt: at(-450 * DAY),
});
const clock = (): FixedClockAdapter => {
  const c = new FixedClockAdapter();
  c.setClock(NOW.slice(0, 10), NOW);
  return c;
};

const dirs: string[] = [];
const disposers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  for (const d of disposers.splice(0)) await d();
});
const tmpFile = (content: string): string => {
  const dir = mkdtempSync(join(tmpdir(), 'acta-'));
  dirs.push(dir);
  const path = join(dir, 'acta.md');
  writeFileSync(path, content);
  return path;
};
const args = (adminId: string, over: Partial<Args> = {}): Args => ({ adminId, db: 'data/argos.sqlite', apply: false, acta: null, confirmPostgres: false, ...over });

describe('T-RET-2 argumentos y compuertas del script', () => {
  it('[DD-21-36] --apply sin acta se rechaza; el simulacro no la exige', () => {
    expect(() => assertActa(args(id(1), { apply: true }))).toThrow(/acta/);
    expect(assertActa(args(id(1)))).toBeUndefined();
  });
  it('[DD-21-36] acta inexistente, directorio o vacia (solo espacios) se rechazan; con contenido pasa', () => {
    expect(() => assertActa(args(id(1), { apply: true, acta: '/no/existe/acta.md' }))).toThrow(/no existe/);
    expect(() => assertActa(args(id(1), { apply: true, acta: tmpdir() }))).toThrow(/no existe o no es un fichero/);
    expect(() => assertActa(args(id(1), { apply: true, acta: tmpFile('  \n\t ') }))).toThrow(/vacia/);
    expect(assertActa(args(id(1), { apply: true, acta: tmpFile(`Orden de Neo: suprimir al administrador ${id(1)}`) }))).toBeUndefined();
  });
  it('[BAJA-1] el acta debe contener el admin_id exacto: sin id u otro id se rechaza; id en cualquier caso/posicion pasa', () => {
    expect(() => assertActa(args(id(1), { apply: true, acta: tmpFile('Orden de Neo: suprimir al administrador') }))).toThrow(/admin_id/);
    expect(() => assertActa(args(id(1), { apply: true, acta: tmpFile(`Orden de Neo: suprimir a ${id(2)}`) }))).toThrow(/admin_id/);
    expect(() => assertActa(args(id(1), { apply: true, acta: tmpFile(`Orden ${id(1).slice(0, 20)} parcial`) }))).toThrow(/admin_id/);
    expect(assertActa(args(id(1), { apply: true, acta: tmpFile(`ORDEN\n${id(1).toUpperCase()}\nfirmado`) }))).toBeUndefined();
    expect(assertActa(args(id(1), { apply: false, acta: tmpFile('sin id') }))).toBeUndefined();
  });
  it('[BAJA-2] ARGOS_ADMIN_EMAILS vacio, ausente o sin correo valido falla cerrado; con correo valido pasa', () => {
    for (const raw of [undefined, '', '   ', ',,', 'basura', 'sin-arroba, otra cosa', '@', 'a@', '@b']) {
      expect(() => assertRootEmails(rootEmailsFrom({ ARGOS_ADMIN_EMAILS: raw }))).toThrow(/ARGOS_ADMIN_EMAILS/);
    }
    expect(() => assertRootEmails([])).toThrow(/ARGOS_ADMIN_EMAILS/);
    try { assertRootEmails(rootEmailsFrom({ ARGOS_ADMIN_EMAILS: 'secreto-basura' })); } catch (e) { expect(String((e as Error).message)).not.toContain('secreto-basura'); }
    expect(assertRootEmails(rootEmailsFrom({ ARGOS_ADMIN_EMAILS: 'basura, Raiz@Example.test' }))).toBeUndefined();
  });
  it('se niega en produccion y en Postgres sin --confirm-postgres; acepta SQLite local', () => {
    expect(() => assertAllowedTarget(args(id(1)), { NODE_ENV: 'production' })).toThrow(/produccion/);
    expect(() => assertAllowedTarget(args(id(1)), { DATABASE_URL: 'postgres://x' })).toThrow(/--confirm-postgres/);
    expect(() => assertAllowedTarget(args(id(1)), { ARGOS_DB_DRIVER: 'postgres' })).toThrow(/--confirm-postgres/);
    expect(assertAllowedTarget(args(id(1), { confirmPostgres: true }), { DATABASE_URL: 'postgres://x' })).toBe('postgres');
    expect(() => assertAllowedTarget(args(id(1), { db: 'postgres://host/db' }), {})).toThrow(/\.sqlite/);
    expect(assertAllowedTarget(args(id(1)), {})).toBe('sqlite');
  });
  it('parseArgs exige --admin-id uuid y reconoce --apply/--acta', () => {
    expect(() => parseArgs([])).toThrow(/--admin-id/);
    expect(() => parseArgs(['--admin-id', 'x'])).toThrow(/--admin-id/);
    expect(parseArgs(['--admin-id', id(1), '--apply', '--acta', 'a.md'])).toMatchObject({ adminId: id(1), apply: true, acta: 'a.md' });
  });
});

const PG_ENABLED = TEST_DATABASE_URL !== undefined && TEST_DATABASE_URL !== '';
const FACTORIES: ReadonlyArray<{ name: string; enabled: boolean; make: () => Promise<UnitOfWorkPort> }> = [
  { name: 'memoria', enabled: true, make: async () => new InMemoryUnitOfWork(canonicalState()) },
  { name: 'PostgreSQL real', enabled: PG_ENABLED, make: async () => ((e) => (disposers.push(() => e.dispose()), e.uowA))(await createPostgresConcurrentEngine()) },
  { name: 'SQLite', enabled: true, make: async () => ((e) => (disposers.push(() => e.dispose()), e.uowA))(await createSqliteConcurrentEngine()) },
];

for (const factory of FACTORIES) {
  describe.skipIf(!factory.enabled)(`T-RET-2 supresion a peticion (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<UnitOfWorkPort> => {
      const uow = await factory.make();
      await uow.runInTransaction(async (r) => {
        // 1 y 4: DISABLED recientes (10 d, muy por debajo de 365). 2: ACTIVE. 3: DISABLED reciente que ES la identidad raiz.
        for (const n of [1, 2, 3, 4]) {
          expect(await r.adminCredentials.insertIfAbsent(credential(n, n === 2 ? 'ACTIVE' : 'DISABLED'))).toBe(true);
          expect(await r.adminProfiles.insertIfAbsent(profile(n))).toBe(true);
        }
        await r.adminIdentities.insertIfAbsent({ adminId: id(3), provider: 'GOOGLE', providerSubject: 'sub-raiz', email: ROOT_EMAIL, createdAt: at(-700 * DAY) });
        await r.adminCredentials.replaceFailures('operadora.1', [at(-1 * DAY)]);
      });
      return uow;
    };
    const run = (uow: UnitOfWorkPort, adminId: string, apply: boolean, acta: string | null = null, rootEmails: readonly string[] = [ROOT_EMAIL]) =>
      runAnonymizeAdmin(args(adminId, { apply, acta }), { uow, clock: clock(), rootEmails });
    const actaFor = (n: number): string => tmpFile(`Orden firmada por Neo: suprimir al administrador ${id(n)}`);
    const cred = (u: UnitOfWorkPort, n: number) => u.runInTransaction((r) => r.adminCredentials.findByAdminId(id(n)));
    const prof = (u: UnitOfWorkPort, n: number) => u.runInTransaction((r) => r.adminProfiles.find(id(n)));
    const snapshot = async (u: UnitOfWorkPort) => JSON.stringify([await cred(u, 1), await cred(u, 4), await prof(u, 1), await prof(u, 4)]);

    it('[DD-21-36] anonymizeDisabledBefore con onlyAdminId limita la baja a esa cuenta aunque otra DISABLED cumpla el corte', async () => {
      const uow = await boot();
      const retired = await uow.runInTransaction((r) => r.adminCredentials.anonymizeDisabledBefore(at(DAY), NOW, id(4)));
      expect(retired.map((x) => x.adminId)).toEqual([id(4)]);
      expect(await cred(uow, 4)).toMatchObject({ usernameLower: `retirado-${id(4)}`, passwordHash: NO_PASSWORD_SENTINEL, personId: null });
      expect(await cred(uow, 1)).toEqual(credential(1, 'DISABLED'));
      expect(await cred(uow, 2)).toEqual(credential(2, 'ACTIVE'));
    });

    it('[DD-21-36] simulacro por defecto: informa WOULD_RETIRE y no cambia nada', async () => {
      const uow = await boot();
      const before = await snapshot(uow);
      expect(await run(uow, id(1), false)).toBe('WOULD_RETIRE');
      expect(await snapshot(uow)).toBe(before);
    });

    it('[DD-21-36] --apply sin acta y con acta vacia se rechazan ANTES de tocar nada', async () => {
      const uow = await boot();
      const before = await snapshot(uow);
      await expect(run(uow, id(1), true)).rejects.toThrow(/acta/);
      await expect(run(uow, id(1), true, tmpFile('   '))).rejects.toThrow(/vacia/);
      expect(await snapshot(uow)).toBe(before);
    });

    it('[BAJA-1] --apply con acta sin el admin_id o con el de OTRO administrador se rechaza y no cambia nada', async () => {
      const uow = await boot();
      const before = await snapshot(uow);
      await expect(run(uow, id(1), true, tmpFile('Orden firmada por Neo sin identificador'))).rejects.toThrow(/admin_id/);
      await expect(run(uow, id(1), true, actaFor(4))).rejects.toThrow(/admin_id/);
      expect(await snapshot(uow)).toBe(before);
    });

    it('[BAJA-2] sin correos raiz validos falla cerrado en simulacro y en --apply, sin tocar nada', async () => {
      const uow = await boot();
      const before = await snapshot(uow);
      for (const bad of [[], rootEmailsFrom({ ARGOS_ADMIN_EMAILS: 'basura' })]) {
        await expect(run(uow, id(1), false, null, bad)).rejects.toThrow(/ARGOS_ADMIN_EMAILS/);
        await expect(run(uow, id(1), true, actaFor(1), bad)).rejects.toThrow(/ARGOS_ADMIN_EMAILS/);
      }
      expect(await snapshot(uow)).toBe(before);
    });

    it('[DD-21-36] el usuario raiz se rechaza aun con acta valida, y no se toca', async () => {
      const uow = await boot();
      const before = JSON.stringify([await cred(uow, 3), await prof(uow, 3)]);
      expect(await run(uow, id(3), true, actaFor(3))).toBe('ROOT_PROTECTED');
      expect(JSON.stringify([await cred(uow, 3), await prof(uow, 3)])).toBe(before);
    });

    it('rechaza ACTIVE (se deshabilita primero) e id inexistente, sin cambios', async () => {
      const uow = await boot();
      expect(await run(uow, id(2), true, actaFor(2))).toBe('NOT_DISABLED');
      expect(await run(uow, id(8), true, actaFor(8))).toBe('NOT_FOUND');
      expect(await cred(uow, 2)).toEqual(credential(2, 'ACTIVE'));
    });

    it('[H-RAMA-03] --apply borra tambien las lecturas de la campana de ESE administrador y solo las suyas', async () => {
      const uow = await boot();
      const ev = [{ key: 'REGISTRATION:a', createdAt: at(-1 * DAY) }];
      await uow.runInTransaction(async (r) => {
        for (const n of [1, 4]) await r.adminNotificationReads.markRead(id(n), ev, at(-1 * DAY));
      });
      const reads = (n: number) => uow.runInTransaction((r) => r.adminNotificationReads.listReadKeys(id(n), at(-10 * DAY), 50));
      expect(await run(uow, id(1), false)).toBe('WOULD_RETIRE'); // simulacro: no borra
      expect(await reads(1)).toHaveLength(1);
      expect(await run(uow, id(1), true, actaFor(1))).toBe('RETIRED');
      expect(await reads(1)).toEqual([]);
      expect(await reads(4)).toHaveLength(1);
    });

    it('[DD-21-36/37] --apply con acta valida anonimiza SOLO a esa cuenta (alias con admin_id completo), borra perfil e intentos y encola la foto; es idempotente', async () => {
      const uow = await boot();
      const acta = actaFor(1);
      expect(await run(uow, id(1), true, acta)).toBe('RETIRED');
      expect(await cred(uow, 1)).toEqual({ ...credential(1, 'DISABLED'), username: `retirado-${id(1)}`, usernameLower: `retirado-${id(1)}`, passwordHash: NO_PASSWORD_SENTINEL, personId: null, updatedAt: NOW });
      expect(await prof(uow, 1)).toBeNull();
      expect((await uow.runInTransaction((r) => r.mediaQueue.findByKey(adminAvatarObjectKey(id(1), OBJECT))))?.reason).toBe('DELETE');
      expect(await uow.runInTransaction((r) => r.adminCredentials.listFailures('operadora.1'))).toEqual([]);
      // La otra cuenta DISABLED (4, tambien reciente) y la ACTIVE (2) quedan intactas: la baja es por admin_id, no por corte.
      expect(await cred(uow, 4)).toEqual(credential(4, 'DISABLED'));
      expect(await prof(uow, 4)).toEqual(profile(4));
      expect(await run(uow, id(1), true, acta)).toBe('ALREADY_RETIRED');
    });
  });
}
