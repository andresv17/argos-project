import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { InviteByEmailView, INVITE_NEUTRAL_MESSAGE, PENDING_EMPTY_MESSAGE, PendingInvitationsView, type PendingInvitationsViewProps } from '../../../src/presentation/web/components/EmailInvitations.tsx';
import { EmailInvitationApiError, createEmailInvitationsApi, emailInvitationProblemMessage, isInvitableEmail } from '../../../src/presentation/web/email-invitations-api.ts';
import { inviteFragmentPath, readInviteToken } from '../../../src/presentation/web/invite-link.ts';

/** T3631 (023, Bloque F): UI de invitar, pendientes y enlace /register?invite= (token a fragmento). REQ-INV23-002, REQ-INV23-005, REQ-INV23-006, REQ-INV23-010, INV-023-004. */
const TOKEN = 'tokenSecretoDeInvitacion_0123456789-abcdef';
const noop = (): void => undefined;

describe('T3631 invitar por correo (vista)', () => {
  it('muestra el campo, el boton y la confirmacion neutra sin revelar si el correo tiene cuenta', () => {
    const idle = renderToStaticMarkup(h(InviteByEmailView, { value: '', busy: false, notice: null, onChange: noop, onSubmit: noop }));
    expect(idle).toContain('Invitar por correo');
    expect(idle).toContain('Correo de la persona');
    expect(idle).toContain('Enviar invitación');
    const done = renderToStaticMarkup(h(InviteByEmailView, { value: '', busy: false, notice: INVITE_NEUTRAL_MESSAGE, onChange: noop, onSubmit: noop }));
    expect(done).toContain('Si el correo puede recibir la invitación');
    expect(done).not.toMatch(/ya tiene cuenta|no tiene cuenta|ya está registrad/i);
  });
  it('el error de formato es el unico visible', () => {
    const markup = renderToStaticMarkup(h(InviteByEmailView, { value: 'x', busy: false, error: 'Escribe un correo válido, por ejemplo nombre@ejemplo.com.', notice: null, onChange: noop, onSubmit: noop }));
    expect(markup).toContain('Escribe un correo válido');
  });
});

const baseProps: PendingInvitationsViewProps = { items: [], busyId: null, confirmingId: null, resendingId: null, resendValue: '', message: null, onResendStart: noop, onResendChange: noop, onResendSubmit: noop, onResendCancel: noop, onRevokeStart: noop, onRevokeConfirm: noop, onRevokeCancel: noop };

describe('T3631 pendientes (vista)', () => {
  it('sin pendientes dice que no hay', () => expect(renderToStaticMarkup(h(PendingInvitationsView, baseProps))).toContain(PENDING_EMPTY_MESSAGE));
  it('cada fila lleva «Invitación por correo · código», estado, fechas, Reenviar y Revocar, y nunca un correo', () => {
    const markup = renderToStaticMarkup(h(PendingInvitationsView, { ...baseProps, items: [{ id: 'a3f9c21b-0000', code: 'a3f9c21b', status: 'PENDING', createdAt: '2026-12-08T10:00:00.000Z', expiresAt: '2026-12-15T10:00:00.000Z' }, { id: 'x', code: '5c61e2a0', status: 'EXPIRED', createdAt: '2026-12-03T10:00:00.000Z', expiresAt: '2026-12-10T10:00:00.000Z' }] }));
    expect(markup).toContain('Invitación por correo · código a3f9c21b');
    expect(markup).toContain('Vencida');
    expect(markup).toContain('Reenviar');
    expect(markup).toContain('Revocar');
    expect(markup).not.toContain('@');
  });
  it('una invitacion vencida no ofrece Reenviar (H-01), solo Revocar', () => {
    const markup = renderToStaticMarkup(h(PendingInvitationsView, { ...baseProps, items: [{ id: 'x', code: '5c61e2a0', status: 'EXPIRED', createdAt: '2026-12-03T10:00:00.000Z', expiresAt: '2026-12-10T10:00:00.000Z' }] }));
    expect(markup).not.toContain('Reenviar');
    expect(markup).toContain('Revocar');
  });
  it('revocar pide confirmacion y reenviar pide escribir otra vez el correo', () => {
    const item = { id: 'a', code: 'a3f9c21b', status: 'PENDING' as const, createdAt: '2026-12-08T10:00:00.000Z', expiresAt: '2026-12-15T10:00:00.000Z' };
    expect(renderToStaticMarkup(h(PendingInvitationsView, { ...baseProps, items: [item], confirmingId: 'a' }))).toContain('¿Revocar esta invitación?');
    const resend = renderToStaticMarkup(h(PendingInvitationsView, { ...baseProps, items: [item], resendingId: 'a' }));
    expect(resend).toContain('Escribe otra vez el correo');
    expect(resend).toContain('Reenviar enlace');
  });
});

