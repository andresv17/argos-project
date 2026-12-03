/** MODE=barra (barra de pestanas bajo la cabecera) o MODE=fondo (200 px sobre el final de la pagina actual): barra de pestanas pegada bajo la cabecera. E2E_API_PORT=4602 E2E_WEB_PORT=6602 */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif22'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.goto('/'); await page.waitForLoadState('networkidle');
  const click = (n: string) => page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
  const mode = process.env.MODE ?? 'barra';
  const deep = () => page.evaluate((m) => { const t = document.querySelector('[role=tablist]') as HTMLElement; const y = m === 'barra' ? scrollY + t.getBoundingClientRect().top - 80 : document.documentElement.scrollHeight - innerHeight - 200; window.scrollTo(0, y); return Math.round(scrollY); }, mode);
  const deepOld = () => page.evaluate(() => { const t = document.querySelector('[role=tablist]') as HTMLElement; const hdr = (document.querySelector('header') as HTMLElement | null)?.getBoundingClientRect().bottom ?? 0; const y = scrollY + t.getBoundingClientRect().top - hdr; window.scrollTo(0, y); return Math.round(scrollY); });
  const trans: [string, string][] = [['Compartir', 'Propietarios'], ['Propietarios', 'Modo cuidador'], ['Modo cuidador', 'Compartir'], ['Compartir', 'Modo cuidador'], ['Registro', 'Propietarios'], ['Propietarios', 'Registro']];
  let fails = 0;
  for (const w of [320, 640, 1024]) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(400);
    for (const [from, to] of trans) {
      await click(from); await page.waitForTimeout(900);
      const a = await deep(); await page.waitForTimeout(300);
      const a2 = await page.evaluate(() => scrollY); if (process.env.DBG) console.log('  antes', await page.evaluate(() => { const pn = document.querySelector('[role=tablist]')!.parentElement!.querySelector(':scope > div.grid.min-w-0') as HTMLElement | null; return `pn=${pn?.offsetHeight}/pad=${pn?.style.paddingBottom}/doc=${document.documentElement.scrollHeight}`; }));
      await page.evaluate(() => { (window as any).__s = []; const t = performance.now(); const f = () => { (window as any).__s.push(Math.round(scrollY)); if (performance.now() - t < 1500) requestAnimationFrame(f); }; f(); });
      await click(to); await page.waitForTimeout(1700);
      const b = await page.evaluate(() => scrollY);
      const sm = await page.evaluate(() => (window as any).__s as number[]);
      const dbg = await page.evaluate(() => { const pn = document.querySelector('[role=tablist]')!.parentElement!.querySelector(':scope > div.grid.min-w-0') as HTMLElement | null; return `pn=${pn?.offsetHeight}/pad=${pn?.style.paddingBottom}/doc=${document.documentElement.scrollHeight}`; }); if (process.env.DBG) console.log('  ', dbg);
      const dif = Math.abs(b - a2); const flick = Math.max(...sm.map((v) => Math.abs(v - a2)));
      if (dif > 2 || flick > 2) fails++;
      console.log(`P9|${w}|${from}->${to}|antes=${a2}|despues=${b}|dif=${dif}|maxDesvioRAF=${flick}|minPanel=${await page.evaluate(() => (document.querySelector('[style*="overflow-anchor"]') as HTMLElement).style.paddingBottom || '-')}${dif > 2 || flick > 2 ? '|FALLA' : ''}`);
    }
  }
  console.log(`P9|fallas=${fails}`);
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
