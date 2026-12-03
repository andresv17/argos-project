/**
 * T2739 (020, Bloque E, AD-20-16, Q20-03 = 1): la barra superior es estatica en movil (se mueve con la pagina) y `lg:sticky` desde 1024 px (T2741); el panel de notificaciones queda
 * anclado al `<header>` por posicionamiento relativo (no depende de `sticky`). La insignia Beta sigue en la barra con su comportamiento (T2715).
 *
 * @implements REQ-RSP20-007
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';

const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ShellHeader, { displayName: 'Ana', pendingRequests: 0, onLogout: () => undefined })));
const headerClass = /<header class="([^"]*)"/.exec(html)?.[1] ?? '';
const tokens = headerClass.split(/\s+/);

describe('T2739 barra superior static en movil y lg:sticky [REQ-RSP20-007]', () => {
  it('[REQ-RSP20-007] sin `sticky` ni `top-3` sueltos: solo lg:sticky lg:top-3', () => {
    expect(tokens).toContain('lg:sticky');
    expect(tokens).toContain('lg:top-3');
    expect(tokens).not.toContain('sticky');
    expect(tokens).not.toContain('top-3');
    expect(tokens).not.toContain('fixed');
  });
  it('[REQ-RSP20-007] en movil el header es relative (contenedor de posicion del panel, sin desplazarse con el scroll)', () => {
    expect(tokens).toContain('relative');
    expect(tokens.some((t) => /^(top|bottom)-/.test(t))).toBe(false);
  });
  it('[REQ-RSP20-007] el panel de notificaciones se ancla con absolute al header, sin depender de sticky', () => {
    const src = readFileSync('src/presentation/web/components/NotificationCenter.tsx', 'utf8');
    expect(src).toContain('absolute inset-x-0 top-full');
    expect(src).not.toMatch(/\bsticky\b/);
    expect(html).not.toMatch(/<div data-notification-center="" class="[^"]*\brelative\b/);
  });
  it('[REQ-RSP20-007] la insignia Beta sigue en la barra, junto al logo y no interactiva (T2715)', () => {
    expect(html).toMatch(/<img src="\/brand\/tipi-logo-horizontal-crema\.svg"[^>]*\/><\/a><span data-testid="beta-badge" role="img"/);
    expect(html.match(/data-testid="beta-badge"/g)).toHaveLength(1);
  });
});
