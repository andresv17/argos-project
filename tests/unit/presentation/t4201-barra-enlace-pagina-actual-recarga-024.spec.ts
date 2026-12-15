/**
 * 024 (orden de Neo): pulsar en la barra superior (logo, NavLink, menú de perfil) el enlace de la página actual sube al inicio SIN recargar (sin location.assign);
 * un destino distinto conserva la navegación normal de react-router.
 *
 * @implements REQ-NAV24-003
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSameRoute, reloadIfSameRoute } from '../../../src/presentation/web/reload-at-top.ts';

const ev = (extra: Record<string, unknown> = {}) => ({ preventDefault: vi.fn(), ...extra });

afterEach(() => vi.unstubAllGlobals());

describe('reloadIfSameRoute [REQ-NAV24-003]', () => {
  it('mismo destino: cancela el no-op de react-router y sube arriba sin navegar', () => {
    const assign = vi.fn();
    const scrollTo = vi.fn();
    vi.stubGlobal('window', { history: {}, scrollTo, location: { assign } });
    const e = ev();
    expect(reloadIfSameRoute(e, '/households', { pathname: '/households', search: '' })).toBe(true);
    expect(e.preventDefault).toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(assign).not.toHaveBeenCalled();
  });

  it('el logo en «/» sube al inicio sin recargar', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { history: {}, scrollTo: vi.fn(), location: { assign } });
    const scrollTo = vi.fn();
    vi.stubGlobal('window', { history: {}, scrollTo, location: { assign } });
    expect(reloadIfSameRoute(ev(), '/', { pathname: '/', search: '' })).toBe(true);
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
    expect(assign).not.toHaveBeenCalled();
  });

  it('destino distinto: navegación normal (sin preventDefault ni recarga)', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { history: {}, scrollTo: vi.fn(), location: { assign } });
    const e = ev();
    expect(reloadIfSameRoute(e, '/backup', { pathname: '/households', search: '' })).toBe(false);
    expect(e.preventDefault).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
  });

  it('«/» desde una ficha (/?pet=x) es navegación normal; clic con modificador no se intercepta', () => {
    expect(isSameRoute('/', { pathname: '/', search: '?pet=p1' })).toBe(false);
    const e = ev({ ctrlKey: true });
    expect(reloadIfSameRoute(e, '/', { pathname: '/', search: '' })).toBe(false);
    expect(e.preventDefault).not.toHaveBeenCalled();
  });
});

describe('AppShell cablea la barra [REQ-NAV24-003]', () => {
  const src = readFileSync('src/presentation/web/pages/AppShell.tsx', 'utf8');
  it('logo, los seis NavLink y «Perfil» usan reloadIfSameRoute; el logo conserva referrerPolicy', () => {
    expect(src).toContain('<Link to="/" onClick={same(\'/\')} referrerPolicy="no-referrer"');
    for (const to of ['/', '/solicitudes', '/households', '/backup', '/acerca-de']) expect(src).toContain(`<NavLink to="${to}" onClick={same('${to}')}`);
    expect(src).toContain('<NavLink to={SUGGESTIONS_ROUTE} onClick={same(SUGGESTIONS_ROUTE)}');
    expect(src).toContain("reloadIfSameRoute(event, '/cuenta', location)");
  });
  it('al cambiar de pathname sube al inicio (salvo #ancla); search y pestañas internas no disparan', () => {
    expect(src).toMatch(/const prevPathname = useRef\(pathname\)/);
    expect(src).toMatch(/if \(prevPathname\.current === pathname\) return;/);
    expect(src).toMatch(/if \(hash === ''\) window\.scrollTo\(0, 0\)/);
    expect(src).toMatch(/\[pathname, hash\]/);
  });
});
