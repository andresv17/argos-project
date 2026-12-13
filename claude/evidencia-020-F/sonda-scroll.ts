/** T2822 sonda: causa del salto de scroll al abrir «Propietarios». E2E_API_PORT=4600 E2E_WEB_PORT=6600 */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif20'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f; window.__log = [];
    const sv = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function (...a) { window.__log.push('scrollIntoView ' + this.tagName + '#' + this.id + ' ' + (this.textContent||'').slice(0,30)); return sv.apply(this, a); };
    const fo = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function (...a) { window.__log.push('focus ' + this.tagName + '#' + this.id + ' preventScroll=' + JSON.stringify(a[0]||null)); return fo.apply(this, a); };
    const st = window.scrollTo; window.scrollTo = function (...a) { window.__log.push('scrollTo ' + JSON.stringify(a) + ' ' + new Error().stack.split('\\n')[2]); return st.apply(this, a); };`);
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.setViewportSize({ width: 1024, height: 700 });
  const click = (n: string) => page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
  await click('Modo cuidador'); await page.waitForTimeout(800);
  await page.evaluate(() => { window.scrollTo(0, 400); (window as any).__log = []; }); await page.waitForTimeout(300);
  await click('Propietarios'); await page.waitForTimeout(1200);
  console.log(JSON.stringify(await page.evaluate(() => ({ y: scrollY, active: document.activeElement?.tagName + '#' + document.activeElement?.id, log: (window as any).__log }))));
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
