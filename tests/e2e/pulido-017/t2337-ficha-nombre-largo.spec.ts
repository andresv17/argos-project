import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';

/**
 * M-T2336-1 (Feature 017; `/keymaker`): la ficha de una mascota con nombre de 40 caracteres sin espacios no produce scroll horizontal a 320, 1024 y 1280 px (Chromium real).
 * @implements NFR-017-004
 * Cubre SC-017-005
 */
const PW = 'ClaveE2E2026!';
const LONG = 'Abcdefghijklmnopqrstuvwxyzabcdefghijklmn'; // 40 caracteres sin espacios

test('[NFR-017-004] la ficha con nombre de 40 caracteres no desborda a 320/1024/1280', async ({ page, request }) => {
  test.setTimeout(120_000);
  const username = `ana.t37.${randomUUID().slice(0, 6)}`;
  await registerViaApi(page.context().request, username, 'Ana', PW);
  void request;
  await createPetViaApi(page.context().request, LONG, 'FELINE');
  for (const width of [320, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await page.getByRole('heading', { level: 2, name: LONG }).waitFor();
    const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    console.log(`T2337 ficha ${width}px scrollWidth=${m.sw} clientWidth=${m.cw}`);
    expect(m.sw, `ficha a ${width}px`).toBeLessThanOrEqual(m.cw);
  }
});
