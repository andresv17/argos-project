/**
 * 021 (cobertura de ramas reales de `CompleteGoogleLoginUseCase`): el retorno de Google responde SIEMPRE con el fallo uniforme `ERR-AUTH-GOOGLE-FAILED` (sin revelar la causa) cuando la identidad llega incompleta,
 * cuando la sesión de origen no es de esa cuenta, cuando la cuenta cambió de tipo (con/sin contraseña),
 * cuando el `sub` no es el vinculado o la autenticación no es reciente, y cuando el `sub` ya pertenece a otra cuenta. Ninguno deja marca de titularidad ni vínculo nuevo.
 * @implements REQ-SSO8-001, REQ-VIN8-004, REQ-DEL9-001, INV-DEL9-001, EDGE-009-031
 */
import { describe, expect, it } from 'vitest';
import { CompleteGoogleLoginUseCase } from '../../src/application/use-cases/google-auth-use-cases.ts';
import { beginAuthorization } from '../../src/application/use-cases/google-auth-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { NO_PASSWORD_SENTINEL } from '../../src/domain/auth/password-sentinel.ts';
import { hashSessionToken } from '../../src/domain/auth/session-policy.ts';
import { GOOGLE_CODE, GOOGLE_EMAIL, SequentialEntropy, fakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { ANDRES, MARIA, createHarness } from '../fixtures/application-harness.ts';

const NOW = '2026-11-05T12:00:00.000Z';
const ORIGIN = 'token-sesion-origen-3202';
const SUB = 'google-sub-3202';
const OTHER_SUB = 'google-sub-ajeno-3202';
const PASSWORDLESS = 'a0000000-0000-4000-8000-000000003202';

function world() {
  const h = createHarness();
  const oidc = fakeGoogleOidc();
  const google = { oidc, entropy: new SequentialEntropy() };
  const deps: ApplicationDeps = { ...h.deps, google };
  const complete = new CompleteGoogleLoginUseCase(deps);
  const run = <T>(work: (r: Parameters<Parameters<typeof h.uow.runInTransaction>[0]>[0]) => Promise<T>): Promise<T> => h.uow.runInTransaction(work);
  const session = (userId: string, token = ORIGIN) => run((r) => r.sessions.save(token, { userId, createdAt: NOW, lastActivityAt: NOW, revokedAt: null }));
  const passwordless = () =>
    run((r) =>
      r.users.insert({ id: PASSWORDLESS, username: 'sinclave3202', displayName: 'Sin Clave', createdAt: NOW, email: GOOGLE_EMAIL, emailVerifiedAt: NOW, preferredLanguage: 'es', timezone: 'America/Bogota', passwordHash: NO_PASSWORD_SENTINEL, accountStatus: 'ACTIVE' } as never),
    );
  const link = (userId: string, sub: string) => run((r) => r.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: sub, userId, createdAt: NOW }));
  /** Crea un estado de autorización de la intención dada y devuelve la ejecución del retorno de Google. */
  const flow = async (intent: 'LOGIN' | 'LINK' | 'DELETE', userId: string | null, originToken: string | null) => {
    const started = await run((r) => beginAuthorization(google, r, NOW, intent, userId, originToken === null ? null : hashSessionToken(originToken)));
    const state = new URL(started.authorizationUrl).searchParams.get('state')!;
    return () => complete.execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state });
  };
  return { h, oidc, run, session, passwordless, link, flow };
}
const authNow = (): number => Date.parse(NOW) / 1000 - 10;

async function failsUniformly(promise: Promise<unknown>): Promise<void> {
  await expect(promise).rejects.toMatchObject({ code: 'ERR-AUTH-GOOGLE-FAILED', status: 400 });
}

describe('retorno de Google: identidad incompleta', () => {
  it('sub vacío o correo en blanco: fallo uniforme y no se crea sesión ni paso de usuario', async () => {
    for (const identity of [{ sub: '', email: GOOGLE_EMAIL }, { sub: SUB, email: '   ' }]) {
      const w = world();
      w.oidc.identity = identity;
      await failsUniformly((await w.flow('LOGIN', null, null))());
      expect(await w.run((r) => r.authIdentities.findBySubject('GOOGLE', SUB))).toBeNull();
    }
  });
});

describe('reautenticación de borrado (DELETE): cada incoherencia es el 400 uniforme y no deja marca', () => {
  it('la sesión de origen no existe o es de otra cuenta', async () => {
    const w = world();
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    await failsUniformly((await w.flow('DELETE', ANDRES, ORIGIN))());
    await w.session(MARIA);
    await failsUniformly((await w.flow('DELETE', ANDRES, ORIGIN))());
  });
  it('la cuenta ya tiene contraseña: no se acredita titularidad por Google', async () => {
    const w = world();
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    await w.session(ANDRES);
    await failsUniformly((await w.flow('DELETE', ANDRES, ORIGIN))());
  });
  it('cuenta sin contraseña con sesión viva: el sub debe ser el vinculado y la autenticación reciente', async () => {
    const w = world();
    await w.passwordless();
    await w.session(PASSWORDLESS);
    await w.link(PASSWORDLESS, SUB);
    w.oidc.authTimeSeconds = authNow();
    w.oidc.identity = { sub: OTHER_SUB, email: GOOGLE_EMAIL };
    await failsUniformly((await w.flow('DELETE', PASSWORDLESS, ORIGIN))()); // sub no vinculado
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    w.oidc.authTimeSeconds = Date.parse(NOW) / 1000 - 86_400;
    await failsUniformly((await w.flow('DELETE', PASSWORDLESS, ORIGIN))()); // autenticación antigua
    w.oidc.authTimeSeconds = undefined;
    await failsUniformly((await w.flow('DELETE', PASSWORDLESS, ORIGIN))()); // sin auth_time
    w.oidc.authTimeSeconds = authNow();
    expect(await (await w.flow('DELETE', PASSWORDLESS, ORIGIN))()).toEqual({ kind: 'REAUTHENTICATED' }); // control positivo: con todo en regla sí se acredita
  });
});

describe('vinculación (LINK): incoherencias del estado y del sub', () => {
  it('la cuenta no tiene contraseña (el flujo LINK exige una): fallo uniforme y sin vínculo', async () => {
    const w = world();
    await w.passwordless();
    await w.session(PASSWORDLESS);
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    await failsUniformly((await w.flow('LINK', PASSWORDLESS, ORIGIN))());
    expect(await w.run((r) => r.authIdentities.listByUser(PASSWORDLESS))).toEqual([]);
  });
  it('el sub ya pertenece a otra cuenta: fallo uniforme y la cuenta que vincula no recibe identidad', async () => {
    const w = world();
    await w.link(MARIA, SUB);
    await w.session(ANDRES);
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    await failsUniformly((await w.flow('LINK', ANDRES, ORIGIN))());
    expect(await w.run((r) => r.authIdentities.listByUser(ANDRES))).toEqual([]);
    expect((await w.run((r) => r.authIdentities.listByUser(MARIA))).map((i) => i.providerSubject)).toEqual([SUB]);
  });
  it('la cuenta que vincula ya tiene un Google distinto: fallo uniforme', async () => {
    const w = world();
    await w.link(ANDRES, OTHER_SUB);
    await w.session(ANDRES);
    w.oidc.identity = { sub: SUB, email: GOOGLE_EMAIL };
    await failsUniformly((await w.flow('LINK', ANDRES, ORIGIN))());
    expect((await w.run((r) => r.authIdentities.listByUser(ANDRES))).map((i) => i.providerSubject)).toEqual([OTHER_SUB]);
  });
});
