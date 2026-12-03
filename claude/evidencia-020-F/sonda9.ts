import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif25'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.route(/\/api\/pets\/[^/]+\/ownership$/, async (route) => { const r = await route.fetch(); const j = await r.json(); j.coOwners = [{ id: 'co1', userId: 'u-co', username: 'camila_montoya_muy_larga_20', status: 'ACTIVE', expiresAt: '2027-01-01T00:00:00Z', joinedAt: '2026-12-01T00:00:00Z' }]; await route.fulfill({ response: r, json: j }); });
  await page.goto('/'); await page.waitForLoadState('networkidle');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === 'Propietarios') as HTMLElement).click(); }); await page.waitForTimeout(1500);
  console.log(await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => `${e.tagName}.${(e.className as string).toString().slice(0, 50)}|${Math.round(e.getBoundingClientRect().right)}|${(e.textContent ?? '').slice(0, 30)}`).join('\n')));
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
