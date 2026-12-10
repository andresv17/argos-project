import { describe, expect, it } from 'vitest';
import { AuthenticateRequestUseCase, LoginUseCase } from '../../src/application/use-cases/auth-use-cases.ts';
import { CompleteGoogleLoginUseCase, StartGoogleLoginUseCase, ChooseGoogleUsernameUseCase } from '../../src/application/use-cases/google-auth-use-cases.ts';
import { NO_PASSWORD_SENTINEL } from '../../src/domain/auth/password-sentinel.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { accountIdOf } from '../fixtures/active-accounts.ts';
import { createHarness } from '../fixtures/application-harness.ts';

/**
 * T3579 (Feature 023, BAJA de /trinity): cuenta con Google Y clave local tras un reset administrativo. El vencimiento de la clave temporal (24 h) NO bloquea el acceso con Google
 * y NO abre el login local a la clave vencida (auth-registration 0.5.0: clave vencida = 401 uniforme).
 */
const ISSUED = '2026-11-05T12:00:00.000Z';
const TEMPORARY = 'Temporal2026#x';
const stateOf = (url: string): string => new URL(url).searchParams.get('state')!;

async function accountWithTemporary() {
  const h = createHarness();
  const deps = { ...h.deps, google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } };
  const start = new StartGoogleLoginUseCase(deps);
  const complete = new CompleteGoogleLoginUseCase(deps);
  const choose = new ChooseGoogleUsernameUseCase(deps);
  const first = await start.execute();
  const step = await complete.execute({ oauthToken: first.oauthToken, code: GOOGLE_CODE, state: stateOf(first.authorizationUrl) });
  if (step.kind !== 'CHOOSE_USERNAME') throw new Error('se esperaba CHOOSE_USERNAME');
  await choose.execute(step.oauthToken, { username: 'nueva.persona', adultDeclaration: true, termsAccepted: true });
  const userId = await accountIdOf(h.uow, 'nueva.persona');
  const state = h.uow as unknown as { state: { users: Array<{ id: string; accountStatus?: string }> } };
  delete state.state.users.find((u) => u.id === userId)!.accountStatus; // ACTIVE
  // Cuenta con Google y clave local, y reset administrativo (clave temporal emitida en ISSUED).
  await h.uow.runInTransaction(async (r) => {
    const account = (await r.users.findById(userId))!;
    await r.users.update({ ...account, passwordHash: await h.hasher.hash(TEMPORARY) });
    await r.users.setTemporaryPasswordState(userId, ISSUED);
  });
  const googleLogin = async () => {
    const s = await start.execute();
    return complete.execute({ oauthToken: s.oauthToken, code: GOOGLE_CODE, state: stateOf(s.authorizationUrl) });
  };
  return { h, deps, userId, googleLogin };
}

const at = (h: ReturnType<typeof createHarness>, iso: string): void => h.clock.setClock(iso.slice(0, 10), iso);

describe('T3579 clave temporal vencida y acceso con Google [BAJA trinity]', () => {
  it('(a) tras vencer las 24 h el login con Google abre una sesion NORMAL (no 401) y la marca queda limpia', async () => {
    const w = await accountWithTemporary();
    at(w.h, '2026-11-06T12:00:00.000Z'); // emision + 24 h exactas: vencida
    const done = await w.googleLogin();
    expect(done.kind).toBe('SESSION');
    if (done.kind !== 'SESSION') return;
    await expect(new AuthenticateRequestUseCase(w.deps).execute(done.sessionToken)).resolves.toBe(w.userId); // ni 401 ni 403 restringido
    expect(await w.h.uow.runInTransaction((r) => r.sessions.findOwnerPasswordRestriction(w.userId))).toBeNull();
  });

  it('(b) el login local con la clave temporal vencida sigue siendo 401 uniforme, antes y despues del acceso con Google', async () => {
    const w = await accountWithTemporary();
    at(w.h, '2026-11-06T12:00:00.000Z');
    const login = new LoginUseCase(w.deps);
    const attempt = () => login.execute({ username: 'nueva.persona', password: TEMPORARY });
    await expect(attempt()).rejects.toMatchObject({ code: 'ERR-AUTH-INVALID-CREDENTIALS', status: 401 });
    expect((await w.googleLogin()).kind).toBe('SESSION');
    await expect(attempt()).rejects.toMatchObject({ code: 'ERR-AUTH-INVALID-CREDENTIALS', status: 401 });
    expect((await w.h.uow.runInTransaction((r) => r.users.findById(w.userId)))!.passwordHash).toBe(NO_PASSWORD_SENTINEL);
  });

  it('con la clave temporal VIGENTE el acceso con Google no la retira (la clave local sigue siendo la temporal restringida)', async () => {
    const w = await accountWithTemporary();
    at(w.h, '2026-11-06T11:59:59.000Z');
    expect((await w.googleLogin()).kind).toBe('SESSION');
    const account = (await w.h.uow.runInTransaction((r) => r.users.findById(w.userId)))!;
    expect(account.passwordHash).not.toBe(NO_PASSWORD_SENTINEL);
    expect(account.mustChangePassword).toBe(true);
  });

  it('(d) el login con Google que limpia la marca revoca las sesiones restringidas previas y deja abierta la de Google', async () => {
    const w = await accountWithTemporary();
    at(w.h, '2026-11-06T11:00:00.000Z'); // clave temporal aun vigente: el login local abre sesion restringida
    const local = await new LoginUseCase(w.deps).execute({ username: 'nueva.persona', password: TEMPORARY });
    const restricted = (local as { sessionToken: string }).sessionToken;
    expect(await w.h.uow.runInTransaction((r) => r.sessions.findOwnerPasswordRestriction(w.userId))).toEqual({ issuedAt: ISSUED });
    at(w.h, '2026-11-06T12:00:00.000Z'); // vencida
    const done = await w.googleLogin();
    expect(done.kind).toBe('SESSION');
    if (done.kind !== 'SESSION') return;
    const previous = await w.h.uow.runInTransaction((r) => r.sessions.findByToken(restricted));
    expect(previous?.revokedAt).toBe('2026-11-06T12:00:00.000Z');
    await expect(new AuthenticateRequestUseCase(w.deps).execute(restricted)).rejects.toMatchObject({ status: 401 });
    await expect(new AuthenticateRequestUseCase(w.deps).execute(done.sessionToken)).resolves.toBe(w.userId);
  });
});
