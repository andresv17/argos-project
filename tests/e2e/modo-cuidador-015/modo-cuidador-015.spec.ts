/**
 * T2045 [GH:#89] (Feature 015, Bloque D): recorrido de quickstart §D del Modo cuidador a 320, 1024 y 1280 px contra la API y la SPA reales.
 * Cubre: (a) contador «X de 20 rutinas activas», aviso en 18-19 y botón «Nueva rutina» deshabilitado con su texto enlazado en 20; (b) nota del historial con «registros»;
 * (c) copy sin jerga («gobierna», «nivel», RBAC, VIEW_ONLY, BASIC_LOG) para el titular (ficha) y para los cuidadores VIEW_ONLY y BASIC_LOG (Tipi); (d) «Próxima: <tipo> · hoy|mañana|<día>, a las HH:MM
 * (hora de Bogotá)» en la ficha y en el Tipi, y el estado vacío «Sin rutinas programadas en los próximos 7 días.»; (e) sin desplazamiento horizontal y objetivos táctiles >= 48 px.
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`. Locale es-CO y zona America/Bogota los fija `playwright.config.ts`.
 *
 * @implements REQ-CUI15-001, REQ-CUI15-002, REQ-CUI15-003, INV-CUI15-002, SC-015-013, SC-015-014, SC-015-015, SC-015-016, NFR-015-001
 */
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, householdIdByName, isoDateFromToday, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const MIN_TARGET = 48;
const FORBIDDEN = /gobierna|\bnivel\b|RBAC|VIEW_ONLY|BASIC_LOG/i;
const LEVEL_LINES = [
  'Ver: la persona ve las rutinas y lo ya registrado.',
  'Registrar: además puede marcar tomas y comidas como hechas.',
  'Sus permisos sobre pesos, vacunas, archivos y fotos no cambian.',
  'Mientras no elijas una opción, solo puede ver.',
];

