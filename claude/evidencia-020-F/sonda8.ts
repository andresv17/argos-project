/** Propietarios con 2 propietarios simulados (ruta interceptada): padding-bottom del panel, desborde y saltos. E2E_API_PORT=4604 E2E_WEB_PORT=6604 */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif24'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.route(/\/api\/pets\/[^/]+\/ownership$/, async (route) => {
    const r = await route.fetch(); const j = await r.json();
    j.coOwners = [{ id: 'co1', userId: 'u-co', username: 'camila_montoya_muy_larga_20', status: 'ACTIVE', expiresAt: '2027-01-01T00:00:00Z', joinedAt: '2026-12-01T00:00:00Z' }];
    await route.fulfill({ response: r, json: j });
  });
  await page.goto('/'); await page.waitForLoadState('networkidle');
  const click = (n: string) => page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
  const pad = () => page.evaluate(() => (document.querySelector('[style*="overflow-anchor"]') as HTMLElement).style.paddingBottom || '0');
  for (const w of [320, 640, 1024]) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(400);
    await click('Compartir'); await page.waitForTimeout(700); await page.evaluate(() => scrollTo(0, 0));
    await click('Propietarios'); await page.waitForTimeout(1500);
    const o = await page.evaluate(() => ({ ov: document.documentElement.scrollWidth - innerWidth, n: document.querySelectorAll('ul[aria-label="Propietarios"] li').length, y: scrollY }));
    console.log(`Q|${w}|scroll arriba|padding=${await pad()}|desborde=${o.ov}|filas=${o.n}|scrollY=${o.y}`);
    await click('Compartir'); await page.waitForTimeout(700);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight - innerHeight - 100)); await page.waitForTimeout(300);
    const a = await page.evaluate(() => scrollY);
    await click('Propietarios'); await page.waitForTimeout(1500);
    console.log(`Q|${w}|scroll profundo|antes=${a}|despues=${await page.evaluate(() => scrollY)}|padding=${await pad()}`);
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
    console.log(`Q|${w}|tras subir|padding=${await pad()}`);
    if (w === 640) await page.screenshot({ path: 'claude/evidencia-020-F/propietarios-640.png', fullPage: true });
  }
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
