import { describe, expect, it } from 'vitest';
import { GetCurrentSessionUseCase, LoginUseCase, RegisterUserUseCase } from '../../src/application/use-cases/auth-use-cases.ts';
import { ChooseGoogleUsernameUseCase, CompleteGoogleLoginUseCase, StartGoogleLinkUseCase, StartGoogleLoginUseCase } from '../../src/application/use-cases/google-auth-use-cases.ts';
import { UpdateProfileUseCase } from '../../src/application/use-cases/account-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { sessionOf } from '../fixtures/active-accounts.ts';
import { ANDRES, MARIA, PASSWORDS, canonicalState, createHarness, type Harness } from '../fixtures/application-harness.ts';
import { DUMMY_PASSWORD_HASH } from '../fixtures/test-doubles.ts';

/**
 * T3516 / T3517 / T3520 (Feature 023, Bloque A, [GH:#169]): login por `identifier` (usuario o correo unico normalizado), error uniforme, duplicados historicos solo por usuario,
 * login dual tras vincular Google (fake) y correo para cuentas previas sin correo. REQ-AUT23-006, REQ-AUT23-007, REQ-AUT23-008, INV-023-004, EDGE-023-005, EDGE-023-015.
 */
const NOW = '2026-11-05T12:00:00.000Z';

type MemUsers = Array<{ id: string; username: string; email: string | null; accountStatus?: string }>;
const memoryUsers = (h: Harness): MemUsers => (h.uow as unknown as { state: { users: MemUsers } }).state.users;

function worldWithEmails(emails: Record<string, string | null>) {
  const state = canonicalState();
  for (const user of state.users as unknown as MemUsers) if (user.id in emails) user.email = emails[user.id] ?? null;
  return createHarness(state);
}

async function problem(promise: Promise<unknown>): Promise<{ code: string; status: number; message: string; field: string | null }> {
  try {
    await promise;
  } catch (error) {
    const e = error as { code: string; status: number; message: string; field: string | null };
    return { code: e.code, status: e.status, message: e.message, field: e.field };
  }
  throw new Error('se esperaba un rechazo');
}

