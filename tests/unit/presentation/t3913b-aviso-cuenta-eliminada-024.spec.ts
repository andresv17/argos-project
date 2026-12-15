/**
 * 024, HUM de Neo (Bloque A, T3912): al completar la eliminación de la cuenta, /login muestra un aviso claro de confirmación en vez de redirigir en silencio.
 * El motivo viaja como estado de navegación en memoria (`{ reason: 'deleted' }`), sin identidad.
 *
 * @implements REQ-CTA24-001
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { createWebApi } from '../../../src/presentation/web/api.ts';
import { LoginPage } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { SessionContext } from '../../../src/presentation/web/session.tsx';

const session = { status: 'ANONYMOUS', user: null, idleExpiresAt: null, lastActivityAt: null, api: createWebApi(), notice: null } as never;
const login = (state: unknown): string => renderToStaticMarkup(h(MemoryRouter, { initialEntries: [{ pathname: '/login', state }] }, h(SessionContext.Provider, { value: session }, h(LoginPage))));

describe('aviso de cuenta eliminada en /login (HUM 024)', () => {
  it('con { reason: "deleted" } muestra el aviso con role="status" confirmando que la cuenta fue eliminada', () => {
    const markup = login({ reason: 'deleted' });
    expect(markup).toContain('role="status"');
    expect(markup).toContain('Tu cuenta fue eliminada.');
  });

  it('sin motivo no muestra el aviso', () => {
    expect(login(null)).not.toContain('Tu cuenta fue eliminada.');
  });
});
