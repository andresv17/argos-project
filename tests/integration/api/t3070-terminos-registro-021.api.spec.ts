import { afterEach, describe, expect, it } from 'vitest';
import { canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { createApi, createIdentityApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3070/T3072 (021, Bloque L, [GH:#149]) capa HTTP de la aceptacion de T&C: 422 `ERR-REG21-TERMS-REQUIRED` UNIFORME (mismo cuerpo exista o no el usuario; mismo orden fijo con las dos casillas
 * ausentes), sin Set-Cookie, y en Google sin consumir ni retirar la cookie `argos_oauth`. Las respuestas se comprueban con `contract: false` (el catalogo compilado vigente no lleva el
 * codigo: la compilacion a `src/generated/` espera la autorizacion de Neo, T3071).
 *
 * @implements REQ-REG21-001, REQ-REG21-002, REQ-REG21-003, EDGE-021-015, EDGE-021-016, INV-021-006
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const CODE = 'ERR-REG21-TERMS-REQUIRED';
const CODE_ADULT = 'ERR-MEN10-ADULT-DECLARATION-REQUIRED';
const BODY = { username: 'solicitante.t3070', displayName: 'Solicitante', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'solicitante@example.test', birthDate: '1990-05-20', adultDeclaration: true };
const setCookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const cookieNamed = (r: ApiResponse, name: string): string | undefined => setCookies(r).find((c) => c.startsWith(`${name}=`));
const valueOf = (cookie: string | undefined): string => cookie!.split(';')[0]!.split('=')[1]!;
const register = (a: Api, body: Record<string, unknown>) => a.call('POST', '/api/auth/register', { body, contract: false });
const terms = (a: Api, name: string) => a.db.prepare('SELECT terms_accepted_at, terms_version FROM users WHERE lower(username) = lower(?)').get(name);
const codeOf = (r: ApiResponse): string => (r.json as { code: string }).code;

describe('T3070 POST /api/auth/register [REQ-REG21-002] [EDGE-021-015]', () => {
  it('sin termsAccepted responde 422 problem+json ERR-REG21-TERMS-REQUIRED, sin Set-Cookie y sin cuenta', async () => {
    api = await createIdentityApi();
    const before = api.db.prepare('SELECT COUNT(*) FROM users').pluck().get();
    for (const extra of [{}, { termsAccepted: false }, { termsAccepted: 'true' }, { termsAccepted: 1 }]) {
      const r = await register(api, { ...BODY, ...extra });
      expect([r.status, codeOf(r)]).toEqual([422, CODE]);
      expect(String(r.headers['content-type'])).toMatch(/^application\/problem\+json/);
      expect(setCookies(r)).toEqual([]);
    }
    expect(api.db.prepare('SELECT COUNT(*) FROM users').pluck().get()).toBe(before);
  });

  it('EDGE-021-015: el cuerpo del 422 es identico con usuario existente (cualquier caso), correo ocupado y usuario nuevo', async () => {
    api = await createIdentityApi();
    const fresh = await register(api, BODY);
    const existing = await register(api, { ...BODY, username: 'ana.duena' });
    const existingCase = await register(api, { ...BODY, username: 'ANA.DUENA' });
    expect(fresh.status).toBe(422);
    expect(existing.json).toEqual(fresh.json);
    expect(existingCase.json).toEqual(fresh.json);
    expect(fresh.text).not.toMatch(/ana\.duena|ocupad|existe|taken|solicitante/i);
  });

  it('orden fijo con las dos casillas ausentes: gana 18+ (ERR-MEN10), con y sin usuario existente; el cuerpo es el mismo', async () => {
    api = await createIdentityApi();
    const { adultDeclaration: _a, ...noAdult } = BODY;
    const fresh = await register(api, noAdult);
    const existing = await register(api, { ...noAdult, username: 'ana.duena' });
    expect([fresh.status, codeOf(fresh)]).toEqual([422, CODE_ADULT]);
    expect(existing.json).toEqual(fresh.json);
  });

  it('con termsAccepted: true responde 201 PENDING, guarda fecha de reloj y version del servidor (la peticion no puede fijarlos); sin rastro en la respuesta', async () => {
    api = await createIdentityApi();
    const forged = await register(api, { ...BODY, termsAccepted: true, termsVersion: '9.9.9' });
    expect([forged.status, codeOf(forged)]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']); // la version nunca viaja en la peticion
    expect(terms(api, BODY.username)).toBeUndefined();
    const r = await register(api, { ...BODY, termsAccepted: true });
    expect([r.status, r.json]).toEqual([201, { accountStatus: 'PENDING' }]);
    expect(terms(api, BODY.username)).toEqual({ terms_accepted_at: api.clock.nowIsoTimestamp(), terms_version: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
    expect(r.text).not.toMatch(/terms|version/i);
  });

  it('REQ-REG21-003: las cuentas anteriores siguen con columnas nulas y entran sin aceptar', async () => {
    api = await createIdentityApi();
    expect(terms(api, 'ana.duena')).toEqual({ terms_accepted_at: null, terms_version: null });
  });
});

describe('T3070 POST /api/auth/google/username [EDGE-021-016]', () => {
  async function toUsernameStep() {
    api = await createApi(canonicalState(), { google: { oidc: fakeGoogleOidc(), entropy: new SequentialEntropy() } });
    const start = await api.call('GET', '/api/auth/google/start', { csrf: false });
    const state = new URL(start.headers['location'] as string).searchParams.get('state')!;
    const pending = await api.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${state}`, { csrf: false, cookie: `argos_oauth=${valueOf(cookieNamed(start, 'argos_oauth'))}` });
    return { api, oauth: `argos_oauth=${valueOf(cookieNamed(pending, 'argos_oauth'))}` };
  }
  const post = (a: Api, oauth: string, body: Record<string, unknown>) => a.call('POST', '/api/auth/google/username', { cookie: oauth, body, contract: false });

  it('sin T&C: 422, no retira argos_oauth, no crea cuenta; el reintento con la misma cookie y T&C responde 201 y guarda los dos campos', async () => {
    const { api, oauth } = await toUsernameStep();
    const rejected = await post(api, oauth, { username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true });
    expect([rejected.status, codeOf(rejected)]).toEqual([422, CODE]);
    expect(cookieNamed(rejected, 'argos_oauth')).toBeUndefined();
    expect(terms(api, 'nueva.persona')).toBeUndefined();
    const retry = await post(api, oauth, { username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true, termsAccepted: true });
    expect([retry.status, retry.json]).toEqual([201, { accountStatus: 'PENDING' }]);
    expect(terms(api, 'nueva.persona')).toEqual({ terms_accepted_at: api.clock.nowIsoTimestamp(), terms_version: expect.stringMatching(/^\d+\.\d+\.\d+$/) });
  });

  it('el 422 es identico con username libre y ocupado; con las dos casillas ausentes gana 18+', async () => {
    const { api, oauth } = await toUsernameStep();
    const free = await post(api, oauth, { username: 'nueva.persona', birthDate: '1990-05-20', adultDeclaration: true });
    const taken = await post(api, oauth, { username: 'andres', birthDate: '1990-05-20', adultDeclaration: true });
    expect(free.status).toBe(422);
    expect(taken.json).toEqual(free.json);
    const none = await post(api, oauth, { username: 'andres' });
    expect(codeOf(none)).toBe(CODE_ADULT);
  });
});
