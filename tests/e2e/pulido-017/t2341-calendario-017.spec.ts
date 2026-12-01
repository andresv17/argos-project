import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { abrirRegistro } from '../helpers/registro.ts';
import { createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';

/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2342; `/keymaker`): el calendario de TODOS los selectores de fecha de registro se cierra al elegir y conserva el valor
 * (REQ-PAR17-001, SC-017-006; acta /sati T2340 §5.3 y criterios F1-F4). App REAL en Chromium (`playwright.config.ts`, puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`).
 *
 * REPRODUCCION DE LA CAUSA RAIZ (H-17-D2). Playwright no opera el popup nativo del calendario, asi que la prueba reproduce lo que el navegador hace al elegir una fecha: el `<input type="date">`
 * oculto (0x0, `aria-hidden`, `tabIndex -1`) tiene el foco —es donde el motor lo deja al cerrar el popup— y recibe `input` + `change` con la fecha elegida. Se mide ENTONCES quien tiene el foco.
 * Sin el cierre (T2342) el foco se queda dentro del input oculto e inaccesible (WCAG 2.4.3/4.1.2) y el calendario nativo, que el navegador mantiene asociado a ese input enfocado, no se da por
 * terminado: esa es la causa presunta que se verifica aqui como comportamiento observable. Criterios (acta /sati §5.3, F1-F2):
 *  F1. tras `change` en el input oculto: segmentos con DD/MM/AAAA, ISO conservado, `document.activeElement` es el boton «Abrir calendario …» y NO el input oculto.
 *  F2. el boton queda descrito (`aria-describedby`) por un `sr-only` con «Fecha elegida: DD/MM/AAAA»; sin fecha: «Sin fecha elegida».
 *  F3. elegir la misma fecha dos veces, o elegir y reabrir, conserva la fecha.
 *  Nombre del boton: «Abrir calendario de {label}» (H-17-D3).
 *
 * @implements REQ-PAR17-001, SC-017-006
 */
const PW = 'ClaveE2E2026!';
const tag = randomUUID().slice(0, 6);
const USER = `fecha.t41.${tag}`;
const PICKED = '2026-03-14';
const PICKED_TEXT = '14/03/2026';
const OTHER = '2026-02-02';

/** Todos los selectores de fecha de los formularios de registro: pestana, resumen que abre el formulario (si lo hay), id del campo y su etiqueta. */
const FIELDS: ReadonlyArray<{ readonly tab: string; readonly summary: string | null; readonly id: string; readonly label: string }> = [
  { tab: 'Peso', summary: null, id: 'weights-recordedAt', label: 'Fecha' },
  { tab: 'Medidas', summary: null, id: 'measurements-recordedAt', label: 'Fecha' },
  { tab: 'Vacunas', summary: null, id: 'vaccinations-appliedAt', label: 'Fecha de aplicación' },
  { tab: 'Vacunas', summary: null, id: 'vaccinations-nextBoosterAt', label: 'Próximo refuerzo' },
  { tab: 'Desparasitación', summary: null, id: 'dewormings-appliedAt', label: 'Fecha de aplicación' },
  { tab: 'Desparasitación', summary: null, id: 'dewormings-nextSuggestedDoseAt', label: 'Próxima dosis' },
  { tab: 'Consultas', summary: 'Registrar consulta', id: 'visits-visitDate', label: 'Fecha de la consulta' },
  { tab: 'Parámetros', summary: 'Registrar parámetro', id: 'customParameters-recordedAt', label: 'Fecha' },
];

// Modo por defecto: un fallo no salta las demas pruebas (cada una abre su propio formulario); con el rojo de hoy se miden las 25.
test.describe.configure({ timeout: 120_000 });

let context: BrowserContext;
let page: Page;

test.beforeAll(async ({ browser }) => {
  context = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
  await registerViaApi(context.request, USER, 'Dueña Calendarios', PW);
  await createPetViaApi(context.request, 'Argos', 'CANINE');
  page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Argos', level: 2 })).toBeVisible();
});
test.afterAll(async () => {
  await context?.close();
});

const fieldOf = (id: string): Locator => page.locator(`#${id}`);
const pickerOf = (id: string): Locator => fieldOf(id).locator('input[type="date"]');
const buttonOf = (id: string): Locator => fieldOf(id).getByRole('button', { name: /^Abrir calendario/ });
const segments = async (id: string): Promise<string[]> => [await fieldOf(id).getByLabel('Día').inputValue(), await fieldOf(id).getByLabel('Mes').inputValue(), await fieldOf(id).getByLabel('Año').inputValue()];

async function open(spec: (typeof FIELDS)[number]): Promise<void> {
  await abrirRegistro(page, spec.tab);
  if (!(await fieldOf(spec.id).isVisible()) && spec.summary !== null) await page.getByText(spec.summary, { exact: true }).click();
  await expect(fieldOf(spec.id)).toBeVisible();
}

/** Lo que hace el navegador al elegir en el calendario nativo: el input del popup (oculto) tiene el foco y recibe `input` y `change` con la fecha elegida. */
async function pickLikeBrowser(id: string, iso: string): Promise<void> {
  await pickerOf(id).evaluate((el, value) => {
    const input = el as HTMLInputElement;
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, iso);
}

const focusInfo = (): Promise<{ tag: string; type: string | null; name: string | null; ariaHidden: boolean; inBody: boolean }> =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return { tag: a?.tagName.toLowerCase() ?? 'none', type: a?.getAttribute('type') ?? null, name: a?.getAttribute('name') ?? a?.getAttribute('aria-label') ?? null, ariaHidden: a?.closest('[aria-hidden="true"]') != null, inBody: a === document.body };
  });

