/**
 * T-RET-1 (021, Bloque R; anexo `admin-data-retention-annex.md` DD-21-31..35, INV-021-015, EDGE-021-036/037): la purga de mantenimiento da de baja definitiva a los administradores `DISABLED` con
 * mas de `ADMIN_DELEGATE_DISABLED_RETENTION_DAYS` dias (misma constante que 011, una sola purga con la de delegados): anonimiza `admin_credentials` (esqueleto), borra `admin_profiles` y sus intentos,
 * y encola el borrado de la foto. Memoria, SQLite y PostgreSQL real (solo con `TEST_DATABASE_URL`; sin ella no se da por verificado).
 * @implements INV-021-015, EDGE-021-036, EDGE-021-037, REQ-ADM21-010, INV-ARCH-006
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminCredentialRecord } from '../../../src/application/ports/admin-credential.port.ts';
import type { AdminProfileRecord } from '../../../src/application/ports/admin-profile.port.ts';
import type { AdminDelegateRecord } from '../../../src/application/ports/admin.port.ts';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { purgeDelegateData, runMaintenance } from '../../../src/application/use-cases/maintenance-use-cases.ts';
import { NO_PASSWORD_SENTINEL } from '../../../src/domain/auth/password-sentinel.ts';
import { adminAvatarObjectKey } from '../../../src/domain/media/media-keys.ts';
import { ScryptPasswordHasherAdapter } from '../../../src/infrastructure/adapters/scrypt-password-hasher.adapter.ts';
import { FixedClockAdapter } from '../../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { ADMIN_DELEGATE_DISABLED_RETENTION_DAYS } from '../../../src/infrastructure/config/app-config.ts';
import { InMemoryUnitOfWork } from '../../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, createSqliteConcurrentEngine, TEST_DATABASE_URL } from '../../fixtures/concurrent-engines.ts';

const NOW = '2026-12-05T12:00:00.000Z';
const DAY = 86_400_000;
const at = (ms: number): string => new Date(Date.parse(NOW) + ms).toISOString();
// El alias es `retirado-<admin_id completo>` (DD-21-37): unico aunque dos ids compartan sus 8 primeros caracteres.
const id = (n: number): string => `c${n}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const OBJECT = (n: number): string => `d1000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CREATOR = id(9);
const HASH = 'scrypt$32768$8$1$c2FsdA==$aGFzaA==';

const credential = (n: number, status: 'ACTIVE' | 'DISABLED', updatedAt: string): AdminCredentialRecord => ({
  adminId: id(n),
  username: `Operadora.${n}`,
  usernameLower: `operadora.${n}`,
  passwordHash: HASH,
  mustChangePassword: false,
  passwordChangedAt: at(-500 * DAY),
  role: 'OPERATOR',
  status,
  personId: `1000000${n}`,
  createdByAdminId: CREATOR,
  createdAt: at(-600 * DAY),
  updatedAt,
});
const profile = (n: number, withPhoto: boolean): AdminProfileRecord => ({
  adminId: id(n),
  displayName: `Nombre ${n}`,
  language: 'es',
  timeZone: 'America/Bogota',
  notifyPendingRegistrations: true,
  notifyOpenDisputes: false,
  avatarVersion: withPhoto ? 3 : 0,
  avatarObjectId: withPhoto ? OBJECT(n) : null,
  version: 4,
  createdAt: at(-600 * DAY),
  updatedAt: at(-450 * DAY),
});
const delegate = (n: number, disabledAt: string): AdminDelegateRecord => ({
  adminId: id(n),
  email: `baja.${n}@example.test`,
  role: 'OPERATOR',
  status: 'DISABLED',
  provider: 'GOOGLE',
  providerSubject: `sub-baja-${n}`,
  invitedAt: at(-500 * DAY),
  invitedExpiresAt: null,
  anchoredAt: at(-499 * DAY),
  disabledAt,
  createdByAdminId: CREATOR,
  createdAt: at(-500 * DAY),
  updatedAt: disabledAt,
});

interface Engine {
  readonly name: string;
  readonly uow: UnitOfWorkPort;
  dispose(): Promise<void>;
}
const engines: Engine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.dispose();
});
const FACTORIES: ReadonlyArray<{ name: string; enabled: boolean; make: () => Promise<Engine> }> = [
  { name: 'memoria', enabled: true, make: async () => ({ name: 'memoria', uow: new InMemoryUnitOfWork(canonicalState()), dispose: async () => {} }) },
  { name: 'SQLite', enabled: true, make: async () => ((e) => ({ name: 'SQLite', uow: e.uowA, dispose: () => e.dispose() }))(await createSqliteConcurrentEngine()) },
  {
    name: 'PostgreSQL real',
    enabled: TEST_DATABASE_URL !== undefined && TEST_DATABASE_URL !== '',
    make: async () => ((e) => ({ name: 'PostgreSQL', uow: e.uowA, dispose: () => e.dispose() }))(await createPostgresConcurrentEngine()),
  },
];
const clock = (): FixedClockAdapter => {
  const c = new FixedClockAdapter();
  c.setClock(NOW.slice(0, 10), NOW);
  return c;
};

for (const factory of FACTORIES) {
  describe.skipIf(!factory.enabled)(`T-RET-1 baja definitiva de administradores (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<Engine> => {
      const engine = await factory.make();
      engines.push(engine);
      await engine.uow.runInTransaction(async (r) => {
        // 1: DISABLED hace 366 d, con foto, intentos y sesion (debe darse de baja). 2: DISABLED hace 364 d (no). 3: ACTIVE antiguo (no). 4: DISABLED hace 366 d sin foto.
        for (const row of [credential(1, 'DISABLED', at(-366 * DAY)), credential(2, 'DISABLED', at(-364 * DAY)), credential(3, 'ACTIVE', at(-900 * DAY)), credential(4, 'DISABLED', at(-366 * DAY))]) {
          expect(await r.adminCredentials.insertIfAbsent(row), 'siembra credencial').toBe(true);
          expect(await r.adminProfiles.insertIfAbsent(profile(Number(row.adminId.slice(-12)), row.adminId !== id(4))), 'siembra perfil').toBe(true);
        }
        await r.adminCredentials.replaceFailures('operadora.1', [at(-366 * DAY)]);
        await r.adminCredentials.replaceFailures('operadora.2', [at(-366 * DAY)]);
      });
      return engine;
    };
    const cred = (e: Engine, n: number) => e.uow.runInTransaction((r) => r.adminCredentials.findByAdminId(id(n)));
    const prof = (e: Engine, n: number) => e.uow.runInTransaction((r) => r.adminProfiles.find(id(n)));
    const queued = (e: Engine, n: number) => e.uow.runInTransaction((r) => r.mediaQueue.findByKey(adminAvatarObjectKey(id(n), OBJECT(n))));

    it('[DD-21-33/34] a los 365 d anonimiza la credencial (esqueleto), borra perfil e intentos y encola la foto; el resto queda intacto', async () => {
      const e = await boot();
      const result = await purgeDelegateData({ uow: e.uow, clock: clock() });
      expect(result.credentialsAnonymized).toBe(2);
      expect(await cred(e, 1)).toEqual({
        ...credential(1, 'DISABLED', NOW),
        username: `retirado-${id(1)}`,
        usernameLower: `retirado-${id(1)}`,
        passwordHash: NO_PASSWORD_SENTINEL,
        personId: null,
      });
      expect(await prof(e, 1)).toBeNull();
      expect((await queued(e, 1))?.reason).toBe('DELETE');
      expect(await prof(e, 4)).toBeNull();
      expect(await e.uow.runInTransaction((r) => r.adminCredentials.listFailures('operadora.1'))).toEqual([]);
      // 364 d y ACTIVE: sin tocar (perfil, huella, usuario, intentos y foto).
      expect(await cred(e, 2)).toEqual(credential(2, 'DISABLED', at(-364 * DAY)));
      expect(await prof(e, 2)).toEqual(profile(2, true));
      expect(await queued(e, 2)).toBeNull();
      expect(await e.uow.runInTransaction((r) => r.adminCredentials.listFailures('operadora.2'))).toHaveLength(1);
      expect(await cred(e, 3)).toEqual(credential(3, 'ACTIVE', at(-900 * DAY)));
      expect(await prof(e, 3)).toEqual(profile(3, true));
    });

    it('[DD-21-37] dos admin_id con los mismos 8 primeros caracteres: la pasada termina y los alias quedan distintos', async () => {
      const e = await boot();
      const twinA = 'e5e5e5e5-0000-4000-8000-00000000000a';
      const twinB = 'e5e5e5e5-0000-4000-8000-00000000000b';
      await e.uow.runInTransaction(async (r) => {
        for (const [adminId, n] of [[twinA, 'a'], [twinB, 'b']] as const) {
          const row = { ...credential(5, 'DISABLED', at(-366 * DAY)), adminId, username: `Gemela.${n}`, usernameLower: `gemela.${n}`, personId: `2000000${n}` };
          expect(await r.adminCredentials.insertIfAbsent(row), 'siembra gemela').toBe(true);
        }
      });
      const result = await purgeDelegateData({ uow: e.uow, clock: clock() });
      expect(result.credentialsAnonymized).toBe(4);
      const [a, b] = await e.uow.runInTransaction(async (r) => [await r.adminCredentials.findByAdminId(twinA), await r.adminCredentials.findByAdminId(twinB)]);
      expect(a?.usernameLower).toBe(`retirado-${twinA}`);
      expect(b?.usernameLower).toBe(`retirado-${twinB}`);
      expect(a?.usernameLower).not.toBe(b?.usernameLower);
      expect(a?.usernameLower.length).toBe(45);
    });

    it('[EDGE-021-036] la cuenta anonimizada nunca verifica una contrasena y su huella es el centinela', async () => {
      const e = await boot();
      await purgeDelegateData({ uow: e.uow, clock: clock() });
      const row = await cred(e, 1);
      expect(row?.passwordHash).toBe(NO_PASSWORD_SENTINEL);
      expect(await new ScryptPasswordHasherAdapter({ N: 1024, r: 8, p: 1 }).verify(NO_PASSWORD_SENTINEL, row!.passwordHash)).toBe(false);
      expect(await e.uow.runInTransaction((r) => r.adminCredentials.findByUsernameLower('operadora.1'))).toBeNull();
    });

    it('[EDGE-021-037] es idempotente: la segunda pasada no cambia filas, no re-encola y la fecha de baja no se mueve', async () => {
      const e = await boot();
      await purgeDelegateData({ uow: e.uow, clock: clock() });
      const first = await cred(e, 1);
      const later = new FixedClockAdapter();
      later.setClock('2026-12-06', '2026-12-06T12:00:00.000Z');
      const again = await purgeDelegateData({ uow: e.uow, clock: later });
      expect(again.credentialsAnonymized).toBe(0);
      expect(await cred(e, 1)).toEqual(first);
    });

    it('[EDGE-021-037] si el encolado de la foto falla, la baja se revierte entera y la siguiente pasada la repite', async () => {
      const e = await boot();
      const failing: UnitOfWorkPort = {
        ...e.uow,
        runInTransaction: (work) =>
          e.uow.runInTransaction((r) =>
            work({
              ...r,
              mediaQueue: {
                ...r.mediaQueue,
                enqueue: async () => {
                  throw new Error('cola caida');
                },
              },
            }),
          ),
      } as UnitOfWorkPort;
      const quiet = console.error;
      console.error = () => {};
      try {
        expect((await purgeDelegateData({ uow: failing, clock: clock() })).credentialsAnonymized).toBe(0);
      } finally {
        console.error = quiet;
      }
      expect((await cred(e, 1))?.passwordHash).toBe(HASH);
      expect(await prof(e, 1)).toEqual(profile(1, true));
      expect((await purgeDelegateData({ uow: e.uow, clock: clock() })).credentialsAnonymized).toBe(2);
      expect(await prof(e, 1)).toBeNull();
    });

    it('[DD-21-35] la purga de delegados de Google borra tambien su perfil y encola su foto (una sola transaccion)', async () => {
      const e = await boot();
      await e.uow.runInTransaction(async (r) => {
        await r.adminIdentities.insertIfAbsent({ adminId: id(7), provider: 'GOOGLE', providerSubject: 'sub-baja-7', email: 'baja.7@example.test', createdAt: at(-500 * DAY) });
        await r.adminDelegates.insert(delegate(7, at(-400 * DAY)));
        await r.adminProfiles.insertIfAbsent(profile(7, true));
      });
      const result = await purgeDelegateData({ uow: e.uow, clock: clock() });
      expect(result.disabledAnonymized).toBe(1);
      expect(await prof(e, 7)).toBeNull();
      expect((await queued(e, 7))?.reason).toBe('DELETE');
    });

    it('[H-RAMA-03] la baja definitiva borra tambien las lecturas de la campana del admin dado de baja (misma transaccion); las de otros y las de cuentas no vencidas quedan', async () => {
      const e = await boot();
      const ev = (key: string) => ({ key, createdAt: at(-1 * DAY) });
      await e.uow.runInTransaction(async (r) => {
        for (const n of [1, 2, 4]) await r.adminNotificationReads.markRead(id(n), [ev('REGISTRATION:a'), ev('DISPUTE:b')], at(-1 * DAY));
      });
      await e.uow.runInTransaction(async (r) => {
        await r.adminIdentities.insertIfAbsent({ adminId: id(7), provider: 'GOOGLE', providerSubject: 'sub-baja-7', email: 'baja.7@example.test', createdAt: at(-500 * DAY) });
        await r.adminDelegates.insert(delegate(7, at(-400 * DAY)));
        await r.adminNotificationReads.markRead(id(7), [ev('REGISTRATION:a')], at(-1 * DAY));
      });
      const reads = (n: number) => e.uow.runInTransaction((r) => r.adminNotificationReads.listReadKeys(id(n), at(-10 * DAY), 50));
      await purgeDelegateData({ uow: e.uow, clock: clock() });
      expect(await reads(1)).toEqual([]);
      expect(await reads(4)).toEqual([]);
      expect(await reads(7)).toEqual([]); // delegado de Google dado de baja
      expect(await reads(2)).toHaveLength(2); // DISABLED a 364 d: sin tocar
    });

    it('[H-RAMA-03] si la baja se revierte (cola de fotos caida) las lecturas de la campana tambien se conservan', async () => {
      const e = await boot();
      await e.uow.runInTransaction((r) => r.adminNotificationReads.markRead(id(1), [{ key: 'REGISTRATION:a', createdAt: at(-1 * DAY) }], at(-1 * DAY)));
      const failing = {
        ...e.uow,
        runInTransaction: (work: Parameters<UnitOfWorkPort['runInTransaction']>[0]) =>
          e.uow.runInTransaction((r) => work({ ...r, mediaQueue: { ...r.mediaQueue, enqueue: async () => { throw new Error('cola caida'); } } })),
      } as UnitOfWorkPort;
      const quiet = console.error;
      console.error = () => {};
      try {
        await purgeDelegateData({ uow: failing, clock: clock() });
      } finally {
        console.error = quiet;
      }
      expect(await e.uow.runInTransaction((r) => r.adminNotificationReads.listReadKeys(id(1), at(-10 * DAY), 50))).toHaveLength(1);
    });

    it('[INV-ARCH-006] usa la constante unica de 011 y runMaintenance integra la baja sin cambiar la forma de MaintenanceResult', async () => {
      expect(ADMIN_DELEGATE_DISABLED_RETENTION_DAYS).toBe(365);
      const e = await boot();
      const result = await runMaintenance({ uow: e.uow, clock: clock() });
      expect(Object.keys(result).sort()).toEqual(['auditRowsPurged', 'confirmationTokensPurged', 'invitationsPurged', 'membershipsPurged', 'sessionsPurged']);
      expect((await cred(e, 1))?.passwordHash).toBe(NO_PASSWORD_SENTINEL);
    });
  });
}
