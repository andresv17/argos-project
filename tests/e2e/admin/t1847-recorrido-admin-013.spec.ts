import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * T1847 (Feature 013, Bloque D, `[GH:#84]`): recorrido de `/admin` por rol (SUPER_ADMIN, SUPPORT) en Chromium. La sesión de administración y la API se simulan en el navegador (mismo método
 * que T1250: no hay Google real aquí); el rol sale de `GET /api/admin/me`. La autorización del servidor la cubre T1846. Lo que se prueba es la UI: secciones visibles, hash, foco, red y reflow.
 * @implements REQ-ADM13-001, REQ-ADM13-002, REQ-ADM13-003, REQ-ADM13-004, EDGE-013-002; SC-013-005, NFR-013-002
 */
const EVIDENCE = process.env['T1847_EVIDENCE'] ?? '/tmp/t1847-red-hash-forzado.txt';
const SESSION = { authenticated: true, adminId: 'adm-opaque-7f3a', expiresAt: '2030-01-01T00:30:00Z', idleExpiresAt: '2030-01-01T00:10:00Z' };
const ABOUT = { bodyMarkdown: 'Texto', photoUrl: null, photoAlt: '', updatedAt: null, version: 1, etag: '"1"' };
const ALL = ['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de'];
const SUPPORT_ONLY = ['Solicitudes', 'Visitas y QR', 'Sugerencias', 'Términos y privacidad'];

async function fakeAdmin(page: Page, role: 'SUPER_ADMIN' | 'SUPPORT'): Promise<string[]> {
  const urls: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith('/api/')) urls.push(`${r.method()} ${u.pathname}${u.search}`);
  });
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/admin/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/admin/session') return route.fulfill(json(SESSION));
    if (path === '/api/admin/me') return route.fulfill(json({ adminId: '00000000-0000-4000-8000-000000000001', role, isRoot: role === 'SUPER_ADMIN' }));
    if (path === '/api/admin/pending-count') return route.fulfill(json({ pending: 0, warning: false }));
    if (path === '/api/admin/about') return route.fulfill(json(ABOUT));
    return route.fulfill(json({ items: [], nextCursor: null }));
  });
  return urls;
}

const nav = (page: Page) => page.getByRole('navigation', { name: 'Secciones de administración' });
const linkNames = async (page: Page) => nav(page).getByRole('link').allTextContents();

test('[REQ-ADM13-002] SUPER_ADMIN: 6 secciones, hash, aria-current, una montada, Sugerencias sin red, legal con enlaces, foco al h2', async ({ page }) => {
  const urls = await fakeAdmin(page, 'SUPER_ADMIN');
  await page.goto('/admin');
  await expect(nav(page)).toBeVisible();
  await expect.poll(() => linkNames(page)).toEqual(ALL.map((n) => n));
  expect((await linkNames(page)).map((t) => t.trim())).toEqual(ALL);
  // carga inicial: primera sección, sin foco forzado en el h2
  await expect(page.getByRole('heading', { level: 2, name: 'Solicitudes de registro' })).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('H2');
  await expect(nav(page).getByRole('link', { name: 'Solicitudes' })).toHaveAttribute('aria-current', 'page');
  const hrefs = await nav(page).getByRole('link').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
  // 017 (T2322, D-2): los enlaces son `?tab=<id>` (antes `#<id>`).
  expect(hrefs.every((h) => h !== null && /^\?tab=[a-z-]+$/.test(h))).toBe(true);
  console.log('HREFS', JSON.stringify(hrefs));

  const sections = [
    ['Parámetros', 'Parámetros de escena'],
    ['Perfiles y roles', null],
    ['Sugerencias', 'Sugerencias'],
    ['Términos y privacidad', 'Términos y privacidad'],
    ['Acerca de', null],
  ] as const;
  for (const [label] of sections) {
    const before = urls.length;
    await nav(page).getByRole('link', { name: label }).click();
    await expect(nav(page).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    expect(await nav(page).locator('[aria-current="page"]').count()).toBe(1);
    expect(await page.locator('[id^="admin-section-"]').count(), `solo una sección montada (${label})`).toBe(1);
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName), `foco en h2 (${label})`).toBe('H2');
    console.log('SECCION', label, new URL(page.url()).search, 'peticiones nuevas:', urls.slice(before).join(' ; ') || '(ninguna)');
    if (label === 'Sugerencias') {
      await page.waitForTimeout(500);
      expect(urls.slice(before), 'Sugerencias sin red').toEqual([]);
      await expect(page.getByText('Aún no hay bandeja de sugerencias.')).toBeVisible();
    }
    if (label === 'Términos y privacidad') {
      await page.waitForTimeout(500);
      expect(urls.slice(before), 'Legal sin red').toEqual([]);
      for (const [name, href] of [['Abrir Términos de uso', '/terminos'], ['Abrir Política de privacidad', '/privacidad']] as const) {
        const a = page.getByRole('link', { name });
        await expect(a).toHaveAttribute('href', href);
        await expect(a).toHaveAttribute('target', '_blank');
        expect(await a.getAttribute('rel')).toContain('noopener');
      }
    }
  }
  // R4 (borrador): campo de Perfiles, cambiar y volver
});

