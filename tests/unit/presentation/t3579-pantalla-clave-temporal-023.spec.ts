import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAccountApi, createWebApi } from '../../../src/presentation/web/api.ts';
import { Guard } from '../../../src/presentation/web/App.tsx';
import { ChangeTemporaryPasswordView, type ChangeTemporaryPasswordViewProps } from '../../../src/presentation/web/pages/ChangeTemporaryPasswordPage.tsx';
import { createSessionCore } from '../../../src/presentation/web/session-core.ts';
import { SessionContext, type SessionState } from '../../../src/presentation/web/session.tsx';
import { submitTemporaryPassword, TEMPORARY_PASSWORD_ROUTE, TEMP_PW_TEXT } from '../../../src/presentation/web/temporary-password.ts';

/**
 * T3579 (023): pantalla web del cambio obligatorio de la clave temporal (prototipo aprobado por Neo; contrato auth-registration 0.5.0).
 * Estados 422 (débil / igual a la temporal), 401 (vencida: formulario deshabilitado), error de red y éxito; el formulario NO pide la clave actual;
 * el login restringido (`passwordChangeRequired: true`) lleva a la pantalla y solo a ella.
 */
const view = (extra: Partial<ChangeTemporaryPasswordViewProps> = {}): string =>
  renderToStaticMarkup(h(ChangeTemporaryPasswordView, { status: 'IDLE', newPassword: '', confirm: '', mismatch: false, busy: false, onChange: () => undefined, onSubmit: () => undefined, onLogout: () => undefined, onLogin: () => undefined, onContinue: () => undefined, ...extra }));

const problem = (status: number, code: string): Response => new Response(JSON.stringify({ code, title: 't', status, detail: 'd', type: `urn:argos:error:${code}`, invariantRef: 'INV-AUTH-001' }), { status, headers: { 'content-type': 'application/problem+json' } });

afterEach(() => vi.unstubAllGlobals());

describe('T3579 ChangeTemporaryPasswordView [REQ-USR23-009]', () => {
  it('REQ-USR23-009: inicial: título y textos aprobados, vence a las 24 horas, SIN campo de clave actual y con confirmación', () => {
    const markup = view();
    expect(markup).toContain(TEMP_PW_TEXT.title);
    expect(markup).toContain('vence a las 24 horas de haberla recibido');
    expect(markup).toContain('Nueva clave');
    expect(markup).toContain('Confirmar la nueva clave');
    expect(markup).not.toMatch(/clave actual|contraseña actual|currentPassword/i);
    expect(markup.match(/autoComplete="new-password"|autocomplete="new-password"/gi)?.length).toBe(2);
    expect(markup).toContain('Cerrar sesión');
    expect(markup).not.toContain('Volver a iniciar sesión');
  });
  it('422 débil e igual a la temporal: mensaje propio, campo inválido y formulario habilitado', () => {
    const weak = view({ status: 'WEAK', newPassword: 'corta1' });
    expect(weak).toContain(TEMP_PW_TEXT.weak);
    expect(weak).toContain('aria-invalid="true"');
    expect(weak).not.toMatch(/<input[^>]* disabled=""/);
    const same = view({ status: 'SAME', newPassword: 'Temporal-123' });
    expect(same).toContain(TEMP_PW_TEXT.same);
    expect(same).not.toContain(TEMP_PW_TEXT.weak);
  });
  it('401 vencida: aviso, entradas y «Cambiar clave» deshabilitados y «Volver a iniciar sesión»', () => {
    const markup = view({ status: 'EXPIRED', newPassword: 'Argos-2026-Luna', confirm: 'Argos-2026-Luna' });
    expect(markup).toContain(TEMP_PW_TEXT.expired);
    expect(markup.match(/<input[^>]* disabled=""/g)?.length).toBe(2);
    expect(markup).toMatch(/<button[^>]* disabled=""[^>]*>Cambiar clave/);
    expect(markup).toContain('Volver a iniciar sesión');
  });
  it('error de conexión o servidor: aviso reintentable y lo escrito se conserva', () => {
    const markup = view({ status: 'FAILED', newPassword: 'Argos-2026-Luna', confirm: 'Argos-2026-Luna' });
    expect(markup).toContain(TEMP_PW_TEXT.failed);
    expect(markup).toContain('value="Argos-2026-Luna"');
    expect(markup).not.toMatch(/<input[^>]* disabled=""/);
  });
  it('éxito: aviso enfocable (tabindex -1), «Ir al inicio» y sin formulario', () => {
    const markup = view({ status: 'OK' });
    expect(markup).toContain(TEMP_PW_TEXT.doneTitle);
    expect(markup).toContain(TEMP_PW_TEXT.success);
    expect(markup).toMatch(/tabindex="-1"/i);
    expect(markup).toContain('Ir al inicio');
    expect(markup).not.toContain('<form');
  });
  it('confirmación distinta: mensaje enlazado al campo', () => {
    const markup = view({ mismatch: true, newPassword: 'Argos-2026-Luna', confirm: 'otra' });
    expect(markup).toContain(TEMP_PW_TEXT.mismatch);
    expect(markup).toContain('aria-describedby="temp-pw-confirm-error"');
  });
});

