/** Mide si la barra de navegacion cabe en UNA fila a 768/1024/1280 px. Uso: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-E/medir-cabecera.ts */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duena020');
  const page = s.page;
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  for (const w of [768, 1023, 1024, 1280]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(300);
    const r = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Principal"]')!;
      const tops = [...nav.querySelectorAll('a')].map((a) => Math.round(a.getBoundingClientRect().top));
      const h = document.querySelector('header')!.getBoundingClientRect();
      const kids=[...document.querySelector('header')!.children].map((c)=>Math.round(c.getBoundingClientRect().width)+'@'+Math.round(c.getBoundingClientRect().top)).join(','); const navW=[...nav.querySelectorAll('a')].map((a)=>Math.round(a.getBoundingClientRect().width)).join('+'); const d=[innerWidth,Math.round(h.width),kids,navW].join(' ');
      return { d, filas: new Set(tops).size, altoHeader: Math.round(h.height), overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    console.log(`MEDIDA|${w}|filas=${r.filas}|altoHeader=${r.altoHeader}|overflowX=${r.overflowX}|${r.d}`);
  }
} finally { await browser.close(); await sim.close?.(); process.exit(0); }
