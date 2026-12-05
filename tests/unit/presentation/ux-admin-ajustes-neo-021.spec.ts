/**
 * Ajustes de UX/comportamiento de /admin y hogar tras la prueba local de Neo (2026-12-05; GH:#139, #140; REQ-ADM21-003, REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-010, NFR-021-007).
 * Sin cambios de contrato ni de BD. Renderizado estático (sin DOM) y lectura de fuentes para las guardas.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_CHROMIUM, axeFindings, startAxeBrowser } from './axe-admin-021.ts';
import { AdministratorsView, type AdministratorsViewProps } from '../../../src/presentation/admin/AdministratorsPanel.tsx';
import { HouseholdPhotoView, type HouseholdPhotoViewProps } from '../../../src/presentation/web/components/HouseholdPhoto.tsx';
import { probeHouseholdPhoto } from '../../../src/presentation/web/household-photo-thumb.ts';
import { AdminProfileBadge } from '../../../src/presentation/admin/AdminProfileBadge.tsx';
import { navSections, visibleSections } from '../../../src/presentation/admin/admin-sections.ts';
import { AdminImageViewerView } from '../../../src/presentation/admin/AdminImageViewer.tsx';
import { MAX_SCALE, zoomIn, zoomOut } from '../../../src/presentation/admin/image-viewer-view.ts';
import { CurrentPhoto, ProfilePanelView } from '../../../src/presentation/admin/ProfilePanel.tsx';
import { PROFILE_TABS, nextProfileTab, profileTabOfField } from '../../../src/presentation/admin/profile-panel-view.ts';
import type { OwnProfile } from '../../../src/presentation/admin/profile-view.ts';
import { PasswordAdminListView } from '../../../src/presentation/admin/PasswordAdminList.tsx';
import type { DelegateView, SelfView } from '../../../src/presentation/admin/administrators-view.ts';
import type { PasswordAdminRow } from '../../../src/presentation/admin/admin-password-api.ts';

const noop = (): void => undefined;
const OWN: OwnProfile = { displayName: 'Ana Pérez', email: 'ana@example.com', role: 'OPERATOR', isRoot: false, avatarVersion: null, preferences: { language: 'es', timeZone: null, notifyPendingRegistrations: true, notifyOpenDisputes: false }, authMethods: { google: true, password: true } };
const profilePanelProps = (over: Record<string, unknown> = {}): Parameters<typeof ProfilePanelView>[0] =>
  ({
    state: 'READY', profile: OWN, draft: { displayName: 'Ana Pérez', timeZone: '', notifyPendingRegistrations: true, notifyOpenDisputes: false }, fieldErrors: {}, busy: false, notice: null, revokeBusy: false, revokeNotice: null,
    photo: h('div', { id: 'photo-slot' }), password: h('div', { id: 'password-slot' }), onDraft: noop, onSave: noop, onRetry: noop, onRevoke: noop, ...over,
  }) as never;
const id = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('Ajuste 1: insignia «Activa» / «Inactiva» en cada cuenta de administrador', () => {
  const ROOT: SelfView = { delegateId: id(900), role: 'SUPER_ADMIN', isRoot: true };
  const row = (n: number, over: Partial<DelegateView> = {}): DelegateView => ({
    delegateId: id(n), email: `persona${n}@example.com`, role: 'SUPPORT', status: 'ACTIVE', isAnchored: true, invitedAt: null, invitedExpiresAt: null,
    anchoredAt: '2026-11-20T10:00:00.000Z', disabledAt: null, createdAt: '2026-11-19T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z', etag: `"etag-${String(n).padStart(8, '0')}"`, ...over,
  });
  const props = (items: readonly DelegateView[]): AdministratorsViewProps => ({
    self: ROOT, items, activeCount: 2, activeLimit: 20, nowMs: Date.parse('2026-11-25T12:00:00.000Z'), listState: 'ready', message: null, busy: false, confirming: null,
    form: { email: '', emailConfirmation: '', role: 'SUPPORT' }, roleDraft: {}, onForm: noop, onInvite: noop, onDraft: noop, onAction: noop, onConfirm: noop, onCancel: noop, onRetry: noop,
  });
  const badges = (html: string): string[] => [...html.matchAll(/data-testid="account-badge"[^>]*>([^<]+)</g)].map((m) => m[1] ?? '');

  it('[REQ-ADM21-003] delegados: activo = «Activa»; desactivado e invitado aún sin activar = «Inactiva»', () => {
    const html = renderToStaticMarkup(
      h(AdministratorsView, props([row(1), row(2, { status: 'DISABLED', disabledAt: '2026-11-21T10:00:00.000Z' }), row(3, { status: 'INVITED', isAnchored: false, anchoredAt: null, invitedAt: '2026-11-24T10:00:00.000Z', invitedExpiresAt: '2026-11-27T10:00:00.000Z' })])),
    );
    expect(badges(html)).toEqual(['Activa', 'Inactiva', 'Inactiva']);
  });
  it('[REQ-ADM21-010] cuentas con contraseña: «Activa» / «Inactiva» en lugar de Activo / Desactivado', () => {
    const items: readonly PasswordAdminRow[] = [
      { accountId: id(11), username: 'ana.soporte', role: 'SUPPORT', status: 'ACTIVE', mustChangePassword: false, createdAt: '2026-12-01T10:00:00.000Z' },
      { accountId: id(12), username: 'beto.ops', role: 'OPERATOR', status: 'DISABLED', mustChangePassword: false, createdAt: '2026-12-02T10:00:00.000Z' },
    ];
    const html = renderToStaticMarkup(h(PasswordAdminListView, { items, selfId: null, confirmingId: null, busy: false, failure: null, done: null, onDisable: noop, onConfirm: noop, onCancel: noop, onReactivate: noop } as never));
    expect(badges(html)).toEqual(['Activa', 'Inactiva']);
    expect(html).not.toMatch(/>Activo<|>Desactivado</);
  });
  describe.skipIf(!HAS_CHROMIUM)('axe WCAG 2.1 A/AA [NFR-021-007]', () => {
    let browser: Browser;
    let css = '';
    beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
    afterAll(async () => browser?.close());
    it('lista de delegados con insignias: sin violaciones a 320 y 1280 px', async () => {
      const html = renderToStaticMarkup(h(AdministratorsView, props([row(1), row(2, { status: 'DISABLED', disabledAt: '2026-11-21T10:00:00.000Z' })])));
      expect(await axeFindings(browser, css, 'Administradores con insignias', html)).toEqual([]);
    }, 60_000);
    it('lista de cuentas con contraseña con insignias: sin violaciones a 320 y 1280 px', async () => {
      const items: readonly PasswordAdminRow[] = [
        { accountId: id(11), username: 'ana.soporte', role: 'SUPPORT', status: 'ACTIVE', mustChangePassword: false, createdAt: '2026-12-01T10:00:00.000Z' },
        { accountId: id(12), username: 'beto.ops', role: 'OPERATOR', status: 'DISABLED', mustChangePassword: false, createdAt: '2026-12-02T10:00:00.000Z' },
      ];
      const html = renderToStaticMarkup(h(PasswordAdminListView, { items, selfId: null, confirmingId: null, busy: false, failure: null, done: null, onDisable: noop, onConfirm: noop, onCancel: noop, onReactivate: noop } as never));
      expect(await axeFindings(browser, css, 'Cuentas con contraseña con insignias', html)).toEqual([]);
    }, 60_000);
  });

  it('[NFR-021-007] la insignia se distingue por texto (no solo por color)', () => {
    const html = renderToStaticMarkup(h(AdministratorsView, props([row(1)])));
    expect(html).toMatch(/data-testid="account-badge"[^>]*>Activa</);
  });
});

describe('Ajuste 2: «Mi perfil» ya no es pestaña; se abre desde el nombre o el avatar de la cabecera', () => {
  const ME: SelfView = { delegateId: id(1), role: 'OPERATOR', isRoot: false, displayName: 'Laura Gómez' };
  it('[REQ-ADM21-006] la navegación (navSections) no incluye «Mi perfil» para ningún rol, pero la sección sigue siendo válida por URL', () => {
    for (const self of [null, { ...ME, role: 'SUPER_ADMIN' as const }, ME, { ...ME, role: 'SUPPORT' as const }]) {
      expect(navSections(self).map((s) => s.id)).not.toContain('mi-perfil');
      expect(visibleSections(self).map((s) => s.id)).toContain('mi-perfil');
    }
    expect(navSections(ME).map((s) => s.label)).not.toContain('Mi perfil');
  });
  it('[REQ-ADM21-006] el portal alimenta AdminNav con navSections y pasa onOpen/active a AdminProfileBadge', () => {
    const portal = readFileSync('src/presentation/admin/AdminPortal.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(portal).toMatch(/<AdminNav sections=\{navSections\(self\)\}/);
    expect(portal).toMatch(/<AdminProfileBadge\b[^>]*onOpen=/);
  });
  it('[REQ-ADM21-006] la cabecera es un enlace ?tab=mi-perfil con nombre accesible «Mi perfil», avatar y nombre dentro', () => {
    const html = renderToStaticMarkup(h(AdminProfileBadge, { self: ME, onOpen: noop, active: false }));
    expect(html).toMatch(/^<a\b[^>]*href="\?tab=mi-perfil"/);
    expect(html).toContain('Mi perfil');
    expect(html).toContain('Laura Gómez');
    expect(html).toContain('LG');
    expect(html).not.toContain('aria-current');
    expect(html).toMatch(/min-h-12/);
  });
  it('[REQ-ADM21-006] estando en «Mi perfil» el enlace lleva aria-current="page"; sin perfil aún sigue siendo enlace', () => {
    expect(renderToStaticMarkup(h(AdminProfileBadge, { self: ME, onOpen: noop, active: true }))).toContain('aria-current="page"');
    expect(renderToStaticMarkup(h(AdminProfileBadge, { self: null, onOpen: noop, active: false }))).toContain('href="?tab=mi-perfil"');
  });
  it('[REQ-ADM21-006] sin onOpen (otras superficies) sigue siendo un enlace nativo', () => {
    expect(renderToStaticMarkup(h(AdminProfileBadge, { self: ME }))).toContain('href="?tab=mi-perfil"');
  });
});

describe.skipIf(!HAS_CHROMIUM)('Ajuste 2: axe WCAG 2.1 A/AA de la cabecera con el acceso a «Mi perfil» [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  const header = (self: SelfView | null, active: boolean): string =>
    `<main><header class="mx-auto mt-4 w-[calc(100%-2rem)] max-w-7xl rounded-2xl bg-midnight"><div class="flex flex-wrap items-center gap-x-2 gap-y-2 px-2.5 py-3 sm:flex-nowrap sm:gap-x-4 sm:px-6"><span class="ml-auto flex shrink-0 items-center gap-1 sm:gap-3">${renderToStaticMarkup(h(AdminProfileBadge, { self, onOpen: noop, active }))}</span></div></header><h1>Administración</h1></main>`;
  const me: SelfView = { delegateId: id(1), role: 'OPERATOR', isRoot: false, displayName: 'Laura Gómez' };
  for (const [name, html] of [['con nombre', header(me, false)], ['activo en Mi perfil', header(me, true)], ['sin perfil aún', header(null, false)]] as const) {
    it(`cabecera ${name}: sin violaciones a 320 y 1280 px`, async () => {
      expect(await axeFindings(browser, css, `Cabecera ${name}`, html)).toEqual([]);
    }, 60_000);
  }
});

describe('Ajuste 4: «Mi perfil» de /admin usa el mismo selector de zona horaria que el portal web (copia; la guarda T1235 queda intacta)', () => {
  const strip = (file: string): string => readFileSync(file, 'utf8').replace(/^\/\*\*[\s\S]*?\*\/\n/, '');
  const ADM = 'src/presentation/admin';
  const WEB = 'src/presentation/web';
  it('[REQ-ADM21-006] time-zone.ts y time-zone-search.ts de admin son copia literal de los de web (salvo el comentario de cabecera)', () => {
    expect(strip(`${ADM}/time-zone.ts`)).toBe(strip(`${WEB}/time-zone.ts`));
    expect(strip(`${ADM}/time-zone-search.ts`)).toBe(strip(`${WEB}/time-zone-search.ts`));
  });
  it('[REQ-ADM21-006] TimeZoneSelect de admin conserva el comportamiento del de web: combobox ARIA, 60 opciones, flechas, Enter, Esc, chevron y marca de zona por defecto', () => {
    const adminSrc = strip(`${ADM}/TimeZoneSelect.tsx`);
    const webSrc = strip(`${WEB}/components/TimeZoneSelect.tsx`);
    for (const marker of ["role=\"combobox\"", "aria-autocomplete=\"list\"", 'const MAX_VISIBLE = 60', "'ArrowDown'", "'ArrowUp'", "'Enter'", "'Escape'", 'data-tz-chevron', "'Ocultar zonas' : 'Mostrar zonas'", ' · zona por defecto', 'role="listbox"', 'role="option"', 'searchTimeZones(query ?? \'\', browser.zone).slice(0, MAX_VISIBLE)']) {
      expect(webSrc).toContain(marker);
      expect(adminSrc).toContain(marker);
    }
  });
  it('[REQ-ADM21-006] admin no importa de web/ (guarda T1235 intacta) y «Mi perfil» usa el selector', () => {
    for (const f of ['time-zone.ts', 'time-zone-search.ts', 'TimeZoneSelect.tsx', 'ProfilePanel.tsx']) expect(readFileSync(`${ADM}/${f}`, 'utf8')).not.toMatch(/from '\.\.\/web/);
    expect(readFileSync(`${ADM}/ProfilePanel.tsx`, 'utf8')).toContain('<TimeZoneSelect');
  });
  it('[REQ-ADM21-006] el render de «Mi perfil» ofrece un combobox «Zona horaria» (no un texto libre con ejemplo)', () => {
    const html = renderToStaticMarkup(h(ProfilePanelView, profilePanelProps()));
    expect(html).toMatch(/role="combobox"/);
    expect(html).toMatch(/<label[^>]*for="pf-tz"[^>]*>Zona horaria</);
    expect(html).not.toContain('Por ejemplo America/Bogota');
    expect(html).toContain('Mostrar zonas');
  });
  it('[REQ-ADM21-006] sin zona guardada se muestra la del navegador como valor efectivo y se explica que se usa esa', () => {
    const html = renderToStaticMarkup(h(ProfilePanelView, profilePanelProps()));
    expect(html).toContain('la de tu navegador');
  });
  it('[REQ-ADM21-006] con una zona guardada el campo la muestra con su desfase', () => {
    const html = renderToStaticMarkup(h(ProfilePanelView, profilePanelProps({ draft: { displayName: 'Ana', timeZone: 'America/Bogota', notifyPendingRegistrations: true, notifyOpenDisputes: true } })));
    expect(html).toContain('America/Bogota (UTC−5)');
  });
  it('[REQ-ADM21-006] un error de zona se ve con StatusBubble-compatible texto y el campo queda marcado inválido', () => {
    const html = renderToStaticMarkup(h(ProfilePanelView, profilePanelProps({ fieldErrors: { timeZone: 'Elige una zona horaria de la lista.' } })));
    expect(html).toContain('Elige una zona horaria de la lista.');
    expect(html).toMatch(/id="pf-tz"[^>]*aria-invalid="true"/);
  });
  it('[REQ-ADM21-006] la búsqueda de zonas de admin da los mismos resultados que la de web', async () => {
    const a = await import('../../../src/presentation/admin/time-zone-search.ts');
    const w = await import('../../../src/presentation/web/time-zone-search.ts');
    for (const q of ['', 'bogo', 'mexico city', 'madrid', 'zzz']) expect(a.searchTimeZones(q, 'America/Bogota')).toEqual(w.searchTimeZones(q, 'America/Bogota'));
  });
});

describe.skipIf(!HAS_CHROMIUM)('Ajuste 4: axe WCAG 2.1 A/AA de «Mi perfil» con el selector de zona horaria [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  for (const [name, over] of [
    ['sin zona guardada', {}],
    ['con zona guardada', { draft: { displayName: 'Ana', timeZone: 'America/Bogota', notifyPendingRegistrations: true, notifyOpenDisputes: true } }],
    ['con error de zona', { fieldErrors: { timeZone: 'Elige una zona horaria de la lista.' } }],
  ] as const) {
    it(`ProfilePanel ${name}: sin violaciones a 320 y 1280 px`, async () => {
      expect(await axeFindings(browser, css, `ProfilePanel ${name}`, renderToStaticMarkup(h(ProfilePanelView, profilePanelProps(over))))).toEqual([]);
    }, 60_000);
  }
});

describe('Ajuste 3: «Mi perfil» de /admin ordenado como el perfil del portal web (tres grupos, mismos títulos)', () => {
  const html = (over: Record<string, unknown> = {}): string => renderToStaticMarkup(h(ProfilePanelView, profilePanelProps(over)));
  const panelOf = (markup: string, group: string): string => {
    const m = markup.match(new RegExp(`<div[^>]*role="tabpanel"[^>]*id="pf-panel-${group}"[\\s\\S]*?(?=<div[^>]*role="tabpanel"|$)`));
    return m?.[0] ?? '';
  };
  it('[REQ-ADM21-008] lista de pestañas «Secciones del perfil» con los mismos grupos y orden que web: Datos personales y contacto, Seguridad y sesión, Preferencias', () => {
    const markup = html();
    expect(markup).toMatch(/role="tablist"[^>]*aria-label="Secciones del perfil"|aria-label="Secciones del perfil"[^>]*role="tablist"/);
    const tabs = [...markup.matchAll(/<button[^>]*role="tab"[^>]*>([^<]+)</g)].map((m) => m[1]);
    expect(tabs).toEqual(['Datos personales y contacto', 'Seguridad y sesión', 'Preferencias']);
    expect(PROFILE_TABS.map((t) => t.label)).toEqual(tabs);
  });
  it('[REQ-ADM21-008] solo el grupo activo está visible y su pestaña está seleccionada (por defecto «Datos»); los demás paneles van ocultos', () => {
    const markup = html();
    expect(markup).toMatch(/<button[^>]*id="pf-tab-datos"[^>]*aria-selected="true"/);
    expect(markup).toMatch(/<button[^>]*id="pf-tab-seguridad"[^>]*aria-selected="false"/);
    expect(panelOf(markup, 'datos')).not.toMatch(/^<div[^>]*\shidden/);
    expect(panelOf(markup, 'seguridad')).toMatch(/^<div[^>]*\shidden/);
    expect(panelOf(markup, 'preferencias')).toMatch(/^<div[^>]*\shidden/);
    expect(html({ tab: 'seguridad' })).toMatch(/<button[^>]*id="pf-tab-seguridad"[^>]*aria-selected="true"/);
  });
  it('[REQ-ADM21-008] «Datos personales y contacto»: Foto de perfil y Datos de perfil (nombre visible y rol)', () => {
    const p = panelOf(html(), 'datos');
    expect([...p.matchAll(/<h3[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Foto de perfil', 'Datos de perfil']);
    expect(p).toContain('id="photo-slot"');
    expect(p).toContain('Nombre visible');
    expect(p).toContain('Operador');
    expect(p).not.toContain('Zona horaria');
    expect(p).not.toContain('Cerrar mis otras sesiones');
  });
  it('[REQ-ADM21-008] «Seguridad y sesión»: Google vinculado (con el correo), contraseña y sesiones, en ese orden', () => {
    const p = panelOf(html(), 'seguridad');
    expect(p).toContain('Google vinculado');
    expect(p).toContain('ana@example.com');
    expect(p.indexOf('Google vinculado')).toBeLessThan(p.indexOf('id="password-slot"'));
    expect(p.indexOf('id="password-slot"')).toBeLessThan(p.indexOf('Cerrar mis otras sesiones'));
    expect([...p.matchAll(/<h3[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Google vinculado', 'Sesiones']);
    expect(p).not.toContain('Nombre visible');
  });
  it('[EDGE-021-018] sin Google no hay «Google vinculado» ni correo', () => {
    const p = panelOf(html({ profile: { ...OWN, email: null, authMethods: { google: false, password: true } } }), 'seguridad');
    expect(p).not.toContain('Google vinculado');
    expect(p).not.toContain('@');
  });
  it('[REQ-ADM21-008] «Preferencias»: zona horaria, avisos de la campana e idioma', () => {
    const p = panelOf(html(), 'preferencias');
    expect([...p.matchAll(/<h3[^>]*>([^<]+)</g)].map((m) => m[1])).toEqual(['Preferencias']);
    for (const text of ['Zona horaria', 'Avisos de la campana', 'Avisarme de registros pendientes', 'Avisarme de disputas abiertas', 'Idioma']) expect(p).toContain(text);
    expect(p).not.toContain('Nombre visible');
  });
  it('[REQ-ADM21-008] «Guardar cambios» existe en Datos y en Preferencias, asociado al único formulario (atributo form), y no hay formularios anidados', () => {
    const markup = html();
    expect(panelOf(markup, 'datos')).toMatch(/<button[^>]*type="submit"[^>]*form="pf-form"|<button[^>]*form="pf-form"[^>]*type="submit"/);
    expect(panelOf(markup, 'preferencias')).toMatch(/form="pf-form"/);
    expect(panelOf(markup, 'seguridad')).not.toContain('Guardar cambios');
    expect((markup.match(/<form\b/g) ?? []).length).toBe(1);
    expect(markup).toMatch(/<form[^>]*id="pf-form"/);
  });
  it('[NFR-021-007] foco al primer error: el grupo que contiene el campo con error se abre antes de enfocarlo', () => {
    expect(profileTabOfField('pf-name')).toBe('datos');
    expect(profileTabOfField('pf-tz')).toBe('preferencias');
    expect(profileTabOfField(null)).toBeNull();
  });
  it('[NFR-021-007] teclado: flechas, Inicio y Fin recorren las pestañas', () => {
    expect(nextProfileTab('ArrowDown', 'datos')).toBe('seguridad');
    expect(nextProfileTab('ArrowRight', 'preferencias')).toBe('datos');
    expect(nextProfileTab('ArrowUp', 'datos')).toBe('preferencias');
    expect(nextProfileTab('Home', 'preferencias')).toBe('datos');
    expect(nextProfileTab('End', 'datos')).toBe('preferencias');
    expect(nextProfileTab('a', 'datos')).toBeNull();
  });
  it('[NFR-021-007] pestañas de >= 44 px, con tabindex itinerante y paneles enfocables', () => {
    const markup = html();
    for (const tag of markup.match(/<button[^>]*role="tab"[^>]*>/g) ?? []) expect(tag).toMatch(/min-h-12/);
    expect(markup).toMatch(/id="pf-tab-datos"[^>]*tabindex="0"|tabindex="0"[^>]*id="pf-tab-datos"/);
    expect(markup).toMatch(/id="pf-tab-seguridad"[^>]*tabindex="-1"|tabindex="-1"[^>]*id="pf-tab-seguridad"/);
    expect(markup).toMatch(/role="tabpanel"[^>]*aria-labelledby="pf-tab-datos"/);
  });
});

describe.skipIf(!HAS_CHROMIUM)('Ajuste 3: axe WCAG 2.1 A/AA de «Mi perfil» reorganizado [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  for (const tab of ['datos', 'seguridad', 'preferencias'] as const) {
    it(`ProfilePanel en el grupo ${tab}: sin violaciones a 320 y 1280 px`, async () => {
      const markup = renderToStaticMarkup(h(ProfilePanelView, profilePanelProps({ tab, notice: { variant: 'success', text: 'Cambios guardados.' } })));
      expect(await axeFindings(browser, css, `ProfilePanel ${tab}`, markup)).toEqual([]);
    }, 60_000);
  }
});

describe('Ajuste 5: la foto propia de /admin se abre en el visor completo (además de cambiar, reencuadrar o quitar)', () => {
  const viewer = (over: Record<string, unknown> = {}): string =>
    renderToStaticMarkup(h(AdminImageViewerView, { idPrefix: 'v', title: 'Tu foto de perfil', alt: 'Tu foto de perfil', src: '/api/admin/profile/avatar?v=2', status: 'READY', scale: 1, onClose: noop, onRetry: noop, onLoad: noop, onError: noop, onZoom: noop, ...over } as never));
  it('[REQ-ADM21-008] zoom: pasos 1 a 4 sin salirse de los límites', () => {
    expect(zoomIn(1)).toBeGreaterThan(1);
    expect(zoomOut(1)).toBe(1);
    expect(zoomIn(MAX_SCALE)).toBe(MAX_SCALE);
    let s = 1;
    for (let i = 0; i < 20; i++) s = zoomIn(s);
    expect(s).toBe(MAX_SCALE);
    for (let i = 0; i < 20; i++) s = zoomOut(s);
    expect(s).toBe(1);
  });
  it('[REQ-ADM21-008] el visor es un diálogo con nombre, «Cerrar» primero (48 px), la foto completa con su alt y el estado', () => {
    const html = viewer();
    expect(html).toMatch(/<dialog[^>]*aria-labelledby="v-title"/);
    expect(html.indexOf('Cerrar')).toBeLessThan(html.indexOf('<img'));
    expect(html).toMatch(/<button[^>]*min-h-12[^>]*>[\s\S]*?Cerrar/);
    expect(html).toContain('src="/api/admin/profile/avatar?v=2"');
    expect(html).toContain('alt="Tu foto de perfil"');
    expect(html).toContain('id="v-title"');
  });
  it('[REQ-ADM21-008] barra de herramientas con acercar y alejar de >= 44 px; alejar deshabilitado a 1×, acercar a 4×', () => {
    const at1 = viewer();
    expect(at1).toMatch(/role="toolbar"/);
    expect(at1).toMatch(/<button[^>]*aria-label="Alejar"[^>]*disabled=""/);
    expect(at1).not.toMatch(/<button[^>]*aria-label="Acercar"[^>]*disabled=""/);
    expect(viewer({ scale: MAX_SCALE })).toMatch(/<button[^>]*aria-label="Acercar"[^>]*disabled=""/);
    for (const tag of at1.match(/<button[^>]*>/g) ?? []) expect(tag).toMatch(/min-h-12/);
  });
  it('[REQ-ADM21-008] error de carga: StatusBubble de error con «Reintentar» y sin imagen', () => {
    const html = viewer({ status: 'ERROR' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('No se pudo cargar tu foto');
    expect(html).toContain('Reintentar');
    expect(html).not.toContain('<img');
  });
  it('[NFR-021-007] zona desplazable enfocable con nombre (teclado) y sin temporizadores ni blob:', () => {
    expect(viewer()).toMatch(/tabindex="0"[^>]*aria-label="[^"]+"|aria-label="[^"]+"[^>]*tabindex="0"/);
    const src = readFileSync('src/presentation/admin/AdminImageViewer.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/setTimeout|setInterval|blob:|createObjectURL|localStorage|sessionStorage|from '\.\.\/web/);
    expect(src).toContain("addEventListener('cancel'");
    expect(src).toContain('showModal()');
  });
  it('[REQ-ADM21-008] con foto, el círculo es un botón «Ver tu foto de perfil completa»; sin foto no hay botón', () => {
    const withPhoto = renderToStaticMarkup(h(CurrentPhoto, { profile: { ...OWN, avatarVersion: 3 } }));
    expect(withPhoto).toMatch(/<button[^>]*aria-label="Ver tu foto de perfil completa"/);
    expect(withPhoto).toMatch(/<button[^>]*min-h-12/);
    expect(withPhoto).toContain('/api/admin/profile/avatar?v=3');
    expect(withPhoto).toContain('Púlsala para verla completa');
    const none = renderToStaticMarkup(h(CurrentPhoto, { profile: OWN }));
    expect(none).not.toContain('<button');
    expect(none).toContain('Aún no tienes foto');
  });
});

describe.skipIf(!HAS_CHROMIUM)('Ajuste 5: axe WCAG 2.1 A/AA del visor y de la foto propia [NFR-021-007]', () => {
  let browser: Browser;
  let css = '';
  beforeAll(async () => ({ browser, css } = await startAxeBrowser()), 60_000);
  afterAll(async () => browser?.close());
  const view = (over: Record<string, unknown> = {}): string =>
    renderToStaticMarkup(h(AdminImageViewerView, { idPrefix: 'v', title: 'Tu foto de perfil', alt: 'Tu foto de perfil', src: 'data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA=', status: 'READY', scale: 1, onClose: noop, onRetry: noop, onLoad: noop, onError: noop, onZoom: noop, ...over } as never));
  for (const [name, markup] of [
    ['visor con la foto', view()],
    ['visor ampliado', view({ scale: 2 })],
    ['visor con error', view({ status: 'ERROR' })],
    ['foto propia con botón', renderToStaticMarkup(h(CurrentPhoto, { profile: { ...OWN, avatarVersion: 3 } }))],
  ] as const) {
    it(`${name}: sin violaciones a 320 y 1280 px`, async () => {
      expect(await axeFindings(browser, css, name, markup)).toEqual([]);
    }, 60_000);
  }
});

describe('Ajuste 6: sin sección ni editor de «Identificador de persona» en la UI de /admin (el manejo automático sigue en servidor y BD)', () => {
  const ROOT: SelfView = { delegateId: id(900), role: 'SUPER_ADMIN', isRoot: true };
  const delegate: DelegateView = {
    delegateId: id(1), email: 'persona1@example.com', role: 'SUPPORT', status: 'ACTIVE', isAnchored: true, invitedAt: null, invitedExpiresAt: null,
    anchoredAt: '2026-11-20T10:00:00.000Z', disabledAt: null, createdAt: '2026-11-19T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z', etag: '"etag-00000001"',
  };
  const panel = readFileSync('src/presentation/admin/AdministratorsPanel.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  it('[REQ-ADM21-003] la persona raíz no ve «Identificador de persona» (ni propio ni por fila), con y sin filas', () => {
    const props = (items: readonly DelegateView[]): AdministratorsViewProps => ({
      self: ROOT, items, activeCount: 1, activeLimit: 20, nowMs: Date.parse('2026-11-25T12:00:00.000Z'), listState: 'ready', message: null, busy: false, confirming: null,
      form: { email: '', emailConfirmation: '', role: 'SUPPORT' }, roleDraft: {}, onForm: noop, onInvite: noop, onDraft: noop, onAction: noop, onConfirm: noop, onCancel: noop, onRetry: noop,
    });
    for (const items of [[], [delegate]]) {
      const html = renderToStaticMarkup(h(AdministratorsView, props(items)));
      expect(html).not.toMatch(/dentificador de persona|person-id|own-person-id/);
    }
  });
  it('[REQ-ADM21-003] el panel ya no pide ni monta identificadores de persona; el editor desapareció', () => {
    expect(panel).not.toMatch(/PersonIdBlock|PersonIdEditor|listAdministratorPersons|personBlock|ownPersonBlock|PERSON_LIST_FAILED/);
    expect(existsSync('src/presentation/admin/PersonIdEditor.tsx')).toBe(false);
  });
  it('[INV-ADM15-006] el manejo automático sigue intacto: el servidor conserva el endpoint y las vistas de disputas/arbitraje siguen usando el listado', () => {
    expect(readFileSync('src/presentation/admin/DisputesPanel.tsx', 'utf8')).toContain('listAdministratorPersons');
    expect(readFileSync('src/presentation/admin/governance-api.ts', 'utf8')).toContain("'/administrators/persons'");
    expect(existsSync('src/domain/admin/person-id.ts')).toBe(true);
  });
});

describe('Ajuste 7: foto del hogar que ya no existe en el almacenamiento de desarrollo (memoria) tras reiniciar', () => {
  const photoProps = (over: Partial<HouseholdPhotoViewProps>): HouseholdPhotoViewProps => ({
    idPrefix: 'h1', photoState: 'PRESENT', photoSrc: '/x', thumbState: 'IDLE', thumbSrc: null, canUpload: true, chosenName: null, uploading: false, confirmDelete: false, error: null,
    onShowPhoto: noop, onChoose: noop, onUpload: noop, onAskDelete: noop, onConfirmDelete: noop, onCancelDelete: noop, ...over,
  });
  const text = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const res = (status: number): Response => new Response(status === 200 ? 'img' : null, { status });

  it('[REQ-UXM20-003] estado «perdida» (LOST): dice que aún no hay foto cargada, sin «Ya hay una foto guardada» ni «Ver foto» ni «Quitar foto»; permite subir una nueva', () => {
    const html = renderToStaticMarkup(h(HouseholdPhotoView, photoProps({ photoState: 'LOST' })));
    expect(text(html)).toContain('Aún no hay foto cargada');
    expect(text(html)).not.toContain('Ya hay una foto guardada');
    expect(text(html)).not.toContain('ya no está en el almacenamiento');
    expect(text(html)).not.toContain('Sube una nueva');
    expect(html).not.toMatch(/Ver foto|Cargando…|Quitar foto/);
    expect(text(html)).toContain('Subir foto');
    expect(html).toContain('type="file"');
  });
  it('[REQ-UXM20-003] con la foto realmente presente se conserva «Ya hay una foto guardada» y «Ver foto»', () => {
    const html = renderToStaticMarkup(h(HouseholdPhotoView, photoProps({})));
    expect(text(html)).toContain('Ya hay una foto guardada');
    expect(text(html)).toContain('Ver foto');
  });
  it('[REQ-UXM20-003] sondeo: 404 final = GONE; 200 = AVAILABLE; 500, otros y fallo de red = UNKNOWN (no se oculta una foto que pudiera existir)', async () => {
    const calls: Array<[string, RequestInit | undefined]> = [];
    const reply = (r: Response | Error) => (async (url: string, init?: RequestInit) => {
      calls.push([url, init]);
      if (r instanceof Error) throw r;
      return r;
    }) as unknown as typeof fetch;
    expect(await probeHouseholdPhoto('/api/households/x/photo', reply(res(404)))).toBe('GONE');
    expect(await probeHouseholdPhoto('/api/households/x/photo', reply(res(200)))).toBe('AVAILABLE');
    expect(await probeHouseholdPhoto('/api/households/x/photo', reply(res(500)))).toBe('UNKNOWN');
    expect(await probeHouseholdPhoto('/api/households/x/photo', reply(res(403)))).toBe('UNKNOWN');
    expect(await probeHouseholdPhoto('/api/households/x/photo', reply(new TypeError('Failed to fetch')))).toBe('UNKNOWN');
    expect(calls[0]?.[0]).toBe('/api/households/x/photo');
    expect(calls[0]?.[1]?.method).toBe('GET');
    expect(calls[0]?.[1]?.credentials).toBe('same-origin');
  });
  it('[REQ-UXM20-003] el contenedor solo sondea en desarrollo y no toca servidor ni contrato; el mensaje de lectura real fallida se conserva', () => {
    const src = readFileSync('src/presentation/web/components/HouseholdPhoto.tsx', 'utf8');
    expect(src).toMatch(/isDevEnvironment\(\)[\s\S]{0,200}probeHouseholdPhoto\(|probeHouseholdPhoto\([\s\S]{0,200}isDevEnvironment\(\)/);
    expect(src).toContain("setPhotoState('LOST')");
    expect(src).toContain('householdThumbFailureMessage(isDevEnvironment())');
    expect(src).toContain("new SceneApiError('ERR-INTERNAL-UNEXPECTED', 0)");
    expect(src).not.toContain('getHouseholdPhotoBlob');
  });
});
