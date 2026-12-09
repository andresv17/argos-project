/**
 * E2E dirigido de Sugerencias del portal (022, Bloque F, #34; T3315/T3317, GATE F1) contra la API real y la SPA, en puertos aislados (`E2E_API_PORT`/`E2E_WEB_PORT`) y base SQLite nueva: botón en la barra
 * (entre «Respaldo» y «Acerca de», solo con la función encendida), formulario con error de vacío y foco, envío con personaje (foco en el nombre; sin «Clasificado como»), «Enviar otra sugerencia»,
 * consentimiento UNICO de IA `ai-1` (E1: caja bloqueada sin consentimiento, «Activar funciones de IA»; el retiro vive en «Mi perfil»), límite diario con la caja inactiva, y la zona pública «En esto estamos trabajando» con un título hostil (texto, nunca elementos activos).
 *
 * @implements REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-005, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, REQ-SUG22-013, SC-022-007
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { accessibilityFindings, e2eDatabasePath, registerViaApi } from '../visual/e2e-support.ts';
import { openSqliteDatabase } from '../../../src/infrastructure/persistence/sqlite/sqlite-database.ts';

function withDb<T>(run: (db: ReturnType<typeof openSqliteDatabase>) => T): T {
  const db = openSqliteDatabase(e2eDatabasePath());
  try {
    return run(db);
  } finally {
    db.close();
  }
}
const setParam = (key: string, value: string): void =>
  void withDb((db) => db.prepare("INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id) VALUES (?, ?, 'e2e', '2026-12-08T00:00:00.000Z', NULL) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(key, value));

const HOSTILE = '<img src=x onerror=alert(1)> Recordatorios';

test.describe.configure({ mode: 'serial' });

test.describe('sugerencias del portal (022)', () => {
  let context: BrowserContext;
  let page: Page;

  test.beforeAll(async ({ browser }, info) => {
    context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-CO', timezoneId: 'America/Bogota' });
    await registerViaApi(context.request, `sugerencias.${info.project.name}`, 'Persona Sugerente', 'SugerenciasClave2026!');
    page = await context.newPage();
  });
  test.afterAll(async () => {
    await context.close();
  });

  test('[REQ-SUG22-010] apagado (defecto): la entrada «Sugerencias» NO existe y /sugerencias devuelve a Mascotas', async () => {
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Respaldo' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Deja tu sugerencia' })).toHaveCount(0);
    await page.goto('/sugerencias');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Sugerencias' })).toHaveCount(0);
  });

  test('[REQ-SUG22-001] encendido: «Sugerencias» va entre «Respaldo» y «Acerca de»; el error de vacío lleva el foco a la caja', async () => {
    setParam('suggestions.enabled', 'true');
    // E1 (D22-18): enviar exige el consentimiento unico de IA; el flujo de partida lo tiene concedido (la prueba del bloqueo lo retira y lo vuelve a aceptar por la interfaz).
    withDb((db) => db.prepare("INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) SELECT id, 'AI', 'ai-1', '2026-12-09T00:00:00.000Z' FROM users WHERE true ON CONFLICT (user_id, purpose, notice_version) DO NOTHING").run());
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Principal' });
    const names = await nav.getByRole('link').allInnerTexts();
    const clean = names.map((n) => n.trim());
    expect(clean.indexOf('Deja tu sugerencia')).toBe(clean.indexOf('Respaldo') + 1);
    expect(clean.indexOf('Acerca de')).toBe(clean.indexOf('Deja tu sugerencia') + 1);
    await nav.getByRole('link', { name: 'Deja tu sugerencia' }).click();
    await expect(page).toHaveURL(/\/sugerencias$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Sugerencias' })).toBeVisible();
    await expect(page.getByText('0 / 1000')).toBeVisible();
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await expect(page.getByText('Escribe tu sugerencia antes de enviar.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toBeFocused();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toHaveAttribute('aria-invalid', 'true');
  });

  test('[REQ-SUG22-003] envío: confirma un personaje (foco en su nombre), sin «Clasificado como»; «Enviar otra sugerencia» devuelve el foco a la caja', async () => {
    const box = page.getByRole('textbox', { name: 'Deja tu sugerencia' });
    await box.fill('Me gustaría que las alertas de vacunas llegaran también por correo.');
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    const name = page.locator('h3[tabindex="-1"]');
    await expect(name).toBeFocused();
    await expect(name).toContainText(/Mara|Munchies|Pancho|Mota/);
    await expect(page.getByText('Clasificado como')).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Enviar otra sugerencia' }).click();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toBeFocused();
    await expect(page.getByRole('heading', { name: 'Tus sugerencias' })).toBeVisible();
    await expect(page.getByText('Me gustaría que las alertas de vacunas llegaran también por correo.')).toBeVisible();
    await expect(page.getByText('En revisión')).toBeVisible();
  });

  test('[REQ-SUG22-017] sin consentimiento de IA: caja y «Enviar» deshabilitados con la razon; «Activar funciones de IA» abre el aviso unico y «Acepto» los habilita', async () => {
    withDb((db) => db.prepare("DELETE FROM ai_consents WHERE purpose = 'AI'").run());
    await page.reload();
    await expect(page.getByText('Para enviar una sugerencia necesitas activar las funciones de IA.', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeDisabled();
    await expect(page.getByText('Antes de empezar: aviso de privacidad')).toHaveCount(0);
    await page.getByRole('button', { name: 'Activar funciones de IA' }).click();
    await expect(page.getByText('Funciones de inteligencia artificial de Tipi')).toBeVisible();
    await page.getByRole('button', { name: 'Acepto', exact: true }).click();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toBeEnabled();
    await expect(page.getByRole('button', { name: 'Retirar mi consentimiento' })).toHaveCount(0);
  });

  test('[REQ-SUG22-008] límite diario: tras la segunda sugerencia la caja y «Enviar» quedan inactivos con el texto del inbox y su razón', async () => {
    const box = page.getByRole('textbox', { name: 'Deja tu sugerencia' });
    await box.fill('Segunda idea del día.');
    await page.getByRole('button', { name: 'Enviar', exact: true }).click();
    await page.getByRole('button', { name: 'Enviar otra sugerencia' }).click();
    await expect(page.getByText('¡Uf! Hoy ya enviaste 2 sugerencias y nuestros operadores se fueron a comerse su pollito. Vuelve mañana para enviarnos más ideas.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Deja tu sugerencia' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Enviar', exact: true })).toBeDisabled();
    await expect(page.getByText('La caja se activa de nuevo mañana.')).toBeVisible();
  });

  test('[REQ-SUG22-007][REQ-SUG22-013] zona pública: solo Planned/In Progress con título curado; el título hostil se ve como TEXTO y no crea elementos activos', async () => {
    withDb((db) => {
      const insert = db.prepare("INSERT INTO suggestion_groups (id, status, priority, category, title, public_title, merged_into, embedding, classification_status, created_at, updated_at) VALUES (?, ?, NULL, 'Mejora UX/UI', 'TEXTO CRUDO SECRETO', ?, NULL, NULL, 'DONE', '2026-12-08T10:00:00.000Z', '2026-12-08T10:00:00.000Z')");
      insert.run('aaaaaaaa-0000-4000-8000-000000000001', 'In Progress', HOSTILE);
      insert.run('aaaaaaaa-0000-4000-8000-000000000002', 'Pending Review', 'No debe verse');
      insert.run('aaaaaaaa-0000-4000-8000-000000000003', 'Planned', null);
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'En esto estamos trabajando' })).toBeVisible();
    await expect(page.getByText(HOSTILE, { exact: true })).toBeVisible();
    await expect(page.getByText('En curso')).toBeVisible();
    await expect(page.getByText('No debe verse')).toHaveCount(0);
    await expect(page.getByText('TEXTO CRUDO SECRETO')).toHaveCount(0);
    await expect(page.locator('main img[src="x"], main script')).toHaveCount(0);
    expect(await page.evaluate(() => window.localStorage.length + window.sessionStorage.length)).toBe(0);
  });

  test('[NFR-022-005] [NFR-022-002] axe (WCAG 2.1 A/AA) a 320, 1024 y 1280 px sin violaciones críticas ni graves ni desbordamiento horizontal', async () => {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'En esto estamos trabajando' })).toBeVisible();
    expect(await accessibilityFindings(page, 'sugerencias')).toEqual([]);
  });
});
