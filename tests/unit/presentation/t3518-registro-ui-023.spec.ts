import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BIRTH_DATE_FUTURE_MESSAGE, BIRTH_DATE_REQUIRED_MESSAGE, BIRTH_DATE_UNDERAGE_MESSAGE, EMAIL_FORMAT_MESSAGE, EMAIL_REQUIRED_MESSAGE, birthDateError, registrationEmailError, todayCivil } from '../../../src/presentation/web/birth-date.ts';
import { registrationErrors } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { ChooseUsernameView } from '../../../src/presentation/web/pages/ChooseUsernamePage.tsx';

/**
 * T3518 UI (Feature 023, Bloque A, [GH:#169]; prototipo T3511 aprobado por Neo; E2, D23-23): correo obligatorio y checkbox «Soy mayor de edad (18+)», SIN campo de fecha de nacimiento en el
 * registro ni en la eleccion de usuario con Google. Los textos de error de fecha (`birthDateError`) los usa «Mi cuenta» (T3815, REQ-AUT23-014).
 */
const render = (el: Parameters<typeof renderToStaticMarkup>[0]): string => renderToStaticMarkup(h(MemoryRouter, null, el));
const TODAY = '2026-12-09';

describe('T3518 dia civil de hoy en Bogota sin Date [REQ-AUT23-003]', () => {
  it('UTC-5: antes de las 05:00 UTC sigue siendo el dia anterior; desde las 05:00 UTC es el mismo dia', () => {
    expect(todayCivil('2026-12-10T04:59:59.000Z')).toBe('2026-12-09');
    expect(todayCivil('2026-12-10T05:00:00.000Z')).toBe('2026-12-10');
    expect(todayCivil('2027-01-01T02:00:00.000Z')).toBe('2026-12-31');
    expect(todayCivil('2028-03-01T03:00:00.000Z')).toBe('2028-02-29');
    expect(todayCivil('no-es-un-instante')).toBe('');
  });
});

describe('T3518 errores de fecha de nacimiento (reutilizados por «Mi cuenta») [REQ-AUT23-003, REQ-AUT23-014]', () => {
  it('vacia, futura y menor de 18 dan tres mensajes distintos', () => {
    expect(birthDateError(undefined, TODAY)).toBe('Escribe tu fecha de nacimiento.');
    expect(birthDateError('2030-01-01', TODAY)).toBe('La fecha de nacimiento no puede ser futura.');
    expect(birthDateError('2026-12-10', TODAY)).toBe(BIRTH_DATE_FUTURE_MESSAGE);
    expect(birthDateError('2012-03-02', TODAY)).toBe('Debes tener 18 años cumplidos para registrar tu fecha de nacimiento.');
    expect([BIRTH_DATE_REQUIRED_MESSAGE, BIRTH_DATE_FUTURE_MESSAGE, BIRTH_DATE_UNDERAGE_MESSAGE].length).toBe(3);
  });
  it('borde: cumple 18 hoy pasa; cumple 18 manana no pasa; 29 de febrero cuenta desde el 1 de marzo', () => {
    expect(birthDateError('2008-12-09', TODAY)).toBeUndefined();
    expect(birthDateError('2008-12-10', TODAY)).toBe(BIRTH_DATE_UNDERAGE_MESSAGE);
    expect(birthDateError('2008-02-29', '2026-02-28')).toBe(BIRTH_DATE_UNDERAGE_MESSAGE);
    expect(birthDateError('2008-02-29', '2026-03-01')).toBeUndefined();
    expect(birthDateError('1990-05-14', TODAY)).toBeUndefined();
  });
});

describe('T3518 correo obligatorio con los textos del prototipo [REQ-AUT23-001]', () => {
  it('vacio -> «Escribe tu correo.»; sin forma de correo -> mensaje con ejemplo; cualquier dominio sirve', () => {
    expect(registrationEmailError(undefined)).toBe(EMAIL_REQUIRED_MESSAGE);
    expect(EMAIL_REQUIRED_MESSAGE).toBe('Escribe tu correo.');
    expect(registrationEmailError('mara@ejemplo')).toBe(EMAIL_FORMAT_MESSAGE);
    expect(EMAIL_FORMAT_MESSAGE).toBe('Revisa el correo: debe tener el formato nombre@dominio.com.');
    for (const ok of ['mara@ejemplo.com', 'mara@correo.com.co', 'mara@universidad.edu.co', 'mara.v@gmail.com']) expect(registrationEmailError(ok)).toBeUndefined();
  });
  it('registrationErrors exige solo el correo (sin fecha de nacimiento: E2, D23-23)', () => {
    const base = { username: 'mara.v', displayName: 'Mara Vélez', email: 'mara@ejemplo.com', password: 'Abcdefgh1!x', confirmPassword: 'Abcdefgh1!x' };
    expect(registrationErrors(base)).toEqual({});
    const { email: _e, ...sinCorreo } = base;
    expect(registrationErrors(sinCorreo)).toEqual({ email: EMAIL_REQUIRED_MESSAGE });
  });
});

describe('T3518 (E2) el registro y la eleccion de usuario con Google NO tienen campo de fecha de nacimiento [REQ-AUT23-003, NFR-023-004]', () => {
  it('«Elige tu usuario» no muestra input date aunque la casilla 18+ este marcada, y conserva 18+ y Terminos', () => {
    const props = { values: { username: 'mara.v' }, errors: {}, message: null, restart: false, busy: false, onChange: () => undefined, onSubmit: () => undefined };
    for (const adult of [false, true]) {
      const markup = render(h(ChooseUsernameView, { ...props, adult }));
      expect(markup).not.toContain('type="date"');
      expect(markup).not.toContain('birthDate');
      expect(markup).toContain('choose-adultDeclaration');
      expect(markup).toContain('choose-termsAccepted');
    }
  });
  it('RegisterPage y el paso de Google no declaran ni envian birthDate; el alta solo declara adultDeclaration: true', () => {
    for (const file of ['AuthPages.tsx', 'ChooseUsernamePage.tsx']) {
      const source = readFileSync(new URL(`../../../src/presentation/web/pages/${file}`, import.meta.url), 'utf8');
      expect(source).not.toMatch(/birthDate|BirthDateSection|type="date"/);
      expect(source).toMatch(/adultDeclaration: true, termsAccepted: true/);
    }
  });
});