describe('T3631 enlace /register?invite= [REQ-INV23-006]', () => {
  it('REQ-INV23-006: lee el token de la consulta o del fragmento y descarta formas invalidas', () => {
    expect(readInviteToken(`?invite=${TOKEN}`, '')).toBe(TOKEN);
    expect(readInviteToken('', `#invite=${TOKEN}`)).toBe(TOKEN);
    expect(readInviteToken('?invite=corto', '')).toBeNull();
    expect(readInviteToken('', '')).toBeNull();
  });
  it('la ruta resultante lleva el token en el fragmento y sin consulta', () => {
    const path = inviteFragmentPath('/register', TOKEN);
    expect(path).toBe(`/register#invite=${TOKEN}`);
    expect(path).not.toContain('?');
  });
});

describe('T3631 cliente HTTP [REQ-INV23-010, INV-023-004]', () => {
  const ok = (body: unknown, status = 200): Response => new Response(body === undefined ? null : JSON.stringify(body), { status });
  it('REQ-INV23-010: enviar manda POST con X-Argos-Request y el correo SOLO en el cuerpo (nunca en la URL)', async () => {
    const fetchMock = vi.fn(async () => ok({ received: true }, 202));
    await createEmailInvitationsApi(fetchMock as unknown as typeof fetch).send('lucia@ejemplo.com');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/invitations/email');
    expect(url).not.toContain('lucia');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(init.body))).toEqual({ email: 'lucia@ejemplo.com' });
  });
  it('validar manda el token solo en el cuerpo; reenviar y revocar usan el id en la ruta', async () => {
    const fetchMock = vi.fn(async (url: string) => (url.endsWith('/validate') ? ok({ inviter: { displayName: 'Mara', username: 'mara.v' }, expiresAt: 'x' }) : url.includes('resend') ? ok({ received: true }, 202) : new Response(null, { status: 204 })));
    const api = createEmailInvitationsApi(fetchMock as unknown as typeof fetch);
    expect((await api.validate(TOKEN)).inviter.username).toBe('mara.v');
    await api.resend('id-1', 'lucia@ejemplo.com');
    await api.revoke('id-1');
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([url]) => url)).toEqual(['/api/invitations/email/validate', '/api/invitations/email/id-1/resend', '/api/invitations/email/id-1']);
    expect(calls.map(([url]) => url).join('')).not.toContain(TOKEN);
    expect(JSON.parse(String(calls[0]![1].body))).toEqual({ token: TOKEN });
  });
  it('un error del servidor se convierte en EmailInvitationApiError con su codigo y texto propio', async () => {
    const api = createEmailInvitationsApi((async () => ok({ code: 'ERR-INV23-SENDING-PAUSED' }, 503)) as unknown as typeof fetch);
    const error = (await api.send('a@b.co').catch((e: unknown) => e)) as EmailInvitationApiError;
    expect([error.code, error.status]).toEqual(['ERR-INV23-SENDING-PAUSED', 503]);
    expect(emailInvitationProblemMessage(error.code)).toContain('en pausa');
    expect(emailInvitationProblemMessage('ERR-RARO')).toContain('No se pudo completar');
  });
  it('isInvitableEmail aplica el formato y el tope de 254', () => {
    expect([isInvitableEmail('a@b.co'), isInvitableEmail('sin-arroba'), isInvitableEmail(`${'a'.repeat(250)}@b.co`)]).toEqual([true, false, false]);
  });
});
