/** T2822 re-medicion tras 165b873: scroll al abrir «Propietarios» a 320/640/1024. E2E_API_PORT=4600 E2E_WEB_PORT=6600 (harness 4700/6700) */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif21'); const page = s.page;
  await s.ctx.addInitScript(`window.__name = (f) => f;`);
  await page.goto('/'); await page.waitForLoadState('networkidle');
  const click = (n: string) => page.evaluate((x) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === x) as HTMLElement).click(); }, n);
  for (const w of [320, 640, 1024]) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(400);
    for (const from of ['Compartir', 'Registro']) {
      await click(from); await page.waitForTimeout(800);
      await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(300);
      const a = await page.evaluate(() => scrollY);
      await click('Propietarios'); await page.waitForTimeout(1200);
      const b = await page.evaluate(() => scrollY);
      console.log(`P8|${w}|${from}->Propietarios|antes=${a}|despues=${b}|dif=${Math.abs(b - a)}`);
    }
    // cadena Compartir -> Propietarios -> Modo cuidador con muestreo
    await click('Compartir'); await page.waitForTimeout(800);
    await page.evaluate(() => { window.scrollTo(0, 400); (window as any).__s = []; const t = performance.now(); const f = () => { (window as any).__s.push(Math.round(scrollY)); if (performance.now() - t < 3000) requestAnimationFrame(f); }; (window as any).__go = f; });
    await page.waitForTimeout(300);
    const y0 = await page.evaluate(() => scrollY);
    await page.evaluate(() => (window as any).__go());
    await click('Propietarios'); await page.waitForTimeout(1000);
    const y1 = await page.evaluate(() => scrollY);
    await click('Modo cuidador'); await page.waitForTimeout(2200);
    const y2 = await page.evaluate(() => scrollY);
    const samples = await page.evaluate(() => (window as any).__s as number[]);
    const mn = Math.min(...samples), mx = Math.max(...samples);
    console.log(`P8c|${w}|Compartir=${y0}|Propietarios=${y1}|Cuidador=${y2}|muestras rAF min=${mn} max=${mx} n=${samples.length}|dif max=${Math.max(Math.abs(y1 - y0), Math.abs(y2 - y0))}`);
  }
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
