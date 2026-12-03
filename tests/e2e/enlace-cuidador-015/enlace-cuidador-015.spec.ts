/**
 * T2061 [GH:#90] (Feature 015, Bloque E): recorrido e2e del enlace temporal de cuidador contra la API y la SPA reales, con dos contextos (titular con sesión y cuidador anónimo en `/c/#token`).
 * Cubre: (1) crear (nombre, 72 h por defecto, token una sola vez, Copiar), listar y revocar en 1 clic; (2) `/c/#token`: vista válida, marcar, deshacer (sin diálogo fuera de medicación; con casilla
 * «Confirmo que NO di esta toma» en medicación), 404 uniforme tras revocar (D1A) y token ausente de la URL, de `localStorage` y de `sessionStorage`; (3) opt-in de medicación (no elegible con motivo,
 * activar con confirmación en línea, desactivar inmediato); (4) autoría «{etiqueta} (enlace temporal)» en el historial del titular; (5) panel y `/c/` a 320, 1024 y 1280 px sin desborde horizontal,
 * foco visible y objetivos >= 48 px (capturas fuera del repositorio, en `E2E_SHOTS_DIR`); (6) diálogos: foco inicial seguro, Escape cancela, el foco vuelve al disparador.
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`. Locale es-CO y zona America/Bogota los fija `playwright.config.ts`.
 *
 * @implements REQ-ENL15-001, REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-005, REQ-ENL15-007, REQ-ENL15-008, INV-ENL15-001, INV-ENL15-009, INV-ENL15-010, MAG-E-01, MAG-E-03, SC-015-017, SC-015-018, SC-015-019, SC-015-020, SC-015-021, SC-015-022, SC-015-023, SC-015-024, SC-015-025, SC-015-026, SC-015-027, SC-015-028, SC-015-029, SC-015-030, NFR-015-001
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, isoDateFromToday, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const MIN_TARGET = 48;
const SHOTS = process.env['E2E_SHOTS_DIR'] ?? join(tmpdir(), 'argos-e2e-015-shots');
mkdirSync(SHOTS, { recursive: true });

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
/** HH:MM actual en America/Bogota: una toma a esta hora está PENDIENTE y dentro de la ventana de registro (una a las 23:59 por la tarde sería «fuera de ventana»). */
const bogotaNow = (): string => new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const routine = (kind: 'MEDICATION' | 'MEAL', title: string, time: string, start = isoDateFromToday(-1)) =>
  kind === 'MEDICATION'
    ? { kind, title, instructions: 'Con comida', doseAmount: 250, doseUnit: 'MG', timesOfDay: [time], daysOfWeek: ALL_DAYS, startDate: start, endDate: isoDateFromToday(40) }
    : { kind, title, instructions: 'Ración pequeña', timesOfDay: [time], daysOfWeek: ALL_DAYS, startDate: start, endDate: isoDateFromToday(40) };

/**
 * Las rutas públicas limitan por IP (30 por minuto, `EmergencyScanLimiter`) y todas las pruebas de esta suite salen de 127.0.0.1: para que el resultado no dependa del orden, cada contexto
 * anónimo registra sus llamadas a `/api/care-links/*` y, antes de una fase pública, se espera a que la ventana de un minuto deje presupuesto (sin tocar el límite del servidor).
 */
const PUBLIC_BUDGET = 24;
/** Playwright reinicia el worker tras un fallo: el registro vive en un archivo temporal por puerto de API, no en memoria del módulo. */
const CALLS_FILE = join(tmpdir(), `argos-e2e-015-public-${process.env['E2E_API_PORT'] ?? '3100'}.json`);
const readCalls = (): number[] => {
  try {
    return (JSON.parse(readFileSync(CALLS_FILE, 'utf8')) as number[]).filter((t) => t > Date.now() - 61_000);
  } catch {
    return [];
  }
};
function trackPublic(context: BrowserContext): void {
  context.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/care-links/') || path.startsWith('/c/')) writeFileSync(CALLS_FILE, JSON.stringify([...readCalls(), Date.now()])); // el límite cuenta TODA petición del espacio (incluido el shell `/c/`)
  });
}
async function publicBudget(needed: number): Promise<void> {
  while (readCalls().length + needed > PUBLIC_BUDGET) await new Promise((resolve) => setTimeout(resolve, 2_000));
}

