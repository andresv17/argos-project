/** Diagnostico de geometria. E2E_API_PORT=4603 E2E_WEB_PORT=6603 */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif23'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.goto('/'); await page.waitForLoadState('networkidle');
  for (const w of [320]) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(500);
    for (const n of ['Registro', 'Propietarios', 'Registro']) {
      await page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
      await page.waitForTimeout(900);
      console.log(w, n, JSON.stringify(await page.evaluate(() => { const t = document.querySelector('[role=tablist]') as HTMLElement; const h = document.querySelector('header') as HTMLElement | null; const pn = document.querySelector('[style*="overflow-anchor"]') as HTMLElement | null; const kids: string[] = []; let n: HTMLElement | null = pn; while (n && n !== document.body) { const par: HTMLElement = n.parentElement!; kids.push(Array.from(par.children).map((c) => `${c.tagName}.${(c as HTMLElement).offsetHeight}`).join(',')); n = par; } return { kids, pnH: pn?.offsetHeight, pnMin: pn?.style.minHeight, docH: document.documentElement.scrollHeight, maxScroll: document.documentElement.scrollHeight - innerHeight, tabTop: Math.round(t.getBoundingClientRect().top + scrollY), hdrPos: h ? getComputedStyle(h).position : null, hdrH: h?.offsetHeight, tabPos: getComputedStyle(t).position }; })));
    }
  }
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
