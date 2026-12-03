/**
 * T2790 (020, Keymaker): linea base del bloque D SIN capturas PNG (decision de Neo): mide con el DOM. Uso:
 * E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-D/capturas.ts base|final
 * Solicitudes (ayudas por tipo), selector de indicativo de «Mi cuenta» (frecuentes, «Otro país», orden) y zona horaria del navegador.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const MODE = process.argv[2] === 'final' ? 'final' : 'base';
const OUT = `claude/evidencia-020-D/${MODE}`;
mkdirSync(OUT, { recursive: true });
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenod020');
  const page = s.page;
  for (const w of [320, 1024]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/solicitudes'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    log(`SOL|${w}|texto=${JSON.stringify((await page.locator('main').innerText()).slice(0, 200))}|botones de ayuda=${await page.locator('button[aria-expanded][aria-label^="Ayuda"]').count()}`);
    const tip = page.locator('button[aria-expanded][aria-label^="Ayuda"]').first();
    if ((await tip.count()) > 0) {
      await tip.click(); await page.waitForTimeout(250);
      const box = await page.locator('[role=note]').first().boundingBox();
      log(`TIP|${w}|panel=${JSON.stringify(box)}|dentro del viewport=${box !== null && box.x >= 0 && box.x + box.width <= w}|aria-expanded=${await tip.getAttribute('aria-expanded')}`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      log(`TIP|${w}|tras Esc: notas=${await page.locator('[role=note]').count()}; foco en el boton=${await tip.evaluate((e) => document.activeElement === e)}`);
      await tip.click(); await page.waitForTimeout(150); await page.mouse.click(5, 5); await page.waitForTimeout(150);
      log(`TIP|${w}|tras clic fuera: notas=${await page.locator('[role=note]').count()}`);
    }
    await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    const combo = page.locator('#account-phone-country');
    if ((await combo.count()) === 0) { log(`TEL|${w}|sin selector de indicativo`); continue; }
    await page.getByRole('button', { name: 'Mostrar países' }).first().click(); await page.waitForTimeout(300);
    const opts = (await page.locator('#account-phone-country-listbox [role=option]').allTextContents()).map((t) => t.replace('✓', '').trim());
    log(`TEL|${w}|valor=${JSON.stringify(await combo.inputValue())}|opciones=${opts.length}|primeras=${JSON.stringify(opts.slice(0, 10))}|otro pais=${opts.includes('Otro país')}|encabezado Frecuentes=${await page.locator('#account-phone-country-listbox').getByText('Frecuentes', { exact: true }).count()}`);
    await page.keyboard.press('Escape');
  }
  log(`TZ|zona del navegador=${await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)}|soportadas=${await page.evaluate(() => (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.('timeZone').length ?? -1)}`);
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Mostrar países' }).first().click(); await page.waitForTimeout(250);
  log(`TEL2|grupos=${JSON.stringify(await page.locator('#account-phone-country-listbox [role=group] > div').allTextContents())}`);
  await page.keyboard.press('Escape');
  const hint = await page.evaluate(async () => { const r = await fetch('/api/account/country-hint', { headers: { 'X-Argos-Request': '1' } }); return r.status; });
  log(`HINT|GET /api/account/country-hint = ${hint}`);
  log(`## Errores de consola/pagina: ${s.errs.length}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
