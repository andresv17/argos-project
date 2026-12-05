/**
 * T3070 (021, Bloque L, [GH:#149]) dominio de la aceptacion de Terminos y Condiciones: `requireTermsAcceptance` quita `termsAccepted` del cuerpo ANTES del esquema cerrado
 * (igual que `requireAdultDeclaration`), exige el booleano `true` y lanza `ERR-REG21-TERMS-REQUIRED` (422) uniforme. La version la fija el servidor (un solo paquete: terminos y privacidad).
 *
 * @implements REQ-REG21-002, REQ-REG21-003, INV-021-006, EDGE-021-015
 */
import { describe, expect, it } from 'vitest';
import { LEGAL_DOCUMENTS } from '../../src/domain/legal/legal-documents.ts';
import { TERMS_VERSION, TermsRequiredError, requireTermsAcceptance } from '../../src/domain/auth/terms-acceptance.ts';

const caught = (fn: () => unknown): TermsRequiredError => {
  try {
    fn();
  } catch (error) {
    return error as TermsRequiredError;
  }
  throw new Error('no lanzo');
};

describe('T3070 requireTermsAcceptance [REQ-REG21-002]', () => {
  it('con termsAccepted === true devuelve el cuerpo SIN ese campo (el esquema cerrado no lo ve)', () => {
    expect(requireTermsAcceptance({ username: 'a', termsAccepted: true })).toEqual({ username: 'a' });
  });

  it.each([[undefined], [false], [null], ['true'], [1], [{}], [[]]])('termsAccepted=%j se rechaza con 422 ERR-REG21-TERMS-REQUIRED', (value) => {
    const e = caught(() => requireTermsAcceptance({ username: 'a', termsAccepted: value }));
    expect([e.code, e.status, e.field]).toEqual(['ERR-REG21-TERMS-REQUIRED', 422, 'termsAccepted']);
    expect(e.toProblemDetails('/api/auth/register')).toMatchObject({ type: 'urn:argos:error:ERR-REG21-TERMS-REQUIRED', status: 422, detail: 'Para crear la cuenta debes aceptar los Términos y Condiciones.', instance: '/api/auth/register' });
  });

  it('un cuerpo que no es objeto no se toca (lo rechaza el esquema siguiente)', () => {
    expect(requireTermsAcceptance('x')).toBe('x');
    expect(requireTermsAcceptance(null)).toBeNull();
  });

  it('[REQ-REG21-003] la version es la del paquete legal (una sola para terminos y privacidad)', () => {
    expect(TERMS_VERSION).toBe(LEGAL_DOCUMENTS.terms.version);
    expect(LEGAL_DOCUMENTS.privacy.version).toBe(LEGAL_DOCUMENTS.terms.version);
  });
});
