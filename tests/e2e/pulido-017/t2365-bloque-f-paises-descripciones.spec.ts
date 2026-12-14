import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2365 [TEST] (Feature 017, Bloque F, GH #125; `/keymaker`): e2e + axe dirigido a 320 / 1024 / 1280 px, puertos aislados (`E2E_API_PORT`/`E2E_WEB_PORT`).
 * Cubre: descripciones de Modo cuidador, Compartir y Escena; `CountrySelect` (combobox, ~250 opciones, «Frecuentes», busqueda con y sin tildes y por indicativo, teclado) en Mi cuenta;
 * telefono invalido rechazado con `ERR-QR12-PHONE-INVALID`; y el telefono guardado visible en la Ficha QR. Requiere `PHONE_HMAC_KEY` y `ARGOS_PUBLIC_BASE_URL` para activar la ficha QR.
 *
 * @implements REQ-UXC17-001, REQ-UXC17-002, REQ-UXC17-003, REQ-UXC17-004, SC-017-008, NFR-017-004
 */
const PW = 'ClaveE2E2026!';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
// Bloque I (T2443): HCARE_INTRO ya no se pinta; la descripcion de Modo cuidador es la finalidad (parrafo central + frase de la Manada).
const HCARE_PURPOSE_TITLE = 'Para qué sirve el Modo cuidador';
const HCARE_PURPOSE_BODY = 'El Modo cuidador sirve para cuidar juntos a una mascota.';
const HCARE_PURPOSE_TIPI = 'Aquí ves las mascotas de esta Manada.';
// J3 (T2463): copy nuevo del acta sati Bloque J §4.2; la descripción vive en la tarjeta «Para qué sirve compartir con tu veterinario», arriba. El nombre de la mascota se interpola (t1404: sin «Argos» fijo).
const SHARE_TIPI = 'Compartir sirve para que tu veterinario consulte las mascotas de esta Manada que elijas, sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.';
const SHARE = 'Compartir sirve para que tu veterinario consulte la información de Nube sin necesitar cuenta. Creas un enlace, decides qué incluye y cuándo deja de funcionar, y puedes revocarlo cuando quieras.';

async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(r.sw, `scrollWidth ${r.sw} > ${r.iw}`).toBeLessThanOrEqual(r.iw);
}
const combo = (page: Page) => page.getByRole('combobox', { name: 'País o región' });
const saveButton = (page: Page) => page.getByRole('form', { name: 'Teléfono de contacto' }).getByRole('button', { name: 'Guardar' });

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`Bloque F (paises y descripciones) a ${width} px`, () => {
    test.describe.configure({ timeout: 120_000 });

    test(`${width} px: selector de paises en Mi cuenta (lista, busqueda con tildes y por indicativo, teclado, axe)`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2365.sel.${width}.${info.project.name}`, 'Dueña F', PW);
      await page.goto('/cuenta?tab=datos');
      const field = combo(page);
      await expect(field).toBeVisible();
      expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(47.5);
      await expect(page.locator('select[aria-label="País o región"], select#account-phone-country')).toHaveCount(0);

      await page.getByRole('button', { name: 'Mostrar países' }).click();
      await expect(field).toHaveAttribute('aria-expanded', 'true');
      const options = page.getByRole('listbox', { name: 'Países' }).getByRole('option');
      expect(await options.count()).toBeGreaterThanOrEqual(240);
      await expect(page.getByText('Frecuentes', { exact: true })).toBeVisible();
      await expect(page.getByText('Todos los países', { exact: true })).toBeAttached();
      expect(await axeSerious(page), 'axe con la lista abierta').toEqual([]);

      await field.fill('perú');
      await expect(options.filter({ hasText: 'Perú' }).first()).toBeVisible();
      const withAccent = await options.allInnerTexts();
      await field.fill('peru');
      expect(await options.allInnerTexts(), '«peru» y «perú» dan la misma lista').toEqual(withAccent);
      await field.fill('+57');
      await expect(options.filter({ hasText: 'Colombia' }).first()).toBeVisible();
      await field.fill('zzzzqq');
      await expect(page.getByRole('status').filter({ hasText: /./ }).first()).toBeAttached();
      expect(await options.count()).toBe(0);

      // Teclado: ArrowDown abre/mueve, Enter elige, Escape cierra sin cambiar, el foco no sale del campo.
      await field.fill('');
      await field.press('Escape');
      await field.fill('per');
      await field.press('ArrowDown');
      await expect(field).toHaveAttribute('aria-activedescendant', /.+/);
      await field.press('Enter');
      await expect(field).toHaveAttribute('aria-expanded', 'false');
      await expect(field).toBeFocused();
      await expect(field).toHaveValue(/Perú/);
      await field.press('Alt+ArrowDown');
      await expect(field).toHaveAttribute('aria-expanded', 'true');
      await field.press('Escape');
      await expect(field).toHaveAttribute('aria-expanded', 'false');
      await expect(field).toHaveValue(/Perú/);
      await noHScroll(page);
      expect(await axeSerious(page), 'axe con la lista cerrada').toEqual([]);
    });

    test(`${width} px: telefono invalido rechazado con ERR-QR12-PHONE-INVALID y valido guardado sin F5`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2365.tel.${width}.${info.project.name}`, 'Dueña Tel', PW);
      expect((await apiCall(page.request, 'PUT', '/account/phone', { phone: '123' })).code).toBe('ERR-QR12-PHONE-INVALID');
      expect((await apiCall(page.request, 'PUT', '/account/phone', { phone: '+57abc' })).code).toBe('ERR-QR12-PHONE-INVALID');
      await page.goto('/cuenta?tab=datos');
      const field = combo(page);
      await field.fill('colombia');
      await field.press('ArrowDown');
      await field.press('Enter');
      await expect(field).toHaveValue(/Colombia/);
      await page.getByLabel('Número, sin el código de país').fill('12');
      await saveButton(page).click();
      await expect(page.getByRole('alert').filter({ hasText: /.+/ }).first()).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado.' })).toHaveCount(0);
      expect(await axeSerious(page), 'axe con el error').toEqual([]);
      await page.getByLabel('Número, sin el código de país').fill('300 123 4567');
      await saveButton(page).click();
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado.' })).toBeVisible();
      await noHScroll(page);
    });

    test(`${width} px: telefono visible en la Ficha QR y descripciones de Compartir`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2365.qr.${width}.${info.project.name}`, 'Dueña QR F', PW);
      await createPetViaApi(page.request, 'Nube', 'CANINE');
      await page.goto('/cuenta?tab=datos');
      const field = combo(page);
      await field.fill('perú');
      await field.press('ArrowDown');
      await field.press('Enter');
      await page.getByLabel('Número, sin el código de país').fill('987 654 321');
      await saveButton(page).click();
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado.' })).toBeVisible();
      await page.goto('/');
      await page.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
      await expect(page.getByText(SHARE, { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Activar ficha QR' }).click();
      await expect(page.getByLabel(/^Mostrar mi teléfono en la ficha QR de /)).toBeVisible();
      await expect(page.getByText(/Aún no tienes teléfono guardado/)).toHaveCount(0);
      await noHScroll(page);
      expect(await axeSerious(page), 'axe en Ficha QR').toEqual([]);
    });

    test(`${width} px: descripciones de Modo cuidador, Compartir y Escena en el detalle de la Manada (sin desborde, axe)`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2365.tipi.${width}.${info.project.name}`, 'Dueña Tipi F', PW);
      const created = await apiPost<{ household: { id: string } }>(page.request, '/households', { name: 'Casa F' });
      const petId = await createPetViaApi(page.request, 'Luna', 'CANINE');
      expect((await apiCall(page.request, 'PUT', `/pets/${petId}/assignments/${created.household.id}`)).status).toBe(200);
      await page.goto('/households');
      await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
      await expect(page.getByRole('heading', { name: HCARE_PURPOSE_TITLE })).toBeVisible();
      await expect(page.getByText(HCARE_PURPOSE_BODY)).toBeVisible();
      await expect(page.getByText(HCARE_PURPOSE_TIPI)).toBeVisible();
      await noHScroll(page);
      expect(await axeSerious(page), 'axe Modo cuidador').toEqual([]);
      await page.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
      await expect(page.getByText(SHARE_TIPI, { exact: true })).toBeVisible(); // J3: descripcion de hogar arriba (SHARE_INTRO_HOUSEHOLD)
      await noHScroll(page);
      expect(await axeSerious(page), 'axe Compartir').toEqual([]);
      await page.getByRole('tab', { name: 'Escena', exact: true }).click();
      await expect(page.getByRole('region', { name: 'Para qué sirve la escena' }).getByText(/ilustración en pixel art de las mascotas de esta Manada, creada con inteligencia artificial/)).toBeVisible();
      await noHScroll(page);
      expect(await axeSerious(page), 'axe Escena').toEqual([]);
    });
  });
}
