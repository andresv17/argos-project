import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppShell } from '../../src/presentation/web/pages/AppShell.tsx';
import { AccountPage } from '../../src/presentation/web/pages/AccountPage.tsx';
import { LoginPage } from '../../src/presentation/web/pages/AuthPages.tsx';
import { LegalLayout } from '../../src/presentation/web/components/LegalLayout.tsx';
import { SessionContext, type SessionState, type UserSelfProfile } from '../../src/presentation/web/session.tsx';

/**
 * T1831 (Feature 013, Bloque C, [GH:#86]): pie global `LegalFooter` en `AppShell`, sección «Legal» en `/cuenta`, retorno «Volver a Tipi» hacia `/` en `LegalLayout`
 * y `/login` sin cambios. Acta de diseño: `.specify/memory/audits/sati-013-bloqueC-2026-11-28.md` (§6). Render estático; consultas acotadas al nav «Legal» y a la sección «Legal».
 *
 * @implements REQ-NAV13-001, REQ-NAV13-002, REQ-NAV13-003, REQ-LEG13-004
 */
const ROOT = join(import.meta.dirname, '..', '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');
const noop = async (): Promise<void> => undefined;
const noopAuth = async (): Promise<null> => null;
const profile = (authMethods: UserSelfProfile['authMethods']): UserSelfProfile =>
  ({ id: 'a0000000-0000-4000-8000-000000000001', username: 'ana', displayName: 'Ana', createdAt: '2026-11-01T00:00:00.000Z', email: 'ana@example.test', preferredLanguage: 'es', timezone: 'America/Bogota', authMethods }) as UserSelfProfile;
const state = (user: UserSelfProfile): SessionState =>
  ({ status: 'AUTHENTICATED', user, idleExpiresAt: null, lastActivityAt: null, api: {} as never, setUser: () => undefined, dropSession: () => undefined, register: noopAuth, login: noopAuth, chooseGoogleUsername: noopAuth, logout: noop }) as SessionState;
const withSession = (user: UserSelfProfile, child: JSX.Element): string => renderToStaticMarkup(h(MemoryRouter, null, h(SessionContext.Provider, { value: state(user) }, child)));

/** Enlaces `<a>` de un fragmento: [href, texto]. */
const links = (html: string): Array<[string, string]> => [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g)].map((m) => [m[1] as string, (m[2] as string).replace(/<[^>]+>/g, '')]);
const LEGAL: Array<[string, string]> = [['/terminos', 'Términos de uso'], ['/privacidad', 'Política de privacidad']];
/** Contenido del `<nav aria-label="Legal">` (within). */
const navLegal = (html: string): string => /<nav aria-label="Legal"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';

describe('T1831 (a) AppShell: pie global LegalFooter (REQ-NAV13-001)', () => {
  const html = withSession(profile({ password: true, google: false }), h(AppShell, null, h('p', null, 'contenido')));
  it('[REQ-NAV13-001][SC-013-004] nav «Legal» con exactamente dos enlaces en orden y con sus href', () => {
    expect(links(navLegal(html))).toEqual(LEGAL);
  });
  it('[REQ-NAV13-001] el pie va dentro de <footer>, después de </main>, y no dentro del nav «Principal»', () => {
    expect(html.indexOf('</main>')).toBeGreaterThan(-1);
    expect(html.indexOf('<nav aria-label="Legal"')).toBeGreaterThan(html.indexOf('</main>'));
    expect(/<footer[^>]*>[\s\S]*<nav aria-label="Legal"/.test(html)).toBe(true);
    const principal = /<nav aria-label="Principal"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
    expect(principal).not.toContain('/terminos');
    expect(principal).not.toContain('/privacidad');
  });
  it('[NFR-013-001] los enlaces llevan min-h-12 (48 px, 017) y foco visible', () => {
    for (const m of navLegal(html).matchAll(/<a [^>]*class="([^"]*)"/g)) {
      expect(m[1]).toContain('min-h-12');
      expect(m[1]).toContain('focus-visible:ring-2');
    }
    expect(navLegal(html)).toContain('flex-wrap');
  });
  it('[REQ-NAV13-001] LegalFooter es un componente puro: sin hooks, sin API ni sesión', () => {
    const src = read('src/presentation/web/components/LegalFooter.tsx');
    expect(src).not.toMatch(/useSession|useState|useEffect|fetch\(|api\./);
    expect(src).toContain('@implements');
  });
});

