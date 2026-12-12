/**
 * T3713 (Feature 023, Bloque J, [GH:#113]; REQ-NOV23-001, REQ-NOV23-004, D23-15, EDGE-023-012): `/novedades` y `/novedades/v1-4-0` son publicas (sin sesion, sin `Guard`, junto a `/acerca-de` dentro de `PortalLayout`),
 * listan las 10 versiones mas recientes con la ultima resaltada, abren una version por slug con guion y resuelven una version inexistente con «No encontramos esa version».
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { NovedadEntry } from '../../../src/domain/novedades/novedades.ts';
import { NOVEDADES } from '../../../src/domain/novedades/novedades-content.ts';
import { NovedadesBySession } from '../../../src/presentation/web/pages/NovedadesRoute.tsx';
import { NovedadesView, NOVEDADES_TEXT, resolveNovedadesRoute } from '../../../src/presentation/web/pages/NovedadesPage.tsx';
import { SessionContext, type SessionState } from '../../../src/presentation/web/session.tsx';

const read = (path: string): string => readFileSync(join(process.cwd(), path), 'utf8');
const entry = (version: string, date: string): NovedadEntry => ({ version, date, headline: `Titular ${version}`, summary: `Resumen ${version}`, sections: [{ heading: 'Qué hay de nuevo', items: ['Uno', 'Dos'] }, { heading: 'Por qué te sirve', items: ['Solo uno'] }] });
const MANY: readonly NovedadEntry[] = Array.from({ length: 12 }, (_, i) => entry(`1.${12 - i}.0`, `2026-${String(12 - Math.floor(i / 2)).padStart(2, '0')}-0${(i % 2) + 1}`));
const state = (status: 'ANONYMOUS' | 'AUTHENTICATED'): SessionState => ({ status, user: null, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined, register: async () => null, login: async () => null, chooseGoogleUsername: async () => null, logout: async () => undefined }) as unknown as SessionState;
const at = (path: string, status: 'ANONYMOUS' | 'AUTHENTICATED' = 'ANONYMOUS'): string =>
  renderToStaticMarkup(
    h(MemoryRouter, { initialEntries: [path] }, h(SessionContext.Provider, { value: state(status) }, h(Routes, null, h(Route, { path: '/novedades', element: h(NovedadesBySession) }), h(Route, { path: '/novedades/:slug', element: h(NovedadesBySession) })))),
  );
const view = (slug: string | undefined, entries: readonly NovedadEntry[] = MANY, authenticated = false): string =>
  renderToStaticMarkup(h(MemoryRouter, null, h(NovedadesView, { entries, route: resolveNovedadesRoute(entries, slug), authenticated })));

describe('T3713 resolucion de la ruta (decision 3: subruta con guion; decision 7: version inexistente)', () => {
  it('sin parametro es la lista; v1-12-0 resuelve con su vecina anterior y sin siguiente', () => {
    expect(resolveNovedadesRoute(MANY, undefined)).toEqual({ kind: 'list' });
    const route = resolveNovedadesRoute(MANY, 'v1-12-0');
    expect(route.kind === 'version' && route.entry.version).toBe('1.12.0');
    expect(route.kind === 'version' && route.newer).toBeNull();
    expect(route.kind === 'version' && route.older?.version).toBe('1.11.0');
  });
  it('la version 10 es la ultima visible; la 11 queda fuera del tope y no existe en la URL', () => {
    expect(resolveNovedadesRoute(MANY, 'v1-3-0').kind).toBe('version');
    expect(resolveNovedadesRoute(MANY, 'v1-2-0').kind).toBe('not-found');
    const last = resolveNovedadesRoute(MANY, 'v1-3-0');
    expect(last.kind === 'version' && last.older).toBeNull();
  });
  it('un slug con punto, sin v, desconocido o malformado es «no encontrada» sin lanzar', () => {
    for (const bad of ['1.4.0', '1-4-0', 'v1.4.0', 'v9-9-9', 'v1-4', '..', '%00', 'x'.repeat(500)]) expect(resolveNovedadesRoute(MANY, bad).kind, bad).toBe('not-found');
  });
});

describe('T3713 vistas (REQ-NOV23-001, REQ-NOV23-004)', () => {
  it('lista: un h1, solo las 10 mas recientes, la ultima resaltada con su etiqueta y enlace por slug con guion', () => {
    const html = view(undefined);
    expect((html.match(/<h1[ >]/g) ?? []).length).toBe(1);
    expect((html.match(/<li /g) ?? []).length).toBe(10);
    expect(html).toContain('href="/novedades/v1-12-0"');
    expect(html).toContain('href="/novedades/v1-3-0"');
    expect(html).not.toContain('v1-2-0');
    expect((html.match(new RegExp(NOVEDADES_TEXT.latestTag, 'g')) ?? []).length).toBe(1);
    expect(html).toContain('border-2 border-primary');
    expect(html).toContain(`aria-label="${NOVEDADES_TEXT.listLabel}"`);
    expect(html).toContain('<time dateTime="');
  });
  it('la fecha sale con el mes en letras desde el JSON real', () => {
    const html = view(undefined, NOVEDADES);
    expect(html).toContain('9 de diciembre de 2026');
    expect(html).toContain(`Versión ${NOVEDADES[0]!.version}`);
  });
  it('sin formulario ni campo de correo en la pagina publica (D23-26): el alta va a Mi cuenta (sesion) o a iniciar sesion', () => {
    const anon = view(undefined);
    expect(anon).not.toMatch(/<form|<input|<textarea|<button/);
    expect(anon).toContain('href="/login"');
    expect(anon).not.toContain('/cuenta?tab=preferencias');
    expect(view(undefined, MANY, true)).toContain('href="/cuenta?tab=preferencias"');
  });
  it('version abierta: titular como h1, secciones (lista o parrafo), anterior, siguiente y «ver todas»', () => {
    const html = view('v1-8-0');
    expect(html).toContain('<h1');
    expect(html).toContain('Titular 1.8.0');
    expect(html).toContain('<ul');
    expect(html).toContain('Solo uno');
    expect(html).toContain('href="/novedades/v1-7-0"');
    expect(html).toContain('href="/novedades/v1-9-0"');
    expect(html).toContain('href="/novedades"');
    expect(html).not.toContain(NOVEDADES_TEXT.latestTag);
  });
  it('la ultima version lleva la etiqueta y no tiene «siguiente»', () => {
    const html = view('v1-12-0');
    expect(html).toContain(NOVEDADES_TEXT.latestTag);
    expect(html).not.toContain(NOVEDADES_TEXT.newer);
  });
  it('version inexistente: «No encontramos esa version» con enlace a todas, sin revelar mas', () => {
    const html = view('v9-9-9');
    expect(html).toContain('No encontramos esa versión');
    expect(html).toContain('role="status"');
    expect(html).toContain('href="/novedades"');
    expect(html).not.toContain('v9-9-9');
  });
  it('estado vacio amable con un solo h1', () => {
    const html = view(undefined, []);
    expect(html).toContain(NOVEDADES_TEXT.emptyTitle);
    expect(html).toContain('role="status"');
    expect((html.match(/<h1[ >]/g) ?? []).length).toBe(1);
  });
  it('el texto se pinta escapado (nada se inyecta como HTML)', () => {
    const evil: NovedadEntry = { ...entry('1.0.0', '2026-01-01'), headline: '<img src=x onerror=alert(1)>' };
    const html = view(undefined, [evil]);
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img');
  });
});

describe('T3713 rutas (REQ-NOV23-001): publicas, sin sesion', () => {
  it('sin sesion /novedades y /novedades/v1-3-0 pintan la pagina publica con su cabecera y sin pedir login', () => {
    const list = at('/novedades');
    expect(list).toContain(NOVEDADES_TEXT.title);
    expect(list).toContain('href="/login"');
    const one = at(`/novedades/v${NOVEDADES[0]!.version.replace(/\./g, '-')}`);
    expect(one).toContain(NOVEDADES[0]!.headline.slice(0, 20));
    expect(one).toContain('id="main-content"');
    expect(at('/novedades/v9-9-9')).toContain('No encontramos esa versión');
  });
  it('con sesion viva se pinta la variante del portal (sin segunda cabecera publica) y el alta apunta a Mi cuenta', () => {
    const html = at('/novedades', 'AUTHENTICATED');
    expect(html).toContain('Volver a Mascotas');
    expect(html).toContain('href="/cuenta?tab=preferencias"');
    expect(html).not.toContain('id="main-content"');
  });
  it('App.tsx declara las rutas junto a /acerca-de dentro de PortalLayout, sin Guard, y las suma a PORTAL_PATHS', () => {
    const app = read('src/presentation/web/App.tsx');
    const body = app.slice(app.indexOf('export function App(')).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
    expect(body).toMatch(/<Route element=\{<PortalLayout \/>\}>[\s\S]*path="\/acerca-de"[\s\S]*path="\/novedades" element=\{<NovedadesBySession \/>\}[\s\S]*path="\/novedades\/:slug"[\s\S]*<Route path="\*"/);
    expect(app).toMatch(/PORTAL_PATHS[^\n]*'\/novedades', '\/novedades\/:slug'\]/);
    expect(app).not.toMatch(/<Guard[^>]*>\s*<NovedadesBySession/);
  });
  it('la pagina no llama a la API ni lee cookies: sin fetch, sin credenciales (solo contenido empaquetado)', () => {
    const src = read('src/presentation/web/pages/NovedadesPage.tsx') + read('src/presentation/web/pages/NovedadesRoute.tsx');
    expect(src).not.toMatch(/fetch\(|XMLHttpRequest|credentials|dangerouslySetInnerHTML|document\.cookie|\/api\//);
  });
  it('el Dockerfile copia content/ antes del build (la imagen compila el JSON)', () => {
    const docker = read('Dockerfile');
    expect(docker.indexOf('COPY content content')).toBeGreaterThan(-1);
    expect(docker.indexOf('COPY content content')).toBeLessThan(docker.indexOf('./node_modules/.bin/vite build'));
  });
});
