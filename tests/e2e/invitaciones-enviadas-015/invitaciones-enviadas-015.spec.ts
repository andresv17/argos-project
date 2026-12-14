/**
 * T2038 [GH:#88] (Feature 015, Bloque C): recorrido de quickstart §C a 320, 1024 y 1280 px contra la API y la SPA reales, con roles en contextos de navegador separados:
 * titular de la mascota, co-propietario ACTIVE, administrador del hogar (ADMIN), co-propietario INVITED y tercero sin relación.
 * Cubre: (1) autocompletado con 3 caracteres, hasta 8 sugerencias, flechas, Enter y Escape; (2) invitar desde una sugerencia aparece «Pendiente» y se cancela, y un `username` inexistente da una
 * fila indistinguible; (3) «Invitaciones enviadas» de la Manada para el titular (con formulario) y para ADMIN (sin formulario); (4) 429 con «Demasiadas búsquedas, prueba más tarde»
 * (simulado a 320 y 1024 px; real, agotando el cupo, a 1280 px); (5) tercero y co-propietario INVITED no ven la lista ni cancelan (404 uniforme). Sin desplazamiento horizontal y objetivos >= 48 px.
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`. Locale es-CO y zona America/Bogota los fija `playwright.config.ts`.
 *
 * @implements REQ-INV15-001, REQ-INV15-002, REQ-INV15-003, REQ-INV15-004, REQ-INV15-005, SC-015-008, SC-015-009, SC-015-010, SC-015-011, SC-015-012
 */
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const HOUSE = 'Tipi Enviadas';
const PET = 'Nube';
const LOLA = 'Lola';
const MIN_TARGET = 48;

interface SentRow {
  readonly id: string;
  readonly username: string | null;
  readonly ownerNotice: string | null;
  readonly status: string;
  readonly canCancel: boolean;
}
interface CoOwnerInvitation {
  readonly coOwnerId: string;
  readonly petName: string;
}

async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect.soft(r.scroll, `scrollWidth ${r.scroll} > innerWidth ${r.inner}`).toBeLessThanOrEqual(r.inner);
}

/** Anota los objetivos táctiles de menos de 48 px; la comprobación final del ancho las afirma (así un hallazgo no corta la cadena serial). */
async function target48(locator: Locator, what: string, found: string[]): Promise<void> {
  const box = (await locator.boundingBox())!;
  if (box.height < MIN_TARGET - 0.5) found.push(`${what} = ${box.height}px`);
}