async function noHScroll(page: Page, where: string): Promise<void> {
  const r = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect.soft(r.scroll, `${where}: scrollWidth ${r.scroll} > clientWidth ${r.client}`).toBeLessThanOrEqual(r.client);
}

/** Controles de `scope` con menos de 48 px de alto; casillas y radios cuentan por su etiqueta (la zona táctil es la etiqueta). */
async function smallTargets(scope: Locator, label: string, found: string[]): Promise<void> {
  const controls = scope.locator('button:visible, summary:visible, textarea:visible, input:visible:not([type=hidden])');
  const count = await controls.count();
  for (let i = 0; i < count; i += 1) {
    const handle = controls.nth(i);
    const info = await handle.evaluate((el) => {
      const input = el as HTMLInputElement;
      const box = input.type === 'checkbox' || input.type === 'radio' ? (input.closest('label') ?? el) : el;
      const r = box.getBoundingClientRect();
      return { h: r.height, name: `${el.tagName.toLowerCase()} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40)}»` };
    });
    if (info.h < MIN_TARGET - 0.5) found.push(`${label}: ${info.name} = ${info.h}px`);
  }
}

/** El control recibe el foco con el teclado y muestra un indicador (anillo `box-shadow` u `outline`). */
async function expectVisibleFocus(page: Page, control: Locator, where: string): Promise<void> {
  await page.keyboard.press('Tab');
  await control.focus();
  const r = await control.evaluate((el) => {
    const s = getComputedStyle(el);
    return { match: el.matches(':focus-visible'), shadow: s.boxShadow, outline: `${s.outlineStyle} ${s.outlineWidth}` };
  });
  expect(r.match, `${where}: ¿:focus-visible?`).toBe(true);
  const indicator = (r.shadow !== 'none' && r.shadow !== '') || (!r.outline.startsWith('none') && !r.outline.endsWith(' 0px'));
  expect(indicator, `${where}: sin indicador de foco (${r.shadow} | ${r.outline})`).toBe(true);
}

async function openPanel(page: Page, width: number, petName: string): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const panel = page.getByRole('region', { name: `Modo cuidador de ${petName}` });
  await expect(panel).toBeVisible();
  return panel;
}


