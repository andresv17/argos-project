/** T2816 [REQ-CLI20-004][INV-020-005] la interfaz acepta username o correo: arma el cuerpo, valida la forma y no sugiere por correo. */
import { describe, expect, it } from 'vitest';
import { canSearchInvitees } from '../../../src/presentation/web/invitee-search.ts';
import { coOwnerInviteBody, householdInviteBody, isEmailTarget, isValidInviteEmail } from '../../../src/presentation/web/invite-target.ts';

describe('T2816 invitar por usuario o correo (UI)', () => {
  it('[REQ-CLI20-004] se detecta el correo por la «@» y el cuerpo es username o email, nunca ambos', () => {
    expect([isEmailTarget('lucia.r'), isEmailTarget('lucia@correo.co')]).toEqual([false, true]);
    expect(coOwnerInviteBody('lucia.r')).toEqual({ username: 'lucia.r' });
    expect(coOwnerInviteBody(' lucia@correo.co ')).toEqual({ email: 'lucia@correo.co' });
    expect(householdInviteBody('lucia.r', 'READER')).toEqual({ username: 'lucia.r', roleOnJoin: 'READER' });
    expect(householdInviteBody('lucia@correo.co', 'CAREGIVER')).toEqual({ email: 'lucia@correo.co', role: 'CAREGIVER' });
  });
  it('[REQ-CLI20-004] valida la forma del correo del contrato', () => {
    expect(['a@b.co', 'sin-arroba', 'a@b', 'a b@c.co', `${'x'.repeat(250)}@c.co`].map(isValidInviteEmail)).toEqual([true, false, false, false, false]);
  });
  it('[INV-020-005] un correo nunca genera sugerencias', () => {
    expect([canSearchInvitees('luc'), canSearchInvitees('lucia@co'), canSearchInvitees('@@@@')]).toEqual([true, false, false]);
  });
});