/** Normaliza una fila de «Invitaciones enviadas» para compararla sin el nombre ni las fechas. */
const shapeOf = (text: string, username: string): string => text.replace(`@${username}`, '<u>').replace(/\d{4}-\d{2}-\d{2}/g, '<d>').replace(/\s+/g, ' ').trim();

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`invitaciones enviadas 015 a ${width} px`, () => {
    test.describe.configure({ mode: 'serial' });
    const tag = `k${width}`; // prefijo de 4+ caracteres; sus 3 primeros ('k32', 'k10', 'k12') no se solapan entre anchos
    const prefix = tag.slice(0, 3);
    const candidates = Array.from({ length: 9 }, (_v, i) => `${tag}.c0${i + 1}`);
    const names = { tit: `tit.${tag}`, co: `co.${tag}`, adm: `adm.${tag}`, ter: `ter.${tag}`, inv: `inv.${tag}` } as const;
    const nobody = `zz.nadie.${tag}`;

    let contexts: BrowserContext[] = [];
    let tit: BrowserContext;
    let co: BrowserContext;
    let adm: BrowserContext;
    let ter: BrowserContext;
    let inv: BrowserContext;
    let petId = '';
    let lolaId = '';
    let householdId = '';
    const pageErrors: string[] = [];
    const smallTargets: string[] = [];

    const sentList = (page: Page) => page.getByRole('list', { name: 'Invitaciones enviadas' });
    const combobox = (page: Page, label: RegExp) => page.getByRole('combobox', { name: label });
    const OWNERS_LABEL = /Invitar a otro propietario/;
    const TIPI_LABEL = /Invitar por usuario/;

    async function openOwners(page: Page, pet: string = PET): Promise<void> {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await page.getByRole('tab', { name: 'Propietarios', exact: true }).click();
      await expect(page.getByRole('heading', { name: `Propietarios de ${pet}` })).toBeVisible();
    }

    test.beforeAll(async ({ browser }) => {
      test.setTimeout(180_000);
      const make = async (username: string, displayName: string): Promise<BrowserContext> => {
        const context = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
        await registerViaApi(context.request, username, displayName, PASSWORD);
        return context;
      };
      for (const username of candidates) {
        const context = await browser.newContext();
        await registerViaApi(context.request, username, username, PASSWORD);
        await context.close();
      }
      tit = await make(names.tit, 'Titular');
      co = await make(names.co, 'Copropietario');
      adm = await make(names.adm, 'Administrador');
      ter = await make(names.ter, 'Tercero');
      inv = await make(names.inv, 'Invitado');
      contexts = [tit, co, adm, ter, inv];

      petId = await createPetViaApi(tit.request, PET, 'CANINE');
      // Tipi con ADMIN
      await apiPost(tit.request, '/households', { name: HOUSE });
      householdId = await householdIdByName(tit.request, HOUSE);
      expect((await apiCall(tit.request, 'POST', `/households/${householdId}/invitations`, { username: names.adm, roleOnJoin: 'ADMIN' })).status).toBe(202);
      expect((await apiCall(adm.request, 'POST', `/invitations/${householdId}/accept`)).status).toBe(200);
      // Lola (de ADMIN): `inv` queda INVITED y `co` ACTIVE. Con 2 propietarios ACTIVE invitar exige aprobación conjunta (REQ-OWN12), por eso Nube se deja con el titular solo.
      lolaId = await createPetViaApi(adm.request, LOLA, 'FELINE');
      expect((await apiCall(adm.request, 'POST', `/pets/${lolaId}/co-owners`, { username: names.inv })).status).toBe(202);
      expect((await apiCall(adm.request, 'POST', `/pets/${lolaId}/co-owners`, { username: names.co })).status).toBe(202);
      const received = await apiCall<CoOwnerInvitation[]>(co.request, 'GET', '/co-owner-invitations');
      expect((await apiCall(co.request, 'POST', `/co-owner-invitations/${received.body.find((i) => i.petName === LOLA)!.coOwnerId}/accept`)).status).toBe(200);
      await Promise.all(contexts.map(async (context) => context.newPage().then((p) => p.on('pageerror', (error) => pageErrors.push(String(error))))));
    });

    test.afterAll(async () => {
      await Promise.all(contexts.map((context) => context.close()));
    });

    test(`[REQ-INV15-003][SC-015-009] ${width} px titular: con 3 caracteres hay <= 8 sugerencias; flechas, Enter y Escape`, async () => {
      const page = tit.pages()[0]!;
      await openOwners(page);
      const box = combobox(page, OWNERS_LABEL);
      await target48(box, 'campo de usuario', smallTargets);
      await box.click();
      await box.pressSequentially(prefix.slice(0, 2));
      await page.waitForTimeout(600);
      await expect(page.getByRole('listbox', { name: 'Usuarios disponibles' })).toBeHidden(); // con 2 no se busca
      await box.pressSequentially(prefix.slice(2));
      const options = page.getByRole('listbox', { name: 'Usuarios disponibles' }).getByRole('option');
      await expect(options).toHaveCount(8); // 9 candidatos: tope de 8
      await expect(page.getByRole('status').filter({ hasText: '8 usuarios disponibles' })).toHaveCount(1);
      await target48(options.first(), 'sugerencia', smallTargets);
      await noHScroll(page);
      await box.press('ArrowDown');
      await box.press('ArrowDown');
      await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
      await box.press('ArrowUp');
      await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
      await box.press('ArrowDown');
      const chosen = (await options.nth(1).innerText()).trim();
      await box.press('Enter');
      await expect(box).toHaveValue(chosen);
      await expect(page.getByRole('listbox', { name: 'Usuarios disponibles' })).toBeHidden();
      await expect(sentList(page)).toHaveCount(0); // Enter eligió; no envió
      await page.waitForTimeout(400);
      await box.fill('');
      await box.pressSequentially(prefix);
      await expect(options).toHaveCount(8);
      await box.press('Escape');
      await expect(page.getByRole('listbox', { name: 'Usuarios disponibles' })).toBeHidden();
      await expect(box).toHaveAttribute('aria-expanded', 'false');
      await expect(box).toHaveValue(prefix);
      expect(pageErrors).toEqual([]);
    });

    test(`[REQ-INV15-001][REQ-INV15-002][SC-015-008] ${width} px titular: invitar desde sugerencia es Pendiente y se cancela; un nombre inexistente da una fila indistinguible`, async () => {
      const page = tit.pages()[0]!;
      await openOwners(page);
      const box = combobox(page, OWNERS_LABEL);
      const send = page.getByRole('button', { name: 'Enviar invitación' });
      await box.click();
      await box.pressSequentially(prefix);
      const sugg = page.getByRole('listbox', { name: 'Usuarios disponibles' }).getByRole('option');
      await expect(sugg).toHaveCount(8);
      await box.press('ArrowDown');
      const real = (await sugg.first().innerText()).trim();
      await box.press('Enter');
      await target48(send, 'Enviar invitación', smallTargets);
      await send.click();
      await expect(page.getByText('Si la cuenta puede recibir la invitación, aparecerá en la lista')).toBeVisible();
      const realRow = sentList(page).getByRole('listitem').filter({ hasText: `@${real}` });
      await expect(realRow).toContainText('Pendiente');
      await expect(realRow).toContainText(/vence \d{4}-\d{2}-\d{2}/);
      const realPendingText = await realRow.innerText();
      // segunda invitación (ya hay 3 plazas contando la pendiente): se cancela la primera para liberar y probar el inexistente
      await target48(realRow.getByRole('button', { name: `Cancelar la invitación a @${real}` }), 'Cancelar', smallTargets);
      await realRow.getByRole('button', { name: `Cancelar la invitación a @${real}` }).click();
      await expect(realRow).toContainText('Cancelada');
      await expect(realRow.getByRole('button')).toHaveCount(0);
      await expect(page.getByRole('status').filter({ hasText: 'Invitación cancelada.' })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: 'Invitaciones enviadas' })).toBeFocused();

      await box.fill(nobody);
      await send.click();
      const ghostRow = sentList(page).getByRole('listitem').filter({ hasText: `@${nobody}` });
      await expect(ghostRow).toContainText('Pendiente');
      expect(shapeOf(await ghostRow.innerText(), nobody)).toBe(shapeOf(realPendingText, real)); // sin pistas de existencia
      await expect(ghostRow.getByRole('button', { name: `Cancelar la invitación a @${nobody}` })).toBeVisible();
      await noHScroll(page);
      await ghostRow.getByRole('button', { name: `Cancelar la invitación a @${nobody}` }).click();
      await expect(ghostRow).toContainText('Cancelada');
      expect(pageErrors).toEqual([]);
    });

    test(`[REQ-INV15-005][SC-015-010] ${width} px co-propietario ACTIVE: ve la lista, sin el nombre ajeno, y el servidor decide la cancelación`, async () => {
      const page = co.pages()[0]!;
      await openOwners(page, LOLA);
      const list = sentList(page);
      await expect(list).toBeVisible();
      const foreign = list.getByRole('listitem').filter({ hasText: 'Invitación enviada por otro titular' });
      await expect(foreign).toHaveCount(1);
      await expect(foreign).toContainText('Pendiente');
      await expect(page.getByText(`@${names.inv}`)).toHaveCount(0); // el nombre ajeno no sale del servidor
      await noHScroll(page);
      const api = await apiCall<SentRow[]>(co.request, 'GET', `/pets/${lolaId}/co-owner-invitations/sent`);
      expect(api.status).toBe(200);
      expect(JSON.stringify(api.body)).not.toContain(names.inv);
    });

    test(`[REQ-INV15-003][REQ-INV15-001][SC-015-011] ${width} px Tipi: el titular invita desde sugerencia y ve la lista; ADMIN ve y cancela la lista sin formulario de invitar`, async () => {
      const page = tit.pages()[0]!;
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/households');
      await expect(page.getByRole('heading', { name: new RegExp(HOUSE), level: 3 })).toBeVisible();
      const box = combobox(page, TIPI_LABEL);
      await target48(box, 'campo de usuario de la Manada', smallTargets);
      await box.click();
      await box.pressSequentially(prefix);
      const options = page.getByRole('listbox', { name: 'Usuarios disponibles' }).getByRole('option');
      await expect(options).toHaveCount(5); // en la Manada el tope es 5
      await box.press('ArrowDown');
      const real = (await options.first().innerText()).trim();
      await box.press('Enter');
      await target48(page.getByRole('form', { name: 'Invitar miembro' }).getByRole('button', { name: 'Invitar' }), 'Invitar', smallTargets);
      await page.getByRole('form', { name: 'Invitar miembro' }).getByRole('button', { name: 'Invitar' }).click();
      const row = sentList(page).getByRole('listitem').filter({ hasText: `@${real}` });
      await expect(row).toContainText('Pendiente');
      await noHScroll(page);

      const admPage = adm.pages()[0]!;
      await admPage.setViewportSize({ width, height: 900 });
      await admPage.goto('/households');
      await expect(admPage.getByRole('heading', { name: new RegExp(HOUSE), level: 3 })).toBeVisible();
      await expect(admPage.getByRole('form', { name: 'Invitar miembro' })).toHaveCount(0);
      await expect(admPage.getByRole('combobox', { name: TIPI_LABEL })).toHaveCount(0);
      const admRow = sentList(admPage).getByRole('listitem').filter({ hasText: `@${real}` });
      await expect(admRow).toContainText('Pendiente');
      await target48(admRow.getByRole('button', { name: `Cancelar la invitación a @${real}` }), 'Cancelar (ADMIN)', smallTargets);
      await noHScroll(admPage);
      await admRow.getByRole('button', { name: `Cancelar la invitación a @${real}` }).click();
      await expect(admRow).toContainText('Cancelada');
      expect(pageErrors).toEqual([]);
    });

    test(`[REQ-INV15-004][SC-015-012] ${width} px 429: «Demasiadas búsquedas, prueba más tarde» y el campo sigue editable`, async () => {
      const page = tit.pages()[0]!;
      const limitText = 'Demasiadas búsquedas, prueba más tarde';
      if (width !== 1280) {
        await page.route('**/api/pets/*/co-owner-invitees**', (route) =>
          route.fulfill({ status: 429, contentType: 'application/problem+json', headers: { 'retry-after': '30' }, body: JSON.stringify({ type: 'about:blank', title: 'Rate limited', status: 429, code: 'ERR-RATE-LIMITED' }) }),
        );
      }
      await openOwners(page);
      if (width === 1280) {
        let limited = false;
        for (let attempt = 0; attempt < 40 && !limited; attempt += 1) limited = (await apiCall(tit.request, 'GET', `/pets/${petId}/co-owner-invitees?q=qzx`)).status === 429;
        expect(limited).toBe(true);
      }
      const box = combobox(page, OWNERS_LABEL);
      await box.click();
      await box.pressSequentially('lim');
      await expect(page.locator('p', { hasText: limitText }).first()).toBeVisible();
      await expect(page.getByRole('status').filter({ hasText: limitText })).toHaveCount(1);
      await expect(page.getByRole('listbox', { name: 'Usuarios disponibles' })).toBeHidden();
      await expect(box).toBeEditable();
      await box.pressSequentially('x');
      await expect(box).toHaveValue('limx');
      await expect(page.getByRole('button', { name: 'Enviar invitación' })).toBeEnabled(); // se puede escribir el nombre a mano
      await noHScroll(page);
      await page.unroute('**/api/pets/*/co-owner-invitees**');
      expect(pageErrors).toEqual([]);
    });

    test(`[REQ-INV15-005][SC-015-010] ${width} px tercero y co-propietario INVITED: 404 uniforme, sin lista ni cancelación`, async () => {
      const mine = await apiCall<SentRow[]>(tit.request, 'GET', `/pets/${petId}/co-owner-invitations/sent`);
      const rowId = mine.body[0]?.id ?? '00000000-0000-4000-8000-000000000000';
      const lolaRows = await apiCall<SentRow[]>(adm.request, 'GET', `/pets/${lolaId}/co-owner-invitations/sent`);
      const lolaRowId = lolaRows.body.find((r) => r.status === 'INVITED')!.id;
      const outcomes: Array<[string, { status: number; code: string | null }]> = [];
      const probe = async (who: string, context: BrowserContext, method: 'GET' | 'DELETE', path: string): Promise<void> => {
        const r = await apiCall(context.request, method, path);
        outcomes.push([`${who} ${method} ${path.replace(/[0-9a-f-]{36}/g, ':id')}`, { status: r.status, code: r.code }]);
      };
      for (const [who, context] of [['tercero', ter], ['INVITED', inv]] as const) {
        const [pid, rid] = who === 'tercero' ? [petId, rowId] : [lolaId, lolaRowId];
        await probe(who, context, 'GET', `/pets/${pid}/co-owner-invitations/sent`);
        await probe(who, context, 'GET', `/pets/${pid}/co-owner-invitees?q=${prefix}`);
        await probe(who, context, 'DELETE', `/pets/${pid}/co-owner-invitations/sent/${rid}`);
      }
      await probe('tercero', ter, 'GET', `/households/${householdId}/invitations/sent`);
      const first = outcomes[0]![1];
      expect(first.status).toBe(404);
      for (const [label, outcome] of outcomes) expect(outcome, label).toEqual(label.includes('/households/') ? { status: 404, code: 'ERR-HOUSE-NOT-FOUND' } : first); // 404 uniforme dentro de cada ámbito (mascota / Tipi)
      // la fila de Lola sigue pendiente: el INVITED no pudo cancelar
      expect((await apiCall<SentRow[]>(adm.request, 'GET', `/pets/${lolaId}/co-owner-invitations/sent`)).body.find((r) => r.id === lolaRowId)?.status).toBe('INVITED');
      // el tercero tampoco ve la pestaña ni la lista en la SPA
      const page = ter.pages()[0]!;
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Invitaciones enviadas' })).toHaveCount(0);
      await expect(page.getByText(PET)).toHaveCount(0);
      await noHScroll(page);
    });

    test(`[NFR-015-001] ${width} px objetivos táctiles >= 48 px de alto en las pantallas recorridas`, () => {
      expect([...new Set(smallTargets)]).toEqual([]);
    });
  });
}