for (const spec of FIELDS) {
  test(`[REQ-PAR17-001][F1] «${spec.tab} · ${spec.label}» (${spec.id}): al elegir en el calendario, el foco vuelve al boton y no queda en el input oculto; el valor se conserva`, async () => {
    await open(spec);
    await buttonOf(spec.id).click(); // gesto real: showPicker() o respaldo focus()+click(); nunca lanza
    console.log(`CALENDARIO ${spec.id}: foco tras abrir (showPicker + Escape) = ${JSON.stringify(await focusInfo())}`);
    await page.keyboard.press('Escape');
    await pickLikeBrowser(spec.id, PICKED);
    expect(await segments(spec.id)).toEqual(['14', '03', '2026']);
    await expect(pickerOf(spec.id)).toHaveValue(PICKED);
    const focus = await focusInfo();
    // Diagnostico de la causa (H-17-D2): hoy el foco queda en el <input type="date"> oculto (aria-hidden, 0x0).
    console.log(`CALENDARIO ${spec.id}: foco tras elegir = ${JSON.stringify(focus)}`);
    expect(focus.type, 'el foco no debe quedar en el input type=date oculto').not.toBe('date');
    expect(focus.ariaHidden, 'el foco no debe quedar dentro de un ancestro aria-hidden').toBe(false);
    await expect(buttonOf(spec.id), 'el foco vuelve al boton del calendario').toBeFocused();
  });

  test(`[REQ-PAR17-001][F2] «${spec.tab} · ${spec.label}» (${spec.id}): el boton se llama «Abrir calendario de ${spec.label}» y su aria-describedby apunta al sr-only con la fecha elegida`, async () => {
    await open(spec);
    const button = fieldOf(spec.id).getByRole('button', { name: `Abrir calendario de ${spec.label}`, exact: true });
    await expect(button).toBeVisible();
    const describedBy = await button.getAttribute('aria-describedby');
    expect(typeof describedBy, 'aria-describedby presente').toBe('string');
    const described = page.locator(`[id="${describedBy}"]`);
    await expect(described).toHaveClass(/sr-only/);
    await pickLikeBrowser(spec.id, PICKED);
    await expect(described).toHaveText(`Fecha elegida: ${PICKED_TEXT}`);
    await pickLikeBrowser(spec.id, OTHER);
    await expect(described).toHaveText('Fecha elegida: 02/02/2026');
  });

  test(`[REQ-PAR17-001][F3] «${spec.tab} · ${spec.label}» (${spec.id}): elegir la misma fecha dos veces o reabrir el calendario conserva el valor`, async () => {
    await open(spec);
    await pickLikeBrowser(spec.id, PICKED);
    await pickLikeBrowser(spec.id, PICKED);
    expect(await segments(spec.id)).toEqual(['14', '03', '2026']);
    await buttonOf(spec.id).click();
    await page.keyboard.press('Escape'); // Escape cierra sin cambiar el valor (comportamiento nativo)
    expect(await segments(spec.id)).toEqual(['14', '03', '2026']);
    await expect(pickerOf(spec.id)).toHaveValue(PICKED);
    await expect(buttonOf(spec.id)).toBeFocused();
  });
}

test('[REQ-PAR17-001] sin fecha elegida el boton esta descrito por «Sin fecha elegida» (formulario de peso recien abierto)', async () => {
  await abrirRegistro(page, 'Peso');
  await page.reload();
  await abrirRegistro(page, 'Peso');
  const button = buttonOf('weights-recordedAt');
  const describedBy = await button.getAttribute('aria-describedby');
  expect(typeof describedBy).toBe('string');
  await expect(page.locator(`[id="${describedBy}"]`)).toHaveText('Sin fecha elegida');
});
