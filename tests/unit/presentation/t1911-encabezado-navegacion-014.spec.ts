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
import { ShellHeader } from '../../../src/presentation/web/pages/AppShell.tsx';
import * as vm from '../../../src/presentation/web/view-model.ts';

const noop = (): void => undefined;
const header = (path: string, props: Record<string, unknown> = {}): string => {
  const warn = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const out = renderToStaticMarkup(h(MemoryRouter, { initialEntries: [path] }, h(ShellHeader, { displayName: 'Ana Rivas', pendingInvitations: 0, onLogout: noop, ...props } as never)));
  warn.mockRestore();
  return out;
};
const nav = (html: string): string => /<nav aria-label="Principal"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? '';

describe('T1911 pluralización visible (REQ-NAV14-002, Q14-02)', () => {
  it('[REQ-NAV14-002] tipisLabel(0|1|2|11)', () => {
    const tipisLabel = (vm as unknown as { tipisLabel?: (n: number) => string }).tipisLabel;
    expect(typeof tipisLabel).toBe('function');
    expect([0, 1, 2, 11].map((n) => tipisLabel!(n))).toEqual(['0 Tipis', '1 Tipi', '2 Tipis', '11 Tipis']);
  });

  it('[REQ-NAV14-002] el contador visible no contiene «1 Tipis» y usa «1 invitación» / «N invitaciones»', () => {
    const uno = header('/', { householdCount: 1, pendingInvitations: 1 });
    expect(uno).not.toContain('1 Tipis');
    expect(uno).toContain('>1 Tipi<');
    expect(uno).toContain('>1 invitación<');
    const varios = header('/', { householdCount: 2, pendingInvitations: 3 });
    expect(varios).toContain('>2 Tipis<');
    expect(varios).toContain('>3 invitaciones<');
    expect(header('/', { householdCount: 0 })).toContain('>0 Tipis<');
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
    for (const item of ['Mascotas', 'Tipis', 'Respaldo', 'Acerca de']) expect(n).toContain(item);
  });

  it('[INV-NAV14-001] el chip es un enlace a /cuenta con nombre accesible «Perfil de {displayName}», fuera de la nav, y «Cerrar sesión» sigue visible', () => {
    const html = header('/');
    expect(html).toMatch(/<a [^>]*aria-label="Perfil de Ana Rivas"[^>]*href="\/cuenta"|<a [^>]*href="\/cuenta"[^>]*aria-label="Perfil de Ana Rivas"/);
    expect(nav(html)).not.toContain('Perfil de');
    expect(html).toContain('>Ana Rivas<');
    expect(html).toContain('>Cerrar sesión<');
  });

  it('[REQ-NAV14-003] aria-current="page" en el chip solo bajo /cuenta', () => {
    const chip = (html: string): string => /<a [^>]*aria-label="Perfil de[^>]*>/.exec(html)?.[0] ?? '';
    expect(chip(header('/cuenta'))).toContain('aria-current="page"');
    expect(chip(header('/'))).not.toContain('aria-current');
  });
});
