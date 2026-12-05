import { describe, expect, it } from 'vitest';
import type { AdminDelegateRecord } from '../../src/application/ports/admin.port.ts';
import type { RepositorySet } from '../../src/application/ports/repositories.port.ts';
import { CompleteAdminGoogleLoginUseCase, StartAdminGoogleLoginUseCase } from '../../src/application/use-cases/admin-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { PERSON_ID_GENERATED_BYTES, isValidPersonId } from '../../src/domain/admin/person-id.ts';
import { FixedClockAdapter } from '../../src/infrastructure/adapters/fixed-clock.adapter.ts';
import { InMemoryUnitOfWork } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';
import { ADMIN_EMAIL, ADMIN_SUB, adminKit, stateOfUrl } from '../fixtures/admin-fixtures.ts';
import { canonicalState, createDeps } from '../fixtures/application-harness.ts';
import { GOOGLE_CODE } from '../fixtures/google-fixtures.ts';
import { SpyPasswordHasher } from '../fixtures/test-doubles.ts';

/**
 * T3150 [TEST] (GH:#139; REQ-ADM15-002, REQ-ADM21-003; decisión de Neo 2026-12-04): al CREAR la identidad de una cuenta de administrador (primer acceso verificado, raíz o delegado) el sistema
 * genera su `person_id` con el generador CSPRNG de dominio (`generatePersonId`, 24 caracteres base64url); nadie lo genera a mano. Una identidad ya existente NO se migra ni se modifica.
 */
const T0 = '2026-12-04T12:00:00.000Z';
const DELEGATE_EMAIL = 'delegada.operadora@example.test';
const DELEGATE_SUB = 'google-sub-delegada-3090';
const DELEGATE_ID = '70000000-0000-4000-8000-000000003090';

function setup() {
  const kit = adminKit([ADMIN_EMAIL]);
  const clock = new FixedClockAdapter();
  clock.setClock(T0.slice(0, 10), T0);
  const uow = new InMemoryUnitOfWork(canonicalState());
  const deps: ApplicationDeps = { ...createDeps(uow, clock, new SpyPasswordHasher()), admin: kit.admin };
  const seed = <T>(work: (r: RepositorySet) => Promise<T>): Promise<T> => uow.runInTransaction(work);
  async function login(identity: { sub: string; email: string }) {
    kit.oidc.identity = identity;
    const started = await new StartAdminGoogleLoginUseCase(deps).execute();
    return new CompleteAdminGoogleLoginUseCase(deps).execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: stateOfUrl(started.authorizationUrl) });
  }
  return { seed, login };
}

const invited = (): AdminDelegateRecord => ({
  adminId: DELEGATE_ID,
  email: DELEGATE_EMAIL,
  role: 'OPERATOR',
  status: 'INVITED',
  provider: null,
  providerSubject: null,
  invitedAt: T0,
  invitedExpiresAt: new Date(Date.parse(T0) + 72 * 3600 * 1000).toISOString(),
  anchoredAt: null,
  disabledAt: null,
  createdByAdminId: DELEGATE_ID,
  createdAt: T0,
  updatedAt: T0,
});

describe('t3090 person_id por defecto al crear la cuenta de administrador [REQ-ADM15-002]', () => {
  it('la identidad raíz nace con person_id válido de 24 caracteres (144 bits), sin que nadie lo genere', async () => {
    const { seed, login } = setup();
    const done = await login({ sub: ADMIN_SUB, email: ADMIN_EMAIL });
    expect(done.ok).toBe(true);
    const found = await seed((r) => r.adminIdentities.findBySubject('GOOGLE', ADMIN_SUB));
    const personId = found?.personId ?? null;
    expect(isValidPersonId(personId)).toBe(true);
    expect(personId).toHaveLength(Math.ceil((PERSON_ID_GENERATED_BYTES * 4) / 3));
  });

  it('la identidad del delegado invitado nace con person_id al anclarse en su primer acceso', async () => {
    const { seed, login } = setup();
    await seed((r) => r.adminDelegates.insert(invited()));
    const done = await login({ sub: DELEGATE_SUB, email: DELEGATE_EMAIL });
    expect(done.ok).toBe(true);
    const found = await seed((r) => r.adminIdentities.findBySubject('GOOGLE', DELEGATE_SUB));
    expect(isValidPersonId(found?.personId ?? null)).toBe(true);
  });

  it('un segundo acceso no cambia el person_id ya asignado (no se regenera)', async () => {
    const { seed, login } = setup();
    await login({ sub: ADMIN_SUB, email: ADMIN_EMAIL });
    const first = (await seed((r) => r.adminIdentities.findBySubject('GOOGLE', ADMIN_SUB)))?.personId;
    await login({ sub: ADMIN_SUB, email: ADMIN_EMAIL });
    const second = (await seed((r) => r.adminIdentities.findBySubject('GOOGLE', ADMIN_SUB)))?.personId;
    expect(isValidPersonId(first ?? null)).toBe(true);
    expect(second).toBe(first);
  });

  it('dos cuentas distintas reciben person_id distintos', async () => {
    const { seed, login } = setup();
    await seed((r) => r.adminDelegates.insert(invited()));
    await login({ sub: ADMIN_SUB, email: ADMIN_EMAIL });
    await login({ sub: DELEGATE_SUB, email: DELEGATE_EMAIL });
    const a = (await seed((r) => r.adminIdentities.findBySubject('GOOGLE', ADMIN_SUB)))?.personId;
    const b = (await seed((r) => r.adminIdentities.findBySubject('GOOGLE', DELEGATE_SUB)))?.personId;
    expect([a, b].every((v) => isValidPersonId(v ?? null))).toBe(true);
    expect(a).not.toBe(b);
  });
});
