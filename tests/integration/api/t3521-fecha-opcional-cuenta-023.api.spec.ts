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
  it('el registro con birthDate es 422 y sin fecha es 201; PUT guarda, rechaza menores, borra, exige sesion y nunca devuelve la fecha', async () => {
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
});
