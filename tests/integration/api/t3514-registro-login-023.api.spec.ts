import { afterEach, describe, expect, it } from 'vitest';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { REFERENCE_NOW } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3514 / T3515 / T3516 por HTTP sobre SQLite (Feature 023, Bloque A, [GH:#169]; contrato auth-registration 0.1.0):
 * `POST /auth/register` con correo obligatorio de cualquier dominio y sin `birthDate` (E2: 422 si llega; 422 sin correo, 201 con correo no Gmail) y `POST /auth/login` con `identifier`.
 * REQ-AUT23-001, REQ-AUT23-002, REQ-AUT23-003, REQ-AUT23-007, INV-023-001, INV-023-004.
 */
let api: Api;
afterEach(async () => api.close());

const registration = (overrides: Record<string, unknown> = {}) => ({
  username: 'nueva.usuaria',
  displayName: 'Nueva',
  password: 'Clave2026x!',
  confirmPassword: 'Clave2026x!',
  email: 'Nueva@Outlook.com',
  adultDeclaration: true,
  termsAccepted: true,
  ...overrides,
});
const register = (body: unknown) => api.call('POST', '/api/auth/register', { body, contract: false });

describe('T3514 POST /api/auth/register: correo obligatorio y de cualquier dominio [REQ-AUT23-001, REQ-AUT23-002]', () => {
  it('sin correo = 422 ERR-SCHEMA-VALIDATION-FAILED (campo email) y con correo no Gmail = 201 con el correo normalizado', async () => {
    api = await createIdentityApi();
    const { email: _omitted, ...withoutEmail } = registration({ username: 'sin.correo' });
    const rejected = await register(withoutEmail);
    expect([problemOf(rejected), (rejected.json as { field: string }).field, rejected.setCookie]).toEqual([{ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' }, 'email', null]);
    const created = await register(registration());
    expect([created.status, created.json, created.setCookie?.split('=')[0]]).toEqual([201, { accountStatus: 'PENDING' }, 'argos_reg_ticket']); // 024-02: solo el ticket, nunca una sesión
    expect(api.db.prepare('SELECT email FROM users WHERE username = ?').pluck().get('nueva.usuaria')).toBe('nueva@outlook.com');
    expect(api.db.prepare('SELECT count(*) FROM users WHERE username = ?').pluck().get('sin.correo')).toBe(0);
  });
});

describe('T3515 (E2, D23-23) POST /api/auth/register: sin fecha de nacimiento [REQ-AUT23-003, REQ-AUT23-014, INV-023-001]', () => {
  it('con birthDate (cualquier valor) = 422 uniforme sin reflejar la fecha y no crea la cuenta; sin fecha = 201 y birth_date queda NULL', async () => {
    api = await createIdentityApi();
    const rejections = [];
    for (const [username, birthDate] of [['con.fecha', '1985-03-17'], ['menor', '2020-06-01'], ['futura', '2999-01-01']] as const) {
      const r = await register(registration({ username, birthDate }));
      rejections.push([problemOf(r), (r.json as { field: string }).field, JSON.stringify(r.json).match(/1985|2020-06-01|2999/), api.db.prepare('SELECT count(*) FROM users WHERE username = ?').pluck().get(username)]);
    }
    expect(rejections).toEqual(Array(3).fill([{ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' }, 'birthDate', null, 0]));
    expect((await register(registration({ username: 'mayor' }))).status).toBe(201);
    expect(api.db.prepare('SELECT birth_date FROM users WHERE username = ?').pluck().get('mayor')).toBeNull();
  });

  it('la sesion y el perfil nunca llevan la fecha y la auditoria no la registra', async () => {
    api = await createIdentityApi();
    expect((await register(registration())).status).toBe(201);
    await activateAccount(sqliteRunner(api.db), 'sqlite', 'nueva.usuaria', REFERENCE_NOW);
    const login = await api.call('POST', '/api/auth/login', { body: { identifier: 'nueva.usuaria', password: 'Clave2026x!' } });
    expect(login.status).toBe(200);
    // T3819: `emails.birthDateSet` (booleano) es lo UNICO de la fecha que sale; ni la fecha ni su columna.
    expect(JSON.stringify(login.json)).not.toMatch(/birth(?!DateSet)/i);
    expect((login.json as { user: { emails: { birthDateSet: unknown } } }).user.emails.birthDateSet).toBe(false);
    const me = await api.call('GET', '/api/auth/me', { cookie: login.cookie });
    expect(JSON.stringify(me.json)).not.toMatch(/birth(?!DateSet)/i);
    expect(JSON.stringify(api.db.prepare('SELECT * FROM audit_log').all())).not.toMatch(/birth/i);
    expect(api.db.prepare('SELECT data FROM users WHERE username = ?').pluck().get('nueva.usuaria')).not.toMatch(/birth/i); // columna propia, fuera de users.data
  });
});

describe('T3516 POST /api/auth/login con identifier [REQ-AUT23-007, INV-023-004]', () => {
  it('entra con usuario o con correo (identifier), acepta el alias username y responde 401 uniforme a lo demas', async () => {
    api = await createIdentityApi();
    expect((await register(registration())).status).toBe(201);
    await activateAccount(sqliteRunner(api.db), 'sqlite', 'nueva.usuaria', REFERENCE_NOW);
    const call = (body: unknown) => api.call('POST', '/api/auth/login', { body });
    const byUser = await call({ identifier: 'Nueva.Usuaria', password: 'Clave2026x!' });
    const byEmail = await call({ identifier: ' nueva@OUTLOOK.com ', password: 'Clave2026x!' });
    const alias = await call({ username: 'nueva.usuaria', password: 'Clave2026x!' });
    expect([byUser.status, byEmail.status, alias.status]).toEqual([200, 200, 200]);
    const wrong = await call({ identifier: 'nueva@outlook.com', password: 'OtraClave99x' });
    const unknown = await call({ identifier: 'nadie@outlook.com', password: 'OtraClave99x' });
    expect([problemOf(wrong), problemOf(unknown)]).toEqual([{ status: 401, code: 'ERR-AUTH-INVALID-CREDENTIALS' }, { status: 401, code: 'ERR-AUTH-INVALID-CREDENTIALS' }]);
    expect(JSON.stringify(wrong.json)).toBe(JSON.stringify(unknown.json));
  });

  it('dos cuentas con el mismo correo ya no existen (409, D23-19); cada correo entra a su cuenta y por usuario tambien', async () => {
    api = await createIdentityApi();
    expect((await register(registration({ username: 'primera' }))).status).toBe(201);
    expect(problemOf(await register(registration({ username: 'segunda' })))).toEqual({ status: 409, code: 'ERR-AUTH23-EMAIL-IN-USE' });
    expect((await register(registration({ username: 'tercera', email: 'tercera@outlook.com' }))).status).toBe(201);
    for (const username of ['primera', 'tercera']) await activateAccount(sqliteRunner(api.db), 'sqlite', username, REFERENCE_NOW);
    const byEmail = await api.call('POST', '/api/auth/login', { body: { identifier: 'nueva@outlook.com', password: 'Clave2026x!' } });
    expect(byEmail.status).toBe(200);
    for (const identifier of ['primera', 'tercera@outlook.com']) expect((await api.call('POST', '/api/auth/login', { body: { identifier, password: 'Clave2026x!' } })).status).toBe(200);
  });
});
