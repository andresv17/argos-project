import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { components, operations } from '../../src/generated/v45/api/openapi-types.ts';
import { EMAIL_INVITATION_ADMIN_KEYS } from '../../src/domain/platform/admin-parameter-catalog.ts';

/** Contratos firmados del Bloque F compilados en v45 (email-invitations 0.1.1, admin-parameters 1.15.4) y el codigo alineado. REQ-INV23-005, REQ-INV23-009, REQ-ADM23-009. */
const KEYS_1154: ReadonlyArray<components['schemas']['AdminParameterKeyDelta1154']> = [...EMAIL_INVITATION_ADMIN_KEYS];
type ResendBody = operations['resendEmailInvitation']['requestBody']['content']['application/json'];
const resendBody: ResendBody = { email: 'a@b.co' };

describe('Bloque F: contratos compilados y codigo alineado', () => {
  it('las cuatro claves del catalogo son exactamente las del enum compilado de admin-parameters 1.15.4', () => {
    const yaml = readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/admin-parameters-1.15.4.openapi.yaml', 'utf8');
    const enumBlock = /AdminParameterKeyDelta1154:[\s\S]*?enum:\n((?:\s+- .+\n)+)/.exec(yaml)![1]!;
    expect(enumBlock.split('\n').filter(Boolean).map((l) => l.replace(/^\s+- /, '').trim())).toEqual([...KEYS_1154]);
  });
  it('resend exige {email} (0.1.1) y el 404 es el uniforme ERR-INV23-NOT-FOUND', () => {
    expect(Object.keys(resendBody)).toEqual(['email']);
    const yaml = readFileSync('specs/023-invitaciones-carne-novedades-pulido/contracts/openapi/email-invitations-0.1.1.openapi.yaml', 'utf8');
    expect(yaml).toContain("'404': { description: ERR-INV23-NOT-FOUND uniforme");
  });
});
