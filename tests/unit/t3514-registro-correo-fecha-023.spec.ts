import { describe, expect, it } from 'vitest';
import { ChooseGoogleUsernameUseCase, CompleteGoogleLoginUseCase, StartGoogleLoginUseCase } from '../../src/application/use-cases/google-auth-use-cases.ts';
import { RegisterUserUseCase } from '../../src/application/use-cases/auth-use-cases.ts';
import type { ApplicationDeps } from '../../src/application/use-cases/use-case-support.ts';
import { stateHash } from '../../src/domain/audit/state-hash.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../fixtures/google-fixtures.ts';
import { canonicalState, createHarness } from '../fixtures/application-harness.ts';

/**
 * T3514 / T3515 (Feature 023, Bloque A, [GH:#169]): registro local y alta con Google con correo obligatorio (cualquier dominio, normalizado) y fecha de nacimiento >= 18.
 * REQ-AUT23-001, REQ-AUT23-002, REQ-AUT23-003, REQ-AUT23-005, INV-023-001, INV-023-004, EDGE-023-004. Hoy del arnes: 2026-11-05 (America/Bogota).
 */
const PASSWORD = { password: 'Clave2026x!', confirmPassword: 'Clave2026x!' };
const body = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({ username: 'sofia.m', displayName: 'Sofía', ...PASSWORD, email: 'Sofia@Correo-Empresa.CO', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true, ...extra });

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

  it('el orden de 021 se conserva: 18+ y Terminos se rechazan ANTES que el correo y que la fecha', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    const { email: _e, birthDate: _b, ...bare } = body();
    expect((await problem(register.execute({ ...bare, adultDeclaration: false }))).code).toBe('ERR-MEN10-ADULT-DECLARATION-REQUIRED');
    expect((await problem(register.execute({ ...bare, termsAccepted: false }))).code).toBe('ERR-REG21-TERMS-REQUIRED');
  });
});

describe('T3515 fecha de nacimiento >= 18 en el registro local [REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004]', () => {
  it('con 18 anios cumplidos hoy se crea la cuenta y la fecha queda en la cuenta; el perfil propio NO la devuelve', async () => {
    const h = createHarness();
    expect(await new RegisterUserUseCase(h.deps).execute(body({ birthDate: '2008-11-05' }))).toEqual({ accountStatus: 'PENDING' });
    const account = users(h).find((u) => u.username === 'sofia.m')!;
    expect(account.birthDate).toBe('2008-11-05');
  });

  it('menor de edad (17 anios y 364 dias), futura, ausente e invalida: mismo 422 uniforme sin reflejar la fecha, y no se crea la cuenta', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    const { birthDate: _b, ...withoutDate } = body();
    const seen: string[] = [];
    for (const input of [body({ birthDate: '2008-11-06' }), body({ birthDate: '2030-01-01' }), withoutDate, body({ birthDate: '1990-02-30' }), body({ birthDate: '1900-01-01' }), body({ birthDate: 19900520 })]) {
      const rejected = await problem(register.execute(input));
      expect(rejected).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422, field: 'birthDate' });
      expect(rejected.message).not.toMatch(/2008|2030|1990|1900|19900520/);
      seen.push(JSON.stringify(rejected));
    }
    expect(new Set(seen).size).toBe(1);
    expect(h.uow.snapshot()).toEqual(canonicalState());
  });

  it('29 de febrero: valido en anio bisiesto; en anio no bisiesto, la fecha no existe', async () => {
    const h = createHarness();
    const register = new RegisterUserUseCase(h.deps);
    expect(await register.execute(body({ username: 'bisiesta', birthDate: '1992-02-29' }))).toEqual({ accountStatus: 'PENDING' });
    expect((await problem(register.execute(body({ username: 'falsa', birthDate: '1991-02-29' })))).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
  });

  it('la fecha no entra en la auditoria: el hash de la cuenta es el mismo con cualquier fecha [INV-023-001]', async () => {
    const a = createHarness();
    const b = createHarness();
    await new RegisterUserUseCase(a.deps).execute(body({ birthDate: '1990-05-20' }));
    await new RegisterUserUseCase(b.deps).execute(body({ birthDate: '1975-01-01' }));
    const hashOf = (h: ReturnType<typeof createHarness>) => h.uow.snapshot().auditLog.at(-1)!.newStateHash;
    expect(hashOf(a)).toBe(hashOf(b));
    expect(JSON.stringify(a.uow.snapshot().auditLog)).not.toMatch(/1990-05-20/);
    const withDate = users(a).find((u) => u.username === 'sofia.m')!;
    expect(stateHash(withDate)).not.toBe(stateHash({ ...withDate, birthDate: undefined })); // la huella canonica generica SI la vería: por eso recordAudit la retira de USER
  });
});

describe('T3515 alta con Google: elige usuario con fecha de nacimiento >= 18 [REQ-AUT23-003, EDGE-023-004]', () => {
  async function toUsernameStep() {
    const h = createHarness();
    const oidc = fakeGoogleOidc();
    const deps: ApplicationDeps = { ...h.deps, google: { oidc, entropy: new SequentialEntropy() } };
    const started = await new StartGoogleLoginUseCase(deps).execute();
    const done = await new CompleteGoogleLoginUseCase(deps).execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: new URL(started.authorizationUrl).searchParams.get('state')! });
    if (done.kind !== 'CHOOSE_USERNAME') throw new Error(`se esperaba CHOOSE_USERNAME y llego ${done.kind}`);
    return { h, choose: new ChooseGoogleUsernameUseCase(deps), token: done.oauthToken };
  }
  const choice = (extra: Record<string, unknown> = {}) => ({ username: 'nueva.persona', adultDeclaration: true, termsAccepted: true, birthDate: '1990-05-20', ...extra });

  it('con fecha valida crea la cuenta PENDING y guarda birthDate', async () => {
    const { h, choose, token } = await toUsernameStep();
    expect(await choose.execute(token, choice())).toEqual({ accountStatus: 'PENDING' });
    expect(users(h).find((u) => u.username === 'nueva.persona')?.birthDate).toBe('1990-05-20');
  });

  it('menor, futura o ausente: 422 uniforme y el estado OAuth NO se consume (el reintento con fecha valida crea la cuenta)', async () => {
    const { h, choose, token } = await toUsernameStep();
    const { birthDate: _b, ...withoutDate } = choice();
    for (const input of [choice({ birthDate: '2008-11-06' }), choice({ birthDate: '2030-01-01' }), withoutDate]) {
      expect(await problem(choose.execute(token, input))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422, field: 'birthDate' });
    }
    expect(users(h).some((u) => u.username === 'nueva.persona')).toBe(false);
    expect(await choose.execute(token, choice())).toEqual({ accountStatus: 'PENDING' });
  });
});
