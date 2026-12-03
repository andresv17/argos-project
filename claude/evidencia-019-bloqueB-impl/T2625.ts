/**
 * T2625 (019, Keymaker): vistas publicas con enlaces reales (QR, cuidador, ficha compartida). Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueB-impl/T2625.ts
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { isoDateFromToday, typeDate } from '../../tests/e2e/visual/e2e-support.ts';
import { seedAndLogin, shot, SIM_WEB_URL, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = 'claude/evidencia-019-bloqueB-impl';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'bloqueb3');
  const page = s.page;
  await page.goto('/'); await page.waitForLoadState('networkidle');
  await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Modo cuidador de Luna' });
  await panel.getByRole('button', { name: 'Nueva rutina' }).click();
  await page.locator('#care-title').fill('Paseo de la tarde');
  await page.locator('#care-times').fill('23:00');
  await page.locator('#care-ongoing').check();
  await typeDate(page, page.locator('#care-start'), isoDateFromToday(0));
  await page.getByRole('button', { name: 'Crear rutina' }).click();
  await page.waitForTimeout(1200);
  const pub = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const pp = await pub.newPage();
  const errs: string[] = [];
  pp.on('console', (m) => { if (m.type() === 'error') errs.push(`${pp.url()} :: ${m.text()}`); });
  const extImgs = (): Promise<number> => pp.evaluate(() => [...document.images].filter((i) => /^https?:/.test(i.getAttribute('src') ?? '')).length);
  log('## QR de emergencia /e/<token>');
  await pp.goto(s.emergencyUrl); await pp.waitForLoadState('networkidle'); await pp.waitForTimeout(600);
  log(`  h1="${await pp.locator('h1').textContent()}" h2=${JSON.stringify(await pp.locator('h2').allTextContents())} telLinks=${await pp.locator('a[href^="tel:"]').count()} imgs=${await pp.locator('img').count()} externos=${await extImgs()}`);
  log(`  texto: ${(await pp.locator('main').innerText()).replace(/\n+/g, ' | ').slice(0, 260)}`);
  await shot(pp, OUT, 'publica-qr-emergencia', log);
  log('## Cuidador /c/#<token>');
  await pp.goto(s.careUrl); await pp.waitForLoadState('networkidle'); await pp.waitForTimeout(1000);
  log(`  h1="${await pp.locator('h1').first().textContent()}" botones=${JSON.stringify(await pp.getByRole('button').allTextContents())}`);
  await shot(pp, OUT, 'publica-cuidador', log);
  const mark = pp.getByRole('button', { name: /^Marcar/ }).first();
  if ((await mark.count()) > 0) { await mark.click(); await pp.waitForTimeout(1000); log(`  marcar hecho: aviso=${(await pp.getByRole('status').allTextContents()).join(' / ').slice(0, 140)}`); await shot(pp, OUT, 'publica-cuidador-marcado', log); } else log('  (sin tarjeta pendiente hoy)');
  log('## Ficha compartida /shared/<token>');
  await pp.goto(s.sharedUrl); await pp.waitForLoadState('networkidle'); await pp.waitForTimeout(800);
  log(`  h1="${await pp.locator('h1').first().textContent()}" botones=${JSON.stringify(await pp.getByRole('button').allTextContents())} header-bg=${await pp.locator('header').first().evaluate((e) => getComputedStyle(e).backgroundColor)} externos=${await extImgs()}`);
  await shot(pp, OUT, 'publica-ficha-compartida', log);
  log('## Enlace invalido');
  await pp.goto('/shared/token-que-no-existe-0000000000000000'); await pp.waitForTimeout(800);
  log(`  h1="${await pp.locator('h1').first().textContent()}"`);
  log(`## Errores de consola: ${errs.length + s.errs.length}`);
  for (const e of [...errs, ...s.errs].slice(0, 10)) log(`  ${e.slice(0, 160)}`);
} finally {
  await browser.close(); await sim.stop();
  writeFileSync(`${OUT}/resultado-T2625.txt`, results.join('\n') + '\n');
}
process.exit(0);
