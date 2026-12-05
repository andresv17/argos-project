/**
 * Ajustes de UX/comportamiento de /admin y hogar tras la prueba local de Neo (2026-12-05; GH:#139, #140; REQ-ADM21-003, REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-010, NFR-021-007).
 * Sin cambios de contrato ni de BD. Renderizado estático (sin DOM) y lectura de fuentes para las guardas.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_CHROMIUM, axeFindings, startAxeBrowser } from './axe-admin-021.ts';
import { AdministratorsView, type AdministratorsViewProps } from '../../../src/presentation/admin/AdministratorsPanel.tsx';
import { AdminProfileBadge } from '../../../src/presentation/admin/AdminProfileBadge.tsx';
import { navSections, visibleSections } from '../../../src/presentation/admin/admin-sections.ts';
import { PasswordAdminListView } from '../../../src/presentation/admin/PasswordAdminList.tsx';
import type { DelegateView, SelfView } from '../../../src/presentation/admin/administrators-view.ts';
import type { PasswordAdminRow } from '../../../src/presentation/admin/admin-password-api.ts';

const noop = (): void => undefined;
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
