/**
 * T2733 (020, Bloque E): el logo de Tipi es legible y no se encoge a 320-640 px (contenedor con ancho minimo, `shrink-0`, sin `w-` diminuto).
 * Sin jsdom: renderToStaticMarkup e inspeccion de fuente.
 *
 * @implements REQ-RSP20-001
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { LegalLayout } from '../../../src/presentation/web/components/LegalLayout.tsx';
import { PublicHeader } from '../../../src/presentation/web/components/PublicHeader.tsx';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import { AuthLayout } from '../../../src/presentation/web/pages/AuthPages.tsx';

const noop = (): void => undefined;
const logos = (html: string): string[] => html.match(/<img[^>]*tipi-logo[^>]*>/g) ?? [];

describe('T2733 logo legible en movil [REQ-RSP20-001]', () => {
  it('[REQ-RSP20-001] la barra del portal: logo h-9, ancho minimo y shrink-0 en imagen y enlace', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, onLogout: noop })));
    const [logo] = logos(html);
    expect(logo).toMatch(/class="[^"]*\bh-9\b[^"]*\bmin-w-\[4rem\][^"]*\bshrink-0\b/);
    expect(html).toContain('group flex min-h-11 shrink-0 items-center');
    expect(html).toMatch(/<a[^>]*class="[^"]*\bshrink-0\b[^"]*"[^>]*href="\/"|<a[^>]*href="\/"[^>]*class="[^"]*\bshrink-0\b/);
  });
  it('[REQ-RSP20-001] acceso: logo del pie y de la mitad oscura con ancho minimo y shrink-0', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, {}, h(AuthLayout, { title: 'Entrar', children: h('p', {}, 'x') })));
    const found = logos(html);
    expect(found).toHaveLength(2);
    for (const l of found) expect(l).toMatch(/\bmin-w-\[[\d.]+rem\]/);
    for (const l of found) expect(l).toContain('shrink-0');
    expect(html).toMatch(/data-testid="auth-logo-footer"[^>]*class="[^"]*\bh-10\b/);
  });
  it('[REQ-RSP20-001] cabecera publica y legal: logo sin encoger', () => {
    expect(renderToStaticMarkup(h(PublicHeader, {}))).toMatch(/aria-label="Tipi"[^>]*class="[^"]*\bshrink-0\b|class="[^"]*\bshrink-0\b[^"]*"[^>]*aria-label="Tipi"/);
    const legal = renderToStaticMarkup(h(MemoryRouter, {}, h(LegalLayout, { title: 'T', updated: '2026-01-01', children: h('p', {}, 'x') })));
    expect(logos(legal)[0]).toContain('shrink-0');
  });
  it('[REQ-RSP20-001] ningun logo usa un ancho fijo diminuto (w-N con N < 16)', () => {
    for (const f of ['web/pages/AppShell.tsx', 'web/pages/AuthPages.tsx', 'web/components/LegalLayout.tsx']) {
      const lines = readFileSync(`src/presentation/${f}`, 'utf8').split('\n').filter((l) => l.includes('tipi-logo'));
      for (const l of lines) expect(l).not.toMatch(/className="[^"]*\bw-(?:[1-9]|1[0-5])\b/);
    }
  });
});