test('[REQ-ADM13-002] SUPPORT: solo 3 secciones y Solicitudes sin Disputas', async ({ page }) => {
  const urls = await fakeAdmin(page, 'SUPPORT');
  await page.goto('/admin');
  await expect(nav(page)).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Solicitudes de registro' })).toBeVisible();
  expect((await linkNames(page)).map((t) => t.trim())).toEqual(SUPPORT_ONLY);
  await expect(page.getByRole('heading', { level: 2, name: /Disputas/ })).toHaveCount(0);
  await page.waitForTimeout(500);
  console.log('SUPPORT red inicial', urls.join(' ; '));
  expect(urls.filter((u) => u.includes('/api/admin/disputes'))).toEqual([]);
});

test('[EDGE-013-002] SUPPORT con hash forzado cae a Solicitudes y no pide rutas prohibidas', async ({ browser }) => {
  const lines: string[] = [];
  const violations: string[] = [];
  const FORBIDDEN = ['/api/admin/administrators', '/api/admin/parameters', '/api/admin/about'];
  // Hash legado (D-2) y `?tab=` directo: ambos valores no autorizados para SUPPORT caen al defecto.
  for (const hash of ['#perfiles', '#parametros', '#acerca-de', '?tab=perfiles', '?tab=parametros', '?tab=acerca-de']) {
    const context = await browser.newContext({ baseURL: process.env['E2E_BASE_URL_T1847'] ?? `http://127.0.0.1:${process.env['E2E_WEB_PORT'] ?? '5173'}`, locale: 'es-CO' });
    const page = await context.newPage();
    const urls = await fakeAdmin(page, 'SUPPORT');
    await page.goto(`/admin${hash}`);
    await expect(page.getByRole('heading', { level: 2, name: 'Solicitudes de registro' })).toBeVisible();
    // 017 (D-4): el valor por defecto se omite de la URL; el valor no autorizado se descarta con `replace` y no queda ni `?tab=` ni hash.
    await expect.poll(() => { const u = new URL(page.url()); return `${u.pathname}|${u.search}|${u.hash}`; }).toBe('/admin||');
    await expect(nav(page).getByRole('link', { name: 'Solicitudes' })).toHaveAttribute('href', '?tab=solicitudes');
    await expect(nav(page).getByRole('link', { name: 'Solicitudes' })).toHaveAttribute('aria-current', 'page');
    await page.waitForTimeout(800);
    lines.push(`# /admin${hash} -> URL final ${page.url()}`, ...urls.map((u) => `  ${u}`));
    expect(urls.some((u) => u.includes('/api/admin/me')), `${hash}: la captura de red funciona (hay /me)`).toBe(true);
    for (const f of FORBIDDEN) for (const u of urls.filter((x) => x.includes(f))) violations.push(`${hash}: ${u}`);
    await context.close();
  }
  mkdirSync(dirname(EVIDENCE), { recursive: true });
  writeFileSync(EVIDENCE, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  expect(violations, 'peticiones a rutas prohibidas para SUPPORT').toEqual([]);
});

for (const role of ['SUPER_ADMIN', 'SUPPORT'] as const) {
  test(`[SC-013-005] ${role}: reflow 320/1024/1280 sin desborde en /admin`, async ({ page }) => {
    await fakeAdmin(page, role);
    for (const width of [320, 1024, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/admin');
      await expect(nav(page)).toBeVisible();
      for (const label of role === 'SUPER_ADMIN' ? ALL : SUPPORT_ONLY) {
        await nav(page).getByRole('link', { name: label }).click();
        await page.waitForTimeout(150);
        const r = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, v: window.innerWidth }));
        console.log('REFLOW', role, width, label, r.s, r.v);
        expect(r.s, `${role}@${width} ${label}`).toBeLessThanOrEqual(r.v);
      }
    }
  });
}

test('[NFR-013-002] teclado: Tab recorre la navegación con foco visible y Enter activa la sección', async ({ page }) => {
  await fakeAdmin(page, 'SUPER_ADMIN');
  await page.goto('/admin');
  await expect(nav(page)).toBeVisible();
  const seen: string[] = [];
  for (let i = 0; i < 30 && seen.length < ALL.length; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const inNav = !!e.closest('nav[aria-label="Secciones de administración"]');
      const cs = getComputedStyle(e);
      return { inNav, txt: (e.textContent ?? '').trim(), fv: e.matches(':focus-visible'), ring: cs.boxShadow !== 'none' || (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) };
    });
    if (info.inNav) {
      expect(info.fv && info.ring, `foco visible en ${info.txt}`).toBe(true);
      seen.push(info.txt);
    }
  }
  console.log('TAB', seen.join(' | '));
  expect(seen).toEqual(ALL);
  // Enter sobre la última enfocada (Acerca de)
  await page.keyboard.press('Enter');
  await expect(nav(page).getByRole('link', { name: 'Acerca de' })).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('H2');
  // Shift+Tab y Enter sobre Términos y privacidad
  await nav(page).getByRole('link', { name: 'Términos y privacidad' }).focus();
  await page.keyboard.press('Enter');
  await expect(nav(page).getByRole('link', { name: 'Términos y privacidad' })).toHaveAttribute('aria-current', 'page');
});
