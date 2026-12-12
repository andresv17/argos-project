import { describe, expect, it } from 'vitest';
import { ageInYears, isAdultBirthDate, parseBirthDateChange, parseCivilDate, rejectBirthDateAtSignup } from '../../src/domain/auth/birth-date.ts';
import { DomainError } from '../../src/generated/index.ts';

/**
 * T3515 (Feature 023, Bloque A, [GH:#169]): funcion pura de edad y validacion >= 18 de la fecha de nacimiento (REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004).
 * El «hoy» llega como `YYYY-MM-DD` del reloj inyectado (huso America/Bogota por configuracion): la funcion no lee reloj ni entorno.
 */
const TODAY = '2026-12-10';

describe('T3515 parseCivilDate: solo calendario real YYYY-MM-DD [EDGE-023-004]', () => {
  it('EDGE-023-004: acepta fechas reales y el 29 de febrero solo en anio bisiesto', () => {
    expect(parseCivilDate('2000-02-29')).toEqual({ year: 2000, month: 2, day: 29 });
    expect(parseCivilDate('2024-02-29')).toEqual({ year: 2024, month: 2, day: 29 });
    expect(parseCivilDate('1900-02-29')).toBeNull(); // 1900 no es bisiesto
    expect(parseCivilDate('2023-02-29')).toBeNull();
  });

  it('rechaza formatos y calendarios imposibles sin lanzar', () => {
    for (const bad of ['', '2000-1-1', '2000/01/01', '01-01-2000', '2000-13-01', '2000-00-10', '2000-04-31', '2000-01-32', ' 2000-01-01', '2000-01-01 ', 20000101, null, undefined, {}, ['2000-01-01']]) {
      expect(parseCivilDate(bad), String(bad)).toBeNull();
    }
  });
});

describe('T3515 ageInYears: años cumplidos en el dia civil [EDGE-023-004]', () => {
  it('cumple justo hoy: tiene la edad; un dia antes todavia no', () => {
    expect(ageInYears('2008-12-10', TODAY)).toBe(18);
    expect(ageInYears('2008-12-11', TODAY)).toBe(17);
    expect(ageInYears('2008-12-09', TODAY)).toBe(18);
  });

  it('29 de febrero: en anio no bisiesto cumple el 1 de marzo, no el 28 de febrero', () => {
    expect(ageInYears('2008-02-29', '2026-02-28')).toBe(17);
    expect(ageInYears('2008-02-29', '2026-03-01')).toBe(18);
    expect(ageInYears('2008-02-29', '2028-02-29')).toBe(20); // bisiesto: cumple el propio 29
    expect(ageInYears('2008-02-29', '2028-02-28')).toBe(19);
  });

  it('fecha futura o calendario invalido: null', () => {
    expect(ageInYears('2026-12-11', TODAY)).toBeNull();
    expect(ageInYears('2027-01-01', TODAY)).toBeNull();
    expect(ageInYears('2026-12-10', TODAY)).toBe(0);
    expect(ageInYears('2000-02-30', TODAY)).toBeNull();
    expect(ageInYears('2000-01-01', 'no-es-fecha')).toBeNull();
  });
});

describe('T3515 isAdultBirthDate: >= 18 y <= 120 [REQ-AUT23-003, EDGE-023-004]', () => {
  it('REQ-AUT23-003: exactamente 18 hoy es valido; 17 anios y 364 dias no', () => {
    expect(isAdultBirthDate('2008-12-10', TODAY)).toBe(true);
    expect(isAdultBirthDate('2008-12-11', TODAY)).toBe(false);
  });

  it('el tope de 120 anios: 120 cumplidos hoy vale; 121 no', () => {
    expect(isAdultBirthDate('1906-12-10', TODAY)).toBe(true);
    expect(isAdultBirthDate('1906-12-09', TODAY)).toBe(true); // 120 cumplidos y unos dias (aun 120)
    expect(isAdultBirthDate('1905-12-10', TODAY)).toBe(false); // 121
    expect(isAdultBirthDate('1800-01-01', TODAY)).toBe(false);
  });

  it('futura, vacia, no cadena o inexistente: falso', () => {
    for (const bad of ['2030-01-01', '2026-12-11', '', null, undefined, 20000101, '2001-02-29', 'ayer']) expect(isAdultBirthDate(bad, TODAY), String(bad)).toBe(false);
  });
});

describe('T3515 rejectBirthDateAtSignup: el alta no acepta fecha (0.3.0) [INV-023-001]', () => {
  it('sin birthDate pasa; con birthDate (cualquier valor) da 422 uniforme sin reflejar el valor', () => {
    expect(rejectBirthDateAtSignup({ username: 'ana' })).toBeUndefined();
    expect(rejectBirthDateAtSignup(null)).toBeUndefined(); // lo rechaza el esquema siguiente
    const seen = ['1990-05-20', '', null, 123, '2999-01-01'].map((value) => {
      try {
        rejectBirthDateAtSignup({ username: 'ana', birthDate: value });
      } catch (error) {
        expect(error).toBeInstanceOf(DomainError);
        const e = error as DomainError;
        expect(JSON.stringify(e.toProblemDetails('/api/auth/register'))).not.toMatch(/1990|2999|123/);
        return [e.code, e.status, e.field, e.message];
      }
      throw new Error('se esperaba un rechazo');
    });
    expect(new Set(seen.map((s) => JSON.stringify(s))).size).toBe(1);
    expect(seen[0]!.slice(0, 3)).toEqual(['ERR-SCHEMA-VALIDATION-FAILED', 422, 'birthDate']);
  });
});

describe('T3515 parseBirthDateChange: PUT /account/birth-date (>= 18 solo al ingresar) [REQ-AUT23-014, EDGE-023-004]', () => {
  it('null la borra; una fecha adulta valida se devuelve', () => {
    expect(parseBirthDateChange({ birthDate: null }, TODAY)).toBeNull();
    expect(parseBirthDateChange({ birthDate: '1990-05-20' }, TODAY)).toBe('1990-05-20');
    expect(parseBirthDateChange({ birthDate: '2008-12-10' }, TODAY)).toBe('2008-12-10'); // cumple 18 hoy
    expect(parseBirthDateChange({ birthDate: '1992-02-29' }, TODAY)).toBe('1992-02-29');
  });

  it('menor, futura, > 120 anios, inexistente, tipo ajeno o cuerpo mal formado: el MISMO 422 sin reflejar el valor', () => {
    const inputs: unknown[] = [{ birthDate: '2008-12-11' }, { birthDate: '2999-01-01' }, { birthDate: '1900-01-01' }, { birthDate: '1991-02-29' }, { birthDate: 123 }, { birthDate: '' }, {}, { birthDate: '1990-05-20', extra: 1 }, null, 'x', ['1990-05-20']];
    const seen = inputs.map((input) => {
      try {
        parseBirthDateChange(input, TODAY);
      } catch (error) {
        const e = error as DomainError;
        expect(JSON.stringify(e.toProblemDetails('/api/account/birth-date'))).not.toMatch(/2008|2999|1900|1991/);
        return JSON.stringify([e.code, e.status, e.field, e.message]);
      }
      throw new Error('se esperaba un rechazo');
    });
    expect(new Set(seen).size).toBe(1);
    expect(JSON.parse(seen[0]!).slice(0, 3)).toEqual(['ERR-SCHEMA-VALIDATION-FAILED', 422, 'birthDate']);
  });
});
