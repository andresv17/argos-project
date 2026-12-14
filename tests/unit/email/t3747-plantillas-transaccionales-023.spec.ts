import { describe, expect, it } from 'vitest';
import { primaryEmailOf } from '../../../src/application/use-cases/transactional-email.ts';
import {
  TRANSACTIONAL_TEMPLATE_CATALOG,
  TransactionalTemplateError,
  buildTransactionalEmail,
  formatColombiaInstant,
  passwordResetLink,
  templateAllowedInMode,
  type TransactionalTemplateType,
} from '../../../src/domain/email/transactional-templates.ts';

/** T3747 (023, Bloque F, R2): plantillas del catalogo cerrado `email-transactional` 0.1.0, destinatario (correo principal) y modo de envio. REQ-INV23-012, REQ-INV23-015, REQ-INV23-016, REQ-INV23-017, INV-023-011, INV-023-013. */
const BASE = 'https://tipi.pet/';
const FIELDS: Record<TransactionalTemplateType, Record<string, string | number>> = {
  PASSWORD_RESET_LINK: { token: 'tok_abcdefghijklmnopqrstuvwxyz0123456789', expiresInMinutes: 30 },
  PASSWORD_RESET_GOOGLE_ONLY: {},
  PASSWORD_CHANGED: { changedAt: '2026-12-11T15:42:00.000Z', scope: 'ALL' },
  GOOGLE_LINKED: { linkedAt: '2026-12-11T15:42:00.000Z' },
  PASSWORD_CREATED: { username: 'ana.ruiz', createdAt: '2026-12-11T15:42:00.000Z', via: 'ACCOUNT_PAGE' },
  GOOGLE_UNLINKED: { username: 'ana.ruiz', unlinkedAt: '2026-12-11T15:42:00.000Z' },
  ACCOUNT_DELETED: { deletedAt: '2026-12-11T15:42:00.000Z' },
  ACCOUNT_APPROVED: { username: 'ana.ruiz' },
  ACCOUNT_REJECTED: {},
  ADMIN_PENDING_REQUESTS: { pendingCount: 3 },
};
const TYPES = Object.keys(FIELDS) as TransactionalTemplateType[];

describe('T3747 catalogo cerrado', () => {
  it('cada tipo del catalogo tiene plantilla y los campos de entrada coinciden con los permitidos', () => {
    expect(Object.keys(TRANSACTIONAL_TEMPLATE_CATALOG).sort()).toEqual([...TYPES].sort());
    for (const type of TYPES) expect(Object.keys(FIELDS[type]).sort(), type).toEqual([...TRANSACTIONAL_TEMPLATE_CATALOG[type].fields].sort());
  });

  it('un tipo desconocido, un campo extra o un campo faltante fallan cerrados', () => {
    expect(() => buildTransactionalEmail('NO_EXISTE' as TransactionalTemplateType, BASE)).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('ACCOUNT_REJECTED', BASE, { username: 'x' })).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('ACCOUNT_APPROVED', BASE, {})).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('ADMIN_PENDING_REQUESTS', BASE, { pendingCount: -1 })).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('PASSWORD_CHANGED', BASE, { changedAt: 5, scope: 'ALL' })).toThrow(TransactionalTemplateError);
  });

  it('ninguna plantilla lleva datos clinicos, microchip, mascota ni datos del lector del QR', () => {
    for (const type of TYPES) {
      const mail = buildTransactionalEmail(type, BASE, FIELDS[type]);
      expect(mail.text + mail.html + mail.subject, type).not.toMatch(/microchip|vacuna|desparasit|dosis|medicament|mascota|lector|diagn[oó]stico/i);
    }
  });
});

