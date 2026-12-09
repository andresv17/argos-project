/**
 * T1911 [US-014-A, Bloque A, #115] encabezado y navegación: pluralización de contadores, marco de autenticación sin «Pet Health Tracker»,
 * barra principal sin «Perfil» y chip de usuario como enlace a `/cuenta` (acta /sati 014-bloqueA).
 *
 * @implements REQ-NAV14-001, REQ-NAV14-002, REQ-NAV14-003, INV-NAV14-001
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthLayout } from '../../../src/presentation/web/pages/AuthPages.tsx';
import { ProfileMenu, ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import * as vm from '../../../src/presentation/web/view-model.ts';

const noop = (): void => undefined;
const header = (path: string, props: Record<string, unknown> = {}): string => {
  const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const out = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(ShellHeader, { displayName: 'Ana Rivas', pendingRequests: 0, onLogout: noop, ...props } as never)));
  warn.mockRestore();
  return out;
};
const nav = (html: string): string => /<nav aria-label="Principal"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';

describe('T1911 pluralización visible (REQ-NAV14-002, Q14-02)', () => {
  it('[REQ-NAV14-002] tipisLabel(0|1|2|11)', () => {
    const tipisLabel = (vm as unknown as { tipisLabel?: (n: number) => string }).tipisLabel;
    expect(typeof tipisLabel).toBe('function');
    expect([0, 1, 2, 11].map((n) => tipisLabel!(n))).toEqual(['0 Manadas', '1 Manada', '2 Manadas', '11 Manadas']);
  });

  it('[REQ-NAV14-002] el contador visible no contiene «1 Manadas»; las invitaciones pendientes ya no cuelgan de «Manadas» sino de la insignia «Solicitudes» (016, T2212)', () => {
    const uno = header('/', { householdCount: 1, pendingRequests: 1 });
    expect(uno).not.toContain('1 Manadas');
    expect(uno).toContain('>1 Manada<');
    expect(uno).toContain('data-pending-requests="1"');
    expect(uno).toContain('>1 pendiente<');
    expect(uno).not.toContain('data-pending-invitations');
    const varios = header('/', { householdCount: 2, pendingRequests: 3 });
    expect(varios).toContain('>2 Manadas<');
    expect(varios).toContain('>3 pendientes<');
    expect(header('/', { householdCount: 0 })).toContain('>0 Manadas<');
  });
});

describe('T1911 marco de autenticación (REQ-NAV14-001)', () => {
  it('[REQ-NAV14-001] AuthLayout no contiene «Pet Health Tracker» y conserva el h1 con la marca', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AuthLayout, { title: 'Entrar', children: [h('p', { key: 'a' }, 'x')] })));
    expect(html).not.toContain('Pet Health Tracker');
    expect(html).toMatch(/<h1[^>]*>[\s\S]*tipi[\s\S]*<\/h1>/);
  });
});

describe('T1911 barra principal y chip de usuario (REQ-NAV14-003, INV-NAV14-001)', () => {
  it('[REQ-NAV14-003] la nav «Principal» no contiene «Perfil» ni /cuenta y conserva los demás ítems', () => {
    const n = nav(header('/'));
    expect(n).not.toContain('Perfil');
    expect(n).not.toContain('/cuenta');
    for (const item of ['Mascotas', 'Solicitudes', 'Manadas', 'Respaldo', 'Acerca de']) expect(n).toContain(item);
  });

  // 019 (T2613, D19-01 = a): el chip pasó a ser el disparador de un menú de perfil (botón con chevron); «Perfil» (/cuenta) y «Cerrar sesión» viven en el panel.
  const menuOpen = (path: string): string => {
    const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const out = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(ProfileMenu, { displayName: 'Ana Rivas', onLogout: noop, defaultOpen: true })));
    warn.mockRestore();
    return out;
  };

  it('[INV-NAV14-001] el disparador del menú de perfil tiene nombre accesible «Perfil de {displayName}», está fuera de la nav y el panel ofrece «Perfil» (/cuenta) y «Cerrar sesión»', () => {
    const html = header('/');
    const trigger = /<button [^>]*aria-label="Perfil de Ana Rivas"[^>]*>/.exec(html)?.[0] ?? '';
    expect(trigger).toContain('aria-haspopup="menu"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(nav(html)).not.toContain('Perfil de');
    expect(html).toContain('>Ana Rivas<');
    expect(html).not.toContain('>Cerrar sesión<');
    const open = menuOpen('/');
    expect(open).toMatch(/<a [^>]*href="\/cuenta"[^>]*role="menuitem"|<a [^>]*role="menuitem"[^>]*href="\/cuenta"/);
    expect(open).toContain('>Perfil<');
    expect(open).toContain('>Cerrar sesión<');
  });

  it('[REQ-NAV14-003] aria-current="page" en el ítem «Perfil» solo bajo /cuenta', () => {
    const item = (html: string): string => /<a [^>]*href="\/cuenta"[^>]*>/.exec(html)?.[0] ?? '';
    expect(item(menuOpen('/cuenta'))).toContain('aria-current="page"');
    expect(item(menuOpen('/'))).not.toContain('aria-current');
  });
});
