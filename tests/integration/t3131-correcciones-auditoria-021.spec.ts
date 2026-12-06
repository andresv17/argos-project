/**
 * T3131 (021, [GH:#139]) correcciones de la auditoria: H-RAMA-02 (la purga y la baja de credenciales respetan al administrador raiz, DD-21-35), H-RAMA-04 (una cuenta anonimizada no se reactiva) y
 * H-RAMA-05 (el nombre visible cuenta en unidades UTF-16, igual que el `maxLength` del esquema). Memoria, SQLite y PostgreSQL real (esta ultima solo con TEST_DATABASE_URL; H-LINK-T4PG-01: ejecuta `NOT (admin_id = ANY($5::text[]))` con un arreglo NO vacio).
 * @implements REQ-ADM21-010, REQ-ADM21-014, REQ-ADM21-005, INV-021-015, EDGE-021-029
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { AdminCredentialRecord } from '../../src/application/ports/admin-credential.port.ts';
import type { UnitOfWorkPort } from '../../src/application/ports/unit-of-work.port.ts';
import { SetPasswordAdminStatusUseCase } from '../../src/application/use-cases/admin-credential-use-cases.ts';
import { purgeDelegateData } from '../../src/application/use-cases/maintenance-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { parseAdminDisplayName } from '../../src/domain/admin/admin-profile.ts';
import { NO_PASSWORD_SENTINEL } from '../../src/domain/auth/password-sentinel.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { canonicalState } from '../fixtures/application-harness.ts';
import { createPostgresConcurrentEngine, createSqliteConcurrentEngine, TEST_DATABASE_URL } from '../fixtures/concurrent-engines.ts';

const NOW = '2026-12-05T12:00:00.000Z';
const DAY = 86_400_000;
const at = (ms: number): string => new Date(Date.parse(NOW) + ms).toISOString();
const id = (n: number): string => `c${n}000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ROOT_A = 'raiz.a@example.test';
const ROOT_B = 'raiz.b@example.test';
const HASH = 'scrypt$32768$8$1$c2FsdA==$aGFzaA==';

const credential = (n: number, status: 'ACTIVE' | 'DISABLED', updatedAt: string, passwordHash = HASH): AdminCredentialRecord => ({
  adminId: id(n), username: `Admin.${n}`, usernameLower: `admin.${n}`, passwordHash, mustChangePassword: false, passwordChangedAt: at(-500 * DAY), role: 'SUPER_ADMIN', status,
  personId: `1000000${n}`, createdByAdminId: id(9), createdAt: at(-600 * DAY), updatedAt,
});
const clock = (): FixedClockAdapter => {
  const c = new FixedClockAdapter();
  c.setClock(NOW.slice(0, 10), NOW);
  return c;
};

interface Engine { readonly uow: UnitOfWorkPort; dispose(): Promise<void> }
const engines: Engine[] = [];
afterEach(async () => {
  for (const e of engines.splice(0)) await e.dispose();
});
const FACTORIES: ReadonlyArray<{ name: string; make: () => Promise<Engine>; skip?: boolean }> = [
  { name: 'memoria', make: async () => ({ uow: new InMemoryUnitOfWork(canonicalState()), dispose: async () => {} }) },
  { name: 'SQLite', make: async () => ((e) => ({ uow: e.uowA, dispose: () => e.dispose() }))(await createSqliteConcurrentEngine()) },
  { name: 'PostgreSQL', skip: TEST_DATABASE_URL === undefined, make: async () => ((e) => ({ uow: e.uowA, dispose: () => e.dispose() }))(await createPostgresConcurrentEngine()) },
];

for (const factory of FACTORIES) {
  describe.skipIf(factory.skip === true)(`T3131 correcciones de auditoria (${factory.name})`, { timeout: 60_000 }, () => {
    const boot = async (): Promise<Engine> => {
      const engine = await factory.make();
      engines.push(engine);
      await engine.uow.runInTransaction(async (r) => {
        await r.adminIdentities.insertIfAbsent({ adminId: id(1), provider: 'GOOGLE', providerSubject: 'sub-a', email: ROOT_A, createdAt: at(-700 * DAY) });
        await r.adminIdentities.insertIfAbsent({ adminId: id(2), provider: 'GOOGLE', providerSubject: 'sub-b', email: ROOT_B, createdAt: at(-700 * DAY) });
        // 1 y 2: dos raices con credencial DISABLED vencida (366 d); 3: no raiz DISABLED vencida; 4: cuenta ya anonimizada (DISABLED).
        for (const row of [credential(1, 'DISABLED', at(-366 * DAY)), credential(2, 'DISABLED', at(-366 * DAY)), credential(3, 'DISABLED', at(-366 * DAY)), credential(4, 'DISABLED', at(-10 * DAY), NO_PASSWORD_SENTINEL)]) {
          expect(await r.adminCredentials.insertIfAbsent(row)).toBe(true);
        }
      });
      return engine;
    };
    const cred = (e: Engine, n: number) => e.uow.runInTransaction((r) => r.adminCredentials.findByAdminId(id(n)));
    const depsFor = (e: Engine, actorIsRoot = true): ApplicationDeps => {
      void actorIsRoot;
      let n = 0;
      return { uow: e.uow, clock: clock(), ids: { nextId: () => `a0000000-0000-4000-8000-${String(++n).padStart(12, '0')}` }, admin: { allowedEmails: [ROOT_A, ROOT_B] } } as unknown as ApplicationDeps;
    };

    it('[H-RAMA-02][DD-21-35] la purga programada no anonimiza a ninguna raiz aunque su fila DISABLED este vencida; a la no raiz si', async () => {
      const e = await boot();
      const result = await purgeDelegateData({ uow: e.uow, clock: clock(), admin: { allowedEmails: [ROOT_A, ROOT_B] } } as never);
      expect(result.credentialsAnonymized).toBe(1);
      expect(await cred(e, 1)).toEqual(credential(1, 'DISABLED', at(-366 * DAY)));
      expect(await cred(e, 2)).toEqual(credential(2, 'DISABLED', at(-366 * DAY)));
      expect((await cred(e, 3))?.passwordHash).toBe(NO_PASSWORD_SENTINEL);
    });

    it('[H-RAMA-02][H-LINK-T4PG-01] anonymizeDisabledBefore con excludeAdminIds NO vacio anonimiza solo a la no raiz y deja intactas las raices', async () => {
      const e = await boot();
      const retired = await e.uow.runInTransaction((r) => r.adminCredentials.anonymizeDisabledBefore(at(-365 * DAY), NOW, undefined, [id(1), id(2)]));
      expect(retired.map((x) => x.adminId)).toEqual([id(3)]);
      expect(await cred(e, 1)).toEqual(credential(1, 'DISABLED', at(-366 * DAY)));
      expect(await cred(e, 2)).toEqual(credential(2, 'DISABLED', at(-366 * DAY)));
      expect((await cred(e, 3))?.passwordHash).toBe(NO_PASSWORD_SENTINEL);
    });

    it('[H-RAMA-02] con excludeAdminIds vacio o ausente se conserva el comportamiento previo: anonimiza a todas las vencidas (raices incluidas)', async () => {
      for (const exclude of [[], undefined] as const) {
        const e = await boot();
        const retired = await e.uow.runInTransaction((r) => r.adminCredentials.anonymizeDisabledBefore(at(-365 * DAY), NOW, undefined, exclude));
        expect(retired.map((x) => x.adminId)).toEqual([id(1), id(2), id(3)]);
        for (const n of [1, 2, 3]) expect((await cred(e, n))?.passwordHash).toBe(NO_PASSWORD_SENTINEL);
        await engines.pop()?.dispose();
      }
    });

    it('[H-RAMA-02] un raiz no puede deshabilitar la credencial de otro raiz (ROOT-PROTECTED) y no cambia nada', async () => {
      const e = await boot();
      await e.uow.runInTransaction((r) => r.adminCredentials.setStatus(id(2), 'ACTIVE', at(-1 * DAY)));
      const before = await cred(e, 2);
      await expect(new SetPasswordAdminStatusUseCase(depsFor(e)).execute({ actorAdminId: id(1), adminId: id(2), to: 'DISABLED' })).rejects.toMatchObject({ code: 'ERR-ADM11-ROOT-PROTECTED' });
      expect(await cred(e, 2)).toEqual(before);
    });

    it('[H-RAMA-04][EDGE-021-036] una cuenta anonimizada no se reactiva (INVALID-TRANSITION) y queda intacta', async () => {
      const e = await boot();
      const before = await cred(e, 4);
      await expect(new SetPasswordAdminStatusUseCase(depsFor(e)).execute({ actorAdminId: id(1), adminId: id(4), to: 'ACTIVE' })).rejects.toMatchObject({ code: 'ERR-ADM11-INVALID-TRANSITION' });
      expect(await cred(e, 4)).toEqual(before);
    });
  });
}

describe('T3131 [H-RAMA-05] AdminDisplayName cuenta unidades UTF-16 como el esquema', () => {
  it('30 emoji (60 unidades) valen; 31 emoji (62 unidades) se rechazan', () => {
    expect(parseAdminDisplayName('😀'.repeat(30))).toHaveLength(60);
    expect(() => parseAdminDisplayName('😀'.repeat(31))).toThrow(expect.objectContaining({ code: 'ERR-SCHEMA-VALIDATION-FAILED' }));
  });
});
