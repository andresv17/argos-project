/**
 * T3070 (021, Bloque L, [GH:#149]) contrato `terms-acceptance` (fuente: specs/021-.../contracts/): `termsAccepted` obligatorio y de valor unico `true` en los dos cuerpos
 * cerrados; `TermsVersion` solo de servidor (readOnly, nunca en la peticion); ERR-REG21-TERMS-REQUIRED 422 en el catalogo; las dos operaciones del OpenAPI lo citan.
 *
 * @implements REQ-REG21-001, REQ-REG21-002, REQ-REG21-003, EDGE-021-015, EDGE-021-016
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const DIR = new URL('../../../specs/021-fotos-invitaciones-pulido-residual/contracts/', import.meta.url);
const read = (path: string): string => readFileSync(new URL(path, DIR), 'utf8');
const schema = JSON.parse(read('schemas/terms-acceptance.schema.json')) as { $defs: Record<string, Record<string, unknown>> };
const catalog = JSON.parse(read('errors/error-catalog.json')) as { errors: Array<Record<string, unknown>> };
const openapi = read('openapi/terms-acceptance.openapi.yaml');

describe('T3070 contrato terms-acceptance', () => {
  it.each(['RegisterUserWithTermsInput', 'GoogleChooseUsernameWithTermsInput'])('%s: cuerpo cerrado con termsAccepted obligatorio y sin termsVersion', (name) => {
    const def = schema.$defs[name] as { additionalProperties: boolean; required: string[]; properties: Record<string, unknown> };
    expect(def.additionalProperties).toBe(false);
    expect(def.required).toEqual(expect.arrayContaining(['adultDeclaration', 'termsAccepted']));
    expect(Object.keys(def.properties)).not.toContain('termsVersion');
  });

  it('TermsAccepted es el booleano const true; TermsVersion es SemVer de solo lectura', () => {
    expect(schema.$defs['TermsAccepted']).toMatchObject({ type: 'boolean', const: true, 'x-sdd-error': 'ERR-REG21-TERMS-REQUIRED' });
    expect(schema.$defs['TermsVersion']).toMatchObject({ type: 'string', readOnly: true });
  });

  it('el catalogo declara ERR-REG21-TERMS-REQUIRED como 422 no reintentable', () => {
    expect(catalog.errors).toEqual([expect.objectContaining({ code: 'ERR-REG21-TERMS-REQUIRED', http_status: 422, retryable: false, detailTemplate: 'Para crear la cuenta debes aceptar los Términos y Condiciones.' })]);
  });

  it('el OpenAPI cubre /auth/register y /auth/google/username con el cuerpo nuevo y 422', () => {
    expect(openapi).toContain('operationId: registerUser');
    expect(openapi).toContain('operationId: chooseGoogleUsername');
    expect(openapi).toContain('RegisterUserWithTermsInput');
    expect(openapi).toContain('GoogleChooseUsernameWithTermsInput');
    expect(openapi.match(/'422':/g)).toHaveLength(2);
  });
});
