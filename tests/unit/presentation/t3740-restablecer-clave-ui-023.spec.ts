import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createEmailInvitationsApi } from '../../../src/presentation/web/email-invitations-api.ts';
import { LoginPage } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { PasswordResetPage, readResetToken, RESET_TEXT } from '../../../src/presentation/web/pages/PasswordResetPage.tsx';
import { SessionProvider } from '../../../src/presentation/web/session.tsx';

/** T3740 (023, Bloque F, R1): /restablecer-clave (solicitud neutra y definir clave), token en el fragmento, enlace «Olvidé mi contraseña». REQ-INV23-012, REQ-INV23-013, REQ-INV23-014, INV-023-012. */
const TOKEN = 'tokenSecretoDeRestablecer_0123456789-abcdef';

describe('T3740 lectura del fragmento', () => {
  it('REQ-INV23-014: lee #token= y descarta formas invalidas', () => {
    expect(readResetToken(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(readResetToken('#token=corto')).toBeNull();
    expect(readResetToken('')).toBeNull();
  });
});

describe('T3740 pantalla', () => {
  it('sin token nace en «Olvidé mi contraseña» con el campo de correo y la nota neutra; sin enlaces ni datos', () => {
    const markup = renderToStaticMarkup(h(MemoryRouter, null, h(PasswordResetPage)));
    expect(markup).toContain('Olvidé mi contraseña');
    expect(markup).toContain('Enviar instrucciones');
    expect(markup).toContain('Correo electrónico');
    expect(markup).toContain(RESET_TEXT.alwaysSame);
    expect(markup).not.toContain('Cambiar clave');
  });

  it('la clave nunca se pinta ni el token aparece en el marcado', () => {
    expect(renderToStaticMarkup(h(MemoryRouter, null, h(PasswordResetPage)))).not.toContain(TOKEN);
  });

  it('el mensaje neutro no afirma que existe una cuenta ni habla de Google', () => {
    expect(RESET_TEXT.neutral.startsWith('Si el correo corresponde a una cuenta')).toBe(true);
    expect(RESET_TEXT.neutral).not.toMatch(/Google|no tienes cuenta|no existe/i);
    expect(RESET_TEXT.neutral).toContain('30 minutos');
  });

  it('el login ofrece «Olvidé mi contraseña» hacia /restablecer-clave', () => {
    const markup = renderToStaticMarkup(h(MemoryRouter, null, h(SessionProvider, null, h(LoginPage))));
    expect(markup).toContain('href="/restablecer-clave"');
    expect(markup).toContain('Olvidé mi contraseña');
  });
});

describe('T3740 cliente', () => {
  it('solicitar y confirmar mandan POST con X-Argos-Request, datos solo en el cuerpo y toleran 202/204 vacios', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 202 }));
    const api = createEmailInvitationsApi(fetchMock as unknown as typeof fetch);
    await api.requestPasswordReset('ana@ejemplo.com');
    await api.confirmPasswordReset(TOKEN, 'Argos-2026-Luna!');
    const calls = fetchMock.mock.calls;
    expect(calls.map(([url]) => url)).toEqual(['/api/auth/password-reset/request', '/api/auth/password-reset/confirm']);
    expect(calls.map(([url]) => url).join('')).not.toContain(TOKEN);
    expect(JSON.parse(String(calls[0]![1].body))).toEqual({ email: 'ana@ejemplo.com' });
    expect(JSON.parse(String(calls[1]![1].body))).toEqual({ token: TOKEN, newPassword: 'Argos-2026-Luna!' });
    expect((calls[0]![1].headers as Record<string, string>)['X-Argos-Request']).toBe('1');
  });
});
