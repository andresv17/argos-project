/**
 * T3031 [TEST] (GH:#138; REQ-PER21-006; DD-21-13): «Acerca de» dentro de la navegación SPA. Una sola sesión para `/acerca-de` y el resto de la app (sin remontar el proveedor ni
 * volver a pedir `GET /auth/me` al ir y volver, así la cabecera persiste); con sesión el retorno dice «Volver a Mascotas» y sin sesión conserva «Volver a Tipi». Sin cambiar
 * su contenido ni su contrato; sigue pública (EDGE-010-004).
 */
import { readFileSync } from 'node:fs';
import { createElement as h, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { BACK_NAV_CLASS } from '../../../src/presentation/web/components/BackNav.tsx';
import { AboutPage } from '../../../src/presentation/web/pages/AboutPage.tsx';

const read = (p: string): string => readFileSync(p, 'utf8');
const app = read('src/presentation/web/App.tsx');
const body = app.slice(app.indexOf('export function App(')).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');

describe('t3031 una sola sesión para /acerca-de y la app [REQ-PER21-006]', () => {
  it('/acerca-de y el comodín cuelgan de la MISMA ruta de diseño con SessionProvider (no se remonta al ir y volver)', () => {
    expect(body.match(/<SessionProvider\b/g)?.length).toBe(1);
    const layout = body.indexOf('<Route element={<SessionLayout');
    const about = body.indexOf('path="/acerca-de"');
    const wildcard = body.indexOf('path="*"');
    expect(layout).toBeGreaterThan(-1);
    expect([layout < about, about < wildcard]).toEqual([true, true]);
    expect(body.slice(layout)).toContain('</Route>');
  });
  it('la ruta de /acerca-de no usa Guard (sigue pública) y las demás públicas siguen antes de la sesión', () => {
    const line = body.split('\n').find((l) => l.includes('path="/acerca-de"')) ?? '';
    expect(line).not.toMatch(/Guard/);
    for (const route of ['/shared/:token', '/privacidad', '/terminos', '/e/:token']) expect(body.indexOf(`path="${route}"`), route).toBeLessThan(body.indexOf('<SessionProvider'));
  });
  it('los enlaces a «Acerca de» navegan por el enrutador (sin recarga completa)', () => {
    expect(read('src/presentation/web/pages/AppShell.tsx')).toMatch(/<NavLink to="\/acerca-de"/);
    expect(read('src/presentation/web/pages/AuthPages.tsx')).toMatch(/<Link to="\/acerca-de"/);
    expect(read('src/presentation/web/pages/AppShell.tsx')).not.toMatch(/href="\/acerca-de"|location\.(href|assign|replace)/);
  });
});

describe('t3031 enlace de retorno unificado [REQ-PER21-006]', () => {
  it('con sesión (variante portal) el retorno es «Volver a Mascotas» hacia /', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AboutPage as ComponentType<{ readonly variant: 'portal' }>, { variant: 'portal' })));
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>[\s\S]*?Volver a Mascotas/);
  });
  it('sin sesión (variante pública) conserva «Volver a Tipi» hacia /login y no ofrece «Volver a Mascotas»', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AboutPage)));
    expect(html).toMatch(/<a [^>]*href="\/login"[^>]*>[\s\S]*?Volver a Tipi/);
    expect(html).not.toContain('Volver a Mascotas');
  });
  it('el enlace de Acerca de ocupa la MISMA posición que en las demás páginas: hijo directo del contenedor a todo el ancho, fuera de la columna max-w-3xl y sin estilos propios', () => {
    const src = read('src/presentation/web/pages/AboutPage.tsx');
    const fn = src.slice(src.indexOf('export function AboutPage('));
    const html = renderToStaticMarkup(h(MemoryRouter, null, h(AboutPage as ComponentType<{ readonly variant: 'portal' }>, { variant: 'portal' })));
    // el primer hijo del contenedor raíz es el enlace, antes de la columna centrada
    expect(html).toMatch(/^<div lang="es" class="grid min-w-0 gap-4"><a [^>]*href="\/"/);
    expect(html.indexOf('Volver a Mascotas')).toBeLessThan(html.indexOf('max-w-3xl'));
    // misma clase de posición que BackNav (único componente), sin envoltorio ni clases propias
    expect(html).toContain(BACK_NAV_CLASS);
    expect(html).not.toContain('mb-4');
    for (const page of ['SolicitudesPage', 'HouseholdsPage', 'AccountPage', 'BackupPage']) expect(read(`src/presentation/web/pages/${page}.tsx`)).toContain('<BackLink to="/">Volver a Mascotas</BackLink>');
    expect(fn).not.toMatch(/<BackLink[^>]*className/);
  });
  it('el contenido y el contrato de «Acerca de» no cambian (misma lectura pública, sin credenciales)', () => {
    const src = read('src/presentation/web/pages/AboutPage.tsx');
    expect(src).toContain("fetch('/api/about'");
    expect(src).toContain("credentials: 'omit'");
  });
});
