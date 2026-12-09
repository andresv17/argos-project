/**
 * E2E dirigido del asistente de IA (022, Bloque E, #27; T3270, T3271, T3279) con el driver `fake` (por defecto; ninguna llamada a Vertex) contra la API real y la SPA: ficha de la mascota
 * (pestaña «Asistente» junto a «Historial / archivos»), vista de Manada (junto a «Escena», selector nativo de UNA mascota) y el interruptor `ai.owner.enabled` (gris apagado; efecto inmediato al
 * encenderlo). Se ejecuta en puertos aislados (`E2E_API_PORT`/`E2E_WEB_PORT`) y base SQLite nueva.
 *
 * @implements REQ-IAD22-001, REQ-IAD22-005, REQ-IAD22-006, REQ-IAD22-013, REQ-IAD22-014
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiPost, createPetViaApi, e2eDatabasePath, registerViaApi } from '../visual/e2e-support.ts';
import { openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';
import { abrirRegistro } from '../helpers/registro.ts';

function setParam(key: string, value: string): void {
  const db = openSqliteDatabase(e2eDatabasePath());
  try {
    db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id) VALUES (?, ?, 'e2e', '2026-12-07T00:00:00.000Z', NULL) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value);
  } finally {
    db.close();
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('asistente de IA con driver fake (022)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }, info) => {
    context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-CO', timezoneId: 'America/Bogota' });
    await registerViaApi(context.request, `asistente.${info.project.name}`, 'Dueña Asistente', 'AsistenteClave2026!');
    const luna = await createPetViaApi(context.request, 'Luna', 'CANINE');
    const toby = await createPetViaApi(context.request, 'Toby', 'FELINE');
    await apiPost(context.request, '/households', { name: 'Manada del asistente', petIds: [luna, toby] });
    page = await context.newPage();
  });
  test.afterAll(async () => {
    await context.close();
  });

  test('[REQ-IAD22-005] apagado (defecto): la pestaña «Asistente» se ve, en gris y sin campo ni botón activos', async () => {
    await page.goto('/');
    await abrirRegistro(page, 'Asistente IA');
    await expect(page.getByText('El asistente no está disponible por ahora', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Preguntar al asistente' })).toBeDisabled();
    await expect(page.getByRole('textbox', { name: /Tu pregunta/ })).toHaveCount(0);
  });

  test('[REQ-IAD22-006][REQ-IAD22-001] encendido: sin consentimiento no hay chat; al aceptar el foco pasa al campo y una pregunta recibe respuesta del fake con la cuota restante', async () => {
    setParam('ai.owner.enabled', 'true');
    await page.reload();
    await abrirRegistro(page, 'Asistente IA');
    // E1 (D22-19): sin consentimiento unico de IA la pantalla solo explica y abre el aviso unico; no tiene aviso ni retiro propios.
    await expect(page.getByText('Para usar el Asistente IA necesitas activar las funciones de IA.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /Tu pregunta/ })).toBeDisabled();
    await page.getByRole('button', { name: 'Activar funciones de IA' }).click();
    await expect(page.getByRole('link', { name: 'Términos y Condiciones' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Acepto', exact: true }).click();
    const field = page.getByRole('textbox', { name: /Tu pregunta sobre/ });
    await expect(field).toBeFocused();
    await field.fill('¿Cómo va su peso?');
    await page.getByRole('button', { name: 'Enviar pregunta' }).click();
    const log = page.getByRole('log', { name: 'Conversación con el asistente' });
    await expect(log).toContainText('¿Cómo va su peso?');
    await expect(log.getByText('Asistente IA')).toBeVisible();
    await expect(page.getByText(/Te quedan 19 de 20 preguntas hoy/)).toBeVisible();
  });

  test('[REQ-IAD22-003] una pregunta fuera de dominio recibe el rechazo amable y NO gasta cuota', async () => {
    const field = page.getByRole('textbox', { name: /Tu pregunta sobre/ });
    await field.fill('Dame una receta de pastel');
    await page.getByRole('button', { name: 'Enviar pregunta' }).click();
    await expect(page.getByText('Esta pregunta no ha gastado ninguna de tus preguntas de hoy.')).toBeVisible();
    await expect(page.getByText(/Te quedan 19 de 20 preguntas hoy/)).toBeVisible();
  });

  test('[INV-022-007] la respuesta con HTML del modelo no crea elementos activos en el registro', async () => {
    const field = page.getByRole('textbox', { name: /Tu pregunta sobre/ });
    await field.fill('RESPUESTA-HTML');
    await page.getByRole('button', { name: 'Enviar pregunta' }).click();
    const log = page.getByRole('log', { name: 'Conversación con el asistente' });
    // El servidor ya depura las etiquetas de la salida del modelo (defensa en profundidad) y el cliente pinta solo texto: no hay elementos activos en el registro.
    await expect(log).toContainText('Mira');
    await expect(log.locator('img, script, iframe')).toHaveCount(0);
    expect(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length)).toBe(0);
  });

  test('[REQ-IAD22-005] fallo del proveedor: «No hemos podido responder ahora», la pregunta sigue en el campo y no gasta cuota', async () => {
    const field = page.getByRole('textbox', { name: /Tu pregunta sobre/ });
    await field.fill('FALLO-PROVEEDOR');
    await page.getByRole('button', { name: 'Enviar pregunta' }).click();
    await expect(page.getByText('No hemos podido responder ahora')).toBeVisible();
    await expect(field).toHaveValue('FALLO-PROVEEDOR');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
  });

  test('[REQ-IAD22-013][REQ-IAD22-014] Manada: pestaña propia «Asistente IA», selector nativo de UNA mascota; cambiar de mascota muestra el historial de ESA mascota (del servidor)', async () => {
    await page.goto('/households?tab=asistente');
    await expect(page.getByRole('heading', { name: 'Asistente IA de la Manada' })).toBeVisible();
    const select = page.getByLabel('¿Sobre qué mascota quieres preguntar?');
    expect(await select.evaluate((el) => el.tagName)).toBe('SELECT');
    await expect(page.getByRole('textbox', { name: 'Tu pregunta' })).toBeDisabled();
    await select.selectOption({ label: 'Luna' });
    await expect(page.getByText('Has cambiado a Luna. Aquí está su conversación.')).toBeVisible();
    await page.getByRole('textbox', { name: 'Tu pregunta sobre Luna' }).fill('¿Cómo va su peso?');
    await page.getByRole('button', { name: 'Enviar pregunta' }).click();
    const log = page.getByRole('log', { name: 'Conversación con el asistente' });
    await expect(log).toContainText('¿Cómo va su peso?');
    await select.selectOption({ label: 'Toby' });
    await expect(log).not.toContainText('¿Cómo va su peso?');
    await expect(page.getByText('Has cambiado a Toby. Aquí está su conversación.')).toBeVisible();
    // La cuota es una sola por usuario: la misma cifra que en la ficha (2 preguntas gastadas en la ficha y 1 aquí, sin contar el rechazo ni el fallo).
    await expect(page.getByText(/Te quedan 17 de 20 preguntas hoy/)).toBeVisible();
  });

  test('[REQ-IAD22-005] apagar el interruptor deja el panel en gris al instante', async () => {
    setParam('ai.owner.enabled', 'false');
    await page.reload();
    await expect(page.getByText('Tus datos y el historial de tus mascotas no se ven afectados.')).toBeVisible();
    await expect(page.getByRole('combobox')).toHaveCount(0);
  });
});
