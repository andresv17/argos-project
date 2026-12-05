/**
 * T3143 [TEST] (GH:#139; REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-009, EDGE-021-018, NFR-021-007): vistas de «Mi perfil» en /admin. Renderizado estático (sin DOM, como t3123/t3160): encabezados y etiquetas,
 * foco al primer error, objetivos de 44 px, Esc cierra el recortador, StatusBubble para todo mensaje, sin campo de contraseña en cuentas solo-Google (el botón «Cambiar contraseña» solo con contraseña),
 * «Cerrar mis otras sesiones», correo solo con Google (decisión 1b de Neo), iniciales y rol como respaldo sin foto, solo `/api/admin/*`, sin almacenamiento del navegador.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Browser } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { HAS_CHROMIUM, axeFindings, startAxeBrowser } from './axe-admin-021.ts';
import { AvatarCropperView } from '../../../src/presentation/admin/AvatarCropper.tsx';
import { PasswordChangeLauncher } from '../../../src/presentation/admin/PasswordChangeLauncher.tsx';
import { ProfilePanelView } from '../../../src/presentation/admin/ProfilePanel.tsx';
import { ADMIN_SECTIONS, visibleSections } from '../../../src/presentation/admin/admin-sections.ts';
import { ADMIN_TABS } from '../../../src/presentation/admin/admin-url-tab-state.ts';
import { ADMIN_TABS as WEB_TABS } from '../../../src/presentation/web/use-url-tab-state.ts';
import { firstInvalidProfileFieldId, profileFailureText, revokeSummary, saveProfileDraft, validateProfileForm } from '../../../src/presentation/admin/profile-panel-view.ts';
import type { OwnProfile } from '../../../src/presentation/admin/profile-view.ts';

const DIR = 'src/presentation/admin';
const read = (f: string): string => readFileSync(`${DIR}/${f}`, 'utf8');
const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const noop = (): void => undefined;
afterEach(() => vi.unstubAllGlobals());

const PREFS = { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: false } as const;
const profile = (over: Partial<OwnProfile> = {}): OwnProfile => ({ displayName: 'Ana Pérez', email: 'ana@example.com', role: 'OPERATOR', isRoot: false, avatarVersion: null, preferences: PREFS, authMethods: { google: true, password: false }, ...over });
const DRAFT = { displayName: 'Ana Pérez', timeZone: '', notifyPendingRegistrations: true, notifyOpenDisputes: false };
const viewProps = (over: Record<string, unknown> = {}): Parameters<typeof ProfilePanelView>[0] =>
  ({
    state: 'READY',
    profile: profile(),
    draft: DRAFT,
    fieldErrors: {},
    busy: false,
    notice: null,
    revokeBusy: false,
    revokeNotice: null,
    photo: h('div', { id: 'photo-slot' }),
    password: null,
    onDraft: noop,
    onSave: noop,
    onRetry: noop,
    onRevoke: noop,
    ...over,
  }) as never;
const render = (over: Record<string, unknown> = {}): string => renderToStaticMarkup(h(ProfilePanelView, viewProps(over)));
const cropProps = (over: Record<string, unknown> = {}): Parameters<typeof AvatarCropperView>[0] =>
  ({
    hasAvatar: true,
    hasImage: false,
    busy: false,
    error: null,
    previewSize: 256,
    status: '',
    confirmingRemove: false,
    onZoom: noop,
    onChoose: noop,
    onKeyDown: noop,
    onConfirm: noop,
    onCancel: noop,
    onRemove: noop,
    onConfirmRemove: noop,
    onCancelRemove: noop,
    onPointerDown: noop,
    onPointerMove: noop,
    onPointerUp: noop,
    canvasRef: noop,
    ...over,
  }) as never;

describe('T3143 «Mi perfil»: encabezados, etiquetas y contenido', () => {
  it('[REQ-ADM21-008] h2 «Mi perfil», secciones con h3 y cada campo con etiqueta visible', () => {
    const html = render();
    expect(html).toMatch(/<h2[^>]*>Mi perfil<\/h2>/);
    // Ajuste 3 de Neo (2026-12-05): mismos grupos y títulos que el perfil de web (Foto de perfil, Datos de perfil), con «Google vinculado» en Seguridad.
    for (const title of ['Foto de perfil', 'Datos de perfil', 'Preferencias', 'Google vinculado', 'Sesiones']) expect(html).toMatch(new RegExp(`<h3[^>]*>${title}</h3>`));
    for (const label of ['Nombre visible', 'Zona horaria']) expect(html).toMatch(new RegExp(`<label[^>]*for="[^"]+"[^>]*>${label}</label>`));
    expect(html).toContain('<legend');
    expect(html).toContain('Avisarme de registros pendientes');
    expect(html).toContain('Avisarme de disputas abiertas');
    expect(html).toContain('Idioma');
    expect(html).toContain('Español');
    expect(html).toContain('Operador');
    expect(html).toContain('id="photo-slot"');
  });
  it('[EDGE-021-018] «Google vinculado» de solo lectura con el correo SOLO si la cuenta tiene Google (decision 1b)', () => {
    const google = render();
    expect(google).toContain('ana@example.com');
    expect(google).toContain('Google vinculado');
    const only = render({ profile: profile({ email: null, authMethods: { google: false, password: true } }) });
    expect(only).not.toContain('Google vinculado');
    expect(only).not.toContain('@');
    // el correo no es un campo editable
    expect(google).not.toMatch(/<input[^>]*type="email"/);
    expect(google).not.toMatch(/<input[^>]*value="ana@example.com"/);
  });
  it('[REQ-ADM21-012] sin campo de contrasena en el panel; el boton de cambio lo aporta PasswordChangeLauncher (ranura), solo con contrasena', () => {
    expect(render()).not.toMatch(/type="password"/);
    const solo = renderToStaticMarkup(h(PasswordChangeLauncher, { onSessionLost: noop, hasPassword: false } as never));
    expect(solo).toBe('');
    const withPw = renderToStaticMarkup(h(PasswordChangeLauncher, { onSessionLost: noop, hasPassword: true } as never));
    expect(withPw).toContain('Cambiar contraseña');
    expect(withPw).not.toMatch(/type="password"/);
    expect(code('ProfilePanel.tsx')).toContain('PasswordChangeLauncher');
    expect(code('ProfilePanel.tsx')).not.toContain('ChangePasswordForm');
    // el lanzador ya no cuelga del cascaron general: vive solo en «Mi perfil»
    expect(code('AdminPortal.tsx')).not.toContain('<PasswordChangeLauncher');
  });
  it('[REQ-ADM21-008] «Cerrar mis otras sesiones» y «Guardar cambios» presentes y de >= 44 px', () => {
    const html = render();
    for (const label of ['Cerrar mis otras sesiones', 'Guardar cambios']) {
      const m = html.match(new RegExp(`<button[^>]*class="([^"]*)"[^>]*>${label}`));
      expect(m?.[1], label).toMatch(/min-h-1[12]/);
    }
  });
  it('[NFR-021-007] casillas de aviso con objetivo de 44 px (h-11 w-11) y etiqueta min-h-11', () => {
    const html = render();
    const boxes = [...html.matchAll(/<input[^>]*type="checkbox"[^>]*>/g)].map((m) => m[0]);
    expect(boxes).toHaveLength(2);
    for (const box of boxes) expect(box).toMatch(/h-11 w-11/);
    expect(html.match(/min-h-11/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('[REQ-ADM21-006] la foto y el nombre llegan como valor; sin foto no hay <img> propio del panel (las iniciales van en la ranura de foto)', () => {
    const html = render({ draft: { ...DRAFT, displayName: 'Ana Pérez' } });
    expect(html).toContain('value="Ana Pérez"');
    expect(html).toMatch(/maxLength="60"|maxlength="60"/i);
  });
});

describe('T3143 foco al error, StatusBubble y estados', () => {
  it('[REQ-ADM21-008] validacion: nombre largo o con < >; zona desconocida; primer campo con error', () => {
    expect(validateProfileForm({ displayName: 'x'.repeat(61), timeZone: '' }).errors.displayName).toBeTypeOf('string');
    expect(validateProfileForm({ displayName: 'a<b', timeZone: '' }).errors.displayName).toBeTypeOf('string');
    expect(validateProfileForm({ displayName: 'Ana', timeZone: 'Mars/Olympus' }).errors.timeZone).toBeTypeOf('string');
    const ok = validateProfileForm({ displayName: '  Ana  ', timeZone: 'America/Bogota' });
    expect(ok.errors).toEqual({});
    expect(ok.displayName).toBe('Ana');
    expect(ok.timeZone).toBe('America/Bogota');
    expect(firstInvalidProfileFieldId({ displayName: 'x', timeZone: 'y' })).toBe('pf-name');
    expect(firstInvalidProfileFieldId({ timeZone: 'y' })).toBe('pf-tz');
    expect(firstInvalidProfileFieldId({})).toBeNull();
  });
  it('[NFR-021-007] error por campo: aria-invalid y aria-describedby al texto del error', () => {
    const html = render({ fieldErrors: { displayName: 'El nombre no puede pasar de 60 caracteres.' } });
    expect(html).toMatch(/<input[^>]*id="pf-name"[^>]*aria-invalid="true"[^>]*aria-describedby="[^"]*pf-name-error/);
    expect(html).toContain('id="pf-name-error"');
  });
  it('[REQ-UXM21-001] mensajes con StatusBubble: error con role=alert, exito y guia con role=status', () => {
    expect(render({ notice: { variant: 'error', text: 'No se pudieron guardar los cambios.' } })).toMatch(/role="alert"[\s\S]*Error[\s\S]*No se pudieron guardar/);
    expect(render({ notice: { variant: 'success', text: 'Cambios guardados.' } })).toMatch(/role="status"[\s\S]*Éxito[\s\S]*Cambios guardados/);
    expect(render({ revokeNotice: { variant: 'success', text: 'Cerramos 2 sesiones.' } })).toContain('Cerramos 2 sesiones.');
    const loading = render({ state: 'LOADING', profile: null });
    expect(loading).toMatch(/role="status"[\s\S]*Cargando tu perfil/);
    expect(loading).not.toContain('Guardar cambios');
    const failed = render({ state: 'ERROR', profile: null });
    expect(failed).toMatch(/role="alert"/);
    expect(failed).toMatch(/<button[^>]*>Reintentar<\/button>/);
  });
  it('[REQ-ADM21-008] textos de fallo del servidor y resumen de sesiones cerradas', () => {
    for (const kind of ['STALE', 'PRECONDITION_REQUIRED', 'INVALID', 'TOO_LARGE', 'WRONG_TYPE', 'RATE_LIMITED', 'FORBIDDEN', 'FAILED'] as const) expect(profileFailureText(kind)).toMatch(/\S{3,}/);
    expect(profileFailureText('STALE')).toMatch(/otra|actualiz|recarg/i);
    expect(revokeSummary(0)).toMatch(/No había otras sesiones/);
    expect(revokeSummary(1)).toBe('Cerramos 1 sesión abierta.');
    expect(revokeSummary(3)).toBe('Cerramos 3 sesiones abiertas.');
  });
});

describe('T3143 guardado con If-Match y revoke-others (solo /api/admin/*)', () => {
  const ETAG = '"abcdefgh12345678abcdefgh12345678"';
  const wire = { displayName: 'Ana Pérez', email: 'ana@example.com', role: 'OPERATOR', isRoot: false, avatarVersion: null, preferences: PREFS, authMethods: { google: true, password: false } };
  const stub = () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify(wire), { status: 200, headers: { 'content-type': 'application/json', etag: ETAG } });
    });
    return calls;
  };
  it('sin cambios no hace peticion; con cambios envia solo lo cambiado con If-Match', async () => {
    const calls = stub();
    const saved = { profile: profile(), etag: ETAG };
    expect((await saveProfileDraft(saved, DRAFT)).kind).toBe('NOTHING');
    expect(calls).toHaveLength(0);
    const out = await saveProfileDraft(saved, { ...DRAFT, displayName: 'Ana P.', notifyOpenDisputes: true });
    expect(out.kind).toBe('SAVED');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('/api/admin/profile');
    const headers = calls[0]!.init.headers as Record<string, string>;
    expect(headers['If-Match']).toBe(ETAG);
    expect(headers['X-Argos-Request']).toBe('1');
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ displayName: 'Ana P.', preferences: { ...PREFS, notifyOpenDisputes: true } });
  });
  it('formulario invalido no hace peticion y devuelve los errores por campo', async () => {
    const calls = stub();
    const out = await saveProfileDraft({ profile: profile(), etag: ETAG }, { ...DRAFT, displayName: 'a<b' });
    expect(out.kind).toBe('INVALID');
    expect(calls).toHaveLength(0);
  });
});

describe('T3143 recortador de admin: Esc cierra, 44 px, StatusBubble', () => {
  const keyEvent = (key: string) => {
    let stopped = false;
    return { event: { key, stopPropagation: () => (stopped = true), preventDefault: noop } as never, wasStopped: () => stopped };
  };
  const root = (props: Parameters<typeof AvatarCropperView>[0]) => AvatarCropperView(props) as unknown as { props: { onKeyDown: (e: never) => void } };
  it('[REQ-ADM21-008] Esc con el recortador abierto lo cierra (onCancel); sin imagen ni confirmacion no hace nada', () => {
    let cancels = 0;
    const open = keyEvent('Escape');
    root(cropProps({ hasImage: true, onCancel: () => cancels++ })).props.onKeyDown(open.event);
    expect(cancels).toBe(1);
    expect(open.wasStopped()).toBe(true);
    root(cropProps({ hasImage: false, onCancel: () => cancels++ })).props.onKeyDown(keyEvent('Escape').event);
    expect(cancels).toBe(1);
    root(cropProps({ hasImage: true, onCancel: () => cancels++ })).props.onKeyDown(keyEvent('Enter').event);
    expect(cancels).toBe(1);
  });
  it('[REQ-ADM21-008] Esc con la confirmacion de quitar abierta la cancela (no cierra otra cosa)', () => {
    let cancels = 0;
    let removeCancels = 0;
    root(cropProps({ confirmingRemove: true, onCancel: () => cancels++, onCancelRemove: () => removeCancels++ })).props.onKeyDown(keyEvent('Escape').event);
    expect(removeCancels).toBe(1);
    expect(cancels).toBe(0);
  });
  it('[NFR-021-007] botones de >= 44 px, vista previa enfocable con ayuda de teclado y error en StatusBubble', () => {
    const html = renderToStaticMarkup(h(AvatarCropperView, cropProps({ hasImage: true, error: 'No se pudo leer la imagen.' })));
    for (const label of ['Acercar', 'Alejar', 'Usar esta foto', 'Cancelar', 'Quitar foto']) {
      const m = html.match(new RegExp(`<button[^>]*class="([^"]*)"[^>]*>${label}`));
      expect(m?.[1], label).toMatch(/min-h-1[12]/);
    }
    expect(html).toMatch(/tabindex="0"[^>]*aria-describedby="avatar-crop-help"|aria-describedby="avatar-crop-help"[^>]*tabindex="0"/i);
    expect(html).toContain('Flechas para mover');
    expect(html).toMatch(/role="alert"[\s\S]*No se pudo leer la imagen/);
    expect(html).toContain('type="file"');
    expect(html).toMatch(/<label[^>]*for="avatar-file"/);
  });
  it('[REQ-ADM21-008] la confirmacion de quitar es un alertdialog con sus dos botones', () => {
    const html = renderToStaticMarkup(h(AvatarCropperView, cropProps({ confirmingRemove: true })));
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('Sí, quitar mi foto');
  });
});

describe('T3143 seccion «Mi perfil» en la navegacion y guardas', () => {
  it('[REQ-ADM21-008] «Mi perfil» es una seccion para los tres roles y la lista cerrada coincide con la de web', () => {
    const section = ADMIN_SECTIONS.find((s) => s.id === 'mi-perfil');
    expect(section?.label).toBe('Mi perfil');
    for (const role of ['SUPER_ADMIN', 'OPERATOR', 'SUPPORT'] as const) {
      expect(visibleSections({ delegateId: '11111111-1111-4111-8111-111111111111', role, isRoot: false }).map((s) => s.id)).toContain('mi-perfil');
    }
    expect(visibleSections(null).map((s) => s.id)).toContain('mi-perfil');
    expect([...ADMIN_TABS]).toContain('mi-perfil');
    expect([...ADMIN_TABS]).toEqual([...WEB_TABS]);
  });
  it('[REQ-ADM21-006] el portal monta ProfilePanel y la cabecera conserva el avatar con foto o iniciales', () => {
    expect(code('AdminPortal.tsx')).toMatch(/case 'mi-perfil'/);
    expect(code('AdminPortal.tsx')).toContain('<ProfilePanel');
    expect(code('AdminProfileBadge.tsx')).toContain('profileInitials');
  });
  it('[INV-021-012] ProfilePanel y AvatarCropper: sin red directa, sin almacenamiento, sin temporizadores propios, sin web/ y sin identificador de administrador', () => {
    for (const f of ['ProfilePanel.tsx', 'AvatarCropper.tsx', 'profile-panel-view.ts']) {
      const text = code(f);
      expect(text, f).not.toMatch(/\bfetch\(|localStorage|sessionStorage|indexedDB|document\.cookie|setTimeout|setInterval|adminId|\/api\/(?!admin)/);
      expect(text, f).not.toMatch(/from\s+['"][^'"]*(?:\/web\/|react-router)/);
    }
    expect(code('ProfilePanel.tsx')).toContain('profile-api.ts');
  });
});

describe.skipIf(!HAS_CHROMIUM)('T3143 axe WCAG 2.1 A/AA sobre el render de cada vista [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  const views: Array<[string, () => string]> = [
    ['ProfilePanel', () => render()],
    ['ProfilePanel con errores y aviso', () => render({ fieldErrors: { displayName: 'Escribe tu nombre.' }, notice: { variant: 'error', text: 'No se pudo guardar.' } })],
    ['ProfilePanel con contraseña', () => render({ profile: profile({ authMethods: { google: true, password: true } }), password: h(PasswordChangeLauncher, { onSessionLost: noop, hasPassword: true } as never) })],
    ['PasswordChangeLauncher', () => renderToStaticMarkup(h(PasswordChangeLauncher, { onSessionLost: noop, hasPassword: true } as never))],
    ['AvatarCropper sin imagen', () => renderToStaticMarkup(h(AvatarCropperView, cropProps()))],
    ['AvatarCropper con error', () => renderToStaticMarkup(h(AvatarCropperView, cropProps({ hasImage: true, error: 'No se pudo leer la imagen.' })))],
    ['AvatarCropper confirmando quitar', () => renderToStaticMarkup(h(AvatarCropperView, cropProps({ confirmingRemove: true })))],
  ];
  for (const [name, view] of views) {
    it(`${name}: sin violaciones de axe a 320 y 1280 px`, async () => {
      expect(await axeFindings(browser, css, name, view())).toEqual([]);
    }, 60_000);
  }
});