const bogotaWeekdayOf = (offset: number): number => {
  const d = new Date(`${isoDateFromToday(offset)}T12:00:00.000Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
const routine = (title: string, days: number[], start = isoDateFromToday(-1), time = '08:00') => ({
  kind: 'MEDICATION', title, instructions: 'Con comida', doseAmount: 250, doseUnit: 'MG', timesOfDay: [time], daysOfWeek: days, startDate: start, endDate: isoDateFromToday(40),
});
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect.soft(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

/** Anota los controles del panel con menos de 48 px de alto (se afirman al final de cada prueba). */
async function smallTargets(panel: Locator, label: string, found: string[]): Promise<void> {
  const controls = panel.locator('button:visible, select:visible, input:visible:not([type=checkbox]):not([type=radio]):not([type=hidden])');
  const count = await controls.count();
  for (let i = 0; i < count; i += 1) {
    const box = await controls.nth(i).boundingBox();
    if (box === null) continue;
    if (box.height < MIN_TARGET - 0.5) found.push(`${label}: ${(await controls.nth(i).evaluate((el) => `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}»`))} = ${box.height}px`);
  }
}

async function openFicha(page: Page, width: number, petName: string): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const panel = page.getByRole('region', { name: `Modo cuidador de ${petName}` });
  await expect(panel).toBeVisible();
  return panel;
}

async function openHogar(page: Page, width: number, house: string): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/households');
  const nav = page.getByRole('navigation', { name: 'Mis tipis' });
  if ((await nav.count()) > 0) await nav.getByRole('button', { name: house }).click();
  await page.getByRole('tab', { name: 'Modo cuidador' }).click();
  const panel = page.getByRole('region', { name: 'Modo cuidador' });
  await expect(panel).toBeVisible();
  return panel;
}

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`modo cuidador 015 a ${width} px`, () => {
    test(`[SC-015-013][REQ-CUI15-001] ${width} px titular: contador X de 20, aviso en 18-19, botón deshabilitado en 20, nota de historial`, async ({ page }, info) => {
      const small: string[] = [];
      await registerViaApi(page.request, `cupo15.${width}.${info.project.name}`, 'Titular Cupo', PASSWORD);
      const petId = await createPetViaApi(page.request, 'Cupo', 'CANINE');
      let created = 0;
      const fill = async (target: number): Promise<void> => {
        while (created < target) {
          created += 1;
          expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine(`Rutina ${created}`, ALL_DAYS))).status, `crear rutina ${created}`).toBe(201);
        }
      };
      const limits = (panel: Locator): Locator => panel.getByRole('status').filter({ hasText: /rutinas activas/ });

      await fill(17);
      let panel = await openFicha(page, width, 'Cupo');
      await expect(limits(panel)).toContainText('17 de 20 rutinas activas');
      await expect(limits(panel)).not.toContainText('Te quedan');
      await expect(limits(panel)).toContainText('registros'); // (b) nota del historial
      await expect(panel.getByRole('button', { name: 'Nueva rutina' })).toBeEnabled();
      await noHScroll(page);
      await smallTargets(panel, 'ficha 17', small);

      await fill(18);
      panel = await openFicha(page, width, 'Cupo');
      await expect(limits(panel)).toContainText('18 de 20 rutinas activas. Te quedan 2.');
      await fill(19);
      panel = await openFicha(page, width, 'Cupo');
      await expect(limits(panel)).toContainText('19 de 20 rutinas activas. Te queda 1.');
      await expect(panel.getByRole('button', { name: 'Nueva rutina' })).toBeEnabled();
      await noHScroll(page);

      await fill(20);
      panel = await openFicha(page, width, 'Cupo');
      await expect(limits(panel)).toContainText('20 de 20 rutinas activas. Llegaste al máximo: desactiva una para crear otra.');
      const nueva = panel.getByRole('button', { name: 'Nueva rutina' });
      await expect(nueva).toBeDisabled();
      const describedBy = await nueva.getAttribute('aria-describedby');
      expect(describedBy ?? '', 'aria-describedby del botón deshabilitado').toMatch(/\S/);
      await expect(page.locator(`[id="${describedBy}"]`)).toContainText('Llegaste al máximo');
      await expect(limits(panel)).toContainText('registros');
      await noHScroll(page);
      await smallTargets(panel, 'ficha 20', small);
      expect(small, `objetivos < ${MIN_TARGET} px`).toEqual([]);
    });

    test(`[SC-015-014..016][REQ-CUI15-002][REQ-CUI15-003] ${width} px: copy sin jerga, «Próxima» en ficha y en el Tipi, estado vacío, cuidadores VIEW_ONLY y BASIC_LOG`, async ({ page, browser }, info) => {
      const small: string[] = [];
      const tag = `${width}.${info.project.name}`;
      const house = `Tipi Cuidado ${width}`;
      await registerViaApi(page.request, `titu15.${tag}`, 'Titular Tipi', PASSWORD);
      const bruno = await browser.newContext();
      const carla = await browser.newContext();
      try {
        await registerViaApi(bruno.request, `bruno15.${tag}`, 'Bruno', PASSWORD);
        await registerViaApi(carla.request, `carla15.${tag}`, 'Carla', PASSWORD);
        const created = await apiCall<{ household: { id: string } }>(page.request, 'POST', '/households', { name: house });
        const hid = created.body.household.id;
        const bruma = await createPetViaApi(page.request, 'Bruma', 'FELINE');
        expect((await apiCall(page.request, 'PUT', `/pets/${bruma}/assignments/${hid}`)).status).toBe(200);
        // +2 días: ni hoy ni mañana, para que la línea use el día de la semana.
        expect((await apiCall(page.request, 'POST', `/pets/${bruma}/care/routines`, routine('Vitamina', [bogotaWeekdayOf(2)], isoDateFromToday(-1), '09:30'))).status).toBe(201);
        for (const [ctx, user] of [[bruno, `bruno15.${tag}`], [carla, `carla15.${tag}`]] as const) {
          expect((await apiCall(page.request, 'POST', `/households/${hid}/invitations`, { username: user, roleOnJoin: 'CAREGIVER' })).status).toBe(202);
          expect((await apiCall(ctx.request, 'POST', `/invitations/${hid}/accept`)).status).toBe(200);
        }
        const me = await apiCall<{ id?: string; user?: { id: string } }>(bruno.request, 'GET', '/auth/me');
        const brunoId = me.body.user?.id ?? me.body.id!;
        expect((await apiCall(page.request, 'PUT', `/pets/${bruma}/care/access/${brunoId}`, { level: 'BASIC_LOG' })).status).toBe(201);

        // (c) + (d) ficha del titular: copy del acceso y «Próxima» con día de la semana (no hay pendientes hoy).
        const ficha = await openFicha(page, width, 'Bruma');
        await expect(ficha.getByRole('heading', { name: 'Cuidadores registrados en tu tipi' })).toBeVisible();
        for (const line of LEVEL_LINES) await expect(ficha.getByText(line, { exact: true })).toBeVisible();
        await expect(ficha.getByText(/^Próxima: Vitamina · [a-záéíóúñ]+ \d{1,2} [a-z]{3}, a las 09:30 \(hora de Bogotá\)$/)).toBeVisible();
        expect(await ficha.innerText(), 'jerga en la ficha del titular').not.toMatch(FORBIDDEN);
        await noHScroll(page);
        await smallTargets(ficha, 'ficha titular', small);

        // Tipi: dos mascotas más (mañana y sin nada en 7 días).
        const manana = await createPetViaApi(page.request, 'Manana', 'CANINE');
        const quieta = await createPetViaApi(page.request, 'Quieta', 'FELINE');
        for (const p of [manana, quieta]) expect((await apiCall(page.request, 'PUT', `/pets/${p}/assignments/${hid}`)).status).toBe(200);
        expect((await apiCall(page.request, 'POST', `/pets/${manana}/care/routines`, routine('Pipeta', [bogotaWeekdayOf(1)], isoDateFromToday(-1), '09:30'))).status).toBe(201);
        expect((await apiCall(page.request, 'POST', `/pets/${quieta}/care/routines`, routine('Lejana', ALL_DAYS, isoDateFromToday(10), '09:30'))).status).toBe(201);

        const hogar = await openHogar(page, width, house);
        const bruma4 = hogar.getByRole('region', { name: 'Bruma' });
        await expect(bruma4.getByText(/^Próxima: Vitamina · [a-záéíóúñ]+ \d{1,2} [a-z]{3}, a las 09:30 \(hora de Bogotá\)$/)).toBeVisible();
        await expect(hogar.getByText(/^Próxima: Pipeta · mañana, \d{1,2} [a-z]{3}, a las 09:30 \(hora de Bogotá\)$/)).toBeVisible();
        await expect(hogar.getByText('Sin rutinas programadas en los próximos 7 días.')).toBeVisible();
        expect(await hogar.innerText(), 'jerga en el Tipi del titular').not.toMatch(FORBIDDEN);
        await noHScroll(page);
        await smallTargets(hogar, 'Tipi titular', small);

        // (c) cuidadores BASIC_LOG (Bruno) y VIEW_ONLY por defecto (Carla): sin jerga; Bruno ve su próxima.
        for (const [ctx, who] of [[bruno, 'BASIC_LOG'], [carla, 'VIEW_ONLY']] as const) {
          const cp = await ctx.newPage();
          const panel = await openHogar(cp, width, house);
          const text = await panel.innerText();
          expect(text, `jerga visible para el cuidador ${who}`).not.toMatch(FORBIDDEN);
          if (who === 'BASIC_LOG') await expect(panel.getByText(/^Próxima: Vitamina · /)).toBeVisible();
          await noHScroll(cp);
          await smallTargets(panel, `Tipi cuidador ${who}`, small);
        }
        expect(small, `objetivos < ${MIN_TARGET} px`).toEqual([]);
        expect(await householdIdByName(page.request, house)).toBe(hid);
      } finally {
        await Promise.all([bruno.close(), carla.close()]);
      }
    });
  });
}
