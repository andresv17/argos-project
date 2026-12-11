/**
 * T2025 + T2026 [GH:#97] (Feature 015, Bloque B): recorrido de quickstart §B a 320, 1024 y 1280 px contra la API y la SPA reales
 * (selector de país, guardar/borrar teléfono sin F5, vista previa del QR, foco tras «Ya guardé el código») y prueba de impresión A6:
 * `emulateMedia({ media: 'print' })` + `page.pdf({ preferCSSPageSize: true })` debe dar EXACTAMENTE 1 página de 105×148 mm (±1 mm).
 * Requiere la ficha QR habilitada en el servidor E2E: `PHONE_HMAC_KEY` (>= 32 ASCII) y `ARGOS_PUBLIC_BASE_URL` (p. ej. `http://127.0.0.1:<E2E_WEB_PORT>`) en el entorno;
 * puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`.
 * @implements REQ-QR15-001, REQ-QR15-002, REQ-QR15-003, REQ-QR15-004, INV-QR15-001, INV-QR15-002, SC-015-004, SC-015-005, SC-015-006, SC-015-007, NFR-015-001
 */
import { expect, test, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

const MM = 72 / 25.4; // puntos PDF por milímetro

/** Cuenta páginas `/Type /Page` del PDF y devuelve la primera `MediaBox` en milímetros. */
function inspectPdf(pdf: Buffer): { readonly pages: number; readonly widthMm: number; readonly heightMm: number } {
  const text = pdf.toString('latin1');
  const pages = (text.match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  const box = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(text);
  const [x0, y0, x1, y1] = [1, 2, 3, 4].map((i) => Number(box?.[i] ?? 0)) as [number, number, number, number];
  return { pages, widthMm: (x1 - x0) / MM, heightMm: (y1 - y0) / MM };
}

async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

async function savePhone(page: Page, country: string, national: string): Promise<void> {
  const field = page.getByRole('combobox', { name: 'País o región' });
  await field.fill(country);
  await field.press('ArrowDown');
  await field.press('Enter');
  await page.getByLabel(/^(Número, sin el código de país|Número completo con \+)$/).fill(national);
  await page.getByRole('form', { name: 'Teléfono de contacto' }).getByRole('button', { name: 'Guardar' }).click();
}

async function activate(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Activar ficha QR' }).click();
  await page.getByLabel('Entiendo qué datos verá quien escanee el código y quiero activarlo').check();
  await page.getByRole('button', { name: 'Activar ficha QR' }).last().click();
  await expect(page.getByRole('img', { name: /^Código QR de la ficha de emergencia de / })).toBeVisible();
}

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`ficha QR 015 a ${width} px`, () => {
    const petName = 'Nube';

    test(`[SC-015-004][SC-015-005] ${width} px: selector, guardar y borrar teléfono, ficha QR sin F5`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `qr15.${width}.${info.project.name}`, 'Dueña QR', 'QrClave2026!');
      await createPetViaApi(page.request, petName, 'CANINE');
      await page.goto('/cuenta?tab=datos');
      await page.getByRole('button', { name: 'Mostrar países' }).click();
      expect(await page.getByRole('listbox', { name: 'Países' }).getByRole('option').count()).toBeGreaterThanOrEqual(240);
      await page.getByRole('combobox', { name: 'País o región' }).press('Escape');
      await savePhone(page, 'Colombia', '300 123 4567');
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado.' })).toBeVisible();
      await savePhone(page, 'Colombia', '');
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono borrado.' })).toBeVisible();
      await savePhone(page, 'Colombia', '300 123 4567');
      await expect(page.getByRole('status').filter({ hasText: 'Teléfono guardado.' })).toBeVisible();
      await noHScroll(page);
      // navegar sin recargar: la ficha QR toma el teléfono de la sesión
      await page.getByRole('link', { name: /^Mis mascotas|^Mascotas/ }).first().click().catch(() => page.goBack());
      await page.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
      await page.getByRole('button', { name: 'Activar ficha QR' }).click();
      await expect(page.getByLabel(/^Mostrar mi teléfono en la ficha QR de /)).toBeVisible();
      await expect(page.getByText(/Aún no tienes teléfono guardado/)).toHaveCount(0);
      await noHScroll(page);
    });

    test(`[REQ-QR15-003][REQ-QR15-004][SC-015-006][SC-015-007] ${width} px: vista previa, foco tras confirmar y PDF de 1 página A6`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `qr15b.${width}.${info.project.name}`, 'Dueña QR Dos', 'QrClave2026!');
      const petId = await createPetViaApi(page.request, petName, 'CANINE');
      expect((await apiCall(page.request, 'PUT', `/pets/${petId}/critical-allergies`, { criticalAllergies: ['Penicilina'] })).status).toBe(200);
      await page.goto('/');
      await page.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
      await activate(page);
      const img = page.getByRole('img', { name: `Código QR de la ficha de emergencia de ${petName}` });
      const box = (await img.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(180);
      expect(await img.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
      await noHScroll(page);

      // Impresión: la hoja A6 la monta el portal; `printing-qr` lo añade el manejador de «Imprimir» (aquí se pone a mano para no abrir el diálogo nativo).
      await page.evaluate(() => document.body.classList.add('printing-qr'));
      await page.emulateMedia({ media: 'print' });
      const pdf = inspectPdf(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
      expect(pdf.pages, 'páginas del PDF').toBe(1);
      expect(Math.abs(pdf.widthMm - 105)).toBeLessThanOrEqual(1);
      expect(Math.abs(pdf.heightMm - 148)).toBeLessThanOrEqual(1);
      const sheetText = await page.evaluate(() => (document.querySelector('.qr-a6') as HTMLElement).innerText);
      expect(sheetText).toContain(petName);
      expect(sheetText).not.toMatch(/\+57|Descargar|Ya guardé/);
      await page.emulateMedia({ media: 'screen' });
      await page.evaluate(() => document.body.classList.remove('printing-qr'));

      // Foco: «Ya guardé el código» pasa el foco a «Generar un código nuevo» sin perderlo.
      await page.getByRole('button', { name: 'Ya guardé el código' }).click();
      await expect(img).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Generar un código nuevo' })).toBeFocused();
    });
  });
}

test('[REQ-QR15-004] nombre de 50 caracteres (máximo de la API) sin espacios sigue en 1 página A6', async ({ page }, info) => {
  const longName = 'A'.repeat(50);
  await page.setViewportSize({ width: 320, height: 900 });
  await registerViaApi(page.request, `qr15long.${info.project.name}`, 'Dueña Larga', 'QrClave2026!');
  const petId = await createPetViaApi(page.request, longName, 'CANINE');
  expect((await apiCall(page.request, 'PUT', `/pets/${petId}/critical-allergies`, { criticalAllergies: ['Penicilina'] })).status).toBe(200);
  await page.goto('/');
  await page.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
  await activate(page);
  await page.evaluate(() => document.body.classList.add('printing-qr'));
  await page.emulateMedia({ media: 'print' });
  const pdf = inspectPdf(await page.pdf({ preferCSSPageSize: true, printBackground: true }));
  expect(pdf.pages).toBe(1);
  expect(Math.abs(pdf.heightMm - 148)).toBeLessThanOrEqual(1);
});
