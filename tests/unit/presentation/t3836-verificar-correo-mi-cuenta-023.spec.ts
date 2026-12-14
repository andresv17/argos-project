import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AccountEmailVerificationSection, AccountEmailVerificationView, VERIFICATION_SENT_MESSAGE, VERIFICATION_WAIT_MESSAGE, cooldownNotice, cooldownText } from '../../../src/presentation/web/components/AccountEmailVerification.tsx';
import { requestOwnEmailVerification } from '../../../src/presentation/web/self-emails.ts';
import { SessionContext, type SessionState, type UserSelfProfile } from '../../../src/presentation/web/session.tsx';

/**
 * T3836 UI (Feature 023, Bloque F; account-email-verification 0.1.0 APPROVED, T3834; REQ-AUT23-015, EDGE-023-031): «Mi cuenta» muestra el correo local sin verificar con «Sin verificar» y el boton «Verificar correo»
 * SIEMPRE (la interfaz no lee `email.verification_required`); verificado = «Verificado» sin boton; el mensaje tras pulsar es uniforme (nunca dice si se envio).
 */
const noop = async (): Promise<null> => null;
const section = (user: unknown): string => {
  const state = { status: 'AUTHENTICATED', user, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined, register: noop, login: noop, logout: async () => undefined } as unknown as SessionState;
  return renderToStaticMarkup(h(MemoryRouter, null, h(SessionContext.Provider, { value: state }, h(AccountEmailVerificationSection))));
};
const profile = (local: { address: string; verified: boolean } | null, google: { address: string } | null = null): UserSelfProfile => ({ id: 'u1', username: 'maria', displayName: 'Maria', email: local?.address ?? null, emails: { primarySource: 'LOCAL', local, google } }) as unknown as UserSelfProfile;
const buttons = (markup: string): string[] => [...markup.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]!);

describe('T3836 «Mi cuenta»: correo local sin verificar [REQ-AUT23-015, EDGE-023-031]', () => {
  it('correo local sin verificar: «Sin verificar» y el boton «Verificar correo» visibles (no hay dependencia de la bandera: el perfil no la trae)', () => {
    const markup = section(profile({ address: 'maria@ejemplo.com', verified: false }));
    expect(markup).toContain('maria@ejemplo.com');
    expect(markup).toContain('Sin verificar');
    expect(buttons(markup)).toEqual(['Verificar correo']);
    expect(markup).not.toMatch(/<button[^>]*\sdisabled=""/); // disponible desde el primer pintado
    expect(markup).not.toContain('Verificado<'); // el rotulo «Sin verificar» no se confunde con «Verificado»
  });

  it('correo local verificado: «Verificado» y SIN boton', () => {
    const markup = section(profile({ address: 'maria@ejemplo.com', verified: true }));
    expect(markup).toContain('Verificado');
    expect(markup).not.toContain('Sin verificar');
    expect(buttons(markup)).toEqual([]);
  });

  it('sin correo local (solo Google) o sin perfil de correos no se muestra el bloque', () => {
    expect(section(profile(null, { address: 'g@gmail.com' }))).toBe('');
    expect(section({ id: 'u1', username: 'maria' })).toBe('');
    expect(section(null)).toBe('');
  });

  it('el boton vive tambien con cuenta Google vinculada (el correo local sigue siendo suyo)', () => {
    expect(buttons(section(profile({ address: 'maria@ejemplo.com', verified: false }, { address: 'g@gmail.com' })))).toEqual(['Verificar correo']);
  });
});

describe('T3836 vista pura: mensaje uniforme y enfriamiento visible', () => {
  const base = { address: 'a@b.co', verified: false, busy: false, cooldownSeconds: 0, notice: null, onRequest: () => undefined };
  const view = (over: Partial<Parameters<typeof AccountEmailVerificationView>[0]>): string => renderToStaticMarkup(h(AccountEmailVerificationView, { ...base, ...over }));

  it('tras pulsar: mensaje neutro (nunca afirma el envio) y queda la cuenta atras (024 T4012) y el boton se reactiva al llegar a cero', () => {
    const markup = view({ cooldownSeconds: 42, notice: { variant: 'success', text: VERIFICATION_SENT_MESSAGE } });
    expect(markup).toContain('Si el correo puede verificarse, te enviamos un enlace');
    expect(markup).not.toMatch(/ya (lo )?enviamos|se envi[oó]|enviado/i);
    expect(markup).toContain('Puedes pedir otro enlace en 42 s.'); // 024 T4012: cuenta atras visible
    expect(markup).toMatch(/<button[^>]*\sdisabled=""[^>]*>Verificar correo<\/button>/); // 024: deshabilitado hasta llegar a cero
  });

  it('ocupado deshabilita el boton; el limite por IP (espera larga) no promete segundos', () => {
    expect(view({ busy: true })).toMatch(/<button[^>]*\sdisabled=""/);
    expect(cooldownText(61)).toBe('Hiciste muchos intentos. Vuelve a intentarlo más tarde.');
    expect(cooldownText(60)).toBe('Puedes pedir otro enlace en 1 minuto.');
  });

  it('429 con espera <= 60 s: texto de espera neutro exacto, sin promesa de envio; > 60 s: limite por IP', () => {
    expect(cooldownNotice(42)).toEqual({ variant: 'success', text: 'Espera un momento antes de volver a pedirlo.' });
    expect(cooldownNotice(60).text).toBe(VERIFICATION_WAIT_MESSAGE);
    expect(cooldownNotice(60).text).not.toBe(VERIFICATION_SENT_MESSAGE);
    expect(cooldownNotice(42).text).not.toMatch(/enviamos|enlace|bandeja/i);
    expect(cooldownNotice(61)).toEqual({ variant: 'error', text: 'Hiciste muchos intentos. Vuelve a intentarlo más tarde.' });
    const markup = view({ cooldownSeconds: 42, notice: cooldownNotice(42) });
    expect(markup).toContain('Espera un momento antes de volver a pedirlo.');
    expect(markup).not.toContain(VERIFICATION_SENT_MESSAGE);
  });
});

describe('T3836 llamada a la ruta nueva', () => {
  const apiWith = (status: number, headers: Record<string, string> = {}) => ({ POST: vi.fn(async () => ({ response: new Response(null, { status, headers }) })) });

  it('202 = REQUESTED sin distinguir envio; 429 = COOLDOWN con Retry-After; otro codigo o red caida = FAILED; llama la ruta con la cabecera CSRF', async () => {
    const ok = apiWith(202);
    expect(await requestOwnEmailVerification(ok as never)).toEqual({ kind: 'REQUESTED' });
    expect(ok.POST).toHaveBeenCalledWith('/account/email/verification', { params: { header: { 'X-Argos-Request': '1' } } });
    expect(await requestOwnEmailVerification(apiWith(429, { 'retry-after': '37' }) as never)).toEqual({ kind: 'COOLDOWN', retryAfterSeconds: 37 });
    expect(await requestOwnEmailVerification(apiWith(429) as never)).toEqual({ kind: 'COOLDOWN', retryAfterSeconds: 60 });
    expect(await requestOwnEmailVerification(apiWith(422) as never)).toEqual({ kind: 'FAILED' });
    expect(await requestOwnEmailVerification(apiWith(403) as never)).toEqual({ kind: 'FAILED' });
    expect(await requestOwnEmailVerification({ POST: vi.fn(async () => Promise.reject(new Error('red'))) } as never)).toEqual({ kind: 'FAILED' });
  });
});
