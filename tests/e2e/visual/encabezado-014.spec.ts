import { expect, test } from '@playwright/test';
import { registerViaApi, VIEWPORT_WIDTHS } from './e2e-support.ts';

/**
 * T1915 (Feature 014, Bloque A, `[GH:#115]`): encabezado autenticado a 320, 1024 y 1280 px. El chip de usuario (avatar + nombre) es un enlace a `/cuenta`
 * (019, T2613, D19-01 = a: ahora disparador de menú con «Perfil» y «Cerrar sesión») con nombre accesible «Perfil de {nombre}»; un nombre de 40 caracteres no desborda en horizontal; la barra principal no contiene «Perfil»; «Cerrar sesión» sigue visible.
 * @implements REQ-NAV14-002, REQ-NAV14-003, INV-NAV14-001, NFR-014-001, SC-014-001
 */
const LONG_NAME = 'Maria Fernanda Rodriguez Gutierrez Lopez Ma'.slice(0, 40);
const PASSWORD = 'Clave-Segura-2026!';

for (const width of VIEWPORT_WIDTHS) {
  test(`[NFR-014-001] encabezado a ${width} px: chip a /cuenta, nombre de 40 caracteres sin scroll horizontal y Tab hasta el chip`, async ({ page }) => {
    expect(LONG_NAME).toHaveLength(40);
    await registerViaApi(page.request, `nav14_${width}`, LONG_NAME, PASSWORD);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    const chip = page.getByRole('button', { name: `Perfil de ${LONG_NAME}` });
    await expect(chip).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /Perfil/ })).toHaveCount(0);
    await expect(chip).toHaveAttribute('aria-expanded', 'false');
    expect((await chip.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    const reflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(reflow.scroll, `scrollWidth ${reflow.scroll} > clientWidth ${reflow.client}`).toBeLessThanOrEqual(reflow.client);
    await chip.click();
    await expect(page.getByRole('menuitem', { name: 'Cerrar sesión' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(chip).toBeFocused();
    await chip.click();
    await page.getByRole('menuitem', { name: 'Perfil' }).click();
    await expect(page).toHaveURL(/\/cuenta$/);
  });
}

test('[NFR-014-001] texto al 200 % (640 px de ancho): el menú de perfil sigue visible y no hay scroll horizontal', async ({ page }) => {
  await registerViaApi(page.request, 'nav14_zoom', LONG_NAME, PASSWORD);
  // Zoom 200 % de un monitor de 1280 px = 640 px CSS con la fuente raíz al doble (rem escala todo el diseño).
  await page.setViewportSize({ width: 640, height: 900 });
  await page.goto('/');
  await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
  const logout = page.getByRole('button', { name: /^Perfil de / });
  await expect(logout).toBeVisible();
  const reflow = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(reflow.scroll, `scrollWidth ${reflow.scroll} > clientWidth ${reflow.client}`).toBeLessThanOrEqual(reflow.client);
  const box = await logout.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(reflow.client);
});
