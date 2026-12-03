/**
 * T2735 (020, Bloque E): el menu del perfil y el panel de notificaciones quedan anclados a la derecha y dentro del viewport (320 px).
 * Sin jsdom: renderToStaticMarkup con el menu abierto e inspeccion de clases; el recorrido real a 320 px lo cubre el barrido de T2740.
 *
 * @implements REQ-RSP20-003, EDGE-020-011
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ProfileMenu } from '../../../src/presentation/web/pages/AppShell.tsx';

describe('T2735 menu de perfil y notificaciones dentro del viewport [REQ-RSP20-003]', () => {
  const html = renderToStaticMarkup(h(MemoryRouter, {}, h(ProfileMenu, { displayName: 'Ana', onLogout: () => undefined, defaultOpen: true })));
  const panel = /<div id="profile-menu"[^>]*class="([^"]*)"/.exec(html)?.[1] ?? '';
  it('[REQ-RSP20-003] el panel del perfil va anclado a la derecha del disparador con ancho acotado al viewport', () => {
    expect(panel).toContain('right-0');
    expect(panel).not.toMatch(/\bleft-/);
    expect(panel).toContain('max-w-[calc(100vw-2rem)]');
    expect(html).toContain('>Perfil<');
    expect(html).toContain('>Cerrar sesión<');
  });
  it('[REQ-RSP20-003] el disparador del perfil es el ultimo elemento a la derecha (el contenedor es relative)', () => {
    expect(html).toMatch(/^<div class="relative shrink-0">/);
  });
  it('[EDGE-020-011] el panel de notificaciones ocupa el ancho de la cabecera en movil y se acota al viewport desde sm', () => {
    const src = readFileSync('src/presentation/web/components/NotificationCenter.tsx', 'utf8');
    const panels = src.split('\n').filter((l) => l.includes('absolute inset-x-0 top-full'));
    expect(panels).toHaveLength(2);
    for (const l of panels) {
      expect(l).toContain('sm:max-w-[calc(100vw-2rem)]');
      expect(l).toContain('sm:right-0');
    }
  });
});