describe('T3516 login por identifier: usuario o correo unico normalizado [REQ-AUT23-007]', () => {
  const emails = { [ANDRES]: 'Andres@Correo-Propio.co', [MARIA]: 'maria@correo-propio.co' };

  it('REQ-AUT23-007: entra con el usuario, con el correo (cualquier mayuscula y espacios) y con el alias `username` previo: la misma cuenta', async () => {
    const h = worldWithEmails(emails);
    const login = new LoginUseCase(h.deps);
    for (const input of [{ identifier: 'andres' }, { identifier: ' ANDRES@correo-propio.CO ' }, { username: 'andres' }, { username: 'andres@correo-propio.co' }]) {
      expect(sessionOf(await login.execute({ ...input, password: PASSWORDS['andres'] })).session.user.id, JSON.stringify(input)).toBe(ANDRES);
    }
  });

  it('`identifier` y `username` a la vez, `identifier` no textual o vacio: 422 del esquema cerrado, sin sesion', async () => {
    const h = worldWithEmails(emails);
    const login = new LoginUseCase(h.deps);
    for (const input of [{ identifier: 'andres', username: 'andres' }, { identifier: 7 }, { identifier: null }, { identifier: '' }, {}]) {
      expect((await problem(login.execute({ ...input, password: PASSWORDS['andres'] }))).code, JSON.stringify(input)).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    }
    expect(h.uow.snapshot().sessions).toEqual({});
  });

  it('usuario inexistente, correo inexistente y contrasena erronea dan el MISMO error y UNA verificacion de contrasena [INV-023-004]', async () => {
    const h = worldWithEmails(emails);
    const login = new LoginUseCase(h.deps);
    const seen: string[] = [];
    for (const identifier of ['nadie.x', 'nadie@correo.co', 'andres', 'andres@correo-propio.co']) {
      h.hasher.reset();
      const rejected = await problem(login.execute({ identifier, password: identifier.startsWith('andres') ? 'MalaClave99' : PASSWORDS['andres'] }));
      expect(h.hasher.calls).toHaveLength(1);
      seen.push(JSON.stringify([rejected.code, rejected.status, rejected.message, rejected.field]));
    }
    expect(new Set(seen).size).toBe(1);
    expect(seen[0]).toContain('ERR-AUTH-INVALID-CREDENTIALS');
  });

  it('duplicados historicos [EDGE-023-005]: dos cuentas con el mismo correo NO autentican por correo (401 uniforme contra el hash ficticio) pero cada una entra por su usuario', async () => {
    const h = worldWithEmails({ [ANDRES]: 'compartido@correo.co', [MARIA]: 'COMPARTIDO@correo.co' });
    const login = new LoginUseCase(h.deps);
    h.hasher.reset();
    const byEmail = await problem(login.execute({ identifier: 'compartido@correo.co', password: PASSWORDS['andres'] }));
    expect(byEmail).toMatchObject({ code: 'ERR-AUTH-INVALID-CREDENTIALS', status: 401 });
    expect(h.hasher.calls).toEqual([{ method: 'verify', plain: PASSWORDS['andres'], hash: DUMMY_PASSWORD_HASH }]);
    const unknown = await problem(login.execute({ identifier: 'nadie@correo.co', password: PASSWORDS['andres'] }));
    expect(JSON.stringify(byEmail)).toBe(JSON.stringify(unknown));
    expect(sessionOf(await login.execute({ identifier: 'andres', password: PASSWORDS['andres'] })).session.user.id).toBe(ANDRES);
    expect(sessionOf(await login.execute({ identifier: 'maria.v', password: PASSWORDS['maria.v'] })).session.user.id).toBe(MARIA);
  });

  it('los fallos por correo y por usuario llevan contadores independientes y 5 fallos bloquean con el error propio', async () => {
    const h = worldWithEmails(emails);
    const login = new LoginUseCase(h.deps);
    for (let i = 0; i < 5; i += 1) expect((await problem(login.execute({ identifier: 'andres@correo-propio.co', password: `Mala${i}Clave9` }))).code).toBe('ERR-AUTH-INVALID-CREDENTIALS');
    expect((await problem(login.execute({ identifier: 'andres@correo-propio.co', password: PASSWORDS['andres'] }))).code).toBe('ERR-AUTH-TOO-MANY-ATTEMPTS');
    expect(sessionOf(await login.execute({ identifier: 'andres', password: PASSWORDS['andres'] })).session.user.id).toBe(ANDRES);
  });
});

