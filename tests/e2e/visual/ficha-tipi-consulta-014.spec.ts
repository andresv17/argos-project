import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { abrirRegistro } from '../helpers/registro.ts';
import { apiCall, createPetViaApi, registerViaApi, VIEWPORT_WIDTHS } from './e2e-support.ts';

/**
 * T1945 (Feature 014, Bloque D, `[GH:#94]`): ficha de la mascota de la Manada en modo consulta a 320, 1024 y 1280 px. Titular (Ana, dueña de la mascota), ADMIN (Bruno), CAREGIVER (Carla) y READER (Dario):
 * sin scroll horizontal, navegacion por teclado, ninguna pestana retirada visible, «Gestionar en Mis mascotas» solo para el titular, alergias criticas editables solo por titular/ADMIN.
 * Requiere la ficha QR habilitada en el servidor E2E (alergias criticas): ejecutar con `PHONE_HMAC_KEY` (>= 32 caracteres ASCII) y `ARGOS_PUBLIC_BASE_URL` (p. ej. `http://127.0.0.1:5173`) en el entorno.
 * @implements REQ-CON14-001, REQ-CON14-002, REQ-CON14-005, INV-CON14-001, NFR-014-003, SC-014-005
 */
const HOUSE = 'Casa Consulta';
const REMOVED_TABS = ['Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum'] as const;
test.describe.configure({ mode: 'serial' });

let ana: BrowserContext;
let bruno: BrowserContext;
let carla: BrowserContext;
let dario: BrowserContext;
let pages: Page[] = [];
let argosId = '';

test.beforeAll(async ({ browser }) => {
  [ana, bruno, carla, dario] = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext(), browser.newContext()]);
  pages = await Promise.all([ana, bruno, carla, dario].map((c) => c.newPage()));
  await registerViaApi(ana.request, 'ana.con', 'Ana', 'AnaClave2026!');
  await registerViaApi(bruno.request, 'bruno.con', 'Bruno', 'BrunoClave2026!');
  await registerViaApi(carla.request, 'carla.con', 'Carla', 'CarlaClave2026!');
  await registerViaApi(dario.request, 'dario.con', 'Dario', 'DarioClave2026!');
  const house = await apiCall<{ household: { id: string } }>(ana.request, 'POST', '/households', { name: HOUSE });
  const id = house.body.household.id;
  argosId = await createPetViaApi(ana.request, 'Argos', 'CANINE');
  expect((await apiCall(ana.request, 'PUT', `/pets/${argosId}/assignments/${id}`)).status).toBe(200);
  expect((await apiCall(ana.request, 'PUT', `/pets/${argosId}/critical-allergies`, { criticalAllergies: ['Penicilina'] })).status).toBe(200);
  for (const [ctx, user, role] of [[bruno, 'bruno.con', 'ADMIN'], [carla, 'carla.con', 'CAREGIVER'], [dario, 'dario.con', 'READER']] as const) {
    expect((await apiCall(ana.request, 'POST', `/households/${id}/invitations`, { username: user, roleOnJoin: role })).status).toBe(202);
    expect((await apiCall(ctx.request, 'POST', `/invitations/${id}/accept`)).status).toBe(200);
  }
});
test.afterAll(async () => {
  await Promise.all([ana, bruno, carla, dario].map((c) => c.close()));
});

async function openTipi(page: Page, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Mis Manadas' }).click();
  await page.getByRole('tab', { name: HOUSE, exact: true }).click();
  await expect(page.getByRole('option', { name: /^Argos/ })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('region', { name: 'Vista de consulta' })).toBeVisible();
}
async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}
async function commonChecks(page: Page): Promise<void> {
  for (const name of REMOVED_TABS) await expect(page.getByRole('tab', { name, exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Editar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Eliminar', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Alergias críticas' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Penicilina' })).toBeVisible();
  await abrirRegistro(page, 'Peso');
  await noHScroll(page);
}

for (const width of VIEWPORT_WIDTHS) {
  test(`[REQ-CON14-001] ${width} px: titular ve la ficha en consulta, enlace «Gestionar en Mis mascotas», teclado y vuelve a las cinco pestanas`, async () => {
    const page = pages[0]!;
    await openTipi(page, width);
    await commonChecks(page);
    const manage = page.getByRole('button', { name: 'Gestionar en Mis mascotas' });
    await manage.focus();
    await expect(manage).toBeFocused();
    await expect(page.getByText('Editar alergias críticas')).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Ficha de Argos en Mis mascotas.' })).toBeVisible();
    for (const name of ['Compartir con veterinario', 'Propietarios', 'Modo cuidador', 'Álbum']) await expect(page.getByRole('tab', { name, exact: true })).toBeVisible();
    await noHScroll(page);
  });

  test(`[REQ-CON14-005] ${width} px: ADMIN edita alergias criticas, sin enlace a Mis mascotas`, async () => {
    const page = pages[1]!;
    await openTipi(page, width);
    await commonChecks(page);
    await expect(page.getByRole('button', { name: 'Gestionar en Mis mascotas' })).toHaveCount(0);
    const summary = page.getByText('Editar alergias críticas');
    await summary.focus();
    await page.keyboard.press('Enter');
    const field = page.getByLabel(/Una alergia por línea/);
    await expect(field).toBeVisible();
    await field.fill(`Penicilina\nPolen ${width}`);
    await page.getByRole('form', { name: 'Alergias críticas' }).getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Alergias guardadas.')).toBeVisible();
    await noHScroll(page);
  });

  for (const [idx, rol] of [[2, 'CAREGIVER'], [3, 'READER']] as const) {
    test(`[INV-CON14-001] ${width} px: ${rol} lee alergias sin editor ni enlace; sin pestanas retiradas`, async () => {
      const page = pages[idx]!;
      await openTipi(page, width);
      await commonChecks(page);
      await expect(page.getByRole('button', { name: 'Gestionar en Mis mascotas' })).toHaveCount(0);
      await expect(page.getByText('Editar alergias críticas')).toHaveCount(0);
      await expect(page.getByLabel(/Una alergia por línea/)).toHaveCount(0);
      await page.keyboard.press('Tab');
      await noHScroll(page);
    });
  }
}