/** Crea un enlace por la interfaz y devuelve la URL mostrada (única vez) y el token del fragmento. */
async function createLinkViaUi(page: Page, section: Locator, label: string): Promise<{ url: string; token: string }> {
  await section.getByRole('button', { name: 'Crear enlace temporal' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/^Nombre de quien lo usará/).fill(label);
  await dialog.getByRole('button', { name: 'Crear enlace', exact: true }).click();
  const url = await page.getByLabel('Enlace', { exact: true }).inputValue();
  return { url, token: url.split('#')[1] ?? '' };
}

async function storageHas(page: Page, token: string): Promise<{ href: boolean; local: boolean; session: boolean }> {
  return page.evaluate((tok) => {
    const dump = (s: Storage): string => JSON.stringify(Object.fromEntries(Object.keys(s).map((k) => [k, s.getItem(k)])));
    return {
      href: location.href.includes(tok) || JSON.stringify(history.state ?? '').includes(tok),
      local: dump(localStorage).includes(tok),
      session: dump(sessionStorage).includes(tok),
    };
  }, token);
}

test.describe('enlace cuidador 015: recorrido completo del titular y del enlace público', () => {
  test('[SC-015-017..030] titular crea, el cuidador anónimo usa el enlace, opt-in de medicación, autoría y revocación', async ({ page, browser }, info) => {
    test.setTimeout(150_000);
    const tag = `flujo.${info.project.name}`;
    await registerViaApi(page.request, `enl15.${tag}`, 'Titular Enlace', PASSWORD);
    const petId = await createPetViaApi(page.request, 'Luna', 'CANINE');
    // Comida a una hora ya pasada (OVERDUE o PENDIENTE: ambas se pueden marcar); medicación a la hora actual de Bogotá (PENDIENTE y dentro de la ventana de registro, elegible para opt-in).
    expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEAL', 'Desayuno', '00:05'))).status).toBe(201);
    expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEDICATION', 'Antibiótico', bogotaNow()))).status).toBe(201);

    await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${process.env['E2E_WEB_PORT'] ?? '5173'}` });
    const panel = await openPanel(page, 1280, 'Luna');
    const section = panel.getByRole('region', { name: 'Enlaces temporales' });
    await expect(section).toBeVisible();
    await expect(section.getByText('0 de 3 enlaces activos')).toBeVisible();

    /* ---- (3) Opt-in de medicación: no elegible con motivo; activar con confirmación en línea ---- */
    const optin = section.getByRole('group', { name: 'Medicación visible en enlaces temporales' });
    const antibiotico = optin.getByRole('checkbox', { name: /Antibiótico/ });
    await expect(antibiotico).toBeEnabled();
    await expect(antibiotico).not.toBeChecked();
    await antibiotico.check();
    const confirm = optin.getByRole('group', { name: /Mostrar «Antibiótico» en enlaces temporales/ });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByText('Instrucciones actuales: «Con comida»')).toBeVisible();
    await confirm.getByRole('button', { name: 'Permitir en enlaces' }).click();
    await expect(section.getByText('«Antibiótico» ya se muestra en enlaces temporales.')).toBeVisible();
    await expect(optin.getByText(/^Visible en enlaces desde el /)).toBeVisible();

    /* ---- (1) Crear enlace: diálogo, vigencia 72 h, token una sola vez, Copiar ---- */
    const crear = section.getByRole('button', { name: 'Crear enlace temporal' });
    await crear.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel(/^Nombre de quien lo usará/)).toBeFocused();
    await expect(dialog.getByRole('radio', { name: '72 horas (recomendado)' })).toBeChecked();
    await expect(dialog.getByText(/^Vence el .* \(hora de Bogotá\)\.$/)).toBeVisible();
    // (6) Escape cancela el formulario y el foco vuelve al disparador.
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(crear).toBeFocused();
    // Cancelar con el botón también devuelve el foco.
    await crear.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
    await expect(crear).toBeFocused();

    const { url, token } = await createLinkViaUi(page, section, 'Maria fin de semana');
    expect(token.length, 'token en el fragmento').toBeGreaterThan(20);
    expect(url).toMatch(/\/c\/#/);
    await expect(page.getByRole('heading', { name: 'Enlace creado para Maria fin de semana' })).toBeVisible();
    await expect(page.getByText('Este enlace se muestra una sola vez.', { exact: false })).toBeVisible();
    // (6) Escape sin copiar pide confirmación en línea; «Volver» conserva el diálogo (el foco se prueba en su propia prueba).
    await page.keyboard.press('Escape');
    await expect(page.getByText('Aún no copiaste el enlace y no se podrá volver a ver. ¿Cerrar de todos modos?')).toBeVisible();
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page.getByRole('heading', { name: 'Enlace creado para Maria fin de semana' })).toBeVisible();
    await page.getByRole('button', { name: 'Copiar enlace' }).click();
    await expect(page.getByText('Enlace copiado.')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText()), 'portapapeles').toBe(url);
    // El token no queda en almacenamiento ni en la URL del titular.
    expect(await storageHas(page, token)).toEqual({ href: false, local: false, session: false });
    await page.getByRole('button', { name: 'Listo' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(crear).toBeFocused();
    // El token no se puede recuperar: la lista no lo contiene.
    await expect(section.getByText('Maria fin de semana')).toBeVisible();
    await expect(section.getByText('1 de 3 enlaces activos')).toBeVisible();
    expect(await section.innerText()).not.toContain(token);
    expect(JSON.stringify((await apiCall(page.request, 'GET', `/pets/${petId}/care-links`)).body)).not.toContain(token);

    /* ---- (2) Enlace público en un contexto anónimo ---- */
    const anon: BrowserContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    trackPublic(anon);
    await publicBudget(20);
    try {
      const pub = await anon.newPage();
      await pub.goto(url);
      await expect(pub.getByRole('heading', { level: 1, name: 'Cuidado de Luna' })).toBeVisible();
      await expect(pub.getByText(/^Enlace de Maria fin de semana\. Vence el /)).toBeVisible();
      await expect(pub.getByText('No muestra alergias ni historial médico.', { exact: false })).toBeVisible();
      // Token fuera de la URL (replaceState), de localStorage y de sessionStorage.
      await expect.poll(() => pub.evaluate(() => location.pathname + location.hash + location.search)).toBe('/c/');
      expect(await storageHas(pub, token)).toEqual({ href: false, local: false, session: false });
      expect(await pub.title()).not.toContain(token);

      // Fuera de medicación: marcar y deshacer sin diálogo.
      const comida = pub.getByRole('listitem').filter({ hasText: 'Desayuno' });
      await expect(comida.getByText('Clase: ', { exact: false })).toBeVisible();
      await comida.getByRole('button', { name: /^Marcar como hecha: Desayuno/ }).click();
      await expect(comida.getByText('Estado: Hecha')).toBeVisible();
      await expect(comida.getByText(/^Hecha por Maria fin de semana a las /)).toBeVisible();
      await expect(comida.getByRole('button', { name: /^Deshacer: Desayuno/ })).toBeFocused();
      await comida.getByRole('button', { name: /^Deshacer: Desayuno/ }).click();
      await expect(pub.getByRole('alertdialog')).toHaveCount(0);
      await expect(comida.getByText(/^Estado: (Pendiente|Atrasada)$/)).toBeVisible();
      await comida.getByRole('button', { name: /^Marcar como hecha: Desayuno/ }).click();
      await expect(comida.getByText('Estado: Hecha')).toBeVisible();

      // Medicación con opt-in: visible; 
      const med = pub.getByRole('listitem').filter({ hasText: 'Antibiótico' });
      await expect(med).toBeVisible();
      await expect(med.getByText('Registrar la toma no la impide: verifica en el registro antes de darla.')).toBeVisible();
      await med.getByRole('button', { name: /^Marcar como hecha: Antibiótico/ }).click();
      await expect(med.getByText('Estado: Hecha')).toBeVisible();
      // Deshacer medicación: alertdialog, foco inicial en Cancelar, Escape cancela y el foco vuelve a «Deshacer».
      const undoBtn = med.getByRole('button', { name: /^Deshacer: Antibiótico/ });
      await undoBtn.click();
      const alert = pub.getByRole('alertdialog');
      await expect(alert).toBeVisible();
      await expect(alert.getByRole('button', { name: 'Cancelar' })).toBeFocused();
      await pub.keyboard.press('Escape');
      await expect(alert).toHaveCount(0);
      await expect(undoBtn).toBeFocused();
      await expect(med.getByText('Estado: Hecha')).toBeVisible();
      // Sin casilla no se deshace; con la casilla sí.
      await undoBtn.click();
      await expect(alert.getByRole('button', { name: 'Deshacer registro' })).toHaveAttribute('aria-disabled', 'true');
      await alert.getByRole('button', { name: 'Deshacer registro' }).click({ force: true }); // aria-disabled: Playwright no lo daría por accionable
      await expect(alert).toBeVisible();
      await expect(med.getByText('Estado: Hecha')).toBeVisible();
      await alert.getByLabel('Confirmo que NO di esta toma').check();
      await alert.getByRole('button', { name: 'Deshacer registro' }).click();
      await expect(alert).toHaveCount(0);
      await expect(med.getByText(/^Estado: (Pendiente|Atrasada)$/)).toBeVisible();
      await med.getByRole('button', { name: /^Marcar como hecha: Antibiótico/ }).click();
      await expect(med.getByText('Estado: Hecha')).toBeVisible();

      /* ---- (4) Autoría en el historial del titular ---- */
      const hoy = panel.getByText(/Hecho por Maria fin de semana \(enlace temporal\)/);
      await page.reload();
      await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
      await expect(hoy.first()).toBeVisible();
      const log = await apiCall(page.request, 'GET', `/pets/${petId}/care/log`);
      expect(log.status).toBe(200);
      expect(JSON.stringify(log.body), 'autoría en la API del historial').toContain('"performedByDisplayName":"Maria fin de semana (enlace temporal)"');
      expect(JSON.stringify(log.body)).not.toContain(token);

      /* ---- (3) Desactivar opt-in es inmediato (sin confirmación) y la medicación desaparece del enlace ---- */
      const optin2 = page.getByRole('region', { name: 'Enlaces temporales' }).getByRole('group', { name: 'Medicación visible en enlaces temporales' });
      await optin2.getByRole('checkbox', { name: /Antibiótico/ }).click(); // casilla controlada: el estado cambia al responder el servidor
      await expect(page.getByText('«Antibiótico» ya no se muestra en enlaces temporales.')).toBeVisible();
      await expect(optin2.getByRole('group', { name: /Mostrar «Antibiótico»/ })).toHaveCount(0);
      await expect(optin2.getByRole('checkbox', { name: /Antibiótico/ })).not.toBeChecked();
      // Recargar `/c/` sin fragmento: «Falta el enlace» (el token no se conserva); abrir de nuevo desde el mensaje original.
      await pub.goto('about:blank'); // un goto que solo cambia el fragmento no recarga la SPA
      await pub.goto(url);
      await expect(pub.getByRole('heading', { level: 1, name: 'Cuidado de Luna' })).toBeVisible();
      await expect(pub.getByText('Antibiótico')).toHaveCount(0);
      await pub.reload();
      await expect(pub.getByRole('heading', { level: 1, name: 'Falta el enlace' })).toBeVisible();

      /* ---- (1) Revocar en 1 clic y 404 uniforme (D1A) ---- */
      await pub.goto('about:blank');
      await pub.goto(url);
      await expect(pub.getByRole('heading', { level: 1, name: 'Cuidado de Luna' })).toBeVisible();
      const sec = page.getByRole('region', { name: 'Enlaces temporales' });
      const revocar = sec.getByRole('button', { name: 'Revocar enlace de Maria fin de semana' });
      await revocar.click(); // 1 clic, sin diálogo
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(page.getByRole('alertdialog')).toHaveCount(0);
      await expect(sec.getByText('Enlace de Maria fin de semana revocado. Ya no funciona.')).toBeVisible();
      await expect(sec.getByText('0 de 3 enlaces activos')).toBeVisible();
      await expect(sec.getByText('Revocado', { exact: false }).first()).toBeVisible();
      await expect(sec.getByRole('button', { name: 'Revocar enlace de Maria fin de semana' })).toHaveCount(0);
      // Con la pantalla abierta, el siguiente uso cae en la MISMA pantalla genérica (con aviso de que lo último no se guardó).
      await pub.getByRole('button', { name: /^Deshacer: Desayuno/ }).click();
      await expect(pub.getByRole('heading', { level: 1, name: 'Este enlace ya no está activo' })).toBeVisible();
      await expect(pub.getByText('Este enlace no existe, venció o fue revocado. Pide uno nuevo a la persona que cuida de la mascota.')).toBeVisible();
      // Abrirlo de nuevo, o un token inventado: exactamente la misma pantalla (sin distinguir motivo).
      const bodies: string[] = [];
      for (const target of [url, `${url.split('#')[0]}#${'x'.repeat(43)}`]) {
        const fresh = await anon.newPage();
        await fresh.goto(target);
        await expect(fresh.getByRole('heading', { level: 1, name: 'Este enlace ya no está activo' })).toBeVisible();
        bodies.push(await fresh.locator('main').innerText());
        expect(await storageHas(fresh, token)).toEqual({ href: false, local: false, session: false });
        await fresh.close();
      }
      expect(bodies[0], 'revocado vs inexistente: misma pantalla').toBe(bodies[1]);
    } finally {
      await anon.close();
    }
  });
});

