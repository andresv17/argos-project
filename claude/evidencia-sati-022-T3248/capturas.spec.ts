import { test, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, registerViaApi } from '../../tests/e2e/visual/e2e-support.ts';
const PASSWORD = 'ClaveE2E2026!';
import { fileURLToPath } from 'node:url';
const OUT = fileURLToPath(new URL('.', import.meta.url));
const texts: string[] = [];
async function shot(page: Page, name: string, w: number): Promise<void> {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(500);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const body = await page.evaluate(() => document.body.innerText);
  texts.push(`### ${name}-${w} (desborde ${over}px)\n${body}\n`);
  (await import('node:fs')).writeFileSync(`${OUT}textos.txt`, texts.join('\n'));
  await page.screenshot({ path: `${OUT}${name}-${w}.png`, fullPage: true });
}
test('capturas Manada', async ({ browser }) => {
  const mk = () => browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
  const ana = await mk(); const beto = await mk();
  await registerViaApi(ana.request, 'ana.s3248', 'Ana', PASSWORD);
  await registerViaApi(beto.request, 'beto.s3248', 'Beto', PASSWORD);
  await createPetViaApi(ana.request, 'Nube', 'CANINE');
  await createPetViaApi(beto.request, 'Bruma', 'FELINE');
  await apiPost(ana.request, '/households', { name: 'Casa Ana' });
  const hid = await householdIdByName(ana.request, 'Casa Ana');
  await apiCall(ana.request, 'POST', `/households/${hid}/invitations`, { username: 'beto.s3248', roleOnJoin: 'READER' });
  const pa = await ana.newPage(); const pb = await beto.newPage();
  for (const w of [320, 1024]) {
    await pa.setViewportSize({ width: w, height: 900 });
    await pa.goto('/'); await shot(pa, 'ana-mascotas', w);
    await pa.goto('/households'); await shot(pa, 'ana-manadas', w);
    await pa.goto('/cuenta'); await shot(pa, 'ana-cuenta', w);
    await pa.goto('/acerca-de'); await shot(pa, 'ana-acerca', w);
    await pb.setViewportSize({ width: w, height: 900 });
    await pb.goto('/solicitudes'); await shot(pb, 'beto-solicitudes', w);
    await pb.goto('/'); await pb.getByRole('button', { name: /notificaci/i }).first().click().catch(() => {}); await shot(pb, 'beto-notificaciones', w);
    await pb.goto('/solicitudes'); await pb.getByRole('button', { name: /Aceptar/ }).first().click().catch(() => {}); await pb.waitForTimeout(800);
    await pb.goto('/households').catch(() => {}); await pb.waitForTimeout(800); await shot(pb, 'beto-manadas', w);
    await pb.waitForTimeout(100);
    const reg = await browser.newContext({ locale: 'es-CO' }); const pr = await reg.newPage();
    await pr.setViewportSize({ width: w, height: 900 }); await pr.goto('/register'); await shot(pr, 'registro', w); await reg.close();
  }
  const fs = await import('node:fs'); fs.writeFileSync(`${OUT}textos.txt`, texts.join('\n'));
});
