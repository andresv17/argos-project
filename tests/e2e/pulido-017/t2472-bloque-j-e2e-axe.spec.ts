import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim, type AdminGoogleSim } from '../admin/admin-google-sim-support.ts';
import { openParameterBlocks } from '../admin/parameters-blocks.ts';
import { abrirCalendario, calendarioDe, elegirDia, elegirFecha } from '../helpers/calendario.ts';
import { abrirRegistro } from '../helpers/registro.ts';
import { apiCall, apiPost, createPetViaApi, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2472 [TEST] (Feature 017, Bloque J, GH #119, #123, #125, #126 y #128; `/keymaker`): e2e + axe dirigido con la API REAL (base SQLite nueva; solo Google del administrador simulado; puertos aislados).
 * Cubre J2 (calendario propio de `DateField`: abre desde el boton, teclado, elegir un dia lo cierra y devuelve el foco, Escape y clic fuera cierran sin cambiar el valor, celdas 44x48 a 320 y 48x48 desde 360,
 * sin `<input type="date">`), J1 (Parametros en tarjetas con acordeones; se abren antes de interactuar, H-17-I5), J3 (descripciones homogeneas arriba de Compartir, Escena y Archivos), J4 (Mi perfil sin
 * «Legal y acerca de»; `?tab=legal` cae a Datos) y J5 (Modo cuidador de la ficha en bloques con «Historial de rutinas» de solo lectura y sin h4 de nombre); axe sin serious/critical a 320 / 1024 / 1280.
 * Con `E2E_EVIDENCE_DIR` vuelca las medidas.
 *
 * @implements REQ-ADM17-008, REQ-ADM17-009, REQ-ADM17-010, REQ-ADM17-011, REQ-PAR17-006, REQ-PAR17-007, REQ-UXC17-005, REQ-UXC17-006, REQ-PRF17-004, REQ-PRF17-005, REQ-PRF17-006, REQ-CUI17-006, REQ-CUI17-007, REQ-CUI17-008
 * Cubre SC-017-028, SC-017-029, SC-017-030, SC-017-031, SC-017-032, NFR-017-004; EDGE-017-027, EDGE-017-028, EDGE-017-029, EDGE-017-030
 */
const ADMIN_SUB = 'google-sub-admin-t2472';
const PASSWORD = 'Clave-Segura-2026!';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const EVIDENCE = process.env['E2E_EVIDENCE_DIR'];
const evidence: Record<string, unknown> = {};

test.use({ baseURL: ADMIN_SIM_WEB_URL });
test.describe.configure({ mode: 'serial', timeout: 300_000 });

let sim: AdminGoogleSim;
let adminContext: BrowserContext;
let adminPage: Page;
let userContext: BrowserContext;
let userPage: Page;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  sim = await startAdminGoogleSim();
  userContext = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, locale: 'es-CO', timezoneId: 'America/Bogota' });
  await registerViaApi(userContext.request, `t2472.${randomUUID().slice(0, 6)}`, 'Persona J', PASSWORD, sim.databasePath);
  const created = await apiPost<{ household: { id: string } }>(userContext.request, '/households', { name: 'Casa J' });
  const petId = await createPetViaApi(userContext.request, 'Luna', 'CANINE');
  expect((await apiCall(userContext.request, 'PUT', `/pets/${petId}/assignments/${created.household.id}`)).status).toBe(200);
  userPage = await userContext.newPage();
  adminContext = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL });
  adminPage = await adminContext.newPage();
  sim.next = { kind: 'login', sub: ADMIN_SUB, email: ADMIN_EMAIL };
  await adminPage.goto('/admin');
  await adminPage.getByRole('link', { name: 'Entrar con Google' }).click();
  await expect(adminPage.getByRole('heading', { level: 1, name: 'Administración' })).toBeVisible({ timeout: 15_000 });
});
test.afterAll(async () => {
  if (EVIDENCE !== undefined) {
    mkdirSync(EVIDENCE, { recursive: true });
    writeFileSync(join(EVIDENCE, 'medidas-j.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  }
  await userContext?.close();
  await adminContext?.close();
  await sim?.stop();
});

async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
async function noHScroll(page: Page, label: string): Promise<void> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  evidence[`scroll:${label}`] = r;
  expect(r.sw, `${label}: scrollWidth ${r.sw} > clientWidth ${r.cw}`).toBeLessThanOrEqual(r.cw);
}
const focusedIso = (page: Page): Promise<string | null> => page.evaluate(() => document.activeElement?.getAttribute('data-iso') ?? null);
const weightField = (): Locator => userPage.locator('#weights-recordedAt');
const segs = async (): Promise<string[]> => [await weightField().getByLabel('Día').inputValue(), await weightField().getByLabel('Mes').inputValue(), await weightField().getByLabel('Año').inputValue()];

async function openWeight(width = 1280): Promise<void> {
  await userPage.setViewportSize({ width, height: 900 });
  await userPage.goto('/');
  await expect(userPage.getByRole('heading', { name: 'Luna', level: 2 })).toBeVisible();
  await abrirRegistro(userPage, 'Peso');
  await expect(weightField()).toBeVisible();
}

test('[SC-017-029][REQ-PAR17-006] calendario propio: abre desde el boton, sin input date, elegir un dia lo cierra, el foco vuelve al boton y el valor persiste', async () => {
  await openWeight();
  await expect(weightField().locator('input[type="date"]')).toHaveCount(0);
  const button = weightField().getByRole('button', { name: 'Abrir calendario de Fecha', exact: true });
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  const dialog = await abrirCalendario(userPage, weightField());
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.getByRole('grid')).toBeVisible();
  await elegirDia(userPage, '2026-03-14');
  await expect(button).toBeFocused();
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(await segs()).toEqual(['14', '03', '2026']);
  // Reabrir: el dia elegido aparece seleccionado.
  const again = await abrirCalendario(userPage, weightField());
  await expect(again.locator('button[data-iso="2026-03-14"]').locator('xpath=..')).toHaveAttribute('aria-selected', 'true');
  await userPage.keyboard.press('Escape');
  await expect(calendarioDe(userPage)).toHaveCount(0);
});

test('[SC-017-029][EDGE-017-029] teclado: flechas y Re Pag mueven el dia con foco, Entrar elige y cierra; Escape cierra sin cambiar el valor y devuelve el foco', async () => {
  await openWeight();
  await weightField().getByLabel('Día').fill('');
  const button = weightField().getByRole('button', { name: 'Abrir calendario de Fecha', exact: true });
  const dialog = await abrirCalendario(userPage, weightField());
  const start = await focusedIso(userPage);
  expect(start, 'el foco entra al dia inicial').toMatch(/^\d{4}-\d{2}-\d{2}$/);
  await userPage.keyboard.press('ArrowRight');
  const next = await focusedIso(userPage);
  expect(next).not.toBe(start);
  await userPage.keyboard.press('ArrowDown');
  const down = await focusedIso(userPage);
  expect(new Date(`${down}T00:00:00Z`).getTime() - new Date(`${next}T00:00:00Z`).getTime()).toBe(7 * 86_400_000);
  await userPage.keyboard.press('PageDown');
  expect((await focusedIso(userPage))!.slice(0, 7), 'Re Pag cambia de mes').not.toBe(down!.slice(0, 7));
  // Un solo tabindex 0 en la grilla (roving) y foco atrapado: Tab recorre en circulo dentro del dialogo.
  expect(await dialog.locator('button[data-iso][tabindex="0"]').count()).toBe(1);
  for (let i = 0; i < 12; i += 1) {
    await userPage.keyboard.press('Tab');
    expect(await userPage.evaluate(() => document.activeElement?.closest('[role=dialog]') !== null), 'el foco no escapa del dialogo').toBe(true);
  }
  const target = await dialog.locator('button[data-iso][tabindex="0"]').getAttribute('data-iso');
  await dialog.locator('button[data-iso][tabindex="0"]').focus();
  await userPage.keyboard.press('Enter');
  await expect(calendarioDe(userPage)).toHaveCount(0);
  await expect(button).toBeFocused();
  const [d, m, y] = await segs();
  expect(`${y}-${m}-${d}`).toBe(target);
  // Escape: cierra sin cambiar el valor.
  const saved = await segs();
  await abrirCalendario(userPage, weightField());
  await userPage.keyboard.press('ArrowRight');
  await userPage.keyboard.press('Escape');
  await expect(calendarioDe(userPage)).toHaveCount(0);
  await expect(button).toBeFocused();
  expect(await segs()).toEqual(saved);
});

for (const width of VIEWPORT_WIDTHS) {
  test(`[SC-017-029][EDGE-017-027][NFR-017-004] ${width} px: celdas del calendario ${width < 360 ? '44x48' : '48x48'}, sin scroll horizontal y axe sin serious/critical con el dialogo abierto`, async () => {
    await openWeight(width);
    const dialog = await abrirCalendario(userPage, weightField());
    const cells = await dialog.locator('button[data-iso]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }));
    expect(cells.length).toBeGreaterThanOrEqual(28);
    evidence[`celdas:${width}`] = { minW: Math.min(...cells.map((c) => c.w)), minH: Math.min(...cells.map((c) => c.h)) };
    for (const c of cells) {
      expect(c.h).toBeGreaterThanOrEqual(47.5);
      expect(c.w).toBeGreaterThanOrEqual(width < 360 ? 43.5 : 47.5);
    }
    const controls = await dialog.locator('button:not([data-iso]), select').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    for (const h of controls) expect(h).toBeGreaterThanOrEqual(47.5);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(-0.5);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
    await noHScroll(userPage, `calendario ${width}`);
    expect(await axeSerious(userPage), `axe calendario abierto ${width}`).toEqual([]);
    await userPage.keyboard.press('Escape');
    await expect(calendarioDe(userPage)).toHaveCount(0);
  });
}

test('[SC-017-028][REQ-ADM17-008..011] /admin Parametros: h2 «Parametros», tres tarjetas hermanas, acordeones plegados que se abren antes de interactuar y sin «Cambios sin guardar» en la tarjeta de plataforma', async () => {
  await adminPage.setViewportSize({ width: 1280, height: 900 });
  await adminPage.goto('/admin#parametros');
  await adminPage.reload();
  await expect(adminPage.getByRole('heading', { level: 2, name: 'Parámetros', exact: true })).toBeVisible({ timeout: 20_000 });
  const platform = adminPage.getByTestId('platform-parameters');
  const limits = adminPage.getByTestId('scene-limits');
  const blocks = adminPage.getByTestId('blocks-card');
  await expect(platform.getByRole('heading', { level: 3, name: 'Parámetros de la plataforma' })).toBeVisible();
  await expect(limits.getByRole('heading', { level: 3, name: 'Límites de escenas' })).toBeVisible({ timeout: 20_000 });
  await expect(blocks.getByRole('heading', { level: 3, name: 'Texto base de la escena' })).toBeVisible();
  // Tarjetas hermanas: ninguna contiene a otra, cada una con su borde.
  for (const card of [platform, limits, blocks]) {
    await expect(card).toHaveCSS('border-top-width', '1px');
    expect(await card.evaluate((el) => document.getElementById('parameters-heading')?.closest('section')?.contains(el) === true), 'la tarjeta vive bajo el h2 «Parámetros»').toBe(true);
  }
  expect(await adminPage.evaluate(() => document.querySelectorAll('[data-testid="platform-parameters"] [data-testid="scene-limits"], [data-testid="scene-limits"] [data-testid="blocks-card"]').length)).toBe(0);
  await expect(adminPage.getByRole('navigation', { name: 'En esta pantalla' })).toBeVisible();
  // Acordeones de plataforma: plegados con resumen; se abren antes de interactuar (H-17-I5).
  const toggles = adminPage.locator('button[id^="par-block-"][id$="-btn"]');
  await expect(toggles).toHaveCount(3); // album, escena y «otros» (solo lectura); «accounts» es condicional
  const n = await toggles.count();
  for (let i = 0; i < n; i += 1) {
    const t = toggles.nth(i);
    await expect(t).toHaveAttribute('aria-expanded', 'false');
    expect((await t.innerText()).trim().length, 'el resumen es visible plegado').toBeGreaterThan(10);
  }
  await expect(platform.getByText('Cambios sin guardar')).toHaveCount(0);
  await openParameterBlocks(adminPage);
  for (let i = 0; i < n; i += 1) await expect(toggles.nth(i)).toHaveAttribute('aria-expanded', 'true');
  await expect(adminPage.getByLabel('Máximo de fotos por mascota')).toBeVisible();
  // Acordeones de Limites (cinco) tambien plegados al inicio.
  const limitToggles = limits.locator('button[id^="lim-block-"][id$="-btn"]');
  await expect(limitToggles).toHaveCount(5);
  await expect(limitToggles.first()).toHaveAttribute('aria-expanded', 'false');
  await limitToggles.first().click();
  await expect(limitToggles.first()).toHaveAttribute('aria-expanded', 'true');
  await limitToggles.first().press('Enter');
  await expect(limitToggles.first()).toHaveAttribute('aria-expanded', 'false');
});

test('[SC-017-030][REQ-UXC17-005][REQ-UXC17-006] descripciones homogeneas arriba de Compartir, Escena y Archivos, una sola vez y sin «Argos» ni tamaño maximo', async () => {
  await userPage.setViewportSize({ width: 1280, height: 900 });
  await userPage.goto('/');
  await expect(userPage.getByRole('heading', { name: 'Luna', level: 2 })).toBeVisible();
  // Compartir (ficha).
  await userPage.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
  const share = userPage.getByRole('region', { name: 'Para qué sirve compartir con tu veterinario' });
  await expect(share).toBeVisible();
  await expect(share).toContainText('Compartir sirve para que tu veterinario consulte la información de Luna sin necesitar cuenta.');
  await expect(share).not.toContainText('Argos');
  await expect(userPage.getByText('Compartir sirve para que tu veterinario consulte la información de Luna')).toHaveCount(1);
  await expect(userPage.getByText('solo ve lo que elijas aquí')).toHaveCount(0);
  // Archivos (ficha).
  await abrirRegistro(userPage, 'Historial / archivos');
  const files = userPage.getByRole('region', { name: 'Para qué sirve Historial / archivos', exact: true });
  await expect(files).toBeVisible();
  await expect(files).toContainText('Formatos permitidos: PDF, JPEG, PNG o WebP.');
  await expect(files).not.toContainText(/\bMB\b|tamaño máximo|máximo de/i);
  await expect(userPage.getByText('Aún no hay archivos clínicos.')).toBeVisible();
  const filesY = (await files.boundingBox())!.y;
  const card = userPage.getByRole('region', { name: 'Archivos', exact: true });
  expect(filesY, 'la descripcion va arriba de la tarjeta de trabajo').toBeLessThan((await card.boundingBox())!.y);
  // Escena (Tipi).
  const notice = await userContext.request.get('/api/scene-consent/notice');
  const body = (await notice.json()) as { noticeVersion: string; providerId: string; scopes: string[] };
  const consent = await userContext.request.post('/api/scene-consent', { headers: { 'X-Argos-Request': '1' }, data: body });
  expect([204, 409]).toContain(consent.status());
  await userPage.goto('/households');
  await userPage.getByRole('tab', { name: 'Escena', exact: true }).click();
  const scene = userPage.getByRole('region', { name: 'Para qué sirve la escena' });
  await expect(scene).toBeVisible({ timeout: 20_000 });
  await expect(scene).toContainText('Para crearla enviamos imágenes a un servicio de inteligencia artificial de terceros');
  const mine = userPage.getByRole('region', { name: 'Mi Manada' });
  expect((await scene.boundingBox())!.y, 'la descripcion va antes de «Mi Manada»').toBeLessThan((await mine.boundingBox())!.y);
});

test('[SC-017-031][REQ-PRF17-004..006][EDGE-017-030] Mi perfil: tres grupos sin «Legal y acerca de»; ?tab=legal normaliza a Datos con replace', async () => {
  await userPage.setViewportSize({ width: 1280, height: 900 });
  await userPage.goto('/cuenta');
  await expect(userPage.getByRole('tab')).toHaveCount(3);
  for (const name of [/Datos personales/, /Seguridad y sesión/, /Preferencias/]) await expect(userPage.getByRole('tab', { name })).toBeVisible();
  await expect(userPage.getByText('Legal y acerca de')).toHaveCount(0);
  const before = await userPage.evaluate(() => history.length);
  await userPage.goto('/cuenta?tab=legal');
  await expect(userPage).toHaveURL(/\/cuenta$/);
  await expect(userPage.getByRole('tab', { name: /Datos personales/ })).toHaveAttribute('aria-selected', 'true');
  expect(await userPage.evaluate(() => history.length)).toBeLessThanOrEqual(before + 1);
  await expect(userPage.getByRole('navigation', { name: 'Legal' }).getByRole('link', { name: 'Términos de uso' })).toBeVisible();
});

test('[SC-017-032][REQ-CUI17-006..008] ficha, Modo cuidador en bloques: finalidad, Pendientes de hoy, Historial de rutinas de solo lectura sin h4 de nombre, luego gestion', async () => {
  await userPage.setViewportSize({ width: 1280, height: 900 });
  await userPage.goto('/');
  await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const ficha = userPage.getByRole('region', { name: /^Modo cuidador de / });
  const purpose = ficha.getByRole('heading', { level: 3, name: 'Para qué sirve el Modo cuidador' });
  const today = ficha.getByRole('heading', { level: 3, name: 'Pendientes de hoy' });
  const history = ficha.getByRole('heading', { level: 3, name: 'Historial de rutinas' });
  const routines = ficha.getByRole('heading', { level: 3, name: 'Rutinas de cuidado' });
  for (const h of [purpose, today, history, routines]) await expect(h).toBeVisible();
  await expect(ficha.getByRole('heading', { level: 3, name: 'Hoy', exact: true })).toHaveCount(0);
  const ys = [await purpose.boundingBox(), await today.boundingBox(), await history.boundingBox(), await routines.boundingBox()].map((b) => b!.y);
  expect(ys, 'orden: finalidad, pendientes, historial, gestion').toEqual([...ys].sort((a, b) => a - b));
  const region = ficha.getByRole('region', { name: 'Historial de rutinas' });
  await region.getByRole('button', { name: /^Historial de rutinas: Mostrar$/ }).click();
  await expect(region.getByRole('heading', { level: 4 })).toHaveCount(0);
  await expect(region.getByRole('button', { name: /Nueva rutina|Desactivar|Editar|Registrar|Omitir|Borrar/ })).toHaveCount(0);
});

for (const width of VIEWPORT_WIDTHS) {
  test(`[SC-017-028][SC-017-030..032][NFR-017-004] ${width} px: axe sin serious/critical y sin scroll horizontal en Parametros, Mi perfil, ficha (Compartir, Archivos, Modo cuidador) y Escena`, async () => {
    // /admin → Parametros con todos los acordeones abiertos.
    await adminPage.setViewportSize({ width, height: 900 });
    await adminPage.goto('/admin#parametros');
    await adminPage.reload();
    await expect(adminPage.getByTestId('scene-limits').getByRole('heading', { level: 3, name: 'Límites de escenas' })).toBeVisible({ timeout: 20_000 });
    await openParameterBlocks(adminPage);
    const lim = adminPage.getByTestId('scene-limits').locator('button[id^="lim-block-"][id$="-btn"]');
    for (let i = 0; i < (await lim.count()); i += 1) if ((await lim.nth(i).getAttribute('aria-expanded')) === 'false') await lim.nth(i).click();
    await noHScroll(adminPage, `parametros ${width}`);
    expect(await axeSerious(adminPage), `axe Parametros ${width}`).toEqual([]);

    // Mi perfil.
    await userPage.setViewportSize({ width, height: 900 });
    for (const tab of ['datos', 'seguridad', 'preferencias']) {
      await userPage.goto(`/cuenta?tab=${tab}`);
      await expect(userPage.getByRole('tab', { selected: true })).toBeVisible();
      await noHScroll(userPage, `perfil ${tab} ${width}`);
      expect(await axeSerious(userPage), `axe Mi perfil ${tab} ${width}`).toEqual([]);
    }

    // Ficha: Compartir, Archivos, Modo cuidador.
    await userPage.goto('/');
    await expect(userPage.getByRole('heading', { name: 'Luna', level: 2 })).toBeVisible();
    await userPage.getByRole('tab', { name: 'Compartir con veterinario', exact: true }).click();
    await expect(userPage.getByRole('region', { name: 'Para qué sirve compartir con tu veterinario' })).toBeVisible();
    await noHScroll(userPage, `compartir ${width}`);
    expect(await axeSerious(userPage), `axe Compartir ${width}`).toEqual([]);
    await abrirRegistro(userPage, 'Historial / archivos');
    await expect(userPage.getByRole('region', { name: 'Para qué sirve Historial / archivos', exact: true })).toBeVisible();
    await noHScroll(userPage, `archivos ${width}`);
    expect(await axeSerious(userPage), `axe Archivos ${width}`).toEqual([]);
    await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
    await expect(userPage.getByRole('region', { name: /^Modo cuidador de / }).getByRole('heading', { level: 3, name: 'Historial de rutinas' })).toBeVisible();
    await noHScroll(userPage, `cuidador ficha ${width}`);
    expect(await axeSerious(userPage), `axe Modo cuidador ficha ${width}`).toEqual([]);

    // Escena.
    await userPage.goto('/households');
    await userPage.getByRole('tab', { name: 'Escena', exact: true }).click();
    await expect(userPage.getByRole('region', { name: 'Para qué sirve la escena' })).toBeVisible({ timeout: 20_000 });
    await noHScroll(userPage, `escena ${width}`);
    expect(await axeSerious(userPage), `axe Escena ${width}`).toEqual([]);
  });
}

// Aislado y al final a proposito: el clic en el fondo cierra el calendario, pero hoy el foco NO vuelve al boton (el `mousedown` del fondo cierra y devuelve el foco, y la accion por defecto del
// `mousedown` lo lleva despues a `body`): hallazgo de src/presentation/web/components/CalendarDialog.tsx (`handleBackdrop`, `onMouseDown`), fuera del alcance de T2472.
test('[SC-017-029][EDGE-017-029] clic en el fondo: cierra sin cambiar el valor y el foco vuelve al boton', async () => {
  await openWeight();
  await elegirFecha(userPage, weightField(), '2026-03-14');
  const button = weightField().getByRole('button', { name: 'Abrir calendario de Fecha', exact: true });
  const saved = await segs();
  await abrirCalendario(userPage, weightField());
  await userPage.mouse.click(5, 5);
  await expect(calendarioDe(userPage)).toHaveCount(0);
  expect(await segs()).toEqual(saved);
  await expect(button).toBeFocused();
});
