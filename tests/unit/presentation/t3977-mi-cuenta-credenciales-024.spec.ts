/**
 * T3977 (024, Bloque D, GH #180; prototipo aprobado `claude/prototipos-024-bloque-d/index.html`, puntos 1 a 7): «Mi cuenta» crea la contrasena local (dos pasos, sin ojo) y desvincula Google
 * (boton `aria-disabled` con la razon visible, 409 de Neo, alerta «Falta confirmar tu correo local»). Render estatico de las vistas puras + traduccion de errores + cliente de la API con transporte falso.
 * REQ-CRD24-002, REQ-CRD24-003, INV-024-005, EDGE-024-008, EDGE-024-030, EDGE-024-031.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { CREDENTIAL_MESSAGES, CredentialsApiError, GENERIC_FAILURE_MESSAGE, INVALID_NEW_PASSWORD_MESSAGE, RATE_LIMITED_MESSAGE, WRONG_PASSWORD_MESSAGE, createAccountCredentialsApi, credentialsFeedback } from '../../../src/presentation/web/account-credentials-api.ts';
import {
  COPY,
  CreatePasswordView,
  GoogleAccessView,
  PasswordAlreadySetView,
  unlinkBlockReason,
  type CreatePasswordViewProps,
  type GoogleAccessViewProps,
} from '../../../src/presentation/web/components/AccountCredentials.tsx';
import { AccountPage } from '../../../src/presentation/web/pages/AccountPage.tsx';
import { SessionContext, type SessionState, type UserSelfProfile } from '../../../src/presentation/web/session.tsx';

const noop = (): void => undefined;
const create = (over: Partial<CreatePasswordViewProps> = {}): string =>
  renderToStaticMarkup(
    h(CreatePasswordView, { mode: 'rest', googleAddress: 'mara.vel@gmail.com', reauthBusy: false, reauthMessage: null, values: { newPassword: '', confirm: '' }, errors: {}, message: null, busy: false, onStart: noop, onReauth: noop, onChange: noop, onSubmit: noop, onCancel: noop, ...over }),
  );
const google = (over: Partial<GoogleAccessViewProps> = {}): string =>
  renderToStaticMarkup(
    h(GoogleAccessView, {
      mode: 'rest', hasPassword: true, googleAddress: 'mara.vel@gmail.com', local: { address: 'mara.v@ejemplo.com', verified: true }, blockedMessage: null, resend: { busy: false, notice: null },
      password: '', passwordError: null, message: null, busy: false, onUnlinkStart: noop, onResend: noop, onPasswordChange: noop, onSubmit: noop, onCancel: noop, ...over,
    }),
  );

describe('crear contraseña: reposo y paso 1 (REQ-CRD24-002)', () => {
  it('reposo: insignia «Sin crear» y botón «Crear contraseña»', () => {
    const html = create();
    expect(html).toContain('Sin crear');
    expect(html).toContain('id="create-password-start"');
    expect(html).toContain('aria-labelledby="create-password-title"');
  });

  it('paso 1: título enfocable, pasos con aria-current, botón «Confirmar con Google» y sin ningún campo de contraseña', () => {
    const html = create({ mode: 'create1' });
    expect(html).toContain('tabindex="-1"');
    expect(html).toContain('aria-label="Pasos"');
    expect(html).toContain('aria-current="step"');
    expect(html).toContain('Paso 1: Confirmar con Google');
    expect(html).toContain('Confirmar con Google');
    expect(html).toContain('mara.vel@gmail.com');
    expect(html).not.toContain('type="password"');
  });

  it('paso 1 abriendo Google: botón deshabilitado con texto «Abriendo Google…» y aria-busy', () => {
    const html = create({ mode: 'create1', reauthBusy: true });
    expect(html).toContain('Abriendo Google…');
    expect(html).toContain('aria-busy="true"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*id="create-password-reauth"|<button[^>]*id="create-password-reauth"[^>]*disabled=""/);
  });

  it('paso 1 con confirmación vencida: error con role=alert y el texto', () => {
    const html = create({ mode: 'create1', reauthMessage: 'La confirmación con Google venció. Vuelve a confirmar para continuar.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('La confirmación con Google venció');
  });
});

describe('crear contraseña: paso 2 (sin ojo, requisitos, errores)', () => {
  it('dos campos de contraseña, autocomplete new-password, SIN botón «Mostrar contraseña» y siempre tipo password', () => {
    const html = create({ mode: 'create2', values: { newPassword: 'Clave-segura-24', confirm: 'Clave-segura-24' } });
    expect(html).toContain('id="create-password-newPassword"');
    expect(html).toContain('id="create-password-confirm"');
    expect(html.match(/autoComplete="new-password"/g)).toHaveLength(2);
    expect(html.match(/type="password"/g)).toHaveLength(2);
    expect(html).not.toContain('Mostrar contraseña');
    expect(html).not.toContain('aria-pressed');
    expect(html).toContain('aria-label="Requisitos de la contraseña"');
    expect(html).toContain('aria-describedby="create-password-newPassword-hint"');
    expect(html).toContain(COPY.newPasswordHint);
  });

  it('requisitos escritos con texto «cumple/pendiente», no solo color', () => {
    const empty = create({ mode: 'create2' });
    expect(empty).toContain('pendiente');
    const ok = create({ mode: 'create2', values: { newPassword: 'Clave-segura-24', confirm: '' } });
    expect(ok).toContain('data-rule="length" data-met="true"');
    expect(ok).toContain('10 a 128 caracteres: cumple');
  });

  it('errores de validación: resumen role=alert enfocable con enlaces a cada campo, aria-invalid y texto de error por campo', () => {
    const html = create({ mode: 'create2', errors: { newPassword: COPY.newPasswordError, confirm: COPY.confirmError } });
    expect(html).toContain('id="create-password-summary"');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Revisa 2 campos antes de continuar');
    expect(html).toContain('href="#create-password-newPassword"');
    expect(html).toContain('href="#create-password-confirm"');
    expect(html.match(/aria-invalid="true"/g)).toHaveLength(2);
    expect(html).toContain('aria-describedby="create-password-newPassword-hint create-password-newPassword-error"');
    expect(html).toContain(COPY.confirmError);
  });

  it('guardando: campos y botones deshabilitados, aria-busy y «Guardando…»', () => {
    const html = create({ mode: 'create2', busy: true, values: { newPassword: 'Clave-segura-24', confirm: 'Clave-segura-24' } });
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Guardando…');
    expect(html.match(/disabled=""/g)!.length).toBeGreaterThanOrEqual(4);
  });

  it('error del servidor: mensaje con role=alert enfocable y sin tocar los campos', () => {
    const html = create({ mode: 'create2', message: GENERIC_FAILURE_MESSAGE });
    expect(html).toContain('id="create-password-message"');
    expect(html).toContain(GENERIC_FAILURE_MESSAGE);
  });

  it('409 ya tiene contraseña (EDGE-024-008): aviso y salida «Volver a Mi cuenta»', () => {
    const html = renderToStaticMarkup(h(PasswordAlreadySetView, { onBack: noop }));
    expect(html).toContain('Tu cuenta ya tiene contraseña');
    expect(html).toContain('Volver a Mi cuenta');
    expect(html).toContain('role="alert"');
  });
});

describe('desvincular Google (REQ-CRD24-003, INV-024-005, EDGE-024-030)', () => {
  it('con contraseña y correo local verificado: botón «Desvincular Google» habilitado, sin razón ni aria-disabled', () => {
    const html = google();
    expect(html).toContain('id="unlink-google-start"');
    expect(html).not.toContain('aria-disabled');
    expect(html).not.toContain('unlink-google-why');
    expect(html).toContain('Google vinculado');
  });

  it('sin contraseña: botón aria-disabled enfocable (no disabled) con la razón visible y descrita', () => {
    const html = google({ hasPassword: false });
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain('aria-describedby="unlink-google-why"');
    expect(html).toContain('id="unlink-google-why"');
    expect(html).toContain(COPY.noPasswordWhy);
    expect(html).not.toMatch(/<button[^>]*id="unlink-google-start"[^>]*\sdisabled/);
  });

  it('sin correo local verificado (ausente o por confirmar): razón con el texto de Neo', () => {
    for (const local of [null, { address: 'mara.v@ejemplo.com', verified: false }]) {
      const html = google({ local });
      expect(html).toContain('aria-disabled="true"');
      expect(html).toContain('Agrega y verifica primero un correo local en tu cuenta.');
    }
    expect(unlinkBlockReason(true, { verified: true })).toBeNull();
    expect(unlinkBlockReason(false, { verified: true })).toBe(COPY.noPasswordWhy);
  });

  it('correo local por confirmar: alerta «Falta confirmar tu correo local» con «Reenviar enlace»', () => {
    const html = google({ local: { address: 'mara.v@ejemplo.com', verified: false } });
    expect(html).toContain('Falta confirmar tu correo local');
    expect(html).toContain('mara.v@ejemplo.com');
    expect(html).toContain('Reenviar enlace');
    expect(google()).not.toContain('Falta confirmar tu correo local');
    expect(google({ local: null })).not.toContain('Reenviar enlace');
  });

  it('«Reenviar enlace» con aviso de éxito o de error y botón deshabilitado mientras envía', () => {
    const pending = { address: 'mara.v@ejemplo.com', verified: false };
    expect(google({ local: pending, resend: { busy: false, notice: { variant: 'success', text: 'Si el correo puede verificarse, te enviamos un enlace. Revisa tu bandeja.' } } })).toContain('te enviamos un enlace');
    expect(google({ local: pending, resend: { busy: false, notice: { variant: 'error', text: 'No se pudo pedir el enlace.' } } })).toContain('role="alert"');
    expect(google({ local: pending, resend: { busy: true, notice: null } })).toMatch(/<button[^>]*disabled=""[^>]*>Reenviar enlace/);
  });

  it('al activar el botón deshabilitado se muestra el texto del 409 con role=alert enfocable', () => {
    const html = google({ hasPassword: true, local: null, blockedMessage: 'Agrega y verifica primero un correo local en tu cuenta.' });
    expect(html).toContain('id="unlink-google-blocked"');
    expect(html).toContain('role="alert"');
  });

  it('confirmación: campo «Contraseña actual» (current-password, sin ojo), qué pasa, botón rojo y Cancelar', () => {
    const html = google({ mode: 'unlink' });
    expect(html).toContain('Qué pasa al desvincular');
    expect(html).toContain('id="unlink-google-currentPassword"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toContain('type="password"');
    expect(html).not.toContain('Mostrar contraseña');
    expect(html).toContain('Cancelar');
    expect(html).toContain('aria-describedby="unlink-google-currentPassword-hint"');
    expect(html).toContain('mara.v@ejemplo.com');
  });

  it('contraseña incorrecta: error en el campo con aria-invalid y texto; desvinculando: todo deshabilitado', () => {
    const wrong = google({ mode: 'unlink', passwordError: WRONG_PASSWORD_MESSAGE });
    expect(wrong).toContain('aria-invalid="true"');
    expect(wrong).toContain(WRONG_PASSWORD_MESSAGE);
    const sending = google({ mode: 'unlink', busy: true, password: 'Clave-segura-24' });
    expect(sending).toContain('Desvinculando…');
    expect(sending).toContain('aria-busy="true"');
  });

  it('error general (p. ej. 429): mensaje role=alert enfocable', () => {
    const html = google({ mode: 'unlink', message: RATE_LIMITED_MESSAGE });
    expect(html).toContain('id="unlink-google-message"');
    expect(html).toContain(RATE_LIMITED_MESSAGE);
  });
});

describe('integración en Seguridad (AccountPage)', () => {
  const user = (authMethods: UserSelfProfile['authMethods'], emails?: unknown): UserSelfProfile =>
    ({ id: 'a0000000-0000-4000-8000-000000000001', username: 'ana', displayName: 'Ana', createdAt: '2026-11-01T00:00:00.000Z', email: 'ana@example.test', preferredLanguage: 'es', timezone: 'America/Bogota', ...(authMethods === undefined ? {} : { authMethods }), ...(emails === undefined ? {} : { emails }) }) as UserSelfProfile;
  const page = (profile: UserSelfProfile): string => {
    const state = { status: 'AUTHENTICATED', user: profile, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined } as unknown as SessionState;
    return renderToStaticMarkup(h(MemoryRouter, null, h(SessionContext.Provider, { value: state }, h(AccountPage))));
  };

  it('cuenta solo-Google: ofrece «Crear contraseña» y «Desvincular Google» deshabilitado con la razón de falta de contraseña', () => {
    const html = page(user({ password: false, google: true }));
    expect(html).toContain('id="create-password-start"');
    expect(html).toContain('aria-disabled="true"');
    expect(html).toContain(COPY.noPasswordWhy);
  });

  it('cuenta con contraseña y correo local verificado: «Desvincular Google» habilitado y sin «Crear contraseña»', () => {
    const html = page(user({ password: true, google: true }, { primarySource: 'LOCAL', local: { address: 'ana@example.test', verified: true }, google: { address: 'ana@gmail.test' } }));
    expect(html).toContain('id="unlink-google-start"');
    expect(html).not.toContain('create-password-start');
    expect(html).not.toContain('id="unlink-google-why"');
  });

  it('cuenta con contraseña y sin Google: sigue «Vincular Google» y nada de desvincular', () => {
    const html = page(user({ password: true, google: false }));
    expect(html).toContain('Vincular Google');
    expect(html).not.toContain('unlink-google-start');
    expect(html).not.toContain('create-password-start');
  });
});

describe('traducción de errores (catálogo 0.2.1/0.2.2)', () => {
  const catalog = JSON.parse(readFileSync('specs/024-pulido-ux-gestion-admin/contracts/errors/error-catalog-0.2.2.json', 'utf8')) as { errors: { code: string; http_status: number; detailTemplate: string }[] };

  it('cada texto de la SPA es el detailTemplate del catálogo APPROVED', () => {
    for (const [code, text] of Object.entries(CREDENTIAL_MESSAGES)) {
      const entry = catalog.errors.find((e) => e.code === code);
      expect(entry?.detailTemplate, code).toBe(text);
    }
    expect(catalog.errors.find((e) => e.code === 'ERR-CRD24-GOOGLE-NOT-LINKED')!.http_status).toBe(409);
  });

  it('mapea por código y por estado sin mostrar el cuerpo del servidor', () => {
    expect(credentialsFeedback(new CredentialsApiError('ERR-CRD24-REAUTH-REQUIRED', 403), 'create').kind).toBe('reauth');
    expect(credentialsFeedback(new CredentialsApiError('ERR-CRD24-PASSWORD-ALREADY-SET', 409), 'create').kind).toBe('already');
    expect(credentialsFeedback(new CredentialsApiError('ERR-CRD24-GOOGLE-NOT-LINKED', 409), 'unlink')).toEqual({ kind: 'notLinked', message: CREDENTIAL_MESSAGES['ERR-CRD24-GOOGLE-NOT-LINKED'] });
    expect(credentialsFeedback(new CredentialsApiError('ERR-CRD24-NO-LOCAL-EMAIL', 409), 'unlink')).toEqual({ kind: 'global', message: 'Agrega y verifica primero un correo local en tu cuenta.' });
    expect(credentialsFeedback(new CredentialsApiError('ERR-CRD24-LAST-ACCESS-METHOD', 409), 'unlink').message).toBe(CREDENTIAL_MESSAGES['ERR-CRD24-LAST-ACCESS-METHOD']);
    expect(credentialsFeedback(new CredentialsApiError('ERR-AUTH-INVALID-CREDENTIALS', 401), 'unlink')).toEqual({ kind: 'field', message: WRONG_PASSWORD_MESSAGE });
    expect(credentialsFeedback(new CredentialsApiError('ERR-SCHEMA-VALIDATION-FAILED', 422), 'create')).toEqual({ kind: 'field', message: INVALID_NEW_PASSWORD_MESSAGE });
    expect(credentialsFeedback(new CredentialsApiError('ERR-X', 429), 'unlink')).toEqual({ kind: 'global', message: RATE_LIMITED_MESSAGE });
    expect(credentialsFeedback(new Error('red'), 'unlink')).toEqual({ kind: 'global', message: GENERIC_FAILURE_MESSAGE });
  });
});

describe('cliente de la API (transporte falso)', () => {
  type Call = { path: string; init: { method: string; headers: Record<string, string>; body?: string } };
  const fake = (response: Response | Error): { calls: Call[]; transport: (path: string, init: Call['init']) => Promise<Response> } => {
    const calls: Call[] = [];
    return {
      calls,
      transport: async (path, init) => {
        calls.push({ path, init });
        if (response instanceof Error) throw response;
        return response.clone();
      },
    };
  };
  const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('reauth: POST a la ruta de 0.1.1 con X-Argos-Request y devuelve solo URLs de Google', async () => {
    const ok = fake(json({ authorizationUrl: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' }));
    expect(await createAccountCredentialsApi(ok.transport).startCreatePasswordReauth()).toBe('https://accounts.google.com/o/oauth2/v2/auth?x=1');
    expect(ok.calls[0]).toMatchObject({ path: '/api/account/password/create/reauth', init: { method: 'POST' } });
    expect(ok.calls[0]!.init.headers['X-Argos-Request']).toBe('1');
    const evil = fake(json({ authorizationUrl: 'https://evil.example/auth' }));
    await expect(createAccountCredentialsApi(evil.transport).startCreatePasswordReauth()).rejects.toBeInstanceOf(CredentialsApiError);
  });

  it('crear: POST con { newPassword } y 204; desvincular: DELETE con { currentPassword } y 204', async () => {
    const ok = fake(new Response(null, { status: 204 }));
    const api = createAccountCredentialsApi(ok.transport);
    await api.createPassword('Clave-segura-24');
    await api.unlinkGoogle('Otra-clave-25');
    expect(ok.calls[0]).toMatchObject({ path: '/api/account/password/create', init: { method: 'POST', body: '{"newPassword":"Clave-segura-24"}' } });
    expect(ok.calls[1]).toMatchObject({ path: '/api/account/google', init: { method: 'DELETE', body: '{"currentPassword":"Otra-clave-25"}' } });
    expect(ok.calls[1]!.init.headers['Content-Type']).toBe('application/json');
  });

  it('un error de la API conserva solo el código y el estado; un fallo de red es inesperado (estado 0)', async () => {
    const conflict = fake(json({ code: 'ERR-CRD24-GOOGLE-NOT-LINKED', detail: 'texto crudo del servidor' }, 409));
    await expect(createAccountCredentialsApi(conflict.transport).unlinkGoogle('x')).rejects.toMatchObject({ code: 'ERR-CRD24-GOOGLE-NOT-LINKED', status: 409 });
    const down = fake(new Error('offline'));
    await expect(createAccountCredentialsApi(down.transport).createPassword('x')).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED', status: 0 });
    const notJson = fake(new Response('<html>', { status: 502 }));
    await expect(createAccountCredentialsApi(notJson.transport).unlinkGoogle('x')).rejects.toMatchObject({ code: 'ERR-INTERNAL-UNEXPECTED', status: 502 });
  });
});
