/**
 * T3151 [TEST] (GH:#139; REQ-ADM21-003, DD-21-08 reabierto por Neo 2026-12-04): el avatar de la cabecera de /admin es el perfil del administrador conectado: foto propia si la hay, si no las
 * iniciales de su nombre (las del rol solo si no hay nombre), y el nombre real con el rol debajo. Sin subida de imagen en /admin.
 */
import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminProfileBadge, profileInitials } from '../../../src/presentation/admin/AdminProfileBadge.tsx';
import { parseSelf } from '../../../src/presentation/admin/administrators-api.ts';

const ID = '11111111-1111-4111-8111-111111111111';
const text = (html: string): string => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

describe('t3091 iniciales del perfil [REQ-ADM21-003]', () => {
  it('dos iniciales del nombre real; una si es una sola palabra; las del rol solo sin nombre', () => {
    expect(profileInitials('Laura Gómez', 'SUPER_ADMIN')).toBe('LG');
    expect(profileInitials('  andrés  felipe  vallejo ', 'OPERATOR')).toBe('AV');
    expect(profileInitials('Neo', 'SUPPORT')).toBe('N');
    expect(profileInitials(null, 'SUPER_ADMIN')).toBe('SA');
    expect(profileInitials(undefined, 'OPERATOR')).toBe('OP');
    expect(profileInitials('   ', 'SUPPORT')).toBe('SO');
  });
});

describe('t3091 parseSelf con perfil [REQ-ADM21-003]', () => {
  it('acepta displayName y avatarVersion opcionales y descarta valores mal formados sin invalidar la sesión', () => {
    expect(parseSelf({ adminId: ID, role: 'OPERATOR', isRoot: false, displayName: 'Laura Gómez', avatarVersion: 3 })).toEqual({ delegateId: ID, role: 'OPERATOR', isRoot: false, displayName: 'Laura Gómez', avatarVersion: 3 });
    expect(parseSelf({ adminId: ID, role: 'OPERATOR', isRoot: false })).toEqual({ delegateId: ID, role: 'OPERATOR', isRoot: false });
    expect(parseSelf({ adminId: ID, role: 'OPERATOR', isRoot: false, displayName: 42, avatarVersion: 'x' })).toEqual({ delegateId: ID, role: 'OPERATOR', isRoot: false });
  });
});

describe('t3091 AdminProfileBadge [REQ-ADM21-003]', () => {
  const badge = (self: Parameters<typeof AdminProfileBadge>[0]['self']): string => renderToStaticMarkup(h(AdminProfileBadge, { self }));
  it('con nombre y sin foto: iniciales del nombre, nombre real y rol debajo', () => {
    const html = badge({ delegateId: ID, role: 'SUPER_ADMIN', isRoot: true, displayName: 'Laura Gómez' });
    expect(html).not.toContain('<img');
    expect(text(html)).toContain('LG');
    expect(text(html)).toContain('Laura Gómez');
    expect(text(html)).toContain('Super-administrador');
    expect(text(html).indexOf('Laura Gómez')).toBeLessThan(text(html).indexOf('Super-administrador'));
    expect(html).not.toContain('>SA<');
  });
  it('con foto propia: imagen decorativa de /api/admin/me/avatar con la versión', () => {
    const html = badge({ delegateId: ID, role: 'OPERATOR', isRoot: false, displayName: 'Laura Gómez', avatarVersion: 4 });
    expect(html).toContain('src="/api/admin/me/avatar?v=4"');
    expect(html).toContain('alt=""');
  });
  it('sin nombre: iniciales y rótulo del rol; sin perfil aún: «AD» sin rol', () => {
    expect(text(badge({ delegateId: ID, role: 'SUPPORT', isRoot: false }))).toContain('SO');
    expect(text(badge({ delegateId: ID, role: 'SUPPORT', isRoot: false }))).toContain('Soporte');
    const loading = badge(null);
    expect(text(loading)).toContain('AD');
    expect(loading).not.toMatch(/Soporte|Operador|Super/);
  });
  it('el portal usa el componente y no ofrece subida de imagen; no importa de web/', () => {
    const portal = readFileSync('src/presentation/admin/AdminPortal.tsx', 'utf8');
    expect(portal).toMatch(/<AdminProfileBadge\b/);
    expect(portal).not.toMatch(/type="file"/);
    expect(readFileSync('src/presentation/admin/AdminProfileBadge.tsx', 'utf8')).not.toMatch(/from '\.\.\/web|type="file"/);
  });
});
