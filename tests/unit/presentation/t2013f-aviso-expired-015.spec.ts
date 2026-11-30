/**
 * T2013-F (015, `[GH:#110]`): el aviso «Tu sesión venció. Vuelve a entrar.» sobrevive a la redirección del Guard.
 * Tras el 401 el núcleo deja `status: ANONYMOUS` + `notice: 'expired'`; el Guard de una ruta protegida redirige a `/login` y esa
 * redirección DEBE llevar `{ reason: 'expired' }` (si no, gana la carrera a NavigationBridge y LoginPage monta sin motivo).
 * `Navigate` se sustituye por una marca que expone sus propiedades (el render al servidor no ejecuta efectos); luego `LoginPage`
 * se monta con el estado capturado y debe mostrar el aviso con `role="status"`.
 *
 * @implements REQ-SES15-002, REQ-SES15-004
 */
import { createElement as h, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>();
  const Navigate = (props: { readonly to: string; readonly state?: unknown }): JSX.Element =>
    h('i', { 'data-navigate': JSON.stringify({ to: props.to, state: props.state ?? null }) }) as JSX.Element;
  return { ...actual, Navigate };
});

const { createWebApi } = await import('../../../src/presentation/web/api.ts');
const { Guard } = await import('../../../src/presentation/web/App.tsx');
const { LoginPage } = await import('../../../src/presentation/web/pages/AuthPages.tsx');
const { SessionContext } = await import('../../../src/presentation/web/session.tsx');

const sessionValue = (notice: 'expired' | null): never =>
  ({ status: 'ANONYMOUS', user: null, idleExpiresAt: null, lastActivityAt: null, api: createWebApi(), notice } as never);

const guardAt = (path: string, notice: 'expired' | null): string =>
  renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(SessionContext.Provider, { value: sessionValue(notice) }, h(Guard, { children: 'privado' as ReactNode }))));

describe('T2013-F aviso de sesión vencida y Guard (REQ-SES15-002)', () => {
  it('[REQ-SES15-002] tras expire() el Guard redirige a /login conservando { reason: "expired" } y /login muestra el aviso con role=status', () => {
    const html = guardAt('/', 'expired');
    const nav = JSON.parse(/data-navigate="([^"]*)"/.exec(html)![1]!.replaceAll('&quot;', '"')) as { to: string; state: { reason?: string } | null };
    expect(nav.to).toBe('/login');
    expect(nav.state).toEqual({ reason: 'expired' });
    const login = renderToStaticMarkup(
      h(MemoryRouter, { initialEntries: [{ pathname: nav.to, state: nav.state }] }, h(SessionContext.Provider, { value: sessionValue('expired') }, h(LoginPage))),
    );
    expect(login).toContain('role="status"');
    expect(login).toContain('Tu sesión venció. Vuelve a entrar.');
  });

  it('sin aviso pendiente la redirección del Guard no lleva estado (acceso anónimo normal)', () => {
    const html = guardAt('/', null);
    expect(html).toContain('&quot;state&quot;:null');
  });
});
