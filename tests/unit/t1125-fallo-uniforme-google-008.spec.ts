import { beforeEach, describe, expect, it } from 'vitest';
import {
  ChooseGoogleUsernameUseCase,
  CompleteGoogleLoginUseCase,
  StartGoogleLoginUseCase,
} from '../../src/application/use-cases/google-auth-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { GOOGLE_CODE, GOOGLE_EMAIL, GOOGLE_SUB, SequentialEntropy, fakeGoogleOidc, type FakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { CARLOS, MARIA, createHarness, type Harness } from '../fixtures/application-harness.ts';

/**
 * T1125 (pruebas rojas, Feature 008, Bloque B, [GH:#17]): fallo uniforme del acceso con Google cuando el correo coincide con el de cuentas existentes (Google SIMULADO).
 * REQ-VIN8-001, REQ-VIN8-003, INV-VIN8-001, INV-VIN8-005; EDGE-008-003, EDGE-008-004, EDGE-008-023; SC-008-009, SC-008-012.
 * 023 E1 (D23-19, D23-20, decisiones de Neo M-1/M-2): REEMPLAZA las familias de 008. El correo es unico en todo el sistema y ya no se libera (D8-14 retirado): un correo ya titular de OTRA cuenta (verificado o no,
 * en cualquier capitalizacion) deja avanzar el callback al paso de elegir usuario y es ESE paso el que responde 409 `ERR-AUTH23-EMAIL-IN-USE` (mismo cuerpo siempre, sin crear ni vincular nada). Riesgo de enumeracion aceptado por Neo (EDGE-023-022).
 */

const NOW = '2026-11-05T12:00:00.000Z';
const EMAIL = GOOGLE_EMAIL;

interface World {
  readonly h: Harness;
  readonly oidc: FakeGoogleOidc;
  readonly start: StartGoogleLoginUseCase;
  readonly complete: CompleteGoogleLoginUseCase;
  readonly choose: ChooseGoogleUsernameUseCase;
}

function world(): World {
  const h = createHarness();
  const oidc = fakeGoogleOidc();
  const deps: ApplicationDeps = { ...h.deps, google: { oidc, entropy: new SequentialEntropy() } };
  return { h, oidc, start: new StartGoogleLoginUseCase(deps), complete: new CompleteGoogleLoginUseCase(deps), choose: new ChooseGoogleUsernameUseCase(deps) };
}

const stateOf = (authorizationUrl: string): string => new URL(authorizationUrl).searchParams.get('state')!;
const usersOf = (w: World) => (w.h.uow as unknown as { state: { users: Array<{ id: string; username: string; email: string | null; emailVerifiedAt?: string; passwordHash: string }> } }).state.users;
const identitiesOf = (w: World, userId: string) => w.h.uow.runInTransaction((r) => r.authIdentities.listByUser(userId));
const allIdentityCount = async (w: World): Promise<number> => {
  let total = 0;
  for (const u of usersOf(w)) total += (await identitiesOf(w, u.id)).length;
  return total;
};

/** Da a una cuenta del arnés el correo (verificado o no). `users.update` nunca toca `email_verified_at` (EDGE-008-036): la marca se siembra directo en el estado. */
async function giveEmail(w: World, userId: string, email: string, verified: boolean): Promise<void> {
  const account = usersOf(w).find((u) => u.id === userId)!;
  account.email = email;
  if (verified) account.emailVerifiedAt = NOW;
  else delete account.emailVerifiedAt;
}

interface Observed {
  readonly code: string;
  readonly status: number;
  readonly body: string;
  readonly hasherCalls: number;
  readonly googleCompletions: number;
}

