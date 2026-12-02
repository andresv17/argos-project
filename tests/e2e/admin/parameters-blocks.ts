/**
 * Ayuda e2e (017, Bloque J1, `H-17-I5`): los bloques de «Parámetros de la plataforma» cargan plegados (acordeón); las pruebas que interactúan con un editor abren primero los bloques.
 * Si la lista no carga (error de servidor) no hay acordeones y la ayuda no hace nada tras una espera corta.
 */
import type { Page } from '@playwright/test';

export async function openParameterBlocks(page: Page): Promise<void> {
  const buttons = page.locator('button[id^="par-block-"][id$="-btn"]');
  await buttons.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => undefined);
  const count = await buttons.count();
  for (let i = 0; i < count; i += 1) {
    const button = buttons.nth(i);
    if ((await button.getAttribute('aria-expanded')) === 'false') await button.click();
  }
}
