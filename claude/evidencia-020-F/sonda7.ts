/** Hueco titulo->primera tarjeta en Propietarios: directo, desde Compartir sin scroll y con scroll. E2E_API_PORT=4603 E2E_WEB_PORT=6603 */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif23'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.goto('/'); await page.waitForLoadState('networkidle');
  const click = (n: string) => page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
  const gap = () => page.evaluate(() => { const h = document.getElementById('owners-title')!; const li = document.querySelector('ul[aria-label="Propietarios"] li')!; return Math.round(li.getBoundingClientRect().top - h.getBoundingClientRect().bottom); });
  const lis = () => page.evaluate(() => Array.from(document.querySelectorAll('ul[aria-label="Propietarios"] li')).map((l) => `${Math.round(l.getBoundingClientRect().height)}/${Math.round((l.firstElementChild as HTMLElement).getBoundingClientRect().height)}`).join(','));
  for (const w of [320, 1024]) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(400);
    await click('Propietarios'); await page.waitForTimeout(900); console.log(`G|${w}|directo|gap=${await gap()}`);
    await click('Compartir'); await page.waitForTimeout(900); await page.evaluate(() => scrollTo(0, 0));
    await click('Propietarios'); await page.waitForTimeout(900); console.log(`G|${w}|desde Compartir sin scroll|gap=${await gap()}`);
    await click('Compartir'); await page.waitForTimeout(900);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight - innerHeight - 200)); await page.waitForTimeout(300);
    await click('Propietarios'); await page.waitForTimeout(1200); console.log(`G|${w}|desde Compartir con scroll|gap=${await gap()}|altoCajas(li/texto)=${await lis()}`);
  }
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