async function observe(w: World, run: () => Promise<unknown>): Promise<Observed> {
  w.h.hasher.reset();
  const before = w.oidc.completions.length;
  try {
    await run();
  } catch (error) {
    const e = error as { code: string; status: number; toProblemDetails(instance: string): unknown };
    expect(e).toMatchObject({ code: expect.stringMatching(/^ERR-/), status: expect.any(Number) });
    return { code: e.code, status: e.status, body: JSON.stringify(e.toProblemDetails('/api/auth/google/callback')), hasherCalls: w.h.hasher.calls.length, googleCompletions: w.oidc.completions.length - before };
  }
  throw new Error('se esperaba un error de dominio');
}

describe('T1125 (023 E1) correo ya titular de otra cuenta: 409 al elegir usuario, nunca autovinculacion (REQ-AUT23-009, REQ-VIN8-003, INV-VIN8-005, INV-023-010; EDGE-008-003, EDGE-023-019; SC-008-012)', () => {
  let w: World;
  beforeEach(() => {
    w = world();
  });

  const chooseWith = async (googleEmail: string): Promise<Observed> => {
    w.oidc.identity = { sub: GOOGLE_SUB, email: googleEmail };
    const started = await w.start.execute();
    const step = await w.complete.execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: stateOf(started.authorizationUrl) });
    expect(step).toMatchObject({ kind: 'CHOOSE_USERNAME' });
    return observe(w, () => w.choose.execute((step as { oauthToken: string }).oauthToken, { username: 'victima.real', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true }));
  };

  it('verificado o sin verificar, con otra capitalizacion: el mismo 409 (estado y cuerpo), sin crear cuenta ni identidad, y la cuenta duena conserva su correo', async () => {
    const results: Observed[] = [];
    for (const [verified, googleEmail] of [[true, EMAIL], [false, EMAIL.toUpperCase()], [true, EMAIL.toUpperCase()]] as const) {
      w = world();
      await giveEmail(w, MARIA, EMAIL, verified);
      const before = usersOf(w).length;
      results.push(await chooseWith(googleEmail));
      expect(usersOf(w)).toHaveLength(before);
      expect(await allIdentityCount(w)).toBe(0);
      expect(usersOf(w).find((u) => u.id === MARIA)).toMatchObject({ email: EMAIL });
    }
    expect(results.map((r) => [r.code, r.status])).toEqual(Array(3).fill(['ERR-AUTH23-EMAIL-IN-USE', 409]));
    for (const r of results) expect(r.body).toBe(results[0]!.body);
    expect(results[0]!.body).not.toMatch(/persona@|maria|sub/i);
  });

  it('[INV-VIN8-005] un sub nuevo con el correo de una cuenta existente nunca anade una identidad a ESA cuenta (ni a ninguna)', async () => {
    await giveEmail(w, CARLOS, EMAIL, false);
    expect((await chooseWith(EMAIL)).code).toBe('ERR-AUTH23-EMAIL-IN-USE');
    expect(await identitiesOf(w, CARLOS)).toEqual([]);
    expect(await allIdentityCount(w)).toBe(0);
  });

  it('el correo de Google que es el correo de Google de OTRA cuenta tambien es 409', async () => {
    w.oidc.identity = { sub: 'sub-primera', email: EMAIL };
    const first = await w.start.execute();
    const step = await w.complete.execute({ oauthToken: first.oauthToken, code: GOOGLE_CODE, state: stateOf(first.authorizationUrl) });
    expect(await w.choose.execute((step as { oauthToken: string }).oauthToken, { username: 'primera.g', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true })).toEqual({ accountStatus: 'PENDING' });
    w.oidc.identity = { sub: 'sub-segunda', email: EMAIL.toUpperCase() };
    const second = await w.start.execute();
    const step2 = await w.complete.execute({ oauthToken: second.oauthToken, code: GOOGLE_CODE, state: stateOf(second.authorizationUrl) });
    const rejected = await observe(w, () => w.choose.execute((step2 as { oauthToken: string }).oauthToken, { username: 'segunda.g', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true }));
    expect([rejected.code, rejected.status]).toEqual(['ERR-AUTH23-EMAIL-IN-USE', 409]);
    expect(usersOf(w).some((u) => u.username === 'segunda.g')).toBe(false);
  });
});
