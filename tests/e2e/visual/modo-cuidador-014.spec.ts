import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, householdIdByName, isoDateFromToday, registerViaApi, VIEWPORT_WIDTHS } from './e2e-support.ts';

/**
 * T1937 (Feature 014, Bloque C, `[GH:#93]`): recorrido de la pestana «Modo cuidador» del Tipi a 320, 1024 y 1280 px. Titular (Ana), cuidador BASIC_LOG (Bruno), cuidador VIEW_ONLY (Carla) y READER (Dario):
 * sin scroll horizontal, filtro solo con 2+ mascotas, botones solo con BASIC_LOG/titular, proxima rutina, estados vacios y «Actualizar».
 * @implements REQ-CUI14-001, REQ-CUI14-002, REQ-CUI14-003, REQ-CUI14-004, NFR-014-002, SC-014-004
 */
const HOUSE = 'Casa Cuidado';
const EMPTY_HOUSE = 'Casa Vacia';
const ONE_HOUSE = 'Casa Una';
test.describe.configure({ mode: 'serial' });

let ana: BrowserContext;
let bruno: BrowserContext;
let carla: BrowserContext;
let dario: BrowserContext;
let pages: Page[] = [];

const bogotaWeekdayOf = (offset: number): number => {
  const d = new Date(`${isoDateFromToday(offset)}T12:00:00.000Z`).getUTCDay();
  return d === 0 ? 7 : d;
};
const routine = (title: string, days: number[]) => ({ kind: 'MEDICATION', title, instructions: 'Con comida', doseAmount: 250, doseUnit: 'MG', timesOfDay: ['00:01'], daysOfWeek: days, startDate: isoDateFromToday(-2), endDate: isoDateFromToday(30) });

test.beforeAll(async ({ browser }) => {
  [ana, bruno, carla, dario] = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext(), browser.newContext()]);
  pages = await Promise.all([ana, bruno, carla, dario].map((c) => c.newPage()));
  await registerViaApi(ana.request, 'ana.cui', 'Ana', 'AnaClave2026!');
  await registerViaApi(bruno.request, 'bruno.cui', 'Bruno', 'BrunoClave2026!');
  await registerViaApi(carla.request, 'carla.cui', 'Carla', 'CarlaClave2026!');
  await registerViaApi(dario.request, 'dario.cui', 'Dario', 'DarioClave2026!');
  const house = await apiCall<{ household: { id: string } }>(ana.request, 'POST', '/households', { name: HOUSE });
  const id = house.body.household.id;
  await apiCall(ana.request, 'POST', '/households', { name: EMPTY_HOUSE });
  const one = await apiCall<{ household: { id: string } }>(ana.request, 'POST', '/households', { name: ONE_HOUSE });
  const argos = await createPetViaApi(ana.request, 'Argos', 'CANINE');
  const bruma = await createPetViaApi(ana.request, 'Bruma', 'FELINE');
  const solo = await createPetViaApi(ana.request, 'Solita', 'FELINE');
  for (const p of [argos, bruma]) expect((await apiCall(ana.request, 'PUT', `/pets/${p}/assignments/${id}`)).status).toBe(200);
  expect((await apiCall(ana.request, 'PUT', `/pets/${solo}/assignments/${one.body.household.id}`)).status).toBe(200);
  // Argos tiene pendiente hoy (00:01 todos los dias); Bruma solo manana (sin pendientes hoy: proxima rutina).
  expect((await apiCall(ana.request, 'POST', `/pets/${argos}/care/routines`, routine('Amoxicilina', [1, 2, 3, 4, 5, 6, 7]))).status).toBe(201);
  expect((await apiCall(ana.request, 'POST', `/pets/${bruma}/care/routines`, routine('Vitamina', [bogotaWeekdayOf(1)]))).status).toBe(201);
  expect((await apiCall(ana.request, 'POST', `/pets/${solo}/care/routines`, routine('Pipeta', [1, 2, 3, 4, 5, 6, 7]))).status).toBe(201);
  for (const [ctx, user, role] of [[bruno, 'bruno.cui', 'CAREGIVER'], [carla, 'carla.cui', 'CAREGIVER'], [dario, 'dario.cui', 'READER']] as const) {
    expect((await apiCall(ana.request, 'POST', `/households/${id}/invitations`, { username: user, roleOnJoin: role })).status).toBe(202);
    expect((await apiCall(ctx.request, 'POST', `/invitations/${id}/accept`)).status).toBe(200);
  }
  const me = await apiCall<{ id: string }>(bruno.request, 'GET', '/auth/me');
  const brunoId = ((me.body as unknown as { user?: { id: string } }).user ?? me.body).id;
  expect((await apiCall(ana.request, 'PUT', `/pets/${argos}/care/access/${brunoId}`, { level: 'BASIC_LOG' })).status).toBe(201);
  expect(await householdIdByName(ana.request, HOUSE)).toBe(id);
});
test.afterAll(async () => {
  await Promise.all([ana, bruno, carla, dario].map((c) => c.close()));
});