describe('T3747 contenido', () => {
  it('C3 /rama: el aviso de cambio de clave dice la verdad sobre las sesiones segun el origen', () => {
    const all = buildTransactionalEmail('PASSWORD_CHANGED', BASE, { changedAt: '2026-12-11T15:42:00.000Z', scope: 'ALL' }).text;
    const others = buildTransactionalEmail('PASSWORD_CHANGED', BASE, { changedAt: '2026-12-11T15:42:00.000Z', scope: 'OTHERS' }).text;
    expect(all).toContain('cerramos todas tus sesiones');
    expect(others).toContain('cerramos tus otras sesiones');
    expect(others).not.toContain('cerramos todas');
  });

  it('el enlace de restablecimiento lleva el token SOLO en el fragmento y la vigencia en minutos', () => {
    const mail = buildTransactionalEmail('PASSWORD_RESET_LINK', BASE, FIELDS.PASSWORD_RESET_LINK);
    expect(passwordResetLink(BASE, 'abc')).toBe('https://tipi.pet/restablecer-clave#token=abc');
    expect(mail.text).toContain('https://tipi.pet/restablecer-clave#token=tok_abcdefghijklmnopqrstuvwxyz0123456789');
    expect(mail.text).not.toMatch(/\?token=|\/restablecer-clave\/tok/);
    expect(mail.text).toContain('30 minutos');
  });

  it('el correo solo-Google no trae enlace de restablecimiento ni token y no revela otros metodos', () => {
    const mail = buildTransactionalEmail('PASSWORD_RESET_GOOGLE_ONLY', BASE, {});
    expect(mail.text + mail.html).not.toMatch(/restablecer-clave|#token|no tienes clave|sin contraseña/i);
    expect(mail.text).toContain('https://tipi.pet/login');
    expect(mail.text).toContain('Continuar con Google');
  });

  it('los instantes salen en hora de Colombia (UTC-5, sin horario de verano) y cruzan el cambio de dia', () => {
    expect(formatColombiaInstant('2026-12-11T15:42:00.000Z')).toBe('11 de diciembre de 2026, 10:42 (hora de Colombia)');
    expect(formatColombiaInstant('2027-01-01T03:30:00.000Z')).toBe('31 de diciembre de 2026, 22:30 (hora de Colombia)');
  });

  it('el aviso de baja y el de vinculacion no repiten usuario ni correo; el de rechazo no menciona motivo', () => {
    const deleted = buildTransactionalEmail('ACCOUNT_DELETED', BASE, FIELDS.ACCOUNT_DELETED);
    expect(deleted.text).not.toMatch(/@|ana\.ruiz/);
    const linked = buildTransactionalEmail('GOOGLE_LINKED', BASE, FIELDS.GOOGLE_LINKED);
    expect(linked.text).not.toMatch(/@|gmail/);
    expect(buildTransactionalEmail('ACCOUNT_REJECTED', BASE, {}).text).not.toMatch(/motivo|raz[oó]n|administrador/i);
  });

  it('el HTML escapa los campos del usuario y limpia controles y bidireccionales del nombre', () => {
    const mail = buildTransactionalEmail('ACCOUNT_APPROVED', BASE, { username: '<img src=x onerror=1>‮\n' });
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('&lt;img');
    expect(mail.text + mail.html).not.toContain('‮');
    expect(mail.subject).not.toMatch(/[\r\n]/);
  });

  it('el resumen a administradores solo trae conteo (singular y plural) y el enlace a /admin', () => {
    expect(buildTransactionalEmail('ADMIN_PENDING_REQUESTS', BASE, { pendingCount: 1 }).text).toContain('1 solicitud de cuenta espera revisión');
    const many = buildTransactionalEmail('ADMIN_PENDING_REQUESTS', BASE, { pendingCount: 12 });
    expect(many.text).toContain('12 solicitudes de cuenta esperan revisión');
    expect(many.text).toContain('https://tipi.pet/admin');
  });
});

describe('T3747 modo de envio', () => {
  it('CRITICAL sale en ALL y CRITICAL_ONLY; ALL solo en ALL; PAUSED nada', () => {
    expect(templateAllowedInMode('PASSWORD_RESET_LINK', 'ALL')).toBe(true);
    expect(templateAllowedInMode('PASSWORD_RESET_LINK', 'CRITICAL_ONLY')).toBe(true);
    expect(templateAllowedInMode('PASSWORD_RESET_LINK', 'PAUSED')).toBe(false);
    expect(templateAllowedInMode('ACCOUNT_APPROVED', 'ALL')).toBe(true);
    expect(templateAllowedInMode('ACCOUNT_APPROVED', 'CRITICAL_ONLY')).toBe(false);
    expect(templateAllowedInMode('ADMIN_PENDING_REQUESTS', 'CRITICAL_ONLY')).toBe(false);
    for (const type of TYPES) expect(templateAllowedInMode(type, 'PAUSED'), type).toBe(false);
  });
});

describe('T3747 destinatario (correo principal)', () => {
  const identity = (email: string) => ({ provider: 'GOOGLE' as const, providerSubject: 's', userId: 'u', createdAt: '2026-01-01T00:00:00.000Z', email });
  const account = (extra: Record<string, unknown>) => ({ id: 'u', username: 'x', displayName: 'X', createdAt: '2026-01-01T00:00:00.000Z', passwordHash: 'h', preferredLanguage: 'es', timezone: 'America/Bogota', ...extra }) as never;

  it('la fuente elegida manda; si ya no existe se usa la otra; sin ninguna = null; se normaliza', () => {
    expect(primaryEmailOf(account({ email: ' Ana@Ejemplo.com ' }), [identity('g@gmail.test')])).toBe('ana@ejemplo.com');
    expect(primaryEmailOf(account({ email: 'ana@ejemplo.com', primaryEmailSource: 'GOOGLE' }), [identity('G@Gmail.test')])).toBe('g@gmail.test');
    expect(primaryEmailOf(account({ email: 'ana@ejemplo.com', primaryEmailSource: 'GOOGLE' }), [])).toBe('ana@ejemplo.com');
    expect(primaryEmailOf(account({ email: null }), [identity('g@gmail.test')])).toBe('g@gmail.test');
    expect(primaryEmailOf(account({ email: null }), [])).toBeNull();
    expect(primaryEmailOf(account({ email: '   ' }), [])).toBeNull();
  });
});
