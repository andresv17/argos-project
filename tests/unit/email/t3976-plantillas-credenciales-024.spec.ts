import { describe, expect, it } from 'vitest';
import { TRANSACTIONAL_TEMPLATE_CATALOG, TransactionalTemplateError, buildTransactionalEmail, templateAllowedInMode } from '../../../src/domain/email/transactional-templates.ts';

/**
 * T3976 (024, Bloque D, GH #180): plantillas `PASSWORD_CREATED` y `GOOGLE_UNLINKED` de `email-transactional` 0.1.5 (APPROVED T3971): modo CRITICAL, sin contrasena, token ni identificador de Google.
 * @implements REQ-CRD24-004, INV-023-011
 */
const BASE = 'https://tipi.pet/';
const AT = '2026-12-14T15:42:00.000Z';

describe('T3976 PASSWORD_CREATED y GOOGLE_UNLINKED', () => {
  it('son CRITICAL con los campos del contrato 0.1.5 y salen en CRITICAL_ONLY pero no en PAUSED', () => {
    expect(TRANSACTIONAL_TEMPLATE_CATALOG.PASSWORD_CREATED).toEqual({ mode: 'CRITICAL', fields: ['username', 'createdAt', 'via'] });
    expect(TRANSACTIONAL_TEMPLATE_CATALOG.GOOGLE_UNLINKED).toEqual({ mode: 'CRITICAL', fields: ['username', 'unlinkedAt'] });
    for (const type of ['PASSWORD_CREATED', 'GOOGLE_UNLINKED'] as const) {
      expect(templateAllowedInMode(type, 'CRITICAL_ONLY'), type).toBe(true);
      expect(templateAllowedInMode(type, 'PAUSED'), type).toBe(false);
    }
  });

  it('PASSWORD_CREATED: el texto fijo depende de via y dice la verdad sobre las sesiones; sin token ni datos de Google', () => {
    const reset = buildTransactionalEmail('PASSWORD_CREATED', BASE, { username: 'ana.ruiz', createdAt: AT, via: 'RESET_LINK' });
    const page = buildTransactionalEmail('PASSWORD_CREATED', BASE, { username: 'ana.ruiz', createdAt: AT, via: 'ACCOUNT_PAGE' });
    expect(reset.text).toContain('con el enlace que pediste por correo');
    expect(reset.text).toContain('cerramos todas tus sesiones');
    expect(page.text).toContain('desde «Mi cuenta»');
    expect(page.text).toContain('cerramos tus otras sesiones');
    for (const mail of [reset, page]) {
      expect(mail.text).toContain('14 de diciembre de 2026, 10:42 (hora de Colombia)');
      expect(mail.text + mail.html).not.toMatch(/#token|@|sub\b|contraseña:/i);
      expect(mail.subject).not.toMatch(/[\r\n]/);
    }
  });

  it('GOOGLE_UNLINKED: sin identificador de Google ni correo, con el instante en hora de Colombia', () => {
    const mail = buildTransactionalEmail('GOOGLE_UNLINKED', BASE, { username: 'ana.ruiz', unlinkedAt: AT });
    expect(mail.text).toContain('se desvinculó la cuenta de Google');
    expect(mail.text).toContain('14 de diciembre de 2026, 10:42 (hora de Colombia)');
    expect(mail.text + mail.html).not.toMatch(/@|gmail|#token/i);
  });

  it('falla cerrado ante un campo extra, faltante o un via fuera del catalogo; escapa el nombre', () => {
    expect(() => buildTransactionalEmail('PASSWORD_CREATED', BASE, { username: 'a', createdAt: AT, via: 'OTRO' })).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('PASSWORD_CREATED', BASE, { username: 'a', createdAt: AT })).toThrow(TransactionalTemplateError);
    expect(() => buildTransactionalEmail('GOOGLE_UNLINKED', BASE, { username: 'a', unlinkedAt: AT, extra: 'x' })).toThrow(TransactionalTemplateError);
    const mail = buildTransactionalEmail('GOOGLE_UNLINKED', BASE, { username: '<img src=x onerror=1>', unlinkedAt: AT });
    expect(mail.html).not.toContain('<img');
    expect(mail.html).toContain('&lt;img');
  });
});
