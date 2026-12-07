/**
 * T2317 [GH:#119] (Feature 017, Bloque A): e2e dirigido de quickstart §A contra la API y la SPA reales, con dos cuentas en contextos separados (`ana` propietaria, `beto` READER).
 * Cubre: (1) §A.1 cuenta con escena habilitada y cuota «10 de 10»: «Crear imagen» genera y la cuota queda «9 de 10» (SC-017-001); (2) §A.2 `beto` (READER de la Manada destino) no ve alertas
 * de la Manada origen: ni en manadas (Resumen y Mascotas), ni en `GET /api/pets`, ni en la ficha por API, ni en notificaciones; `ana` sigue viendo sus alertas (control, sin sobre-filtrado)
 * (SC-017-002); (3) §A.3 error previsible (Tipi eliminado en otra sesion, 404): la interfaz muestra el texto del catalogo y no el generico (SC-017-003).
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`; cuentas sembradas de fixtures de test sobre la base SQLite temporal de `playwright.config.ts`.
 *
 * @implements REQ-BUG17-001, REQ-BUG17-002, REQ-BUG17-003, INV-BUG17-001, INV-BUG17-003, SC-017-001, SC-017-002, SC-017-003
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, isoDateFromToday, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const CSRF = { 'X-Argos-Request': '1' } as const;
const GENERIC_TEXT = /sin cambios parciales/i;

interface SceneBody {
  readonly status: string;
  readonly imageTag: string | null;
  readonly quota: { readonly max: number; readonly remaining: number };
}

test.describe('017 Bloque A: recorrido quickstart §A', () => {
  test.describe.configure({ mode: 'serial' });
  const tag = randomUUID().slice(0, 6);
  const names = { ana: `ana.p17.${tag}`, beto: `beto.p17.${tag}` } as const;
  let ana: BrowserContext;
  let beto: BrowserContext;
  let anaPage: Page;
  let betoPage: Page;
  let petId = '';
  let destId = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    anaPage = await ana.newPage();
    betoPage = await beto.newPage();
  });

  test.afterAll(async () => {
    await ana.close();
    await beto.close();
  });

  test('[SC-017-001][REQ-BUG17-001] §A.1 cuota «10 de 10»: «Crear imagen» genera y la cuota queda «9 de 10»', async () => {
    await apiPost(ana.request, '/households', { name: 'Tipi Escena 17' });
    const householdId = await householdIdByName(ana.request, 'Tipi Escena 17');
    const scenePet = await createPetViaApi(ana.request, 'Luna', 'CANINE');
    expect((await apiCall(ana.request, 'PUT', `/pets/${scenePet}/assignments/${householdId}`)).status).toBe(200);
    const notice = await apiCall<{ noticeVersion: string; providerId: string; scopes: string[] }>(ana.request, 'GET', '/scene-consent/notice');
    const consent = await ana.request.post('/api/scene-consent', { headers: CSRF, data: { noticeVersion: notice.body.noticeVersion, providerId: notice.body.providerId, scopes: notice.body.scopes } });
    expect(consent.status(), await consent.text()).toBe(204);
    const before = await apiCall<SceneBody>(ana.request, 'GET', `/households/${householdId}/scene`);
    expect([before.body.quota.remaining, before.body.quota.max], 'cuota inicial de la cuenta nueva').toEqual([10, 10]);

    await anaPage.goto('/households');
    await anaPage.getByRole('tab', { name: 'Escena' }).click();
    const block = anaPage.getByRole('region', { name: 'Mi Manada' });
    await expect(block.getByText(/Generaciones restantes del período: 10 de 10\./)).toBeVisible();
    await block.getByRole('button', { name: 'Crear imagen' }).click();
    await expect(block.getByText(/Generaciones restantes del período: 9 de 10\./)).toBeVisible({ timeout: 30_000 });
    await expect(block.getByRole('alert')).toHaveCount(0);
    const after = await apiCall<SceneBody>(ana.request, 'GET', `/households/${householdId}/scene`);
    expect(after.body.quota.remaining).toBe(9);
    expect(typeof after.body.imageTag).toBe('string');
  });

  test('[SC-017-002][INV-BUG17-001] §A.2 el READER no ve alertas de la Manada origen (Manadas, API y notificaciones); la propietaria si', async () => {
    petId = await createPetViaApi(ana.request, 'Pelusa', 'CANINE');
    const vaccine = await apiCall(ana.request, 'POST', `/pets/${petId}/records/vaccinations`, { vaccineName: 'Rabia', appliedAt: isoDateFromToday(-40), nextBoosterAt: isoDateFromToday(-5) });
    expect(vaccine.status).toBe(201);
    await apiPost(ana.request, '/households', { name: 'Tipi Destino 17' });
    destId = await householdIdByName(ana.request, 'Tipi Destino 17');
    expect((await apiCall(ana.request, 'POST', `/households/${destId}/invitations`, { username: names.beto, roleOnJoin: 'READER' })).status).toBe(202);
    expect((await apiCall(beto.request, 'POST', `/invitations/${destId}/accept`)).status).toBeLessThan(300);
    expect((await apiCall(ana.request, 'PUT', `/pets/${petId}/assignments/${destId}`)).status).toBe(200);

    // Control: la propietaria SI ve la alerta vencida en la interfaz.
    await anaPage.goto('/households');
    await anaPage.getByRole('button', { name: 'Tipi Destino 17' }).click();
    await anaPage.getByRole('tab', { name: 'Mascotas' }).click();
    const anaRow = anaPage.locator(`[data-pet-id="${petId}"]`);
    await expect(anaRow).toBeVisible();
    await expect(anaRow.getByText(/1 vencida/)).toBeVisible();

    // READER por interfaz: la mascota aparece (sin sobre-filtrado) pero sin alertas ni vencidas en la Manada.
    await betoPage.goto('/households');
    await expect(betoPage.getByRole('heading', { name: 'Manadas' })).toBeVisible();
    await betoPage.getByRole('tab', { name: 'Resumen' }).click();
    await expect(betoPage.getByText('Ninguna mascota requiere atención')).toBeVisible();
    await expect(betoPage.getByText(/Alertas: /)).toHaveCount(0);
    await betoPage.getByRole('tab', { name: 'Mascotas' }).click();
    const betoRow = betoPage.locator(`[data-pet-id="${petId}"]`);
    await expect(betoRow).toBeVisible();
    await expect(betoRow.getByText('Alertas: 0 vencidas · 0 próximas')).toBeVisible();
    await expect(betoRow.getByText(/\b[1-9]\d* (vencidas?|próximas?)/)).toHaveCount(0);

    // READER por API: tarjetas y ficha neutras; notificaciones sin avisos de vencimiento.
    type Card = { profile: { id: string }; myRole: string; alertsSummary: Record<string, number>; globalAlertStatus: string | null };
    const neutral = { overdueCount: 0, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 0 };
    const list = await apiCall<Card[]>(beto.request, 'GET', '/pets');
    const card = list.body.find((c) => c.profile.id === petId);
    expect([card?.myRole, card?.alertsSummary, card?.globalAlertStatus]).toEqual(['READER', neutral, null]);
    const tipiPets = await apiCall<{ pets: Card[] }>(beto.request, 'GET', `/households/${destId}/pets`);
    expect(tipiPets.body.pets.find((c) => c.profile.id === petId)?.alertsSummary).toEqual(neutral);
    const dash = await apiCall<{ alertsSummary: Record<string, number>; vaccinations: Array<{ alert: unknown }> }>(beto.request, 'GET', `/pets/${petId}/dashboard`);
    expect(dash.status).toBe(200);
    expect(dash.body.alertsSummary).toEqual(neutral);
    expect(dash.body.vaccinations.every((v) => v.alert === null)).toBe(true);
    const notes = await apiCall<{ items: Array<{ type: string }> }>(beto.request, 'GET', '/notifications');
    expect(notes.body.items.filter((i) => i.type === 'VACCINE_DUE_SOON' || i.type === 'DEWORMING_DUE_SOON')).toEqual([]);

    // Control API de la propietaria: conserva el resumen completo.
    const own = await apiCall<{ alertsSummary: { overdueCount: number } }>(ana.request, 'GET', `/pets/${petId}/dashboard`);
    expect(own.body.alertsSummary.overdueCount).toBe(1);
  });

  test('[SC-017-003][REQ-BUG17-003] §A.3 error previsible (Tipi eliminado en otra sesion): mensaje del catalogo, no el generico', async () => {
    await apiPost(ana.request, '/households', { name: 'Tipi Efimero 17' });
    const ephemeral = await householdIdByName(ana.request, 'Tipi Efimero 17');
    await anaPage.goto('/households');
    await anaPage.getByRole('button', { name: 'Tipi Efimero 17' }).click();
    await expect(anaPage.getByRole('button', { name: 'Eliminar Manada' })).toBeVisible();
    // Otra sesion (misma cuenta) lo elimina mientras la pantalla sigue abierta.
    expect((await apiCall(ana.request, 'DELETE', `/households/${ephemeral}`)).status).toBeLessThan(300);
    await anaPage.getByRole('button', { name: 'Eliminar Manada' }).click();
    await anaPage.getByRole('button', { name: 'Confirmar eliminación' }).click();
    const alert = anaPage.getByRole('alert').filter({ hasText: /\S/ }).first();
    await expect(alert).toBeVisible();
    await expect(alert).toHaveText('No existe ningún hogar accesible con el identificador proporcionado.');
    await expect(alert).not.toHaveText(GENERIC_TEXT);
  });
});