async function open(page: Page, width: number, house: string): Promise<void> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/households');
  const nav = page.getByRole('navigation', { name: 'Mis Tipis' });
  // El Tipi elegido se confirma por su encabezado y se reintenta el clic: la lista puede terminar de cargar despues del primero y volver al Tipi inicial.
  await expect(async () => {
    if ((await nav.count()) > 0) await nav.getByRole('button', { name: house }).click();
    await expect(page.getByRole('heading', { name: house, level: 2, exact: true })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Modo cuidador', exact: true })).toBeVisible();
}
async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

for (const width of VIEWPORT_WIDTHS) {
  test(`[NFR-014-002] ${width} px: titular ve filtro, botones, proxima rutina y «Actualizar» anuncia; sin scroll horizontal`, async () => {
    const page = pages[0]!;
    await open(page, width, HOUSE);
    const panel = page.getByRole('region', { name: 'Modo cuidador', exact: true });
    await expect(panel.getByRole('heading', { name: 'Argos', level: 4 })).toBeVisible();
    await expect(panel.getByRole('heading', { name: 'Bruma', level: 4 })).toBeVisible();
    const filter = panel.getByRole('group', { name: 'Mascotas que ver' }); // fieldset de casillas (Bloque H)
    await expect(filter).toBeVisible();
    await expect(filter.getByRole('checkbox', { name: 'Argos' })).toBeChecked();
    await expect(filter.getByRole('checkbox', { name: 'Bruma' })).toBeChecked();
    await expect(panel.getByRole('button', { name: /^Marcar como hecho: Amoxicilina/ })).toBeVisible();
    await expect(panel.getByText(/^Próxima: .+ a las \d{2}:\d{2} \(hora de Bogotá\)$/)).toBeVisible();
    await expect(panel.getByText('Sin pendientes hoy.')).toBeVisible();
    await noHScroll(page);
    await panel.getByRole('button', { name: 'Actualizar pendientes de cuidado' }).click();
    await expect(page.getByText('Pendientes actualizados.')).toBeVisible();
    await filter.getByRole('checkbox', { name: 'Argos' }).uncheck();
    await expect(panel.getByRole('heading', { name: 'Argos', level: 4 })).toHaveCount(0);
    await noHScroll(page);
  });

  test(`[REQ-CUI14-003] ${width} px: cuidador VIEW_ONLY solo consulta (sin botones de registro)`, async () => {
    const page = pages[2]!;
    await open(page, width, HOUSE);
    const panel = page.getByRole('region', { name: 'Modo cuidador', exact: true });
    await expect(panel.getByRole('heading', { name: 'Argos', level: 4 })).toBeVisible();
    await expect(panel.getByText('Solo ver el cuidado')).toBeVisible();
    await expect(panel.getByRole('button', { name: /Marcar como hecho|Omitir|Deshacer/ })).toHaveCount(0);
    await noHScroll(page);
  });

  test(`[REQ-CUI14-003] ${width} px: cuidador BASIC_LOG registra, revierte y teclado llega al boton`, async () => {
    const page = pages[1]!;
    await open(page, width, HOUSE);
    const panel = page.getByRole('region', { name: 'Modo cuidador', exact: true });
    const done = panel.getByRole('button', { name: /^Marcar como hecho: Amoxicilina/ });
    await done.focus();
    await expect(done).toBeFocused();
    await page.keyboard.press('Enter');
    const undo = panel.getByRole('button', { name: /^Deshacer el registro: Amoxicilina/ });
    await expect(undo).toBeVisible();
    await noHScroll(page);
    await undo.click();
    await panel.getByRole('button', { name: 'Confirmar reversión' }).click();
    await expect(panel.getByRole('button', { name: /^Marcar como hecho: Amoxicilina/ })).toBeVisible();
    await noHScroll(page);
  });

  test(`[EDGE-014-004] ${width} px: READER no titular ve el estado vacio neutro; Tipi sin mascotas; Tipi con una mascota sin filtro`, async () => {
    const reader = pages[3]!;
    await open(reader, width, HOUSE);
    const panel = reader.getByRole('region', { name: 'Modo cuidador', exact: true });
    await expect(panel.getByText(/No hay pendientes de cuidado para ti/)).toBeVisible();
    await expect(panel.getByRole('button', { name: /Marcar como hecho|Omitir|Deshacer/ })).toHaveCount(0);
    await noHScroll(reader);
    const owner = pages[0]!;
    await open(owner, width, EMPTY_HOUSE);
    await expect(owner.getByRole('region', { name: 'Modo cuidador', exact: true }).getByText(/aún no tiene mascotas/)).toBeVisible();
    await noHScroll(owner);
    await open(owner, width, ONE_HOUSE);
    const one = owner.getByRole('region', { name: 'Modo cuidador', exact: true });
    await expect(one.getByRole('heading', { name: 'Solita', level: 4 })).toBeVisible();
    await expect(one.getByRole('group', { name: 'Mascotas que ver' })).toHaveCount(0);
    await noHScroll(owner);
    await expect(one.getByText('Todo al día por hoy.')).toHaveCount(0);
  });
}
