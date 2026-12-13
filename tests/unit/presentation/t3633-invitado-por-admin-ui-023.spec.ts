import { describe, expect, it } from 'vitest';
import { parseRegistrationPage } from '../../../src/presentation/admin/registrations-api.ts';

/** 5B (023, Bloque F): el cliente de /admin conserva invitedBy (usuario) y descarta cualquier otro campo, incluidos correos. REQ-INV23-008, NFR-009-004. */
const ID = '11111111-1111-4111-8111-111111111111';
const item = (extra: Record<string, unknown>) => ({ registrationId: ID, username: 'lucia', requestedAt: '2026-12-10T10:00:00.000Z', method: 'PASSWORD', ...extra });

describe('5B cliente de Solicitudes', () => {
  it('conserva invitedBy y no deja pasar el correo', () => {
    const page = parseRegistrationPage({ items: [item({ invitedBy: 'mara.v', email: 'lucia@ejemplo.com' })], nextCursor: null });
    expect(page?.items[0]).toEqual({ registrationId: ID, username: 'lucia', requestedAt: '2026-12-10T10:00:00.000Z', method: 'PASSWORD', invitedBy: 'mara.v' });
    expect(parseRegistrationPage({ items: [item({ emailVerified: true })], nextCursor: null })?.items[0]?.emailVerified).toBe(true);
  });
  it('sin invitedBy o con un valor no textual lo omite', () => {
    expect(parseRegistrationPage({ items: [item({}), item({ invitedBy: 5 })], nextCursor: null })?.items.map((i) => 'invitedBy' in i)).toEqual([false, false]);
  });
});