describe('T1831 (b) AccountPage: sin sección «Legal» desde J4 (REQ-NAV13-002; 017 T2469, REQ-PRF17-004)', () => {
  for (const [name, methods] of [['con contraseña', { password: true, google: false }], ['sin contraseña (Google)', { password: false, google: true }]] as const) {
    it(`[REQ-NAV13-002] ${name}: /cuenta ya no tiene h2 «Legal» ni enlaces legales propios (viven en el pie), un solo h1 «Perfil»`, () => {
      const html = withSession(profile(methods), h(AccountPage));
      expect(html).not.toContain('id="legal-title"');
      // 022 E1 (T3441, `ai-notice-unified.md` §2): «Mi perfil › Inteligencia artificial» lleva el UNICO enlace «Cuánto tiempo se conservan tus datos» (a /privacidad); es la excepcion aprobada.
      expect(links(html).filter(([href, label]) => label !== 'Cuánto tiempo se conservan tus datos' && LEGAL.some(([to]) => to === href || href === '/acerca-de'))).toEqual([]);
      expect((html.match(/<h1[ >]/g) ?? []).length).toBe(1);
      expect(html).toContain('>Perfil</h1>');
    });
  }
  it('[REQ-NAV13-002] el acceso legal de una cuenta autenticada es el pie de AppShell (los dos enlaces, a 48 px) y /cuenta dentro del marco lo muestra una sola vez', () => {
    const html = withSession(profile({ password: true, google: false }), h(AppShell, null, h(AccountPage)));
    expect(links(navLegal(html))).toEqual(LEGAL);
    expect((html.match(/href="\/terminos"/g) ?? []).length).toBe(1);
    expect((html.match(/href="\/privacidad"/g) ?? []).length).toBe(2); // pie + enlace «Cuánto tiempo se conservan tus datos» de Mi perfil (022 E1)
  });
});

describe('T1831 (c) LegalLayout: retorno a «/» (REQ-NAV13-003, REQ-LEG13-004)', () => {
  const html = renderToStaticMarkup(h(MemoryRouter, null, h(LegalLayout, { title: 'Términos de uso de Tipi', updated: 'x', children: h('p', null, 'cuerpo') })));
  it('[REQ-NAV13-003] «Volver a Tipi» y el logo apuntan a «/»; no hay enlaces a /login', () => {
    expect(links(html).filter(([, text]) => text === 'Volver a Tipi')).toEqual([['/', 'Volver a Tipi']]);
    expect(html).not.toContain('href="/login"');
    expect(/<header[^>]*><a [^>]*href="\/"/.test(html)).toBe(true);
  });
  it('[REQ-NAV13-003] un solo h1 y el enlace de retorno con min-h-11', () => {
    expect((html.match(/<h1[ >]/g) ?? []).length).toBe(1);
    expect(/<a [^>]*class="[^"]*min-h-11[^"]*"[^>]*href="\/"[^>]*>(?:<svg.*?<\/svg>)?Volver a Tipi/.test(html) || /<a [^>]*href="\/"[^>]*class="[^"]*min-h-11[^"]*"[^>]*>(?:<svg.*?<\/svg>)?Volver a Tipi/.test(html)).toBe(true);
  });
  it('[REQ-LEG13-004] sin sesión ni API: LegalLayout no importa useSession ni hace fetch', () => {
    const src = read('src/presentation/web/components/LegalLayout.tsx');
    expect(src).not.toMatch(/useSession|fetch\(|api\.ts/);
  });
});

describe('T1831 (d) /login sin cambios (REQ-NAV13-003)', () => {
  it('conserva su propio pie (nav «Información legal» con Privacidad, Términos y Acerca de) y no gana el nav «Legal» del marco', () => {
    const html = renderToStaticMarkup(h(MemoryRouter, { initialEntries: ['/login'] }, h(SessionContext.Provider, { value: { ...state(profile({ password: true, google: false })), status: 'ANONYMOUS', user: null } as SessionState }, h(LoginPage))));
    const own = /<nav aria-label="Información legal"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
    expect(links(own)).toEqual([['/privacidad', 'Privacidad'], ['/terminos', 'Términos'], ['/acerca-de', 'Acerca de']]);
    expect(html).not.toContain('<nav aria-label="Legal"');
    expect(html).not.toContain('Política de privacidad');
    expect((html.match(/<footer/g) ?? []).length).toBe(1);
  });
});
