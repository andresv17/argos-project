import { describe, expect, it } from 'vitest';
import { ChooseGoogleUsernameUseCase, CompleteGoogleLoginUseCase, StartGoogleLoginUseCase } from '../../src/application/use-cases/google-auth-use-cases.ts';
import { RegisterUserUseCase } from '../../src/application/use-cases/auth-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { canonicalState, createHarness } from '../fixtures/application-harness.ts';

/**
 * T3514 / T3515 (Feature 023, Bloque A, [GH:#169]): registro local y alta con Google con correo obligatorio (cualquier dominio, normalizado) y SIN fecha de nacimiento (E2, D23-23: llega 422).
 * REQ-AUT23-001, REQ-AUT23-002, REQ-AUT23-003, REQ-AUT23-014, INV-023-001, INV-023-004. Hoy del arnes: 2026-11-05 (America/Bogota).
 */
const PASSWORD = { password: 'Clave2026x!', confirmPassword: 'Clave2026x!' };
const body = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ username: 'sofia.m', displayName: 'Sofía', ...PASSWORD, email: 'Sofia@Correo-Empresa.CO', adultDeclaration: true, termsAccepted: true, ...extra });

async function problem(promise: Promise<unknown>): Promise<{ code: string; status: number; field: string | null; message: string }> {
  try {
    await promise;
  } catch (error) {
    const e = error as { code: string; status: number; field: string | null; message: string };
    return { code: e.code, status: e.status, field: e.field, message: e.message };
  }
  throw new Error('se esperaba un rechazo');
}

const users = (h: ReturnType<typeof createHarness>) => h.uow.snapshot().users;

describe('T3514 correo obligatorio y de cualquier dominio en el registro local [REQ-AUT23-001, REQ-AUT23-002, INV-023-004]', () => {
  it('sin correo, con correo nulo o vacio: 422 ERR-SCHEMA-VALIDATION-FAILED (campo email) y no se guarda nada', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    const { email: _omitted, ...withoutEmail } = body();
    for (const input of [withoutEmail, body({ email: null }), body({ email: '' }), body({ email: '   ' })]) {
      const rejected = await problem(register.execute(input));
      expect(rejected, JSON.stringify(input.email)).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
    }
    expect((await problem(register.execute(withoutEmail))).field).toBe('email');
    expect(h.uow.snapshot()).toEqual(canonicalState());
  });

  it('un correo mal formado o de mas de 254 caracteres tambien es 422', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    for (const email of ['no-es-correo', 'a@', '@dominio.co', `${'a'.repeat(250)}@x.co`]) {
      const rejected = await problem(register.execute(body({ email })));
      expect(rejected.code, email).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    }
    expect(h.uow.snapshot()).toEqual(canonicalState());
  });

  it('cualquier dominio vale (no solo Gmail) y el correo se guarda normalizado (recorte y minusculas)', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    for (const [username, email, stored] of [
      ['uno', 'Persona@Outlook.com', 'persona@outlook.com'],
      ['dos', 'otra@yahoo.es', 'otra@yahoo.es'],
      ['tres', 'ana@universidad.edu.co', 'ana@universidad.edu.co'],
      ['cuatro', 'x@gmail.com', 'x@gmail.com'],
    ] as const) {
      expect(await register.execute(body({ username, email }))).toEqual({ accountStatus: 'PENDING' });
      expect(users(h).find((u) => u.username === username)?.email).toBe(stored);
    }
  });

  it('el correo es unico (023 E1, D23-19): la segunda alta con el mismo correo es 409 ERR-AUTH23-EMAIL-IN-USE (campo email) y no se guarda ninguna cuenta nueva', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    await register.execute(body({ username: 'primera' }));
    const before = users(h).length;
    const second = await problem(register.execute(body({ username: 'segunda', email: 'SOFIA@correo-empresa.co' })));
    expect(second).toMatchObject({ code: 'ERR-AUTH23-EMAIL-IN-USE', status: 409, field: 'email' });
    expect(users(h)).toHaveLength(before);
  });

  it('el orden de 021 se conserva: 18+ y Terminos se rechazan ANTES que el correo', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    const { email: _e, ...bare } = body();
    expect((await problem(register.execute({ ...bare, adultDeclaration: false }))).code).toBe('ERR-MEN10-ADULT-DECLARATION-REQUIRED');
    expect((await problem(register.execute({ ...bare, termsAccepted: false }))).code).toBe('ERR-REG21-TERMS-REQUIRED');
  });
});

