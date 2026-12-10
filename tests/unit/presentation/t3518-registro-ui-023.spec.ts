import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BIRTH_DATE_FUTURE_MESSAGE, BIRTH_DATE_REQUIRED_MESSAGE, BIRTH_DATE_UNDERAGE_MESSAGE, EMAIL_FORMAT_MESSAGE, EMAIL_REQUIRED_MESSAGE, birthDateError, registrationEmailError, todayCivil } from '../../../src/presentation/web/birth-date.ts';
import { MissingEmailBanner } from '../../../src/presentation/web/pages/AccountPage.tsx';
import { BirthDateSection, registrationErrors, withoutBirthDate } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { ChooseUsernameView } from '../../../src/presentation/web/pages/ChooseUsernamePage.tsx';

/**
 * T3518 / T3520 UI (Feature 023, Bloque A, [GH:#169]; prototipo T3511 aprobado por Neo): correo obligatorio, fecha de nacimiento al marcar 18+ (selector nativo, max = hoy), textos exactos
 * del prototipo y banner D23-08. La fecha NO viaja al esquema cerrado vigente (la enmienda de contratos es de /architect).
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

describe('T3518 errores de fecha de nacimiento con los textos exactos del prototipo [REQ-AUT23-003]', () => {
  it('vacia, futura y menor de 18 dan tres mensajes distintos', () => {
    expect(birthDateError(undefined, TODAY)).toBe('Escribe tu fecha de nacimiento.');
    expect(birthDateError('2030-01-01', TODAY)).toBe('La fecha de nacimiento no puede ser futura.');
    expect(birthDateError('2026-12-10', TODAY)).toBe(BIRTH_DATE_FUTURE_MESSAGE);
    expect(birthDateError('2012-03-02', TODAY)).toBe('Debes tener 18 años cumplidos para crear la cuenta.');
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
  it('registrationErrors separa birthDate del esquema cerrado y exige correo y fecha solo si declaro 18+', () => {
    const base = { username: 'mara.v', displayName: 'Mara Vélez', email: 'mara@ejemplo.com', password: 'Abcdefgh1!x', confirmPassword: 'Abcdefgh1!x', birthDate: '1990-05-14' };
    expect(withoutBirthDate(base)).not.toHaveProperty('birthDate');
    expect(registrationErrors(base, true, TODAY)).toEqual({});
    expect(registrationErrors({ ...base, birthDate: '2012-03-02' }, true, TODAY)).toEqual({ birthDate: BIRTH_DATE_UNDERAGE_MESSAGE });
    expect(registrationErrors({ ...base, birthDate: '2012-03-02' }, false, TODAY)).toEqual({});
    const { email: _e, ...sinCorreo } = base;
    expect(registrationErrors(sinCorreo, true, TODAY)).toEqual({ email: EMAIL_REQUIRED_MESSAGE });
  });
});

describe('T3518 marcado: la fecha aparece solo con 18+ y es un input date nativo con max = hoy [REQ-AUT23-003, NFR-023-004]', () => {
  it('sin 18+ no hay campo de fecha, pero si la region de estado vacia; con 18+ hay input date nativo, ayuda, max y aviso', () => {
    const off = render(h(BirthDateSection, { id: 'x-birthDate', adult: false, value: '', onChange: () => undefined, errors: {} }));
    expect(off).not.toContain('type="date"');
    expect(off).not.toContain('Se pidió la fecha de nacimiento');
    const on = render(h(BirthDateSection, { id: 'x-birthDate', adult: true, value: '', onChange: () => undefined, errors: { birthDate: BIRTH_DATE_REQUIRED_MESSAGE } }));
    expect(on).toContain('type="date"');
    expect(on).toContain('id="x-birthDate"');
    expect(on).toMatch(/max="\d{4}-\d{2}-\d{2}"/);
    expect(on).toContain('min="1900-01-01"');
    expect(on).toContain('Fecha de nacimiento');
    expect(on).toContain('La usamos solo para confirmar tu edad. No se muestra a nadie.');
    expect(on).toContain('Se pidió la fecha de nacimiento');
    expect(on).toContain('aria-invalid="true"');
    expect(on).toContain('Escribe tu fecha de nacimiento.');
    expect(on).toContain('aria-describedby="x-birthDate-hint x-birthDate-error"');
  });
  it('«Elige tu usuario» con 18+ marcada muestra la fecha entre la casilla y los Terminos, y sin ella no', () => {
    const props = { values: { username: 'mara.v' }, errors: {}, message: null, restart: false, busy: false, onChange: () => undefined, onSubmit: () => undefined };
    const off = render(h(ChooseUsernameView, props));
    expect(off).not.toContain('type="date"');
    const on = render(h(ChooseUsernameView, { ...props, adult: true }));
    expect(on).toContain('id="choose-birthDate"');
    expect(on.indexOf('choose-adultDeclaration')).toBeLessThan(on.indexOf('choose-birthDate'));
    expect(on.indexOf('choose-birthDate')).toBeLessThan(on.indexOf('choose-termsAccepted'));
  });
});

describe('T3520 banner D23-08 [REQ-AUT23-008]', () => {
  it('texto del prototipo, sin boton de descartar ni almacenamiento, con enlace al campo de correo', () => {
    const banner = render(h(MissingEmailBanner));
    expect(banner).toContain('Aún no tienes un correo en tu cuenta');
    expect(banner).toContain('Agrégalo para completar tu cuenta. No pierdes acceso a nada: puedes seguir usando Tipi como siempre.');
    expect(banner).toContain('href="#profile-email"');
    expect(banner).toContain('Ir al campo de correo');
    expect(banner).not.toMatch(/<button/);
    expect(banner).not.toMatch(/localStorage|sessionStorage/);
  });
});
