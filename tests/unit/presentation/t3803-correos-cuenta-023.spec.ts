import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { EMAIL_IN_USE_CODE, EMAIL_IN_USE_MESSAGE, problemMessage } from '../../../src/presentation/web/api.ts';
import { readSelfEmails, resolvePrimaryEmail, type SelfEmailsView } from '../../../src/presentation/web/self-emails.ts';
import { EmailInUseLink } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { EmailsBlock } from '../../../src/presentation/web/pages/AccountPage.tsx';
import { SessionContext, type SessionState, type UserSelfProfile } from '../../../src/presentation/web/session.tsx';
import { resolvePrimaryEmail as resolveOnServer } from '../../../src/domain/auth/email-in-use.ts';

/**
 * T3803 UI (Feature 023, Bloque A, E1, [GH:#169]; REQ-AUT23-009, REQ-AUT23-011, REQ-AUT23-012, INV-023-009): «Mi cuenta» muestra el correo local y el de Google, deja elegir el principal
 * (con regreso al local si falta el elegido) y el 409 «El correo seleccionado ya está en uso» ofrece iniciar sesion.
 */
const both: SelfEmailsView = { primarySource: 'GOOGLE', local: { address: 'b@hotmail.com', verified: false }, google: { address: 'c@gmail.com' } };
const noop = async (): Promise<null> => null;
const page = (user: unknown): string => {
  const state = { status: 'AUTHENTICATED', user, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined, register: noop, login: noop, logout: async () => undefined, chooseGoogleUsername: noop } as unknown as SessionState;
  return renderToStaticMarkup(h(MemoryRouter, null, h(SessionContext.Provider, { value: state }, h(EmailsBlock))));
};

describe('T3803 principal efectivo [REQ-AUT23-012]', () => {
  it('REQ-AUT23-012: el elegido si existe; si falta, el otro; sin ninguno, nulo; el cliente y el servidor coinciden', () => {
    expect(resolvePrimaryEmail(both)).toEqual({ source: 'GOOGLE', address: 'c@gmail.com' });
    expect(resolvePrimaryEmail({ ...both, primarySource: 'LOCAL' })).toEqual({ source: 'LOCAL', address: 'b@hotmail.com' });
    expect(resolvePrimaryEmail({ ...both, google: null })).toEqual({ source: 'LOCAL', address: 'b@hotmail.com' });
    expect(resolvePrimaryEmail({ ...both, local: null })).toEqual({ source: 'GOOGLE', address: 'c@gmail.com' });
    expect(resolvePrimaryEmail({ primarySource: 'GOOGLE', local: null, google: null })).toBeNull();
    for (const emails of [both, { ...both, primarySource: 'LOCAL' as const }, { ...both, google: null }, { ...both, local: null }]) expect(resolvePrimaryEmail(emails)).toEqual(resolveOnServer(emails));
  });
  it('readSelfEmails lee solo la forma del contrato', () => {
    expect(readSelfEmails({ emails: both })).toEqual(both);
    expect(readSelfEmails({ emails: { primarySource: 'X', local: { address: 5 }, google: 'no' } })).toEqual({ primarySource: 'LOCAL', local: null, google: null });
    expect([readSelfEmails({}), readSelfEmails(null), readSelfEmails({ emails: 'x' })]).toEqual([null, null, null]);
  });
});

describe('T3803 «Mi cuenta»: bloque de correos [REQ-AUT23-011]', () => {
  const user = { id: 'u1', username: 'maria', displayName: 'Maria', email: 'b@hotmail.com', emails: both } as unknown as UserSelfProfile;
  it('con correo de Google muestra ambos, marca el principal efectivo y el estado de verificacion', () => {
    const markup = page(user);
    expect(markup).toContain('Correo principal');
    expect(markup).toContain('b@hotmail.com (sin verificar)');
    expect(markup).toContain('c@gmail.com');
    const radios = [...markup.matchAll(/<input[^>]*type="radio"[^>]*>/g)].map((m) => m[0]);
    expect(radios.map((r) => [/value="(\w+)"/.exec(r)![1], r.includes('checked=""')])).toEqual([['LOCAL', false], ['GOOGLE', true]]);
    expect(markup).toContain('no se borra ninguno');
  });
  it('sin correo de Google no se muestra el bloque', () => {
    expect(page({ ...user, emails: undefined })).toBe('');
  });
});

describe('T3803 409 correo en uso [REQ-AUT23-009]', () => {
  it('el texto sale del propio cliente (el codigo aun no esta en el catalogo generado) y el enlace lleva a iniciar sesion y a «Olvidé mi contraseña»', () => {
    expect(problemMessage({ type: 'x', code: EMAIL_IN_USE_CODE, title: 't', status: 409, detail: 'otro', invariantRef: 'i', field: 'email', instance: null } as never)).toBe(EMAIL_IN_USE_MESSAGE);
    const link = renderToStaticMarkup(h(MemoryRouter, null, h(EmailInUseLink, { message: EMAIL_IN_USE_MESSAGE })));
    expect(link).toContain('href="/login"');
    expect(link).toContain('Iniciar sesión');
    // R1 (T3740): el flujo de restablecimiento ya existe, asi que se ofrece «Olvidé mi contraseña».
    expect(link).toContain('href="/restablecer-clave"');
    expect(link).toContain('Olvidé mi contraseña');
    expect(renderToStaticMarkup(h(MemoryRouter, null, h(EmailInUseLink, { message: 'otro mensaje' })))).toBe('');
    expect(EMAIL_IN_USE_MESSAGE).toBe('El correo seleccionado ya está en uso.');
  });
});
