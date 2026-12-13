import { afterEach, describe, expect, it } from 'vitest';
import { activateAccount, sqliteRunner } from '../../fixtures/active-accounts.ts';
import { REFERENCE_NOW } from '../../fixtures/identity-fixtures.ts';
import { createIdentityApi, problemOf, type Api } from './api-harness.ts';

/**
 * T3521 (Feature 023, Bloque A, E2, D23-23; contrato auth-registration 0.3.0 APPROVED por Neo) por HTTP sobre SQLite: registro sin fecha de nacimiento y `PUT /account/birth-date` opcional (>= 18 solo
 * al ingresar, borrar con null, la respuesta nunca devuelve la fecha, sin rastro en auditoria). REQ-AUT23-003, REQ-AUT23-014, INV-023-001, EDGE-023-004.
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});

const registration = (overrides: Record<string, unknown> = {}) => ({ username: 'nueva.usuaria', displayName: 'Nueva', password: 'Clave2026x!', confirmPassword: 'Clave2026x!', email: 'Nueva@Outlook.com', adultDeclaration: true, termsAccepted: true, ...overrides });

describe('T3521 fecha de nacimiento opcional en Mi cuenta [REQ-AUT23-014, INV-023-001, EDGE-023-004]', () => {
  it('SC-023-001: el registro con birthDate es 422 y sin fecha es 201; PUT guarda, rechaza menores, borra, exige sesion y nunca devuelve la fecha', async () => {
    api = await createIdentityApi();
    const withDate = await api.call('POST', '/api/auth/register', { body: registration({ birthDate: '1990-05-20' }), contract: false });
    expect(problemOf(withDate)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect((await api.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    await activateAccount(sqliteRunner(api.db), 'sqlite', 'nueva.usuaria', REFERENCE_NOW);
    const session = (await api.call('POST', '/api/auth/login', { body: { identifier: 'nueva.usuaria', password: 'Clave2026x!' } })).cookie;
    const stored = () => api!.db.prepare("SELECT birth_date FROM users WHERE username = 'nueva.usuaria'").pluck().get();
    expect(stored()).toBeNull();

    const saved = await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: '1990-05-20' }, contract: false });
    expect([saved.status, saved.json]).toEqual([200, { birthDateSet: true }]);
    expect(JSON.stringify(saved.json)).not.toMatch(/1990/);
    expect(stored()).toBe('1990-05-20');

    // Fechas relativas al reloj del arnes (no al del sistema): menor = hoy menos 10 anios (pasada); futura = hoy mas 1 anio.
    const today = api.clock.todayIsoDate();
    const yearsFromToday = (delta: number) => `${String(Number(today.slice(0, 4)) + delta).padStart(4, '0')}${today.slice(4)}`;
    const minorDate = yearsFromToday(-10);
    const futureDate = yearsFromToday(1);
    const minor = await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: minorDate }, contract: false });
    expect(problemOf(minor)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(JSON.stringify(minor.json)).not.toContain(minorDate);
    const future = await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: futureDate }, contract: false });
    expect(problemOf(future)).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect(JSON.stringify(future.json)).not.toContain(futureDate);
    expect(stored()).toBe('1990-05-20');
    for (const body of [{}, { birthDate: 5 }, { birthDate: '1990-05-20', extra: 1 }]) expect((await api.call('PUT', '/api/account/birth-date', { cookie: session, body, contract: false })).status).toBe(422);

    const erased = await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: null }, contract: false });
    expect([erased.status, erased.json]).toEqual([200, { birthDateSet: false }]);
    expect(stored()).toBeNull();
    expect((await api.call('PUT', '/api/account/birth-date', { body: { birthDate: null }, contract: false })).status).toBe(401);
    expect(JSON.stringify(api.db.prepare('SELECT * FROM audit_log').all())).not.toMatch(/1990-05-20|birth/i);
  });
  it('E3 (D23-24): el perfil propio expone SOLO birthDateSet (sesion y PATCH de perfil) antes de guardar, tras guardar y tras borrar; nunca la fecha, la edad ni un rango; no-store', async () => {
    api = await createIdentityApi();
    expect((await api.call('POST', '/api/auth/register', { body: registration(), contract: false })).status).toBe(201);
    await activateAccount(sqliteRunner(api.db), 'sqlite', 'nueva.usuaria', REFERENCE_NOW);
    const session = (await api.call('POST', '/api/auth/login', { body: { identifier: 'nueva.usuaria', password: 'Clave2026x!' } })).cookie;
    // T3819: GET /auth/me y PATCH /account/profile validan contra el OpenAPI 002 con `emails` aparte (SelfEmailsDelta de auth-registration 0.4.0, v45); los PUT no estan en 002 (contract:false).
    const me = async () => api!.call('GET', '/api/auth/me', { cookie: session });
    // `emails` se emite siempre: sin fecha guardada `birthDateSet === false` ESTA presente (no se infiere por ausencia).
    const flag = (response: { json: unknown }) => (response.json as { user: { emails: { birthDateSet: boolean } } }).user.emails.birthDateSet;

    const before = await me();
    expect([before.status, flag(before)]).toEqual([200, false]);
    expect(String(before.headers['cache-control'])).toContain('no-store');
    expect((await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: '1990-05-20' }, contract: false })).status).toBe(200);
    const after = await me();
    expect(flag(after)).toBe(true);
    const patched = await api.call('PATCH', '/api/account/profile', { cookie: session, body: { displayName: 'Nueva Usuaria' } });
    expect([patched.status, (patched.json as { emails: { birthDateSet: boolean } }).emails.birthDateSet]).toEqual([200, true]);
    expect(String(patched.headers['cache-control'])).toContain('no-store');
    for (const body of [JSON.stringify(after.json), JSON.stringify(patched.json)]) expect(body).not.toMatch(/1990|birthDate"|"birth_date|"age"/);
    expect((await api.call('PUT', '/api/account/birth-date', { cookie: session, body: { birthDate: null }, contract: false })).status).toBe(200);
    expect(flag(await me())).toBe(false);
    expect(JSON.stringify(api.db.prepare('SELECT * FROM audit_log').all())).not.toMatch(/1990-05-20|birthDateSet/i);
  });
});
