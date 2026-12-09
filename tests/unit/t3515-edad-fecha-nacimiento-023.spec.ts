import { describe, expect, it } from 'vitest';
import { ageInYears, isAdultBirthDate, parseCivilDate, requireAdultBirthDate } from '../../src/domain/auth/birth-date.ts';
import { DomainError } from '../../src/generated/index.ts';

/**
 * T3515 (Feature 023, Bloque A, [GH:#169]): funcion pura de edad y validacion >= 18 de la fecha de nacimiento (REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004).
 * El «hoy» llega como `YYYY-MM-DD` del reloj inyectado (huso America/Bogota por configuracion): la funcion no lee reloj ni entorno.
 */
const TODAY = '2026-12-10';

describe('T3515 parseCivilDate: solo calendario real YYYY-MM-DD [EDGE-023-004]', () => {
  it('acepta fechas reales y el 29 de febrero solo en anio bisiesto', () => {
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
  it('exactamente 18 hoy es valido; 17 anios y 364 dias no', () => {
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

describe('T3515 requireAdultBirthDate: separa el campo del cuerpo y rechaza con 422 uniforme [INV-023-001]', () => {
  it('devuelve el cuerpo sin el campo y la fecha validada', () => {
    expect(requireAdultBirthDate({ username: 'ana', birthDate: '1990-05-20' }, TODAY)).toEqual({ rest: { username: 'ana' }, birthDate: '1990-05-20' });
  });

  it('un cuerpo que no es objeto pasa tal cual (lo rechaza el esquema siguiente)', () => {
    expect(requireAdultBirthDate(null, TODAY)).toEqual({ rest: null, birthDate: null });
    expect(requireAdultBirthDate('x', TODAY)).toEqual({ rest: 'x', birthDate: null });
  });

  it('ausente, menor, futura e invalida dan el MISMO ERR-SCHEMA-VALIDATION-FAILED (campo birthDate) sin reflejar el valor', () => {
    const seen = ['', '2012-01-01', '2999-01-01', '2000-02-31', undefined, null, 123].map((value) => {
      try {
        requireAdultBirthDate({ username: 'ana', ...(value === undefined ? {} : { birthDate: value }) }, TODAY);
      } catch (error) {
        expect(error).toBeInstanceOf(DomainError);
        const e = error as DomainError;
        expect(JSON.stringify(e.toProblemDetails('/api/auth/register'))).not.toMatch(/2012|2999|2000-02-31|123/);
        return [e.code, e.status, e.field, e.message];
      }
      throw new Error('se esperaba un rechazo');
    });
    expect(new Set(seen.map((s) => JSON.stringify(s))).size).toBe(1);
    expect(seen[0]!.slice(0, 3)).toEqual(['ERR-SCHEMA-VALIDATION-FAILED', 422, 'birthDate']);
  });
});