describe('T3515 (E2, D23-23) el registro local NO pide fecha de nacimiento [REQ-AUT23-003, REQ-AUT23-014, INV-023-001]', () => {
  it('sin fecha, con adultDeclaration=true, se crea la cuenta sin birthDate', async () => {
    const h = createHarness();
    expect(await new RegisterUserUseCase(h.deps).execute(body())).toEqual({ accountStatus: 'PENDING' });
    expect(users(h).find((u) => u.username === 'sofia.m')!.birthDate).toBeUndefined();
  });

  it('con birthDate (cualquier valor o tipo): 422 uniforme ERR-SCHEMA-VALIDATION-FAILED (campo birthDate) sin reflejar el valor y no se crea la cuenta', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    const seen: string[] = [];
    for (const value of ['1990-05-20', '2008-11-06', '2030-01-01', '', null, 19900520]) {
      const rejected = await problem(register.execute(body({ birthDate: value })));
      expect(rejected).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422, field: 'birthDate' });
      expect(rejected.message).not.toMatch(/2008|2030|1990|19900520/);
      seen.push(JSON.stringify(rejected));
    }
    expect(new Set(seen).size).toBe(1);
    expect(h.uow.snapshot()).toEqual(canonicalState());
  });

  it('el orden de 021 se conserva: 18+ y Terminos se rechazan ANTES que birthDate', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    expect((await problem(register.execute(body({ adultDeclaration: false, birthDate: '1990-05-20' })))).field).toBe('adultDeclaration');
    expect((await problem(register.execute(body({ termsAccepted: false, birthDate: '1990-05-20' })))).field).toBe('termsAccepted');
  });

  it('la auditoria de la cuenta nueva no lleva fecha alguna', async () => {
    const h = createHarness();
    await new RegisterUserUseCase(h.deps).execute(body());
    expect(JSON.stringify(h.uow.snapshot().auditLog)).not.toMatch(/birthDate|birth_date/);
  });
});

describe('T3515 (E2) alta con Google: elige usuario sin fecha de nacimiento [REQ-AUT23-003, REQ-AUT23-014]', () => {
  async function toUsernameStep() {
    const h = createHarness();
    const oidc = fakeGoogleOidc();
    const deps: ApplicationDeps = { ...h.deps, google: { oidc, entropy: new SequentialEntropy() } };
    const started = await new StartGoogleLoginUseCase(deps).execute();
    const done = await new CompleteGoogleLoginUseCase(deps).execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: new URL(started.authorizationUrl).searchParams.get('state')! });
    if (done.kind !== 'CHOOSE_USERNAME') throw new Error(`se esperaba CHOOSE_USERNAME y llego ${done.kind}`);
    return { h, choose: new ChooseGoogleUsernameUseCase(deps), token: done.oauthToken };
  }
  const choice = (extra: Record<string, unknown> = {}) => ({ username: 'nueva.persona', adultDeclaration: true, termsAccepted: true, ...extra });

  it('sin fecha crea la cuenta PENDING sin birthDate', async () => {
    const { h, choose, token } = await toUsernameStep();
    expect(await choose.execute(token, choice())).toEqual({ accountStatus: 'PENDING' });
    expect(users(h).find((u) => u.username === 'nueva.persona')?.birthDate).toBeUndefined();
  });

  it('con birthDate: 422 uniforme y el estado OAuth NO se consume (el reintento sin fecha crea la cuenta)', async () => {
    const { h, choose, token } = await toUsernameStep();
    for (const input of [choice({ birthDate: '1990-05-20' }), choice({ birthDate: '2008-11-06' }), choice({ birthDate: null })]) {
      expect(await problem(choose.execute(token, input))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422, field: 'birthDate' });
    }
    expect(users(h).some((u) => u.username === 'nueva.persona')).toBe(false);
    expect(await choose.execute(token, choice())).toEqual({ accountStatus: 'PENDING' });
  });
});