test.describe('enlace cuidador 015: opt-in de medicación no elegible', () => {
  test('[MAG-E-01][D3=A] una rutina de medicación no elegible (inicio futuro) muestra su motivo y no se puede activar', async ({ page }, info) => {
    await registerViaApi(page.request, `enl15.noeleg.${info.project.name}`, 'Titular NoElegible', PASSWORD);
    const petId = await createPetViaApi(page.request, 'Nube', 'CANINE');
    expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEDICATION', 'Vitamina futura', '23:58', isoDateFromToday(3)))).status).toBe(201);
    // Contrato (care-links.openapi 0.4.0): `eligible` y `ineligibleReason` describen la elegibilidad de la rutina, no el estado del opt-in.
    const opt = await apiCall<Array<{ eligible: boolean; ineligibleReason: string | null; enabled: boolean }>>(page.request, 'GET', `/pets/${petId}/care-links/routine-optins`);
    expect(opt.body[0], 'API: rutina de inicio futuro sin opt-in').toMatchObject({ enabled: false, eligible: false, ineligibleReason: 'FUTURE_EFFECTIVE' });
    const panel = await openPanel(page, 1280, 'Nube');
    const optin = panel.getByRole('region', { name: 'Enlaces temporales' }).getByRole('group', { name: 'Medicación visible en enlaces temporales' });
    await expect(optin.getByRole('checkbox', { name: /Vitamina futura/ })).toBeDisabled();
    await expect(optin.getByText('No disponible en enlaces: empieza más adelante.')).toBeVisible();
  });
});

