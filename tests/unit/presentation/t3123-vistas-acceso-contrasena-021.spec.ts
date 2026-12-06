/**
 * T3123 [TEST] (GH:#139; REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, INV-021-009, NFR-021-007): vistas de /admin para el acceso con usuario y contraseña, el cambio obligatorio y voluntario y el alta
 * con contraseña temporal. Pruebas puras y de renderizado estático (sin DOM, como t3042/t3160): etiquetas de rol en español, foco al primer error, casilla «Ya la copié» >= 44 px y obligatoria,
 * temporal fuera del DOM tras cerrarse, sin almacenamiento del navegador, Esc y clic fuera NO cierran la ventana, «Repetir contraseña» solo en cliente, StatusBubble para errores y éxitos.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { HAS_CHROMIUM, axeFindings, startAxeBrowser } from './axe-admin-021.ts';
import { changePassword, createPasswordAdmin, passwordLogin } from '../../../src/presentation/admin/admin-password-api.ts';
import { firstInvalidFieldId, passwordRules, validateChangeForm, validateLoginForm, validateUsername } from '../../../src/presentation/admin/admin-password-view.ts';
import { AdminLoginView } from '../../../src/presentation/admin/AdminLoginForm.tsx';
import { ChangePasswordView } from '../../../src/presentation/admin/ChangePasswordForm.tsx';
import { PasswordAdminCreateView, TemporaryPasswordDialog } from '../../../src/presentation/admin/PasswordAdminCreate.tsx';

const DIR = 'src/presentation/admin';
const NEW_FILES = ['admin-password-view.ts', 'admin-password-api.ts', 'PasswordField.tsx', 'AdminLoginForm.tsx', 'ChangePasswordForm.tsx', 'PasswordAdminCreate.tsx'];
const read = (f: string): string => readFileSync(`${DIR}/${f}`, 'utf8');
const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const noop = (): void => undefined;
const json = (status: number, body: unknown, problem = false): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': problem ? 'application/problem+json' : 'application/json' } });
const problem = (status: number, errCode: string): Response => json(status, { code: errCode }, true);
const TEMP = 'Qm7#xRt2vLp9Wd4e';

afterEach(() => vi.unstubAllGlobals());

const loginProps = (over: Record<string, unknown> = {}): Parameters<typeof AdminLoginView>[0] =>
  ({ username: '', password: '', showPassword: false, busy: false, fieldErrors: {}, failure: null, onUsername: noop, onPassword: noop, onTogglePassword: noop, onSubmit: noop, ...over }) as never;
const changeProps = (over: Record<string, unknown> = {}): Parameters<typeof ChangePasswordView>[0] =>
  ({
    mode: 'forced',
    values: { current: '', next: '', repeat: '' },
    show: { current: false, next: false, repeat: false },
    busy: false,
    fieldErrors: {},
    failure: null,
    done: false,
    onChange: noop,
    onToggle: noop,
    onSubmit: noop,
    onSignOut: noop,
    onDone: noop,
    ...over,
  }) as never;
const createProps = (over: Record<string, unknown> = {}): Parameters<typeof PasswordAdminCreateView>[0] =>
  ({
    roles: ['SUPER_ADMIN', 'OPERATOR', 'SUPPORT'],
    username: '',
    role: 'SUPPORT',
    busy: false,
    fieldErrors: {},
    failure: null,
    created: null,
    acknowledged: false,
    copyState: 'IDLE',
    closedUsername: null,
    onUsername: noop,
    onRole: noop,
    onSubmit: noop,
    onCopy: noop,
    onAcknowledge: noop,
    onClose: noop,
    onCreateAnother: noop,
    ...over,
  }) as never;

describe('T3123 reglas puras del cliente [REQ-ADM21-011][REQ-ADM21-012]', () => {
  it('usuario: 3..64 de A-Z a-z 0-9 . _ -, vacío distinto de inválido', () => {
    expect(validateUsername('')).toBe('EMPTY');
    expect(validateUsername('  ')).toBe('EMPTY');
    expect(validateUsername('ab')).toBe('INVALID');
    expect(validateUsername('maria soporte')).toBe('INVALID');
    expect(validateUsername('a'.repeat(65))).toBe('INVALID');
    expect(validateUsername('maria.soporte-2_x')).toBeNull();
  });
  it('requisitos de la contraseña nueva: longitud 10..128, mayúscula, número y símbolo', () => {
    expect(passwordRules('Abcdefgh1!')).toEqual({ length: true, upper: true, number: true, symbol: true });
    expect(passwordRules('abcdefgh')).toEqual({ length: false, upper: false, number: false, symbol: false });
    expect(passwordRules(`A1!${'x'.repeat(126)}`).length).toBe(false);
  });
  it('«Repetir contraseña» se valida solo en el cliente y el orden de errores sigue el del formulario', () => {
    expect(validateChangeForm({ current: '', next: 'Abcdefgh1!', repeat: 'Abcdefgh1!' })).toEqual({ current: expect.any(String) });
    expect(validateChangeForm({ current: 'tmp', next: 'corta', repeat: 'corta' })).toEqual({ next: expect.any(String) });
    expect(validateChangeForm({ current: 'tmp', next: 'Abcdefgh1!', repeat: 'Abcdefgh1?' })).toEqual({ repeat: expect.any(String) });
    expect(validateChangeForm({ current: 'tmp', next: 'Abcdefgh1!', repeat: 'Abcdefgh1!' })).toEqual({});
    expect(validateLoginForm({ username: '', password: '' })).toEqual({ username: expect.any(String), password: expect.any(String) });
  });
  it('foco al PRIMER error en el orden visual del formulario', () => {
    expect(firstInvalidFieldId(['username', 'password'], { password: 'x' })).toBe('password');
    expect(firstInvalidFieldId(['current', 'next', 'repeat'], { repeat: 'a', next: 'b' })).toBe('next');
    expect(firstInvalidFieldId(['username', 'password'], {})).toBeNull();
  });
});

describe('T3123 cliente admin-password-api [REQ-ADM21-010..012][INV-021-009]', () => {
  it('login: POST same-origin con X-Argos-Request y cuerpo {username,password}; 200 devuelve mustChangePassword', async () => {
    const spy = vi.fn(async () => json(200, { authenticated: true, mustChangePassword: true }));
    vi.stubGlobal('fetch', spy);
    expect(await passwordLogin('maria', 'x')).toEqual({ kind: 'OK', mustChangePassword: true });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/auth/password/login');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(init.body))).toEqual({ username: 'maria', password: 'x' });
  });
  it('login: 401 = INVALID (mensaje único), 429 = LOCKED, otro o red caída = FAILED', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => problem(401, 'ERR-AUTH-INVALID-CREDENTIALS')));
    expect(await passwordLogin('a', 'b')).toEqual({ kind: 'INVALID' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(429, 'ERR-AUTH-TOO-MANY-ATTEMPTS')));
    expect(await passwordLogin('a', 'b')).toEqual({ kind: 'LOCKED' });
    vi.stubGlobal('fetch', vi.fn(async () => json(500, {})));
    expect(await passwordLogin('a', 'b')).toEqual({ kind: 'FAILED' });
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('red'))));
    expect(await passwordLogin('a', 'b')).toEqual({ kind: 'FAILED' });
  });
  it('cambio: el cuerpo solo lleva currentPassword y newPassword (la repetición no viaja); 204 OK', async () => {
    const spy = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', spy);
    expect(await changePassword('temporal', 'Nueva#Clave9x')).toEqual({ kind: 'OK' });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/session/password');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(Object.keys(JSON.parse(String(init.body))).sort()).toEqual(['currentPassword', 'newPassword']);
  });
  it('cambio: 401 = WRONG_CURRENT, 422 = WEAK, 429 = LOCKED, 404 uniforme = SESSION_LOST', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => problem(401, 'ERR-AUTH-INVALID-CREDENTIALS')));
    expect(await changePassword('a', 'b')).toEqual({ kind: 'WRONG_CURRENT' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(422, 'ERR-AUTH-WEAK-PASSWORD')));
    expect(await changePassword('a', 'b')).toEqual({ kind: 'WEAK' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(429, 'ERR-AUTH-TOO-MANY-ATTEMPTS')));
    expect(await changePassword('a', 'b')).toEqual({ kind: 'LOCKED' });
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not Found', { status: 404, headers: { 'content-type': 'text/plain' } })));
    expect(await changePassword('a', 'b')).toEqual({ kind: 'SESSION_LOST' });
  });
  it('alta: POST /api/admin/administrators con mode PASSWORD; 201 devuelve la temporal una vez; errores mapeados', async () => {
    const spy = vi.fn(async () => json(201, { adminId: '00000000-0000-4000-8000-000000000001', username: 'maria.soporte', role: 'SUPPORT', temporaryPassword: TEMP, mustChangePassword: true }));
    vi.stubGlobal('fetch', spy);
    expect(await createPasswordAdmin('maria.soporte', 'SUPPORT')).toEqual({ kind: 'OK', username: 'maria.soporte', temporaryPassword: TEMP });
    const [url, init] = spy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/admin/administrators');
    expect((init.headers as Record<string, string>)['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(init.body))).toEqual({ mode: 'PASSWORD', username: 'maria.soporte', role: 'SUPPORT' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(409, 'ERR-AUTH-USERNAME-TAKEN')));
    expect(await createPasswordAdmin('maria', 'SUPPORT')).toEqual({ kind: 'TAKEN' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(422, 'ERR-SCHEMA-VALIDATION-FAILED')));
    expect(await createPasswordAdmin('maria', 'SUPPORT')).toEqual({ kind: 'INVALID' });
    vi.stubGlobal('fetch', vi.fn(async () => problem(403, 'ERR-ADM11-GRANT-FORBIDDEN')));
    expect(await createPasswordAdmin('maria', 'SUPER_ADMIN')).toEqual({ kind: 'GRANT_FORBIDDEN' });
    vi.stubGlobal('fetch', vi.fn(async () => json(201, { username: 'x', mustChangePassword: true })));
    expect(await createPasswordAdmin('maria', 'SUPPORT')).toEqual({ kind: 'FAILED' });
  });
});

describe('T3123 vista de acceso [REQ-ADM21-011]', () => {
  it('el formulario de usuario y contraseña es el principal (botón «Entrar» de envío) y los campos tienen autocompletado correcto', () => {
    const html = renderToStaticMarkup(h(AdminLoginView, loginProps()));
    expect(html).toContain('autoComplete="username"');
    expect(html).toContain('autoComplete="current-password"');
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Entrar<\/button>/);
    expect(html).toContain('aria-pressed="false"');
  });
  it('error del servidor y bloqueo se anuncian con StatusBubble (Error/Advertencia), no con estilo manual', () => {
    const invalid = renderToStaticMarkup(h(AdminLoginView, loginProps({ failure: 'INVALID' })));
    expect(invalid).toContain('role="alert"');
    expect(invalid).toContain('Usuario o contraseña incorrectos.');
    const locked = renderToStaticMarkup(h(AdminLoginView, loginProps({ failure: 'LOCKED' })));
    expect(locked).toContain('Demasiados intentos');
    expect(locked).toContain('Advertencia');
  });
  it('campo con error: aria-invalid y aria-describedby apuntan a un texto existente', () => {
    const html = renderToStaticMarkup(h(AdminLoginView, loginProps({ fieldErrors: { username: 'Escribe tu usuario.' } })));
    expect(html).toMatch(/id="lg-user"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="lg-user"/);
    expect(html).toContain('id="lg-user-error"');
    expect(html).toContain('Escribe tu usuario.');
  });
  it('sin enlace «olvidé mi contraseña» (EXT-21-01)', () => {
    expect(renderToStaticMarkup(h(AdminLoginView, loginProps())).toLowerCase()).not.toContain('olvid');
  });
  it('«Entrar con Google» sigue en el portal y es secundario: va DESPUÉS del formulario de contraseña', () => {
    const portal = code('AdminPortal.tsx');
    expect(portal).toContain('Entrar con Google');
    expect(portal.indexOf('<AdminLoginForm')).toBeGreaterThan(-1);
    expect(portal.indexOf('<AdminLoginForm')).toBeLessThan(portal.indexOf('Entrar con Google'));
    expect(portal).not.toMatch(/type="password"/);
  });
});

describe('T3123 cambio obligatorio y voluntario [REQ-ADM21-012][INV-021-011]', () => {
  it('obligatorio: aviso guía, campo de la temporal, «Cerrar sesión» y requisitos con texto «Cumple»/«Falta»', () => {
    const html = renderToStaticMarkup(h(ChangePasswordView, changeProps({ values: { current: '', next: 'Abcdefgh1', repeat: '' } })));
    expect(html).toContain('Tu contraseña es temporal');
    expect(html).toContain('Contraseña temporal');
    expect(html).toContain('Cerrar sesión');
    expect(html).toContain('Cumple');
    expect(html).toContain('Falta');
    expect(html).toContain('autoComplete="new-password"');
    expect(html).toContain('Repite la contraseña nueva');
  });
  it('voluntario: pide la contraseña actual, sin aviso de temporal ni «Cerrar sesión»', () => {
    const html = renderToStaticMarkup(h(ChangePasswordView, changeProps({ mode: 'voluntary' })));
    expect(html).toContain('Contraseña actual');
    expect(html).not.toContain('Tu contraseña es temporal');
    expect(html).not.toContain('Cerrar sesión');
  });
  it('errores del servidor: actual incorrecta, insegura y bloqueo, con StatusBubble', () => {
    const wrong = renderToStaticMarkup(h(ChangePasswordView, changeProps({ failure: 'WRONG_CURRENT' })));
    expect(wrong).toContain('La contraseña actual no es correcta.');
    expect(wrong).toContain('role="alert"');
    expect(renderToStaticMarkup(h(ChangePasswordView, changeProps({ failure: 'WEAK' })))).toContain('entre 10 y 128 caracteres');
    expect(renderToStaticMarkup(h(ChangePasswordView, changeProps({ failure: 'LOCKED' })))).toContain('Demasiados intentos');
  });
  it('foco/estado de error en «Repetir»: aria-invalid + texto descrito', () => {
    const html = renderToStaticMarkup(h(ChangePasswordView, changeProps({ fieldErrors: { repeat: 'Escribe la misma contraseña nueva en los dos campos.' } })));
    expect(html).toContain('id="ch-rep-error"');
    expect(html).toMatch(/id="ch-rep"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="ch-rep"/);
  });
  it('éxito: StatusBubble de éxito y botón «Ir al portal» en el obligatorio', () => {
    const html = renderToStaticMarkup(h(ChangePasswordView, changeProps({ done: true })));
    expect(html).toContain('Contraseña cambiada');
    expect(html).toContain('Éxito');
    expect(html).toContain('Ir al portal');
  });
});

describe('T3123 alta con contraseña temporal [REQ-ADM21-010][INV-021-009][NFR-021-007]', () => {
  it('etiquetas de rol en español, sin el código en inglés visible', () => {
    const html = renderToStaticMarkup(h(PasswordAdminCreateView, createProps()));
    for (const label of ['Super-administrador', 'Operador', 'Soporte']) expect(html).toContain(`>${label}</option>`);
    expect(html).not.toMatch(/>[^<]*\((SUPER_ADMIN|OPERATOR|SUPPORT)\)[^<]*</);
    expect(html).not.toMatch(/>(SUPER_ADMIN|OPERATOR|SUPPORT)</);
  });
  it('sin temporal: nada de ventana ni de la contraseña en el DOM', () => {
    const html = renderToStaticMarkup(h(PasswordAdminCreateView, createProps()));
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain(TEMP);
    expect(html).not.toContain('Ya la copié');
  });
  it('con temporal: ventana modal con la contraseña de solo lectura y la advertencia de «una sola vez»', () => {
    const html = renderToStaticMarkup(h(PasswordAdminCreateView, createProps({ created: { username: 'maria.soporte', temporaryPassword: TEMP } })));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain(TEMP);
    expect(html).toMatch(/readOnly|readonly/);
    expect(html).toContain('Se muestra una sola vez');
    expect(html).toContain('maria.soporte');
  });
  it('casilla «Ya la copié» obligatoria: «Cerrar y ocultar» deshabilitado hasta marcarla', () => {
    const off = renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'maria.soporte', password: TEMP, acknowledged: false, copyState: 'IDLE', onCopy: noop, onAcknowledge: noop, onClose: noop }));
    expect(off).toContain('Ya la copié');
    expect(off).toMatch(/disabled=""[^>]*>Cerrar y ocultar</);
    const on = renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'maria.soporte', password: TEMP, acknowledged: true, copyState: 'IDLE', onCopy: noop, onAcknowledge: noop, onClose: noop }));
    expect(on).not.toMatch(/disabled=""[^>]*>Cerrar y ocultar</);
    expect(on).toContain('checked=""');
  });
  it('la casilla táctil mide 44 px o más (h-11 w-11) y su etiqueta también', () => {
    const html = renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'u', password: TEMP, acknowledged: false, copyState: 'IDLE', onCopy: noop, onAcknowledge: noop, onClose: noop }));
    const box = html.match(/<input[^>]*type="checkbox"[^>]*>/)?.[0] ?? '';
    expect(box).toMatch(/\bh-11\b/);
    expect(box).toMatch(/\bw-11\b/);
    expect(html).toMatch(/<label[^>]*\bmin-h-11\b[^>]*>/);
  });
  it('copiar: éxito y fallo se anuncian con StatusBubble', () => {
    const ok = renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'u', password: TEMP, acknowledged: false, copyState: 'COPIED', onCopy: noop, onAcknowledge: noop, onClose: noop }));
    expect(ok).toContain('Contraseña copiada');
    const bad = renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'u', password: TEMP, acknowledged: false, copyState: 'FAILED', onCopy: noop, onAcknowledge: noop, onClose: noop }));
    expect(bad).toContain('No se pudo copiar');
    expect(bad).toContain('role="alert"');
  });
  it('tras cerrar: éxito sin la contraseña y botón «Crear otro administrador»', () => {
    const html = renderToStaticMarkup(h(PasswordAdminCreateView, createProps({ closedUsername: 'maria.soporte' })));
    expect(html).toContain('Administrador creado');
    expect(html).toContain('Crear otro administrador');
    expect(html).not.toContain(TEMP);
    expect(html).not.toContain('role="dialog"');
  });
  it('errores del alta con StatusBubble y campo descrito', () => {
    const taken = renderToStaticMarkup(h(PasswordAdminCreateView, createProps({ failure: 'TAKEN', fieldErrors: { username: 'Ya existe una cuenta con ese nombre de usuario.' } })));
    expect(taken).toContain('role="alert"');
    expect(taken).toContain('id="al-user-error"');
    expect(taken).toMatch(/id="al-user"[^>]*aria-invalid="true"|aria-invalid="true"[^>]*id="al-user"/);
  });
});

describe('T3123 la temporal no se persiste ni se cierra sin intención [INV-021-009]', () => {
  it('ningún archivo nuevo usa localStorage, sessionStorage, cookies, historial, consola ni IndexedDB', () => {
    for (const f of NEW_FILES) {
      expect(code(f), f).not.toMatch(/localStorage|sessionStorage|document\.cookie|history\.|pushState|replaceState|console\.|indexedDB/);
    }
  });
  it('Esc y clic fuera NO cierran la ventana: sin manejo de Escape, sin onCancel/onClose en el fondo, sin <dialog> nativo', () => {
    const src = code('PasswordAdminCreate.tsx');
    expect(src).not.toMatch(/Escape|'Esc'|keyCode\s*===?\s*27/);
    expect(src).not.toMatch(/<dialog|showModal|onCancel=/);
    expect(src).not.toMatch(/backdrop|onMouseDown=|onPointerDown=/i);
  });
  it('el cierre solo ocurre con la casilla marcada y el estado de la temporal se borra al cerrar', () => {
    const src = code('PasswordAdminCreate.tsx');
    expect(src).toMatch(/if \(!acknowledged\) return/);
    expect(src).toMatch(/setCreated\(null\)/);
  });
  it('mensajes solo con StatusBubble: sin role alert/status manual en los archivos nuevos', () => {
    for (const f of NEW_FILES.filter((n) => n.endsWith('.tsx'))) expect(code(f), f).not.toMatch(/role="(alert|status)"/);
  });
  it('el portal reconoce el cambio obligatorio (403 con código) y monta ChangePasswordForm', () => {
    const portal = code('AdminPortal.tsx');
    expect(portal).toContain('ChangePasswordForm');
    expect(portal).toContain("'must-change'");
    expect(code('admin-password-api.ts')).toContain('ERR-ADM21-PASSWORD-CHANGE-REQUIRED');
  });
  it('el panel de administradores incluye el alta con contraseña y los archivos nuevos no importan de web/', () => {
    expect(code('AdministratorsPanel.tsx')).toContain('PasswordAdminCreate');
    for (const f of NEW_FILES) expect(code(f), f).not.toMatch(/from\s+['"][^'"]*(?:\/web\/|react-router|session\.tsx|App\.tsx)/);
  });
});

describe.skipIf(!HAS_CHROMIUM)('T3123 axe WCAG 2.1 A/AA sobre el render de cada vista [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  const temp = (over: Record<string, unknown> = {}): string =>
    renderToStaticMarkup(h(TemporaryPasswordDialog, { username: 'maria.soporte', password: TEMP, acknowledged: false, copyState: 'IDLE', onCopy: noop, onAcknowledge: noop, onClose: noop, ...over } as never));
  const views: Array<[string, () => string]> = [
    ['AdminLoginForm', () => renderToStaticMarkup(h(AdminLoginView, loginProps()))],
    ['AdminLoginForm con errores', () => renderToStaticMarkup(h(AdminLoginView, loginProps({ fieldErrors: { username: 'Escribe tu usuario.', password: 'Escribe tu contraseña.' } })))],
    ['ChangePasswordForm obligatorio', () => renderToStaticMarkup(h(ChangePasswordView, changeProps()))],
    ['ChangePasswordForm voluntario', () => renderToStaticMarkup(h(ChangePasswordView, changeProps({ mode: 'voluntary', fieldErrors: { repeat: 'Las contraseñas no coinciden.' } })))],
    ['PasswordAdminCreate', () => renderToStaticMarkup(h(PasswordAdminCreateView, createProps()))],
    ['PasswordAdminCreate modal de temporal abierto', () => renderToStaticMarkup(h(PasswordAdminCreateView, createProps({ created: { username: 'maria.soporte', temporaryPassword: TEMP } })))],
    ['TemporaryPasswordDialog confirmado', () => temp({ acknowledged: true, copyState: 'COPIED' })],
  ];
  for (const [name, render] of views) {
    it(`${name}: sin violaciones de axe a 320 y 1280 px`, async () => {
      expect(await axeFindings(browser, css, name, render())).toEqual([]);
    }, 60_000);
  }
});
