import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim, type AdminGoogleSim } from '../admin/admin-google-sim-support.ts';
import { apiCall, apiPost, createPetViaApi, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2455 [TEST] (Feature 017, Bloque I, GH #119 y #123; `/keymaker`): e2e + axe dirigido con la API REAL (servidor de produccion, base SQLite nueva; lo unico simulado es Google del administrador y el
 * generador de imagen; puertos aislados del harness de 009). Cubre: (1) acordeon de Parametros: cada prueba ABRE el bloque antes de interactuar (H-17-I5), resumen visible plegado, «● Cambios sin guardar»,
 * borradores que sobreviven al plegar, teclado; (2) techo mensual de 100 USD con confirmacion al superar 5 USD («Sí, subir a 100,00 USD» / «Cancelar»; foco al grupo, Esc cancela, Enter no confirma);
 * (3) Modo cuidador: finalidad en manadas y ficha, bloques y orden; (4) Escena: sin fila de plataforma ni «Generaciones tuyas», «Tu disponibilidad», fecha de renovacion visible, mensaje de bloqueo sin cifras
 * (el cupo global agotado no se puede provocar con el generador simulado: se intercepta la respuesta 409 del POST, el resto de la interfaz es real); (5) axe sin serious/critical y medidas a 320 / 1024 / 1280.
 * Con `E2E_EVIDENCE_DIR` vuelca las medidas.
 *
 * @implements REQ-ADM17-001, REQ-ADM17-002, REQ-ADM17-004, REQ-ADM17-005, REQ-ADM17-006, REQ-CUI17-003, REQ-CUI17-004, REQ-ESC17-001, REQ-ESC17-002, REQ-ESC17-003
 * Cubre SC-017-023, SC-017-024, SC-017-025, SC-017-026, SC-017-027, NFR-017-004; EDGE-017-022, EDGE-017-024, EDGE-017-025, EDGE-017-026
 */
const ADMIN_SUB = 'google-sub-admin-t2455';
const PASSWORD = 'Clave-Segura-2026!';
const CSRF = { 'X-Argos-Request': '1' } as const;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const MIN = 48;
const CAP_SEED = 5_000_000;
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
  userContext = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL });
  await registerViaApi(userContext.request, `t2455.${randomUUID().slice(0, 6)}`, 'Persona I', PASSWORD, sim.databasePath);
  const created = await apiPost<{ household: { id: string } }>(userContext.request, '/households', { name: 'Casa I' });
  for (const name of ['Luna', 'Max']) {
    const petId = await createPetViaApi(userContext.request, name, 'CANINE');
    expect((await apiCall(userContext.request, 'PUT', `/pets/${petId}/assignments/${created.household.id}`)).status).toBe(200);
  }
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
    writeFileSync(join(EVIDENCE, 'medidas-i.json'), `${JSON.stringify(evidence, null, 2)}\n`);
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
async function minSize(loc: Locator, label: string, minH: number): Promise<void> {
  const list = await loc.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { name: ((e.getAttribute('aria-label') ?? e.textContent) ?? '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }));
  expect(list.length, `${label}: sin elementos`).toBeGreaterThan(0);
  evidence[`medidas:${label}`] = list;
  for (const b of list) {
    expect(b.h, `${label} «${b.name}» alto`).toBeGreaterThanOrEqual(minH - 0.5);
    expect(b.w, `${label} «${b.name}» ancho`).toBeGreaterThanOrEqual(MIN - 0.5);
  }
}

interface LimitItem { key: string; value: number | string }
async function limitValue(key: string): Promise<number | string> {
  const response = await adminContext.request.get('/api/admin/scene-limits');
  expect(response.status()).toBe(200);
  return ((await response.json()) as { items: LimitItem[] }).items.find((i) => i.key === key)!.value;
}
async function putLimit(key: string, value: number | string): Promise<number> {
  const list = await adminContext.request.get('/api/admin/scene-limits');
  const response = await adminContext.request.put(`/api/admin/scene-limits/${encodeURIComponent(key)}`, { headers: { ...CSRF, 'If-Match': list.headers()['etag']!, 'Content-Type': 'application/json' }, data: { value } });
  return response.status();
}

const TITLES = ['Plataforma', 'Por persona', 'Costos', 'Protección antiabuso', 'Límites de escena y plataforma'] as const; // 023 (T3536, decisión 4 de Neo)
const headerOf = (section: Locator, title: string): Locator => section.getByRole('button', { name: new RegExp(`^${title}`) });
/** H-17-I5: abre el bloque (si esta plegado) y espera su region antes de interactuar. */
async function openBlock(section: Locator, title: string): Promise<Locator> {
  const header = headerOf(section, title);
  if ((await header.getAttribute('aria-expanded')) !== 'true') await header.click();
  await expect(header).toHaveAttribute('aria-expanded', 'true');
  const region = section.getByRole('region', { name: new RegExp(`^${title}`) });
  await expect(region).toBeVisible();
  return region;
}
async function openParametros(width = 1280): Promise<Locator> {
  await adminPage.setViewportSize({ width, height: 900 });
  await adminPage.goto('/admin#parametros');
  await adminPage.reload();
  const section = adminPage.getByTestId('scene-limits');
  await expect(section.getByRole('heading', { level: 3, name: 'Límites de escenas' })).toBeVisible({ timeout: 20_000 });
  await expect(section.locator('[data-limit-key]')).toHaveCount(11);
  return section;
}

test('[SC-017-023][SC-017-025] acordeon: cinco bloques plegados con resumen, teclado, borrador sobrevive al plegar y «● Cambios sin guardar»', async () => {
  const section = await openParametros();
  // Plegados al inicio, con resumen visible y panel oculto.
  for (const title of TITLES) {
    const header = headerOf(section, title);
    await expect(header).toHaveAttribute('aria-expanded', 'false');
  }
  await expect(headerOf(section, TITLES[0])).toContainText(/Techo [\d.,]+ USD · \d+ imágenes? al mes/);
  await expect(headerOf(section, TITLES[1])).toContainText(/\d+ generaciones? por persona, por (día|semana|mes)/);
  await expect(headerOf(section, TITLES[2])).toContainText(/Gemini [\d.]+: [\d.,]+ USD por imagen/);
  await expect(headerOf(section, TITLES[3])).toContainText(/intentos al día/);
  await expect(headerOf(section, TITLES[4])).toContainText(/Hasta \d+ mascotas? por escena/);
  await expect(section.getByText(/T_GEN|T_LEASE|micro/)).toHaveCount(0);

  // Teclado: Enter abre y Espacio pliega, sin trampa de foco.
  const quota = headerOf(section, TITLES[1]);
  await quota.focus();
  await quota.press('Enter');
  await expect(quota).toHaveAttribute('aria-expanded', 'true');
  await quota.press(' ');
  await expect(quota).toHaveAttribute('aria-expanded', 'false');

  // Borrador: se abre antes de escribir; el periodo en borrador actualiza el alcance sin guardar (EDGE-017-024).
  const region = await openBlock(section, TITLES[1]);
  const maxCard = region.locator('[data-limit-key="scene.user_quota.max"]');
  const field = maxCard.getByLabel('Generaciones por persona (generaciones)');
  const saved = await field.inputValue();
  await field.fill('9');
  await expect(quota).toContainText('● Cambios sin guardar');
  const periodCard = region.locator('[data-limit-key="scene.user_quota.period"]');
  const before = await maxCard.innerText();
  await periodCard.getByRole('radio', { name: 'Día' }).check();
  await expect.poll(async () => maxCard.innerText(), 'el alcance sigue al periodo del formulario').not.toBe(before);
  await periodCard.getByRole('radio', { name: 'Mes' }).check();
  // Plegar conserva el borrador y el aviso; el panel queda fuera del arbol de accesibilidad.
  await quota.click();
  await expect(quota).toHaveAttribute('aria-expanded', 'false');
  await expect(quota).toContainText('● Cambios sin guardar');
  await quota.click();
  await expect(field).toHaveValue('9');
  await field.fill(saved);
  await expect(quota).not.toContainText('● Cambios sin guardar');
});

test('[SC-017-024][EDGE-017-022] techo de 100 USD: sin maximo, confirmacion al superar 5 USD (foco al grupo, Enter no confirma, Esc y Cancelar no guardan) y «Sí, subir a 100,00 USD» guarda', async () => {
  const section = await openParametros();
  const region = await openBlock(section, TITLES[0]);
  const card = region.locator('[data-limit-key="scene.monthly_cap_micro_usd"]');
  const field = card.getByLabel('Techo mensual de gasto (USD)');
  await expect(card).toContainText('Mínimo 0,000001 USD, sin máximo.');
  await expect(section.getByText(/Entre 0,000001 y 5,00 USD/)).toHaveCount(0);
  expect(await limitValue('scene.monthly_cap_micro_usd')).toBe(CAP_SEED);

  // La vista previa (500 ms tras escribir y de nuevo al salir del campo) cambia la altura de la tarjeta y puede perder un clic en «Guardar» a mitad de camino: se envia el formulario con Enter desde el campo.
  const save = async (): Promise<void> => {
    await expect(card.getByRole('status').first()).toContainText('caben');
    await field.press('Enter');
  };
  await field.fill('100');
  await save();
  const group = card.getByRole('group', { name: '¿Subir el techo mensual a 100,00 USD?' });
  await expect(group).toBeVisible();
  await expect(group).toBeFocused();
  const yes = group.getByRole('button', { name: 'Confirmar techo mensual de 100,00 USD' });
  await expect(yes).toHaveText('Sí, subir a 100,00 USD');
  await expect(group.getByRole('button', { name: 'Cancelar' })).toBeVisible();
  expect(await limitValue('scene.monthly_cap_micro_usd'), 'nada se envia antes de confirmar').toBe(CAP_SEED);

  // Enter sobre el grupo NO confirma.
  await group.press('Enter');
  await expect(group).toBeVisible();
  expect(await limitValue('scene.monthly_cap_micro_usd')).toBe(CAP_SEED);

  // Esc cancela: el grupo desaparece, el foco vuelve al campo y el borrador queda.
  await group.press('Escape');
  await expect(group).toHaveCount(0);
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('100');
  expect(await limitValue('scene.monthly_cap_micro_usd')).toBe(CAP_SEED);

  // Cancelar mantiene el valor guardado.
  await save();
  await expect(group).toBeFocused();
  await group.getByRole('button', { name: 'Cancelar' }).click();
  await expect(group).toHaveCount(0);
  await expect(field).toBeFocused();
  expect(await limitValue('scene.monthly_cap_micro_usd')).toBe(CAP_SEED);

  // Confirmar guarda 100 USD y la tarjeta lo muestra.
  await save();
  await expect(group).toBeFocused();
  await yes.click();
  await expect(card.getByRole('status').filter({ hasText: 'Guardado: Techo mensual de gasto.' })).toBeVisible();
  expect(await limitValue('scene.monthly_cap_micro_usd')).toBe(100_000_000);
  await expect(card).toContainText('100,00 USD');
  expect(await putLimit('scene.monthly_cap_micro_usd', CAP_SEED)).toBe(200);
});

test('[SC-017-026] Modo cuidador de la Manada y de la ficha: finalidad al inicio (mismo parrafo), bloques y Cuidadores antes de Enlaces', async () => {
  await userPage.setViewportSize({ width: 1280, height: 900 });
  await userPage.goto('/households');
  await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const tipi = userPage.getByRole('region', { name: 'Modo cuidador', exact: true });
  await expect(tipi.getByRole('heading', { level: 3, name: 'Para qué sirve el Modo cuidador' })).toBeVisible();
  const body = 'El Modo cuidador sirve para cuidar juntos a una mascota.';
  await expect(tipi.getByText(body)).toBeVisible();
  await expect(tipi.getByText('Aquí ves las mascotas de esta Manada.')).toBeVisible();
  await expect(tipi.getByText(/Revisa las rutinas de cuidado de hoy de las mascotas de esta Manada/)).toHaveCount(0);
  await expect(tipi.getByRole('heading', { level: 3, name: 'Mascotas que ver' })).toBeVisible();
  await expect(tipi.getByRole('heading', { level: 3, name: 'Pendientes de hoy' })).toBeVisible();
  await expect(tipi.getByRole('heading', { level: 3, name: 'Historial de rutinas' })).toBeVisible();

  await userPage.goto('/');
  await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const ficha = userPage.getByRole('region', { name: /^Modo cuidador de / });
  await expect(ficha.getByRole('heading', { level: 3, name: 'Para qué sirve el Modo cuidador' })).toBeVisible();
  await expect(ficha.getByText(body)).toBeVisible();
  await expect(ficha.getByText('Como propietario, creas las rutinas, decides qué puede hacer cada cuidador y puedes dar un enlace temporal a alguien sin cuenta.')).toBeVisible();
  const access = ficha.getByRole('heading', { level: 3, name: 'Cuidadores registrados en tu tipi' });
  const links = ficha.getByRole('heading', { level: 3, name: /^Enlaces temporales/ });
  await expect(access).toBeVisible();
  await expect(links).toBeVisible();
  expect((await access.boundingBox())!.y, 'Cuidadores y permisos va antes que Enlaces temporales').toBeLessThan((await links.boundingBox())!.y);
  // J5 (T2465/T2470, REQ-CUI17-006/007): la ficha adopta los bloques de manadas y suma «Historial de rutinas» (solo lectura): finalidad → Pendientes de hoy → Historial → gestión.
  const today = ficha.getByRole('heading', { level: 3, name: 'Pendientes de hoy' });
  const history = ficha.getByRole('heading', { level: 3, name: 'Historial de rutinas' });
  const routines = ficha.getByRole('heading', { level: 3, name: 'Rutinas de cuidado' });
  await expect(today).toBeVisible();
  await expect(history).toBeVisible();
  await expect(ficha.getByRole('heading', { level: 3, name: 'Hoy', exact: true })).toHaveCount(0);
  const y = async (l: typeof today): Promise<number> => (await l.boundingBox())!.y;
  expect(await y(today)).toBeLessThan(await y(history));
  expect(await y(history)).toBeLessThan(await y(routines));
  const historyRegion = ficha.getByRole('region', { name: 'Historial de rutinas' });
  await historyRegion.getByRole('button', { name: /^Historial de rutinas: Mostrar$/ }).click();
  await expect(historyRegion.getByRole('heading', { level: 4 })).toHaveCount(0); // una sola mascota: sin h4 con el nombre
  await expect(historyRegion.getByRole('button', { name: /Nueva rutina|Desactivar|Editar|Registrar|Omitir|Borrar/ })).toHaveCount(0); // solo lectura
});

test('[SC-017-027][EDGE-017-025][EDGE-017-026] Escena: «Tu disponibilidad» directa con fecha, sin plataforma ni «Generaciones tuyas»; bloqueos sin cifras', async () => {
  await userPage.setViewportSize({ width: 1280, height: 900 });
  const notice = await apiCall<{ noticeVersion: string; providerId: string; scopes: string[] }>(userContext.request, 'GET', '/scene-consent/notice');
  const consent = await userContext.request.post('/api/scene-consent', { headers: CSRF, data: { noticeVersion: notice.body.noticeVersion, providerId: notice.body.providerId, scopes: notice.body.scopes } });
  expect(consent.status(), await consent.text()).toBe(204);
  await userPage.goto('/households');
  await userPage.getByRole('tab', { name: 'Escena', exact: true }).click();
  const block = userPage.getByRole('region', { name: 'Mi Manada' });
  const panel = block.getByTestId('scene-allowances');
  await expect(panel.getByRole('heading', { name: 'Tu disponibilidad' })).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText(/Te quedan 5 de 5 generaciones este mes\. Se renueva el \d+ de \w+( de \d{4})?\./)).toBeVisible();
  await expect(block.getByText(/Imágenes de la plataforma|Generaciones tuyas|Tus generaciones|Quedan \d+ de \d+ este mes/)).toHaveCount(0);
  await expect(panel.getByText(/USD|costo|presupuesto/i)).toHaveCount(0);

  // Cupo global agotado: el simulado no lo provoca; se responde 409 al POST y la interfaz compone su texto con los remanentes reales.
  await userPage.route('**/scene/generate', (route) => route.fulfill({ status: 409, contentType: 'application/problem+json', body: JSON.stringify({ code: 'ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED' }) }));
  await block.getByRole('button', { name: /Regenerar imagen|Crear imagen|Reintentar/ }).click();
  const alert = block.getByRole('alert');
  await expect(alert).toBeVisible({ timeout: 20_000 });
  const text = (await alert.innerText()).replace(/\s+/g, ' ').trim();
  expect(text).toContain('Por ahora no hay imágenes disponibles');
  expect(text).toMatch(/Las imágenes de este período ya se usaron entre todos\. Podrás generar de nuevo el \d+ de \w+( de \d{4})?\. Tu imagen actual sigue disponible\./);
  expect(text, 'sin cifras globales ni «cupo de la plataforma»').not.toMatch(/\b80\b|\d+ imágenes|cupo de la plataforma|409|USD/i);
  await userPage.unroute('**/scene/generate');
});

for (const width of VIEWPORT_WIDTHS) {
  test(`[SC-017-023..027][NFR-017-004] ${width} px: axe sin serious/critical y medidas en Parametros (bloques abiertos), Modo cuidador (Tipi y ficha) y Escena`, async () => {
    // /admin → Parametros con los cinco bloques abiertos.
    const section = await openParametros(width);
    await minSize(section.getByRole('button', { name: new RegExp(`^(${TITLES.join('|')})`) }), `encabezados de bloque ${width}`, 56);
    for (const title of TITLES) await openBlock(section, title);
    await noHScroll(adminPage, `parametros ${width}`);
    await minSize(section.locator('input[type="text"], form button[type="submit"]'), `campos y Guardar ${width}`, MIN);
    expect(await axeSerious(adminPage), `axe Parametros ${width}`).toEqual([]);
    // Con la confirmacion visible.
    const card = section.locator('[data-limit-key="scene.monthly_cap_micro_usd"]');
    await card.getByLabel('Techo mensual de gasto (USD)').fill('100');
    await card.getByRole('button', { name: /^Guardar/ }).click();
    const group = card.getByRole('group', { name: '¿Subir el techo mensual a 100,00 USD?' });
    await expect(group).toBeVisible();
    await minSize(group.getByRole('button'), `confirmacion ${width}`, MIN);
    await noHScroll(adminPage, `confirmacion ${width}`);
    expect(await axeSerious(adminPage), `axe confirmacion ${width}`).toEqual([]);
    await group.getByRole('button', { name: 'Cancelar' }).click();

    // Modo cuidador de la Manada y de la ficha.
    await userPage.setViewportSize({ width, height: 900 });
    await userPage.goto('/households');
    await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
    const tipi = userPage.getByRole('region', { name: 'Modo cuidador', exact: true });
    await expect(tipi.getByRole('heading', { level: 3, name: 'Mascotas que ver' })).toBeVisible();
    await noHScroll(userPage, `cuidador tipi ${width}`);
    await minSize(tipi.getByRole('group', { name: 'Mascotas que ver' }).locator('label'), `casillas (fila) ${width}`, MIN);
    expect(await axeSerious(userPage), `axe Modo cuidador Tipi ${width}`).toEqual([]);
    await userPage.goto('/');
    await userPage.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
    await expect(userPage.getByRole('region', { name: /^Modo cuidador de / }).getByRole('heading', { level: 3, name: 'Para qué sirve el Modo cuidador' })).toBeVisible();
    await noHScroll(userPage, `cuidador ficha ${width}`);
    expect(await axeSerious(userPage), `axe Modo cuidador ficha ${width}`).toEqual([]);

    // Escena.
    await userPage.goto('/households');
    await userPage.getByRole('tab', { name: 'Escena', exact: true }).click();
    const panel = userPage.getByRole('region', { name: 'Mi Manada' }).getByTestId('scene-allowances');
    await expect(panel.getByRole('heading', { name: 'Tu disponibilidad' })).toBeVisible({ timeout: 20_000 });
    await noHScroll(userPage, `escena ${width}`);
    expect(await axeSerious(userPage), `axe Escena ${width}`).toEqual([]);
  });
}

// Aislado a proposito (un fallo aqui no tapa el resto): un bloque plegado debe quedar oculto de verdad (no solo con el atributo `hidden`), fuera del orden de tabulacion y del arbol de accesibilidad (sati T2440 §1.2).
test('[SC-017-023] un bloque plegado queda realmente oculto (display none), sin campos enfocables', async () => {
  const section = await openParametros();
  for (const title of TITLES) {
    const panel = section.locator(`#lim-block-${{ [TITLES[0]]: 'budget', [TITLES[1]]: 'user', [TITLES[2]]: 'costs', [TITLES[3]]: 'abuse', [TITLES[4]]: 'scene' }[title]}-panel`);
    expect(await panel.evaluate((el) => getComputedStyle(el).display), `«${title}» plegado`).toBe('none');
    await expect(section.getByRole('region', { name: new RegExp(`^${title}`) })).toBeHidden();
  }
  await expect(section.getByLabel('Techo mensual de gasto (USD)')).toBeHidden();
});