describe('T3579 submitTemporaryPassword [changeTemporaryPassword]', () => {
  const run = async (res: Response | Error, typed: string): Promise<{ outcome: string; sent: { method: string; path: string; body: unknown } | null }> => {
    let sent: { method: string; path: string; body: unknown } | null = null;
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      sent = { method: request.method, path: new URL(request.url).pathname, body: JSON.parse((await request.text()) || 'null') };
      if (res instanceof Error) throw res;
      return res;
    });
    return { outcome: await submitTemporaryPassword(createAccountApi('http://argos.test/api'), typed), sent };
  };
  it('204: OK y el cuerpo es solo { newPassword } hacia POST /account/password/temporary', async () => {
    const { outcome, sent } = await run(new Response(null, { status: 204 }), 'Argos-2026-Luna');
    expect(outcome).toBe('OK');
    expect(sent).toEqual({ method: 'POST', path: '/api/account/password/temporary', body: { newPassword: 'Argos-2026-Luna' } });
  });
  it('422: clave que el cliente ve débil = WEAK; clave fuerte rechazada = SAME (igual a la temporal)', async () => {
    expect((await run(problem(422, 'ERR-AUTH-WEAK-PASSWORD'), 'corta1')).outcome).toBe('WEAK');
    expect((await run(problem(422, 'ERR-AUTH-WEAK-PASSWORD'), 'Temporal-123')).outcome).toBe('SAME');
  });
  it('401 y 403 = EXPIRED; 500 y fallo de red = FAILED', async () => {
    expect((await run(problem(401, 'ERR-AUTH-UNAUTHENTICATED'), 'Argos-2026-Luna')).outcome).toBe('EXPIRED');
    expect((await run(problem(403, 'ERR-ACC-FORBIDDEN'), 'Argos-2026-Luna')).outcome).toBe('EXPIRED');
    expect((await run(new Response('{}', { status: 500, headers: { 'content-type': 'application/problem+json' } }), 'Argos-2026-Luna')).outcome).toBe('FAILED');
    expect((await run(new Error('net'), 'Argos-2026-Luna')).outcome).toBe('FAILED');
  });
});

describe('T3579 sesión restringida en la SPA', () => {
  const user = { id: '11111111-1111-4111-8111-111111111111', username: 'andres', displayName: 'Andrés' };
  const ok = (body: object): Response => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  const stub = (steps: Record<string, Response[]>): void => {
    vi.stubGlobal('fetch', async (input: Request | string, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, init);
      const key = `${request.method} ${new URL(request.url).pathname.replace(/^\/api/, '')}`;
      const step = steps[key]?.shift();
      if (step === undefined) throw new Error(`petición no prevista: ${key}`);
      return step;
    });
  };
  it('login 200 con passwordChangeRequired: true deja la sesión restringida; completePasswordChange la libera', async () => {
    stub({ 'POST /auth/login': [ok({ user, idleExpiresAt: '2026-12-10T13:00:00.000Z', lastActivityAt: '2026-12-10T12:30:00.000Z', passwordChangeRequired: true })] });
    const core = createSessionCore(createWebApi('http://argos.test/api'));
    await core.login({ username: 'andres', password: 'Temporal-123' });
    expect(core.getState().status).toBe('AUTHENTICATED');
    expect(core.getState().passwordChangeRequired).toBe(true);
    core.completePasswordChange();
    expect(core.getState().passwordChangeRequired).toBe(false);
  });
  it('login normal no marca restricción', async () => {
    stub({ 'POST /auth/login': [ok({ user, idleExpiresAt: '2026-12-10T13:00:00.000Z', lastActivityAt: '2026-12-10T12:30:00.000Z' })] });
    const core = createSessionCore(createWebApi('http://argos.test/api'));
    await core.login({ username: 'andres', password: 'Argos-2026-Luna' });
    expect(core.getState().passwordChangeRequired).toBe(false);
  });
  it('recarga con sesión restringida: GET /auth/me 403 deja anónimo (a /login), no «no verificada»', async () => {
    stub({ 'GET /auth/me': [new Response(JSON.stringify({ code: 'ERR-ACC-FORBIDDEN', title: 't', status: 403, detail: 'd', type: 'urn:argos:error:ERR-ACC-FORBIDDEN', invariantRef: 'INV-ACC-001' }), { status: 403, headers: { 'content-type': 'application/problem+json' } })] });
    const core = createSessionCore(createWebApi('http://argos.test/api'));
    await core.start();
    expect(core.getState().status).toBe('ANONYMOUS');
  });

  const ctx = (passwordChangeRequired: boolean): SessionState => ({ status: 'AUTHENTICATED', user: null, idleExpiresAt: null, lastActivityAt: null, api: createWebApi(), passwordChangeRequired, setUser: () => undefined, dropSession: () => undefined, register: async () => null, login: async () => null, chooseGoogleUsername: async () => null, logout: async () => undefined });
  const guarded = (path: string, restricted: boolean): string =>
    renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(SessionContext.Provider, { value: ctx(restricted) }, h(Guard, null, h('p', null, 'CONTENIDO')))));
  it('Guard: con restricción solo la pantalla de cambio se muestra; el resto redirige', () => {
    expect(guarded('/', true)).not.toContain('CONTENIDO');
    expect(guarded('/cuenta', true)).not.toContain('CONTENIDO');
    expect(guarded(TEMPORARY_PASSWORD_ROUTE, true)).toContain('CONTENIDO');
    expect(guarded('/', false)).toContain('CONTENIDO');
  });
});
