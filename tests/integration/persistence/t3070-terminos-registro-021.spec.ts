/**
 * T3070/T3071 (021, Bloque L, [GH:#149]) aceptacion de Terminos y Condiciones en las dos vias de alta, con la MISMA bateria sobre memoria, SQLite y PostgreSQL real (esta ultima
 * se OMITE sin TEST_DATABASE_URL; una omision NO cuenta como verde). `terms_accepted_at` (reloj del servidor) y `terms_version` (valor del servidor) solo en cuentas nuevas; el 422
 * se comprueba ANTES de consultar la existencia y, en Google, ANTES de consumir el estado OAuth; `update` nunca los modifica.
 *
 * @implements REQ-REG21-002, REQ-REG21-003, REQ-REG21-005, INV-021-006, EDGE-021-015, EDGE-021-016
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { OAuthFlowStateRecord } from '../../../src/application/ports/auth-identity.port.ts';
import type { UserAccount } from '../../../src/application/ports/repositories.port.ts';
import { RegisterUserUseCase } from '../../../src/application/use-cases/auth-use-cases.ts';
import { ChooseGoogleUsernameUseCase, CompleteGoogleLoginUseCase, StartGoogleLoginUseCase } from '../../../src/application/use-cases/google-auth-use-cases.ts';
import type { ApplicationDeps } from '../../../src/application/use-cases/use-case-support.ts';
import { hashOneTimeToken } from '../../../src/domain/auth/one-time-token.ts';
import { LEGAL_DOCUMENTS } from '../../../src/domain/legal/legal-documents.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { ENGINE_NAMES, HAS_POSTGRES, openEngine, stateWith, type EngineName, type IdentityEngine } from '../../fixtures/identity-engines.ts';

const NOW = '2026-11-05T12:00:00.000Z';
const CODE = 'ERR-REG21-TERMS-REQUIRED';
const CODE_ADULT = 'ERR-MEN10-ADULT-DECLARATION-REQUIRED';
const PASSWORD = 'Clave2026x!';
const BODY = { username: 'solicitante.t3070', displayName: 'Solicitante', password: PASSWORD, confirmPassword: PASSWORD, birthDate: '1990-05-20', email: 'u1@ejemplo.test', adultDeclaration: true };

const disposers: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const dispose of disposers.splice(0)) await dispose();
});
async function open(name: EngineName): Promise<IdentityEngine> {
  const engine = await openEngine(name, stateWith([]));
  disposers.push(engine.dispose);
  return engine;
}
interface Caught {
  readonly code: string;
  readonly status: number;
  readonly field: string | null | undefined;
  readonly detail: string;
}
async function outcome(promise: Promise<unknown>): Promise<Caught | 'OK'> {
  try {
    await promise;
    return 'OK';
  } catch (error) {
    const e = error as Partial<Caught>;
    if (typeof e.code !== 'string' || typeof e.status !== 'number') throw error;
    return { code: e.code, status: e.status, field: e.field, detail: String(e.detail) };
  }
}
interface Terms {
  readonly termsAcceptedAt?: string | null | undefined;
  readonly termsVersion?: string | null | undefined;
}
const termsOf = async (engine: IdentityEngine, username: string): Promise<Terms | null> => engine.read(async (r) => (await r.users.findByUsername(username)) as Terms | null);
const exists = async (engine: IdentityEngine, username: string): Promise<boolean> => (await engine.read((r) => r.users.findByUsername(username))) !== null;
const iso = (value: unknown): string => (value instanceof Date ? value.toISOString() : new Date(String(value)).toISOString());

function google(engine: IdentityEngine) {
  const deps: ApplicationDeps = { ...engine.deps, google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } };
  return { start: new StartGoogleLoginUseCase(deps), complete: new CompleteGoogleLoginUseCase(deps), choose: new ChooseGoogleUsernameUseCase(deps) };
}
async function toUsernameStep(g: ReturnType<typeof google>): Promise<string> {
  const started = await g.start.execute();
  const done = await g.complete.execute({ oauthToken: started.oauthToken, code: GOOGLE_CODE, state: new URL(started.authorizationUrl).searchParams.get('state')! });
  if (done.kind !== 'CHOOSE_USERNAME') throw new Error(`se esperaba CHOOSE_USERNAME y llego ${done.kind}`);
  return done.oauthToken;
}
const flowOf = (engine: IdentityEngine, token: string): Promise<OAuthFlowStateRecord | null> => engine.read((r) => r.oauthFlows.findByTokenHash(hashOneTimeToken(token)));

describe.each(ENGINE_NAMES)('T3070 aceptacion de Terminos y Condiciones (%s)', (name) => {
  const skip = name === 'PostgreSQL' && !HAS_POSTGRES;
  const placeholder = name === 'PostgreSQL' ? '$1' : '?';

  it.skipIf(skip)('[REQ-REG21-002] registro sin termsAccepted === true: 422 ERR-REG21-TERMS-REQUIRED (ausente, false, null, "true", 1, "") y no crea la cuenta', async () => {
    const engine = await open(name);
    const register = new RegisterUserUseCase(engine.deps);
    for (const extra of [{}, { termsAccepted: false }, { termsAccepted: null }, { termsAccepted: 'true' }, { termsAccepted: 1 }, { termsAccepted: '' }]) {
      expect(await outcome(register.execute({ ...BODY, ...extra })), JSON.stringify(extra)).toMatchObject({ code: CODE, status: 422, field: 'termsAccepted' });
      expect(await exists(engine, BODY.username)).toBe(false);
    }
  }, 120_000);

  it.skipIf(skip)('[REQ-REG21-003][INV-021-006] con termsAccepted: true guarda terms_accepted_at (reloj) y terms_version (del servidor, no de la peticion); sin IP ni agente', async () => {
    const engine = await open(name);
    const register = new RegisterUserUseCase(engine.deps);
    // Ni la version ni la fecha viajan en la peticion: el esquema cerrado las rechaza y no se crea nada.
    expect(await outcome(register.execute({ ...BODY, termsAccepted: true, termsVersion: '9.9.9' }))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED', status: 422 });
    expect(await outcome(register.execute({ ...BODY, termsAccepted: true, termsAcceptedAt: '2020-01-01T00:00:00.000Z' }))).toMatchObject({ code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(await exists(engine, BODY.username)).toBe(false);
    expect(await register.execute({ ...BODY, termsAccepted: true })).toEqual({ accountStatus: 'PENDING' });
    const stored = await termsOf(engine, BODY.username);
    expect(stored).toMatchObject({ termsAcceptedAt: NOW, termsVersion: LEGAL_DOCUMENTS.terms.version });
    const rows = await engine.rawQuery(`SELECT terms_accepted_at, terms_version FROM users WHERE LOWER(username) = LOWER(${placeholder})`, [BODY.username]);
    if (rows !== null) {
      expect(iso(rows[0]!['terms_accepted_at'])).toBe(NOW);
      expect(rows[0]!['terms_version']).toBe(LEGAL_DOCUMENTS.terms.version);
    }
    if (engine.sqlite !== null) {
      const names = (engine.sqlite.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name);
      expect(names.filter((n) => /terms/.test(n)).sort()).toEqual(['terms_accepted_at', 'terms_version']);
      expect(names.filter((n) => /(^|_)ip(_|$)|user_agent|agent/i.test(n))).toEqual([]);
    }
  }, 120_000);

  it.skipIf(skip)('[EDGE-021-015] el 422 es IDENTICO con usuario existente y con usuario nuevo (se comprueba antes de la existencia)', async () => {
    const engine = await open(name);
    const register = new RegisterUserUseCase(engine.deps);
    await register.execute({ ...BODY, termsAccepted: true });
    const taken = await outcome(register.execute({ ...BODY, username: BODY.username.toUpperCase() }));
    const free = await outcome(register.execute({ ...BODY, username: 'libre.t3070' }));
    expect(taken).toMatchObject({ code: CODE, status: 422 });
    expect(taken).toEqual(free);
  }, 120_000);

  it.skipIf(skip)('[REQ-REG21-002] orden fijo cuando faltan las dos casillas: primero 18+ (ERR-MEN10), despues T&C; con 18+ y sin T&C, ERR-REG21', async () => {
    const engine = await open(name);
    const register = new RegisterUserUseCase(engine.deps);
    const { adultDeclaration: _a, ...noAdult } = BODY;
    expect(await outcome(register.execute(noAdult))).toMatchObject({ code: CODE_ADULT });
    expect(await outcome(register.execute({ ...noAdult, termsAccepted: true }))).toMatchObject({ code: CODE_ADULT });
    expect(await outcome(register.execute(BODY))).toMatchObject({ code: CODE });
  }, 120_000);

  it.skipIf(skip)('[REQ-REG21-003] las cuentas anteriores quedan con ambas columnas nulas y update nunca las modifica', async () => {
    const engine = await open(name);
    await new RegisterUserUseCase(engine.deps).execute({ ...BODY, termsAccepted: true });
    const before = (await engine.read((r) => r.users.findByUsername(BODY.username)))!;
    await engine.uow.runInTransaction((r) => r.users.update({ ...before, displayName: 'Otro', termsAcceptedAt: '2020-01-01T00:00:00.000Z', termsVersion: '9.9.9' } as UserAccount));
    expect(await termsOf(engine, BODY.username)).toMatchObject({ termsAcceptedAt: NOW, termsVersion: LEGAL_DOCUMENTS.terms.version });
  }, 120_000);

  it.skipIf(skip)('[EDGE-021-016] Google sin T&C: 422 ERR-REG21, el estado USERNAME NO se consume, no hay cuenta; el reintento con T&C crea la cuenta con los dos campos', async () => {
    const engine = await open(name);
    const g = google(engine);
    const token = await toUsernameStep(g);
    for (const body of [{ username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true }, { username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: 'true' }]) {
      expect(await outcome(g.choose.execute(token, body))).toMatchObject({ code: CODE, status: 422 });
      const flow = await flowOf(engine, token);
      expect([flow?.phase, flow?.consumedAt ?? null]).toEqual(['USERNAME', null]);
      expect(await exists(engine, 'nueva.persona')).toBe(false);
    }
    expect(await g.choose.execute(token, { username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true })).toEqual({ accountStatus: 'PENDING' });
    expect(await termsOf(engine, 'nueva.persona')).toMatchObject({ termsAcceptedAt: NOW, termsVersion: LEGAL_DOCUMENTS.terms.version });
    expect((await flowOf(engine, token))?.consumedAt).toBe(NOW);
  }, 120_000);

  it.skipIf(skip)('[EDGE-021-015] Google: el 422 es identico con username libre y ocupado, y con 18+ ausente gana ERR-MEN10 (orden fijo)', async () => {
    const engine = await open(name);
    await new RegisterUserUseCase(engine.deps).execute({ ...BODY, username: 'ocupado.t3070', termsAccepted: true });
    const g = google(engine);
    const token = await toUsernameStep(g);
    const free = await outcome(g.choose.execute(token, { username: 'libre.t3070', birthDate: '1990-05-20', adultDeclaration: true }));
    const taken = await outcome(g.choose.execute(token, { username: 'ocupado.t3070', birthDate: '1990-05-20', adultDeclaration: true }));
    expect(free).toMatchObject({ code: CODE });
    expect(taken).toEqual(free);
    expect(await outcome(g.choose.execute(token, { username: 'libre.t3070' }))).toMatchObject({ code: CODE_ADULT });
  }, 120_000);
});
