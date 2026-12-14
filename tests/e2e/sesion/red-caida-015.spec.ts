import { expect, test, type Page } from '@playwright/test';
import { registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2016 (Feature 015, Bloque A, `[GH:#110]`): quickstart §A.3, red caída al arrancar. Con `GET /auth/me` fallando (fallo transitorio), la SPA
 * muestra «No pudimos verificar tu sesión» con «Reintentar», sin llamar a endpoints autenticados; al volver la red, «Reintentar» recupera la sesión.
 * @implements REQ-SES15-002, SC-015-003, EDGE-015-001
 */
const PASSWORD = 'SesionClave2026!';

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

for (const width of VIEWPORT_WIDTHS) {
  test(`[SC-015-003] red caída al arrancar a ${width}px: aviso con Reintentar y recuperación`, async ({ browser, baseURL }) => {
    const user = `red15.${Date.now().toString(36)}.${width}`;
    const first = await browser.newContext({ baseURL: baseURL! });
    await registerViaApi(first.request, user, 'Red Quince', PASSWORD);
    const state = await first.storageState();
    await first.close();
    const ctx = await browser.newContext({ baseURL: baseURL!, storageState: state });
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: 900 });
    const authenticatedCalls: string[] = [];
    page.on('request', (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith('/api/') && path !== '/api/auth/me') authenticatedCalls.push(path);
    });
    await page.route('**/api/auth/me', (route) => route.abort('connectionrefused'));
    await page.goto('/households');
    await expect(page.getByRole('heading', { name: 'No pudimos verificar tu sesión', level: 2 })).toBeVisible();
    const retry = page.getByRole('button', { name: 'Reintentar' });
    await expect(retry).toBeVisible();
    await expect(page).not.toHaveURL(/\/login$/);
    expect(authenticatedCalls).toEqual([]);
    await noHorizontalScroll(page);
    await retry.click();
    await expect(page.getByText('Sigue sin conexión. Inténtalo de nuevo en un momento.')).toBeVisible();
    await page.unroute('**/api/auth/me');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('heading', { name: 'Manadas', level: 1 })).toBeVisible();
    await ctx.close();
  });
}
