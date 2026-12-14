import { expect, request as pwRequest, test, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2014 (Feature 015, Bloque A, `[GH:#110]`): sesión determinista tras reiniciar el navegador y «Atrás» tras cerrar sesión.
 * Reinicio con sesión vigente (nuevo contexto con `storageState`); (a) cookie invalidada: `/auth/me` 401 = anónimo, `/login` sin aviso, a 320/1024/1280;
 * (b) sesión AUTHENTICATED invalidada en servidor: el `401` de una acción lleva a `/login` con el aviso una sola vez, sin reaparecer al recargar;
 * (c) `page.goBack()` tras «Cerrar sesión» no muestra datos autenticados (EDGE-015-044).
 * @implements REQ-SES15-004, SC-015-001, SC-015-002, EDGE-015-001, EDGE-015-044
 */
const AVISO = 'Tu sesión venció. Vuelve a entrar.';
const PASSWORD = 'SesionClave2026!';
let counter = 0;

async function sessionContext(browser: Browser, baseURL: string): Promise<{ readonly ctx: BrowserContext; readonly user: string }> {
  const user = `ses15.${Date.now().toString(36)}.${counter++}`;
  const first = await browser.newContext({ baseURL });
  await registerViaApi(first.request, user, 'Sesion Quince', PASSWORD);
  const state = await first.storageState();
  await first.close();
  return { ctx: await browser.newContext({ baseURL, storageState: state }), user };
}

/** Invalida la sesión en el servidor con una copia de las cookies (logout desde «otra pestaña»); el contexto del navegador conserva su cookie. */
async function invalidateOnServer(ctx: BrowserContext, baseURL: string): Promise<void> {
  const other = await pwRequest.newContext({ baseURL, storageState: await ctx.storageState() });
  expect((await apiCall(other, 'POST', '/auth/logout')).status).toBe(204);
  await other.dispose();
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test('[SC-015-001][REQ-SES15-005] reinicio con sesión vigente: la acción mutante funciona sin error', async ({ browser, baseURL }) => {
  const { ctx } = await sessionContext(browser, baseURL!);
  const page = await ctx.newPage();
  await page.goto('/households');
  await expect(page.getByRole('heading', { name: 'Manadas', level: 1 })).toBeVisible();
  await page.getByLabel('Nombre de la nueva Manada').fill('Casa Reinicio');
  await page.getByRole('button', { name: 'Crear Manada' }).click();
  await expect(page.getByRole('heading', { name: 'Casa Reinicio' }).first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByText(AVISO)).toHaveCount(0);
  await ctx.close();
});

for (const width of VIEWPORT_WIDTHS) {
  test(`(a) reinicio con cookie invalidada a ${width}px: /login anónimo sin aviso`, async ({ browser, baseURL }) => {
    const { ctx } = await sessionContext(browser, baseURL!);
    await invalidateOnServer(ctx, baseURL!);
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: 900 });
    const me = page.waitForResponse((r) => r.url().endsWith('/api/auth/me'));
    await page.goto('/households');
    expect((await me).status()).toBe(401);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 2 })).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByText(AVISO)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
    await noHorizontalScroll(page);
    await ctx.close();
  });

  test(`[SC-015-002] (b) 401 en una acción con sesión activa a ${width}px: /login con aviso una sola vez`, async ({ browser, baseURL }) => {
    const { ctx } = await sessionContext(browser, baseURL!);
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/households');
    await expect(page.getByRole('heading', { name: 'Manadas', level: 1 })).toBeVisible();
    await invalidateOnServer(ctx, baseURL!);
    await page.getByLabel('Nombre de la nueva Manada').fill('Casa Vencida');
    await page.getByRole('button', { name: 'Crear Manada' }).click();
    await expect(page).toHaveURL(/\/login$/);
    const aviso = page.getByRole('status').filter({ hasText: AVISO });
    await expect(aviso).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 2 })).toBeFocused();
    await noHorizontalScroll(page);
    await page.reload();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 2 })).toBeVisible();
    await expect(page.getByText(AVISO)).toHaveCount(0);
    await ctx.close();
  });
}

test('(c) «Atrás» tras cerrar sesión no muestra datos de la cuenta anterior (EDGE-015-044)', async ({ browser, baseURL }) => {
  const { ctx } = await sessionContext(browser, baseURL!);
  const page = await ctx.newPage();
  await page.goto('/');
  await page.goto('/households');
  await page.getByLabel('Nombre de la nueva Manada').fill('Casa Privada');
  await page.getByRole('button', { name: 'Crear Manada' }).click();
  await expect(page.getByRole('heading', { name: 'Casa Privada' }).first()).toBeVisible();
  // 019 (T2613, D19-01 = a): «Cerrar sesión» vive en el menú de perfil.
    await page.getByRole('button', { name: /^Perfil de / }).click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Iniciar sesión', level: 2 })).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Casa Privada')).toHaveCount(0);
  await expect(page.getByText('Sesion Quince')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Perfil de / })).toHaveCount(0);
  await ctx.close();
});
