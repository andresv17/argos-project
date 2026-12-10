import { afterEach, describe, expect, it } from 'vitest';
import { PASSWORDS, canonicalState } from '../../fixtures/application-harness.ts';
import { GOOGLE_CODE, SequentialEntropy, fakeGoogleOidc } from '../../fixtures/google-fixtures.ts';
import { ERROR_CATALOG } from '../../../src/generated/v45/errors/error-codes.ts';
import { EMAIL_IN_USE_MESSAGE } from '../../../src/domain/auth/email-in-use.ts';
import { EMAIL_IN_USE_MESSAGE as EMAIL_IN_USE_MESSAGE_WEB } from '../../../src/presentation/web/api.ts';
import { createApi, createIdentityApi, type Api, type ApiResponse } from '../api/api-harness.ts';

/**
 * T3818 (Feature 023, [GH:#169]): conformidad del 409 ERR-AUTH23-EMAIL-IN-USE con el catálogo `v45` (error-catalog 0.2.1 APPROVED, T3823):
 * en el registro y en la vinculación de Google, `detail` es el `detailTemplate` del catálogo (con tilde) e `invariantRef` es INV-023-010.
 * REQ-AUT23-009, INV-023-010.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const ENTRY = ERROR_CATALOG['ERR-AUTH23-EMAIL-IN-USE'];
const EXPECTED = { status: 409, code: 'ERR-AUTH23-EMAIL-IN-USE', title: ENTRY.title, type: ENTRY.type, detail: ENTRY.detailTemplate, invariantRef: 'INV-023-010', field: 'email' };

const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'Nueva@Outlook.com', adultDeclaration: true, termsAccepted: true, ...overrides });
const setCookies = (r: ApiResponse): string[] => ([] as string[]).concat((r.headers['set-cookie'] as string | string[] | undefined) ?? []);
const valueOf = (r: ApiResponse, name: string): string => setCookies(r).find((c) => c.startsWith(`${name}=`))!.split(';')[0]!.split('=')[1]!;

describe('T3818 el 409 de correo en uso sale del catálogo v45 [REQ-AUT23-009, INV-023-010]', () => {
  it('el catálogo v45 firmado trae el texto con tilde y la invariante INV-023-010', () => {
    expect(ENTRY).toMatchObject({ status: 409, detailTemplate: 'El correo seleccionado ya está en uso.', invariantRef: 'INV-023-010', requirementRef: 'INV-023-010' });
    expect(EMAIL_IN_USE_MESSAGE).toBe(ENTRY.detailTemplate);
    expect(EMAIL_IN_USE_MESSAGE_WEB).toBe(ENTRY.detailTemplate);
  });

  it('registro: el 409 repite detail e invariantRef del catálogo', async () => {
    api = await createIdentityApi();
    expect((await api.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    const second = await api.call('POST', '/api/auth/register', { body: registration({ username: 'segunda', email: 'NUEVA@outlook.COM' }), contract: false });
    expect(second.status).toBe(409);
    expect(second.json).toMatchObject(EXPECTED);
  });

  it('vinculación de Google: el 409 repite detail e invariantRef del catálogo', async () => {
    const state = canonicalState();
    const users = state.users;
    for (const [username, email] of [['maria.v', 'maria@outlook.com'], ['andres', 'andres@outlook.com']] as const) {
      const index = users.findIndex((u) => u.username === username);
      users[index] = { ...users[index]!, email };
    }
    const oidc = fakeGoogleOidc();
    api = await createApi(state, { google: { oidc, entropy: new SequentialEntropy() } });
    oidc.identity = { sub: 'sub-1', email: 'andres@outlook.com' };
    const session = await api.login('maria.v');
    const start = await api.call('POST', '/api/auth/google/link', { cookie: session, body: { currentPassword: PASSWORDS['maria.v']! } });
    const authorizationUrl = (start.json as { authorizationUrl: string }).authorizationUrl;
    const done = await api.call('GET', `/api/auth/google/callback?code=${GOOGLE_CODE}&state=${new URL(authorizationUrl).searchParams.get('state')!}`, { csrf: false, contract: false, cookie: `argos_oauth=${valueOf(start, 'argos_oauth')}` });
    expect(done.status).toBe(409);
    expect(done.json).toMatchObject(EXPECTED);
  });
});
