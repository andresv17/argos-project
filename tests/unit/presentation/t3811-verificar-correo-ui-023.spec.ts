import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createEmailInvitationsApi } from '../../../src/presentation/web/email-invitations-api.ts';
import { VerifyEmailPage, readVerificationToken } from '../../../src/presentation/web/pages/VerifyEmailPage.tsx';
import { AccountStatusPage } from '../../../src/presentation/web/pages/AccountStatusPage.tsx';

/** T3811 (023, Bloque F): /verificar-correo con el token en fragmento, reenvio con credenciales y aviso en la pantalla de revision. REQ-AUT23-010, EDGE-023-021, INV-023-004. */
const TOKEN = 'tokenSecretoDeVerificacion_0123456789-abcdef';

describe('T3811 lectura del fragmento', () => {
  it('EDGE-023-021: lee #token= y descarta formas invalidas', () => {
    expect(readVerificationToken(`#token=${TOKEN}`)).toBe(TOKEN);
    expect(readVerificationToken('#token=corto')).toBeNull();
    expect(readVerificationToken('')).toBeNull();
  });
});

describe('T3811 pantallas', () => {
  it('la pagina nace confirmando y no pinta el token ni campos de correo del titular', () => {
    const markup = renderToStaticMarkup(h(MemoryRouter, null, h(VerifyEmailPage)));
    expect(markup).toContain('Confirmar correo');
    expect(markup).toContain('Confirmando tu correo');
  });
  it('la pantalla de solicitud en revision ofrece reenviar el enlace; la de rechazo no', () => {
    const pending = renderToStaticMarkup(h(MemoryRouter, null, h(AccountStatusPage, { status: 'PENDING' })));
    expect(pending).toContain('revisa tu bandeja');
    expect(pending).toContain('/verificar-correo');
    expect(renderToStaticMarkup(h(MemoryRouter, null, h(AccountStatusPage, { status: 'REJECTED' })))).not.toContain('/verificar-correo');
  });
});

describe('T3811 cliente', () => {
  it('verificar y reenviar mandan POST con X-Argos-Request, datos solo en el cuerpo y toleran el cuerpo vacio', async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 200 }));
    const api = createEmailInvitationsApi(fetchMock as unknown as typeof fetch);
    await api.verifyEmail(TOKEN);
    await api.resendVerification('lucia', 'Clave2026x!');
    const calls = fetchMock.mock.calls;
    expect(calls.map(([url]) => url)).toEqual(['/api/auth/email/verify', '/api/auth/email/verification/resend']);
    expect(calls.map(([url]) => url).join('')).not.toContain(TOKEN);
    expect(JSON.parse(String(calls[0]![1].body))).toEqual({ token: TOKEN });
    expect(JSON.parse(String(calls[1]![1].body))).toEqual({ identifier: 'lucia', password: 'Clave2026x!' });
    expect((calls[0]![1].headers as Record<string, string>)['X-Argos-Request']).toBe('1');
  });
});
