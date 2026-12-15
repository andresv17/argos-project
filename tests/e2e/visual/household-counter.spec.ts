/**
 * E2E del contador de hogares (hallazgo 6-B de Neo): al crear un hogar, el contador de "Hogares" del
 * encabezado se actualiza sin recargar la página y el hogar aparece en la lista de la pantalla. Con tres navegadores
 * (propietaria, CAREGIVER y READER) el contador de Hogares y la insignia de Solicitudes (`data-pending-requests`, 016) siguen a cada persona
 * cuando acepta o rechaza en `/solicitudes#tipi`, es expulsada o abandona (REQ-HOUSE2-004, INV-ACC2-001, SC-017, REQ-SOL16-002). Con 0 pendientes la insignia no se pinta.
 */
import { expect, test } from '@playwright/test';
import { apiCall, registerViaApi } from './e2e-support.ts';

test.describe('contador de hogares (tests/e2e/visual)', () => {
  test('[REQ-HOUSE-001][REQ-UI-006] crear un hogar actualiza el contador de Hogares sin recargar y lo lista', async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await registerViaApi(context.request, 'contador.e2e', 'Contador', 'ContadorClave2026!');
    await page.goto('/households');
    const counter = page.locator('[data-household-count]');
    await expect(counter).toHaveAttribute('data-household-count', '0');
    await page.evaluate(() => {
      (window as unknown as { __sinRecarga: boolean }).__sinRecarga = true;
    });

    await page.getByLabel('Nombre de la nueva Manada').fill('Casa Contador');
    await page.getByRole('button', { name: 'Crear Manada' }).click();

    await expect(page.getByRole('heading', { name: /Casa Contador/, level: 3 })).toBeVisible();
    await expect(counter).toHaveAttribute('data-household-count', '1');
    expect(await page.evaluate(() => (window as unknown as { __sinRecarga?: boolean }).__sinRecarga)).toBe(true);

    await page.getByRole('link', { name: /Mascotas/ }).click();
    await page.getByRole('tab', { name: 'Mis Manadas' }).click();
    await expect(page.getByRole('tab', { name: 'Casa Contador' })).toBeVisible();
    await context.close();
  });

  test('[REQ-HOUSE2-004][INV-ACC2-001][SC-017] tres navegadores por rol: el contador de hogares y la insignia de solicitudes de propietaria, CAREGIVER y READER cambian al aceptar, rechazar y ser expulsado', async ({ browser }) => {
    const contexts = [await browser.newContext(), await browser.newContext(), await browser.newContext()];
    const [owner, caregiver, reader] = contexts as [(typeof contexts)[0], (typeof contexts)[0], (typeof contexts)[0]];
    const [ownerPage, caregiverPage, readerPage] = await Promise.all(contexts.map((context) => context.newPage()));
    const households = (page: NonNullable<typeof ownerPage>) => page.locator('[data-household-count]');
    const pending = (page: NonNullable<typeof ownerPage>) => page.locator('[data-pending-requests]');
    try {
      await registerViaApi(owner.request, 'duena.e2e', 'Dueña', 'DuenaClave2026!');
      await registerViaApi(caregiver.request, 'cuidador.e2e', 'Cuidador', 'CuidadorClave2026!');
      await registerViaApi(reader.request, 'lector.e2e', 'Lector', 'LectorClave2026!');
      const created = await apiCall<{ household: { id: string } }>(owner.request, 'POST', '/households', { name: 'Casa Tres' });
      const householdId = created.body.household.id;
      expect((await apiCall(owner.request, 'POST', `/households/${householdId}/invitations`, { username: 'cuidador.e2e', roleOnJoin: 'CAREGIVER' })).status).toBe(202);
      expect((await apiCall(owner.request, 'POST', `/households/${householdId}/invitations`, { username: 'lector.e2e', roleOnJoin: 'READER' })).status).toBe(202);

      await Promise.all([ownerPage!.goto('/households'), caregiverPage!.goto('/households'), readerPage!.goto('/households')]);
      await expect(households(ownerPage!)).toHaveAttribute('data-household-count', '1');
      await expect(pending(ownerPage!)).toHaveCount(0); // 016: con 0 pendientes la insignia no se pinta
      for (const page of [caregiverPage!, readerPage!]) {
        await expect(households(page)).toHaveAttribute('data-household-count', '0');
        await expect(pending(page)).toHaveAttribute('data-pending-requests', '1');
      }

      // 016 (T2213): aceptar y rechazar la invitación de Tipi ocurre en `/solicitudes#tipi`, no en `/households`.
      await Promise.all([caregiverPage!.goto('/solicitudes#tipi'), readerPage!.goto('/solicitudes#tipi')]);
      await caregiverPage!.getByRole('button', { name: 'Aceptar la invitación a la Manada Casa Tres' }).click();
      await expect(households(caregiverPage!)).toHaveAttribute('data-household-count', '1');
      await expect(pending(caregiverPage!)).toHaveCount(0);
      await readerPage!.getByRole('button', { name: 'Rechazar la invitación a la Manada Casa Tres' }).click();
      await expect(pending(readerPage!)).toHaveCount(0);
      await expect(households(readerPage!)).toHaveAttribute('data-household-count', '0');
      await caregiverPage!.goto('/households');
      await expect(households(caregiverPage!)).toHaveAttribute('data-household-count', '1');

      const members = await apiCall<{ members: Array<{ membership: { userId: string; username: string } }> }>(owner.request, 'GET', `/households/${householdId}`);
      const caregiverId = members.body.members.find((m) => m.membership.username === 'cuidador.e2e')?.membership.userId;
      expect((await apiCall(owner.request, 'DELETE', `/households/${householdId}/members/${caregiverId}`)).status).toBe(204);
      await caregiverPage!.reload();
      await expect(households(caregiverPage!)).toHaveAttribute('data-household-count', '0');
      await expect(caregiverPage!.getByText('Aún no perteneces a ninguna Manada.')).toBeVisible();
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
