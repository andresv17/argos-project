/**
 * T2256 [GH:#96] (Feature 016, Bloque E): e2e dirigido de Preferencias de notificación contra la API y la SPA reales, con dos cuentas (`ana`, autora, y `beto`, cotitular) en contextos separados.
 * `beto` apaga «Actividad de co-propietarios y de la Manada» desde Mi cuenta -> Notificaciones; `ana` crea una vacuna y `beto` NO recibe RECORD_CREATED (SC-016-016); al reactivar, el aviso perdido NO se
 * rellena y un evento nuevo sí llega (SC-016-017); «Acción requerida» no tiene control (sin `disabled`, «Siempre activa») y el `PUT` con `actionRequired=false` da 422 (SC-016-018). Recorrido de
 * layout de la sección a 320, 1024 y 1280 px: sin scroll horizontal y objetivos >= 48 px. Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`.
 *
 * @implements REQ-PRE16-001, REQ-PRE16-002, REQ-PRE16-004, INV-NOT16-005, SC-016-016, SC-016-017, SC-016-018
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { apiCall, createPetViaApi, isoDateFromToday, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const TZ = 'America/Bogota';

interface NotificationItem {
  id: string;
  category: string;
  type: string;
  target: { kind: string; ref: string | null };
  params: Record<string, unknown>;
}

async function inbox(request: APIRequestContext): Promise<NotificationItem[]> {
  const res = await apiCall<{ items: NotificationItem[] }>(request, 'GET', '/notifications?limit=30');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.items;
}

test.describe('notificaciones 016 Bloque E: preferencias (T2256)', () => {
  test.describe.configure({ mode: 'serial' });
  const names = { ana: 'ana.n016e', beto: 'beto.n016e' } as const;
  let ana: BrowserContext;
  let beto: BrowserContext;
  let petId = '';

  const vaccinate = async (name: string): Promise<void> => {
    const created = await apiCall(ana.request, 'POST', `/pets/${petId}/records/vaccinations`, { vaccineName: name, appliedAt: isoDateFromToday(-1), nextBoosterAt: isoDateFromToday(300) });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
  };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    petId = await createPetViaApi(ana.request, 'NubePref', 'CANINE');
    expect((await apiCall(ana.request, 'POST', `/pets/${petId}/co-owners`, { username: names.beto })).status).toBe(202);
    const invitations = await apiCall<Array<{ coOwnerId: string }>>(beto.request, 'GET', '/co-owner-invitations');
    expect((await apiCall(beto.request, 'POST', `/co-owner-invitations/${invitations.body[0]!.coOwnerId}/accept`)).status).toBe(200);
  });

  test.afterAll(async () => {
    await Promise.all([ana, beto].map((context) => context.close()));
  });

  test('[SC-016-016][SC-016-017] apagar Actividad: no llega; reactivar: no hay relleno y lo nuevo sí llega', async () => {
    const page = await beto.newPage();
    await page.goto('/cuenta#notificaciones');
    const activity = page.getByRole('checkbox', { name: 'Actividad de co-propietarios y de la Manada' });
    await expect(activity).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Modo cuidador' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Salud y QR' })).toBeChecked();

    await activity.uncheck();
    await expect(page.getByRole('status').filter({ hasText: 'Actividad de co-propietarios y de la Manada: guardado.' })).toBeVisible();
    expect((await apiCall<{ activity: boolean }>(beto.request, 'GET', '/notifications/preferences')).body.activity).toBe(false);

    const before = (await inbox(beto.request)).filter((n) => n.type === 'RECORD_CREATED').length;
    await vaccinate('Rabia');
    // Sin evento positivo que esperar: se da margen al emisor (síncrono tras la respuesta) y se comprueba ausencia.
    await page.waitForTimeout(1500);
    expect((await inbox(beto.request)).filter((n) => n.type === 'RECORD_CREATED')).toHaveLength(before);

    await activity.check();
    await expect(page.getByRole('status').filter({ hasText: 'Actividad de co-propietarios y de la Manada: guardado.' })).toBeVisible();
    await page.waitForTimeout(1500);
    expect((await inbox(beto.request)).filter((n) => n.type === 'RECORD_CREATED'), 'reactivar no rellena').toHaveLength(before);

    await vaccinate('Parvovirus');
    await expect.poll(async () => (await inbox(beto.request)).filter((n) => n.type === 'RECORD_CREATED').length, { timeout: 15_000 }).toBe(before + 1);
    await page.close();
  });

  test('[SC-016-018] Acción requerida: sin control ni disabled, «Siempre activa»; el PUT con false da 422 sin persistir', async () => {
    const page = await beto.newPage();
    await page.goto('/cuenta#notificaciones');
    const group = page.getByRole('group', { name: 'Acción requerida' });
    await expect(group).toBeVisible();
    await expect(group).toContainText('Siempre activa');
    expect(await group.locator('input, button, select, textarea, [role="switch"], [role="checkbox"], [disabled], [aria-disabled]').count()).toBe(0);
    await expect(page.getByRole('checkbox', { name: 'Acción requerida' })).toHaveCount(0);
    expect(await page.locator('#notificaciones [disabled]').count()).toBe(0);

    const res = await apiCall<{ code?: string }>(beto.request, 'PUT', '/notifications/preferences', { caregiver: false, activity: false, healthQr: false, actionRequired: false });
    expect(res.status, JSON.stringify(res.body)).toBe(422);
    expect(JSON.stringify(res.body)).toContain('ERR-PRE16-LOCKED-CATEGORY');
    const after = await apiCall<{ caregiver: boolean; activity: boolean; healthQr: boolean }>(beto.request, 'GET', '/notifications/preferences');
    expect(after.body).toMatchObject({ caregiver: true, activity: true, healthQr: true });
    await page.close();
  });

  for (const width of [320, 1024, 1280]) {
    test(`[NFR-016-001] quickstart §E a ${width} px: sin scroll horizontal y objetivos >= 48 px`, async () => {
      const page = await beto.newPage();
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/cuenta#notificaciones');
      await expect(page.getByRole('checkbox', { name: 'Modo cuidador' })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), 'scroll horizontal').toBe(true);
      for (const name of ['Modo cuidador', 'Actividad de co-propietarios y de la Manada', 'Salud y QR']) {
        const label = page.locator('label', { has: page.getByRole('checkbox', { name }) });
        const box = await label.boundingBox();
        expect(box!.height, `${name} alto`).toBeGreaterThanOrEqual(48);
        expect(box!.width, `${name} ancho`).toBeGreaterThanOrEqual(48);
      }
      const salud = page.getByRole('checkbox', { name: 'Salud y QR' });
      const status = page.locator('#notificaciones-status');
      await expect(salud).toBeChecked();
      await page.keyboard.press('Tab');
      await salud.focus();
      await page.keyboard.press('Space');
      await expect(status).toHaveText('Salud y QR: guardado.');
      await expect(salud).not.toBeChecked();
      expect((await apiCall<{ healthQr: boolean }>(beto.request, 'GET', '/notifications/preferences')).body.healthQr).toBe(false);
      await page.keyboard.press('Space');
      await expect.poll(async () => (await apiCall<{ healthQr: boolean }>(beto.request, 'GET', '/notifications/preferences')).body.healthQr).toBe(true);
      await expect(salud).toBeChecked();
      await page.close();
    });
  }
});
