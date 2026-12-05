/**
 * Ajustes de UX/comportamiento de /admin y hogar tras la prueba local de Neo (2026-12-05; GH:#139, #140; REQ-ADM21-003, REQ-ADM21-006, REQ-ADM21-008, REQ-ADM21-010, NFR-021-007).
 * Sin cambios de contrato ni de BD. Renderizado estático (sin DOM) y lectura de fuentes para las guardas.
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HAS_CHROMIUM, axeFindings, startAxeBrowser } from './axe-admin-021.ts';
import { AdministratorsView, type AdministratorsViewProps } from '../../../src/presentation/admin/AdministratorsPanel.tsx';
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
