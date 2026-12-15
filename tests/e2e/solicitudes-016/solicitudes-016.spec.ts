/**
 * T2215 [GH:#87] (Feature 016, Bloque A): recorrido de quickstart §A a 320, 1024 y 1280 px contra la API y la SPA reales, con dos cuentas en contextos de navegador separados (`ana` y `beto`).
 * Cubre: (1) una solicitud de cada tipo creada por `ana` para `beto` (invitaciones de Manada, invitación de co-propiedad, solicitud de propiedad por reclamación de microchip y, ya con dos
 * propietarios, solicitud de eliminar la mascota) y la reclamación visible para `ana` en «Reclamaciones y disputas» con solo los últimos 4 dígitos; (2) `/solicitudes` con sus cuatro grupos, la
 * insignia `data-pending-requests` y el ancla `#tipi` con el foco en el encabezado; (3) los enlaces desde la lista de mascotas (`CoOwners`/`PetsPage`) y desde `/households`; (4) aceptar, rechazar
 * y aprobar en `/solicitudes`, con la fila fuera, el foco en el encabezado del mismo grupo y la insignia descontando; (5) con 0 pendientes la insignia no se pinta; (6) sin scroll horizontal y
 * objetivos táctiles >= 44 px. Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`. Locale es-CO y zona America/Bogota los fija `playwright.config.ts`.
 *
 * @implements REQ-SOL16-001, REQ-SOL16-002, REQ-SOL16-003, INV-NOT16-001, NFR-016-001, SC-016-001, SC-016-002
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const MIN_TARGET = 44;

async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect.soft(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

const GROUPS = {
  aprobaciones: 'Aprobaciones y solicitudes de propiedad',
  'co-propiedad': 'Invitaciones de co-propiedad recibidas',
  tipi: 'Invitaciones de Manada recibidas',
  disputas: 'Reclamaciones y disputas',
} as const;

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`solicitudes 016 a ${width} px`, () => {
    test.describe.configure({ mode: 'serial' });
    const tag = String(width);
    const names = { ana: `ana.s${tag}`, beto: `beto.s${tag}` } as const;
    const chip = `99000000${tag.padStart(7, '0')}`; // 15 dígitos, distinto por ancho (la base se comparte entre anchos)
    const last4 = chip.slice(-4);
    const TIPI_A = `Tipi A ${tag}`;
    const TIPI_B = `Tipi B ${tag}`;
    const NUBE = `Nube${tag}`;
    const BRUMA = `Bruma${tag}`;

    let ana: BrowserContext;
    let beto: BrowserContext;
    let nubeId = '';
    const pageErrors: string[] = [];
    const smallTargets: string[] = [];

    const group = (page: Page, id: keyof typeof GROUPS) => page.locator(`section#${id}`);
    const title = (page: Page, id: keyof typeof GROUPS) => page.locator(`#${id}-title`);
    const badge = (page: Page) => page.locator('[data-pending-requests]');
    const status = (page: Page) => page.getByRole('status').filter({ hasText: /\S/ });

    async function open(page: Page, path: string): Promise<void> {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
    }

    async function recordTargets(page: Page): Promise<void> {
      for (const button of await page.locator('section button:visible').all()) {
        const box = await button.boundingBox();
        if (box !== null && box.height < MIN_TARGET - 0.5) smallTargets.push(`${(await button.getAttribute('aria-label')) ?? 'botón'} = ${box.height}px`);
      }
    }

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(120_000);
      ana = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
      beto = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
      await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
      await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
      await Promise.all([ana, beto].map(async (context) => context.newPage().then((p) => p.on('pageerror', (error) => pageErrors.push(String(error))))));

      // Una solicitud de cada tipo, dirigida a `beto`: dos invitaciones de Manada, una de co-propiedad y una reclamación de microchip (aprobación de propiedad).
      nubeId = await createPetViaApi(ana.request, NUBE, 'CANINE');
      for (const name of [TIPI_A, TIPI_B]) {
        await apiPost(ana.request, '/households', { name });
        const householdId = await householdIdByName(ana.request, name);
        expect((await apiCall(ana.request, 'POST', `/households/${householdId}/invitations`, { username: names.beto, roleOnJoin: 'READER' })).status).toBe(202);
      }
      expect((await apiCall(ana.request, 'POST', `/pets/${nubeId}/co-owners`, { username: names.beto })).status).toBe(202);
      const bruma = await apiPost<{ id: string }>(beto.request, '/pets', { name: BRUMA, species: 'FELINE', breed: 'Mestiza', birthDate: '2020-05-01', sex: 'FEMALE', avatarUrl: null, microchipId: chip });
      expect(bruma.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
      expect((await apiCall(ana.request, 'POST', '/chip-claims', { microchipId: chip })).status).toBe(202);
    });

    test.afterAll(async () => {
      await Promise.all([ana, beto].map((context) => context.close()));
    });

    test(`[REQ-SOL16-001][SC-016-001] ${width} px beto: /solicitudes muestra los cuatro grupos con una solicitud de cada tipo, la insignia suma 4 y no hay scroll horizontal`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/solicitudes');
      await expect(page.getByRole('heading', { name: 'Solicitudes', level: 1 })).toBeVisible();
      for (const text of Object.values(GROUPS)) await expect(page.getByRole('heading', { name: text, level: 2 })).toBeVisible();
      await expect(page.getByRole('link', { name: /^Solicitudes/ })).toBeVisible();
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '4');
      await expect(group(page, 'tipi').getByRole('button', { name: `Aceptar la invitación a la Manada ${TIPI_A}` })).toBeVisible();
      await expect(group(page, 'tipi').getByRole('button', { name: `Rechazar la invitación a la Manada ${TIPI_B}` })).toBeVisible();
      await expect(group(page, 'co-propiedad').getByRole('button', { name: `Aceptar la invitación para ${NUBE}` })).toBeVisible();
      await expect(group(page, 'aprobaciones').getByRole('button', { name: `Aprobar solicitud de propiedad de ${BRUMA}` })).toBeVisible();
      await expect(group(page, 'aprobaciones').getByText('Reclamar la co-propiedad')).toBeVisible();
      await expect(group(page, 'disputas').getByText('No tienes reclamaciones ni disputas de microchip.')).toBeVisible();
      // INV-NOT16-001: ni el microchip completo ni la identidad de la contraparte en una disputa.
      await expect(page.getByText(chip)).toHaveCount(0);
      await noHScroll(page);
      await recordTargets(page);
      // Una sola región `role="status"` y sin `aria-live` en la insignia.
      await expect(page.locator('[role="status"]')).toHaveCount(1);
      await expect(badge(page)).not.toHaveAttribute('aria-live', /.*/);
    });

    test(`[REQ-SOL16-002][SC-016-002] ${width} px beto: el ancla /solicitudes#tipi deja el foco en el encabezado del grupo`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/solicitudes#tipi');
      await expect(title(page, 'tipi')).toBeFocused();
      await noHScroll(page);
    });

    test(`[REQ-SOL16-003][SC-016-002] ${width} px beto: desde la lista de mascotas y desde Manadas hay enlaces a /solicitudes con el ancla del grupo`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/');
      await expect(page.getByRole('link', { name: `Ver solicitudes de ${NUBE}` })).toBeVisible();
      await expect(page.getByRole('link', { name: `Ver solicitudes de ${BRUMA}` })).toBeVisible();
      await noHScroll(page);
      await page.getByRole('link', { name: `Ver solicitudes de ${NUBE}` }).click();
      await expect(page).toHaveURL(/\/solicitudes#co-propiedad$/);
      await expect(title(page, 'co-propiedad')).toBeFocused();

      await open(page, '/households');
      const link = page.getByRole('link', { name: 'Ver invitaciones' });
      await expect(link).toBeVisible();
      // Las tarjetas de aceptar/rechazar ya no viven en /households.
      await expect(page.getByRole('button', { name: 'Aceptar' })).toHaveCount(0);
      await expect(page.locator('[data-pending-invitations]')).toHaveCount(0);
      await noHScroll(page);
      await link.click();
      await expect(page).toHaveURL(/\/solicitudes#tipi$/);
      await expect(title(page, 'tipi')).toBeFocused();
    });

    test(`[REQ-SOL16-002][SC-016-001] ${width} px beto: aceptar y rechazar Tipi en /solicitudes#tipi saca la fila, mueve el foco al encabezado, anuncia el resultado y baja la insignia`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/solicitudes#tipi');
      await group(page, 'tipi').getByRole('button', { name: `Aceptar la invitación a la Manada ${TIPI_A}` }).click();
      await expect(group(page, 'tipi').getByRole('button', { name: `Aceptar la invitación a la Manada ${TIPI_A}` })).toHaveCount(0);
      await expect(title(page, 'tipi')).toBeFocused();
      await expect(status(page)).toHaveText('Invitación aceptada.');
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '3');
      await expect(page.locator('[data-household-count]')).toHaveAttribute('data-household-count', '1');
      await group(page, 'tipi').getByRole('button', { name: `Rechazar la invitación a la Manada ${TIPI_B}` }).click();
      await expect(group(page, 'tipi').getByText('No tienes invitaciones de Manada pendientes.')).toBeVisible();
      await expect(title(page, 'tipi')).toBeFocused();
      await expect(status(page)).toHaveText('Invitación rechazada.');
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '2');
      await expect(page.locator('[data-household-count]')).toHaveAttribute('data-household-count', '1');
      await noHScroll(page);
    });

    test(`[REQ-SOL16-002][SC-016-001] ${width} px beto: aceptar la co-propiedad mueve el foco a su encabezado; con dos propietarios llega la solicitud de eliminar y se rechaza`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/solicitudes#co-propiedad');
      await group(page, 'co-propiedad').getByRole('button', { name: `Aceptar la invitación para ${NUBE}` }).click();
      await expect(group(page, 'co-propiedad').getByText('No tienes invitaciones de co-propiedad pendientes.')).toBeVisible();
      await expect(title(page, 'co-propiedad')).toBeFocused();
      await expect(status(page)).toHaveText('Invitación aceptada.');
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '1');

      // Con dos propietarios, eliminar la mascota exige la aprobación del otro (REQ-OWN12): `ana` la pide y `beto` la ve al recargar.
      expect((await apiCall(ana.request, 'POST', `/pets/${nubeId}/owner-requests`, { action: 'DELETE_PET' })).status).toBe(201);
      await page.reload();
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '2');
      await expect(group(page, 'aprobaciones').getByText('Eliminar la mascota')).toBeVisible();
      await noHScroll(page);
      await recordTargets(page);
      await group(page, 'aprobaciones').getByRole('button', { name: `Rechazar solicitud de propiedad de ${NUBE}` }).click();
      await expect(group(page, 'aprobaciones').getByRole('button', { name: `Rechazar solicitud de propiedad de ${NUBE}` })).toHaveCount(0);
      await expect(title(page, 'aprobaciones')).toBeFocused();
      await expect(status(page)).toHaveText('Solicitud rechazada.');
      await expect(badge(page)).toHaveAttribute('data-pending-requests', '1');
    });

    test(`[REQ-SOL16-002][NFR-016-001] ${width} px beto: aprobar la reclamación deja 0 pendientes y la insignia no se pinta`, async () => {
      const page = beto.pages()[0]!;
      await open(page, '/solicitudes');
      await group(page, 'aprobaciones').getByRole('button', { name: `Aprobar solicitud de propiedad de ${BRUMA}` }).click();
      await expect(group(page, 'aprobaciones').getByRole('button', { name: `Aprobar solicitud de propiedad de ${BRUMA}` })).toHaveCount(0);
      await expect(title(page, 'aprobaciones')).toBeFocused();
      await expect(status(page)).toHaveText('Solicitud aprobada.');
      await expect(badge(page)).toHaveCount(0);
      await noHScroll(page);
    });

    test(`[INV-NOT16-001][REQ-SOL16-001] ${width} px ana: su reclamación aparece en «Reclamaciones y disputas» solo con los 4 últimos dígitos y sin identidades; sin pendientes no hay insignia`, async () => {
      const page = ana.pages()[0]!;
      await open(page, '/solicitudes#disputas');
      await expect(title(page, 'disputas')).toBeFocused();
      const row = group(page, 'disputas').getByRole('listitem').filter({ hasText: `terminado en ${last4}` });
      await expect(row).toBeVisible();
      await expect(row).toContainText('Copropiedad');
      await expect(page.getByText(chip)).toHaveCount(0);
      await expect(group(page, 'disputas')).not.toContainText(names.beto);
      await expect(badge(page)).toHaveCount(0);
      await noHScroll(page);
    });

    test(`[NFR-016-001] ${width} px: sin errores de página y objetivos táctiles >= 44 px`, () => {
      expect(pageErrors).toEqual([]);
      expect(smallTargets).toEqual([]);
    });
  });
}