test.describe('enlace cuidador 015: accesibilidad de los diálogos y de la confirmación del opt-in', () => {
  test('[WCAG 2.4.3] el resultado de la creación, al cerrar sin copiar, lleva el foco a «Volver»; «Volver» lo lleva a «Listo»; Cerrar sin copiar devuelve el foco al disparador', async ({ page }, info) => {
    await registerViaApi(page.request, `enl15.a11yc.${info.project.name}`, 'Titular A11yC', PASSWORD);
    await createPetViaApi(page.request, 'Cala', 'CANINE');
    const panel = await openPanel(page, 1280, 'Cala');
    const section = panel.getByRole('region', { name: 'Enlaces temporales' });
    await createLinkViaUi(page, section, 'Visita');
    await page.keyboard.press('Escape');
    await expect(page.getByText('Aún no copiaste el enlace y no se podrá volver a ver. ¿Cerrar de todos modos?')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Volver' })).toBeFocused();
    await page.getByRole('button', { name: 'Volver' }).click();
    await expect(page.getByRole('button', { name: 'Listo' })).toBeFocused();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Cerrar sin copiar' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(section.getByRole('button', { name: 'Crear enlace temporal' })).toBeFocused();
  });

  test('[MAG-E-01][WCAG 2.4.3] la confirmación en línea abre con el foco en Cancelar, Escape cancela y el foco vuelve a la casilla', async ({ page }, info) => {
    await registerViaApi(page.request, `enl15.a11y.${info.project.name}`, 'Titular A11y', PASSWORD);
    const petId = await createPetViaApi(page.request, 'Brisa', 'CANINE');
    expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEDICATION', 'Antibiótico', bogotaNow()))).status).toBe(201);
    const panel = await openPanel(page, 1280, 'Brisa');
    const optin = panel.getByRole('region', { name: 'Enlaces temporales' }).getByRole('group', { name: 'Medicación visible en enlaces temporales' });
    const box = optin.getByRole('checkbox', { name: /Antibiótico/ });
    await box.check();
    const confirm = optin.getByRole('group', { name: /Mostrar «Antibiótico» en enlaces temporales/ });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toHaveCount(0);
    await expect(box).toBeFocused();
    await expect(box).not.toBeChecked();
  });
});

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`enlace cuidador 015 a ${width} px`, () => {
    test(`[NFR-015-001][SC-015-027..030] ${width} px: panel del titular y /c/ sin desborde, foco visible y objetivos de ${MIN_TARGET} px`, async ({ page, browser }, info) => {
      test.setTimeout(120_000);
      const small: string[] = [];
      const tag = `${width}.${info.project.name}`;
      await registerViaApi(page.request, `enl15w.${tag}`, 'Titular Ancho', PASSWORD);
      const petId = await createPetViaApi(page.request, 'Mascota de nombre largo para probar el ancho', 'FELINE');
      expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEAL', 'Comida con un título bastante largo para forzar línea', '00:05'))).status).toBe(201);
      expect((await apiCall(page.request, 'POST', `/pets/${petId}/care/routines`, routine('MEDICATION', 'Medicamento de nombre extenso para el enlace', bogotaNow()))).status).toBe(201);
      await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${process.env['E2E_WEB_PORT'] ?? '5173'}` });
      const panel = await openPanel(page, width, 'Mascota de nombre largo para probar el ancho');
      const section = panel.getByRole('region', { name: 'Enlaces temporales' });
      await expect(section).toBeVisible();

      // Opt-in con confirmación abierta (el bloque más ancho del fieldset).
      const optin = section.getByRole('group', { name: 'Medicación visible en enlaces temporales' });
      await optin.getByRole('checkbox', { name: /Medicamento de nombre extenso/ }).check();
      await expect(optin.getByRole('group', { name: /Mostrar «Medicamento de nombre extenso/ })).toBeVisible();
      await noHScroll(page, `panel opt-in ${width}`);
      await smallTargets(section, `panel opt-in ${width}`, small);
      await page.screenshot({ path: join(SHOTS, `panel-optin-${width}.png`), fullPage: true });
      await page.keyboard.press('Escape');
      await optin.getByRole('checkbox', { name: /Medicamento de nombre extenso/ }).check();
      await optin.getByRole('button', { name: 'Permitir en enlaces' }).click();
      await expect(section.getByText(/ya se muestra en enlaces temporales/)).toBeVisible();

      // Lista con un enlace de nombre largo.
      const label = 'Maria Fernanda de los Angeles — fin de semana en la finca';
      const crear = section.getByRole('button', { name: 'Crear enlace temporal' });
      await expectVisibleFocus(page, crear, `«Crear enlace temporal» ${width}`);
      await crear.click();
      await noHScroll(page, `diálogo crear ${width}`);
      await smallTargets(page.getByRole('dialog'), `diálogo crear ${width}`, small);
      await page.screenshot({ path: join(SHOTS, `dialogo-crear-${width}.png`) });
      await page.getByRole('dialog').getByLabel(/^Nombre de quien lo usará/).fill(label);
      await expectVisibleFocus(page, page.getByRole('dialog').getByRole('radio', { name: '72 horas (recomendado)' }), `radio 72 h ${width}`);
      await page.getByRole('dialog').getByRole('button', { name: 'Crear enlace', exact: true }).click();
      const url = await page.getByLabel('Enlace', { exact: true }).inputValue();
      await noHScroll(page, `diálogo creado ${width}`);
      await smallTargets(page.getByRole('dialog'), `diálogo creado ${width}`, small);
      await expectVisibleFocus(page, page.getByRole('button', { name: 'Copiar enlace' }), `«Copiar enlace» ${width}`);
      await page.screenshot({ path: join(SHOTS, `dialogo-creado-${width}.png`) });
      await page.getByRole('button', { name: 'Copiar enlace' }).click();
      await page.getByRole('button', { name: 'Listo' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(section.getByText(label)).toBeVisible();
      await noHScroll(page, `panel con lista ${width}`);
      await smallTargets(section, `panel lista ${width}`, small);
      await expectVisibleFocus(page, section.getByRole('button', { name: `Revocar enlace de ${label}` }), `«Revocar» ${width}`);
      await page.screenshot({ path: join(SHOTS, `panel-lista-${width}.png`), fullPage: true });

      // Enlace público (contexto anónimo) al mismo ancho, con una tarjeta hecha y el diálogo de deshacer medicación abierto.
      const anon = await browser.newContext({ viewport: { width, height: 900 } });
      trackPublic(anon);
      await publicBudget(12);
      try {
        const pub = await anon.newPage();
        await pub.goto(url);
        await expect(pub.getByRole('heading', { level: 1 })).toContainText('Cuidado de Mascota de nombre largo');
        const med = pub.getByRole('listitem').filter({ hasText: 'Medicamento de nombre extenso' });
        const comida = pub.getByRole('listitem').filter({ hasText: 'Comida con un título' });
        await expectVisibleFocus(pub, comida.getByRole('button', { name: /^Marcar como hecha/ }), `«Marcar como hecha» ${width}`);
        await noHScroll(pub, `/c/ ${width}`);
        await smallTargets(pub.locator('main'), `/c/ ${width}`, small);
        await pub.screenshot({ path: join(SHOTS, `publico-${width}.png`), fullPage: true });
        await comida.getByRole('button', { name: /^Marcar como hecha/ }).click();
        await med.getByRole('button', { name: /^Marcar como hecha/ }).click();
        await expect(med.getByText('Estado: Hecha')).toBeVisible();
        await noHScroll(pub, `/c/ hecha ${width}`);
        await smallTargets(pub.locator('main'), `/c/ hecha ${width}`, small);
        await med.getByRole('button', { name: /^Deshacer: / }).click();
        const alert = pub.getByRole('alertdialog');
        await expect(alert.getByRole('button', { name: 'Cancelar' })).toBeFocused();
        await noHScroll(pub, `/c/ alertdialog ${width}`);
        await smallTargets(alert, `/c/ alertdialog ${width}`, small);
        await pub.screenshot({ path: join(SHOTS, `publico-deshacer-${width}.png`) });
        await expectVisibleFocus(pub, alert.getByRole('button', { name: 'Cancelar' }), `«Cancelar» del alertdialog ${width}`);
        await pub.keyboard.press('Escape');
        await expect(alert).toHaveCount(0);
        await expect(pub.getByRole('button', { name: /^Deshacer: Medicamento/ })).toBeFocused();
      } finally {
        await anon.close();
      }
      expect(small, `objetivos < ${MIN_TARGET} px`).toEqual([]);
    });
  });
}
