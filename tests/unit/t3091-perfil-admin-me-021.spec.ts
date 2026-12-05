import { describe, expect, it } from 'vitest';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import { GetAdminProfileUseCase } from '../../src/application/use-cases/admin-profile-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { ADMIN_EMAIL, ADMIN_SUB, adminKit } from '../fixtures/admin-fixtures.ts';
import { canonicalState, createDeps } from '../fixtures/application-harness.ts';
import { SpyPasswordHasher } from '../fixtures/test-doubles.ts';

/**
 * T3151 [TEST] (GH:#139; REQ-ADM21-003; DD-21-08 reabierto por Neo 2026-12-04): `GET /api/admin/me` suma el nombre visible del administrador (el `displayName` de la cuenta de usuario
 * con ESE correo VERIFICADO) y la versión de su foto de perfil. Sin cuenta vinculada o sin verificar no hay nombre ni foto (el correo nunca sale).
 */
const T0 = '2026-12-04T12:00:00.000Z';
const ADMIN_ID = '70000000-0000-4000-8000-000000003091';
const USER_ID = 'a0000000-0000-4000-8000-000000003091';

function setup() {
  const kit = adminKit([ADMIN_EMAIL]);
  const clock = new FixedClockAdapter();
  clock.setClock(T0.slice(0, 10), T0);
  const uow = new InMemoryUnitOfWork(canonicalState());
  const deps: ApplicationDeps = { ...createDeps(uow, clock, new SpyPasswordHasher()), admin: kit.admin };
  const seed = <T>(work: (r: RepositorySet) => Promise<T>): Promise<T> => uow.runInTransaction(work);
  const anchor = (): Promise<boolean> => seed((r) => r.adminIdentities.insertIfAbsent({ adminId: ADMIN_ID, provider: 'GOOGLE', providerSubject: ADMIN_SUB, email: ADMIN_EMAIL, createdAt: T0 }));
  const user = (over: object): Promise<void> =>
    seed((r) => r.users.insert({ id: USER_ID, username: 'laura', displayName: 'Laura Gómez', createdAt: T0, email: ADMIN_EMAIL, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: 'h', ...over } as never));
  return { deps, seed, anchor, user };
}

describe('t3091 perfil propio del administrador en /api/admin/me [REQ-ADM21-003]', () => {
  it('con cuenta de usuario verificada con su correo: displayName y avatarVersion null si no hay foto', async () => {
    const { deps, anchor, user } = setup();
    await anchor();
    await user({ emailVerifiedAt: T0 });
    expect(await new GetAdminProfileUseCase(deps).execute(ADMIN_ID)).toEqual({ displayName: 'Laura Gómez', avatarVersion: null });
  });

  it('con foto de perfil propia devuelve su versión', async () => {
    const { deps, seed, anchor, user } = setup();
    await anchor();
    await user({ emailVerifiedAt: T0 });
    await seed((r) => r.users.replaceAvatar(USER_ID, '11111111-1111-4111-8111-111111111111', null));
    expect(await new GetAdminProfileUseCase(deps).execute(ADMIN_ID)).toEqual({ displayName: 'Laura Gómez', avatarVersion: 1 });
  });

  it('la cuenta con el mismo correo SIN verificar no se vincula (nadie ve ahí un nombre ajeno)', async () => {
    const { deps, anchor, user } = setup();
    await anchor();
    await user({});
    expect(await new GetAdminProfileUseCase(deps).execute(ADMIN_ID)).toEqual({ displayName: null, avatarVersion: null });
  });

  it('sin cuenta de usuario o sin identidad: todo null, sin lanzar', async () => {
    const { deps, anchor } = setup();
    expect(await new GetAdminProfileUseCase(deps).execute(ADMIN_ID)).toEqual({ displayName: null, avatarVersion: null });
    await anchor();
    expect(await new GetAdminProfileUseCase(deps).execute(ADMIN_ID)).toEqual({ displayName: null, avatarVersion: null });
  });
});
