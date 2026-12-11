import { describe, expect, it } from 'vitest';
import { hashInviteEmail } from '../../../src/domain/invitations/email-invitation.ts';
import { DEVELOPMENT_INVITE_HMAC_SECRET, loadInviteHmacConfig } from '../../../src/infrastructure/config/invite-hmac-config.ts';

/** C-4 (023, Bloque F): clave HMAC dedicada con version. REQ-INV23-010, INV-023-003. */
const AUDIT = 'a'.repeat(64);
const GOOD = 'b'.repeat(64);

describe('C-4 configuracion de ARGOS_INVITE_HMAC_SECRET', () => {
  it('con clave valida y version la carga; sin version rige 1', () => {
    expect(loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, { ARGOS_INVITE_HMAC_SECRET: GOOD, ARGOS_INVITE_HMAC_VERSION: '3' })).toEqual({ secret: GOOD, version: 3 });
    expect(loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, { ARGOS_INVITE_HMAC_SECRET: GOOD }).version).toBe(1);
  });
  it('falla cerrado: sin clave con Resend o en produccion no arranca; sin correo ni produccion rige la de desarrollo', () => {
    expect(() => loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, {})).toThrow(/ARGOS_INVITE_HMAC_SECRET ausente/);
    expect(() => loadInviteHmacConfig({ emailConnected: false, auditSecret: AUDIT }, { NODE_ENV: 'production' })).toThrow(/ARGOS_INVITE_HMAC_SECRET ausente/);
    expect(loadInviteHmacConfig({ emailConnected: false, auditSecret: AUDIT }, {}).secret).toBe(DEVELOPMENT_INVITE_HMAC_SECRET);
  });
  it('rechaza clave corta, con espacios, igual a la de auditoria o version invalida, sin copiar el valor', () => {
    for (const secret of ['corta', `${'c'.repeat(40)} x`, AUDIT]) expect(() => loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, { ARGOS_INVITE_HMAC_SECRET: secret })).toThrow(/inválida/);
    expect(() => loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, { ARGOS_INVITE_HMAC_SECRET: GOOD, ARGOS_INVITE_HMAC_VERSION: '0' })).toThrow(/ARGOS_INVITE_HMAC_VERSION/);
    expect(() => loadInviteHmacConfig({ emailConnected: true, auditSecret: AUDIT }, { ARGOS_INVITE_HMAC_SECRET: 'corta-secreto-visible' })).toThrow(/^(?!.*corta-secreto-visible)/s);
  });
  it('cambiar la version o la clave cambia el hash del mismo correo', () => {
    const base = hashInviteEmail('lucia@ejemplo.com', GOOD, 1);
    expect(hashInviteEmail('lucia@ejemplo.com', GOOD, 2)).not.toBe(base);
    expect(hashInviteEmail('lucia@ejemplo.com', 'd'.repeat(64), 1)).not.toBe(base);
    expect(hashInviteEmail('lucia@ejemplo.com', GOOD)).toBe(base);
  });
});
