import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'base020');
  const page = s.page;
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto('/solicitudes'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700);
  const r = await page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const out: string[] = [`cw=${cw} sw=${document.documentElement.scrollWidth}`];
    document.querySelectorAll('body *').forEach((e) => { const b = e.getBoundingClientRect(); if ((e.scrollWidth > e.clientWidth + 0.5 && b.left + e.scrollWidth > cw) && b.width > 0) out.push(`${e.tagName}.${(e as HTMLElement).className} right=${b.right} w=${b.width} sw=${e.scrollWidth} cw=${e.clientWidth} pos=${getComputedStyle(e).position} id=${e.id}`); });
    return out.slice(0, 60);
  });
  console.log(r.join('\n'));
} finally { await browser.close(); await sim.close?.(); process.exit(0); }