describe('T3517 login dual: vincular Google no deshabilita usuario/correo + contrasena [REQ-AUT23-006, EDGE-023-015]', () => {
  function googleWorld(emails: Record<string, string | null>) {
    const h = worldWithEmails(emails);
    const oidc = fakeGoogleOidc();
    const deps: ApplicationDeps = { ...h.deps, google: { oidc, entropy: new SequentialEntropy() } };
    return { h, oidc, deps, login: new LoginUseCase(deps), link: new StartGoogleLinkUseCase(deps), start: new StartGoogleLoginUseCase(deps), complete: new CompleteGoogleLoginUseCase(deps), choose: new ChooseGoogleUsernameUseCase(deps) };
  }
  const stateOf = (url: string): string => new URL(url).searchParams.get('state')!;

  it('EDGE-023-015, REQ-AUT23-006: cuenta local + Google vinculado: entra por usuario, por correo (con contrasena) Y por Google', async () => {
    const w = googleWorld({ [ANDRES]: 'andres@correo-propio.co' });
    await w.h.uow.runInTransaction((r) => r.sessions.save('token-origen', { userId: ANDRES, createdAt: NOW, lastActivityAt: NOW, revokedAt: null }));
    w.oidc.identity = { sub: 'sub-andres', email: 'andres.personal@gmail.com' };
    const started = await w.link.execute(ANDRES, 'token-origen', { currentPassword: PASSWORDS['andres'] });
    expect((await w.complete.execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: stateOf(started.authorizationUrl) })).kind).toBe('LINKED');
    expect(await w.h.uow.runInTransaction((r) => r.authIdentities.listByUser(ANDRES))).toHaveLength(1);
    // Ambos metodos siguen vivos tras vincular.
    const byUsername = sessionOf(await w.login.execute({ identifier: 'andres', password: PASSWORDS['andres'] }));
    expect((await new GetCurrentSessionUseCase(w.deps).execute(byUsername.sessionToken)).user.authMethods).toEqual({ password: true, google: true });
    expect(sessionOf(await w.login.execute({ identifier: 'andres@correo-propio.co', password: PASSWORDS['andres'] })).session.user.id).toBe(ANDRES);
    const again = await w.start.execute();
    const viaGoogle = await w.complete.execute({ oauthToken: again.oauthToken, code: GOOGLE_CODE, state: stateOf(again.authorizationUrl) });
    expect(viaGoogle.kind).toBe('SESSION');
  });

  it('cuenta solo Google (sin contrasena local): usuario y correo con cualquier contrasena dan el 401 uniforme, igual que un usuario inexistente', async () => {
    const w = googleWorld({});
    w.oidc.identity = { sub: 'sub-nuevo', email: 'nuevo@correo-google.co' };
    const started = await w.start.execute();
    const step = await w.complete.execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: stateOf(started.authorizationUrl) });
    if (step.kind !== 'CHOOSE_USERNAME') throw new Error(`llego ${step.kind}`);
    expect(await w.choose.execute(step.oauthToken, { username: 'solo.google', adultDeclaration: true, termsAccepted: true })).toEqual({ accountStatus: 'PENDING' });
    delete memoryUsers(w.h).find((u) => u.username === 'solo.google')!.accountStatus; // aprobada (arnes: ausente = ACTIVE)
    const byUser = await problem(w.login.execute({ identifier: 'solo.google', password: PASSWORDS['andres'] }));
    const byEmail = await problem(w.login.execute({ identifier: 'nuevo@correo-google.co', password: PASSWORDS['andres'] }));
    const unknown = await problem(w.login.execute({ identifier: 'no.existe', password: PASSWORDS['andres'] }));
    expect(byUser).toMatchObject({ code: 'ERR-AUTH-INVALID-CREDENTIALS', status: 401 });
    expect(JSON.stringify(byUser)).toBe(JSON.stringify(unknown));
    expect(JSON.stringify(byEmail)).toBe(JSON.stringify(unknown));
    // Y por Google si entra.
    const again = await w.start.execute();
    expect((await w.complete.execute({ oauthToken: again.oauthToken, code: GOOGLE_CODE, state: stateOf(again.authorizationUrl) })).kind).toBe('SESSION');
  });
});

describe('T3520 cuentas previas sin correo: no se bloquean y pueden completarlo [REQ-AUT23-008, EDGE-023-005]', () => {
  it('REQ-AUT23-008: una cuenta sin correo inicia sesion y guarda su correo desde el perfil; luego tambien entra por correo', async () => {
    const h = createHarness();
    expect(memoryUsers(h).find((u) => u.id === ANDRES)!.email).toBeNull();
    const login = new LoginUseCase(h.deps);
    expect(sessionOf(await login.execute({ identifier: 'andres', password: PASSWORDS['andres'] })).session.user.email).toBeNull();
    const saved = await new UpdateProfileUseCase(h.deps).execute(ANDRES, { email: 'Andres@Nuevo-Dominio.com' });
    expect(saved.email).toBe('Andres@Nuevo-Dominio.com');
    expect(sessionOf(await login.execute({ identifier: 'andres@nuevo-dominio.com', password: PASSWORDS['andres'] })).session.user.id).toBe(ANDRES);
  });

  it('completar el correo no toca la fecha de nacimiento ni los demas datos de la cuenta', async () => {
    const h = createHarness();
    await new RegisterUserUseCase(h.deps).execute({ username: 'nueva.u', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'nueva@ej.co', adultDeclaration: true, termsAccepted: true });
    const id = memoryUsers(h).find((u) => u.username === 'nueva.u')!.id;
    await new UpdateProfileUseCase(h.deps).execute(id, { email: 'otra@ej.co', displayName: 'Nueva Dos' });
    const stored = h.uow.snapshot().users.find((u) => u.id === id)!;
    expect([stored.birthDate, stored.email, stored.displayName]).toEqual([undefined, 'otra@ej.co', 'Nueva Dos']);
  });
});
