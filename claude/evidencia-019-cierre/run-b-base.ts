/**
 * T2620 (019, Keymaker): linea base local del Bloque B ANTES de tocar. Ejecutar:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueB-baseline/baseline.ts
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { typeDate } from '../../tests/e2e/visual/e2e-support.ts';
import { seedAndLogin, shot, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = 'claude/evidencia-019-cierre/b-base';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  // Login / registro anonimos
  const anon = await browser.newContext({ baseURL: 'http://127.0.0.1:5500', viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const ap = await anon.newPage();
  const errs: string[] = [];
  ap.on('console', (m) => { if (m.type() === 'error') errs.push(`${ap.url()} :: ${m.text()}`); });
  log('## Acceso');
  for (const path of ['/login', '/register']) {
    await ap.goto(path); await ap.waitForLoadState('networkidle');
    log(`  ${path}: h1=${await ap.locator('h1').first().textContent()} google=${await ap.getByRole('link', { name: /Google/ }).count()} apple=${await ap.getByText(/Apple/i).count()} stats=${await ap.getByTestId('public-stats').count()}`);
    await shot(ap, OUT, 'acceso' + path.replace('/', '-'), log);
  }
  sim.next = { kind: 'login', sub: 'google-sub-bloqueb', email: 'bloqueb@example.com' };
  await ap.goto('/login');
  await ap.getByRole('link', { name: /Google/ }).first().click();
  await ap.waitForURL(/elige-usuario/, { timeout: 15000 });
  log(`  Google simulado -> ${ap.url().replace('http://127.0.0.1:5500', '')}`);
  await shot(ap, OUT, 'google-elige-usuario', log);

  const s = await seedAndLogin(browser, sim, 'bloqueb');
  const page = s.page;
  s.errs.push(...errs);
  log('## Mascotas / ficha');
  await page.goto('/'); await page.waitForLoadState('networkidle');
  log(`  ficha: h2=${await page.locator('#pet-title').textContent()} escena(img)=${await page.locator('img[alt*="scena" i], [data-testid*="scene"]').count()}`);
  await shot(page, OUT, 'mascotas-ficha', log);
  for (const [tab, name] of [['Modo cuidador', 'care'], ['Compartir', 'share'], ['Álbum', 'album']] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click(); await page.waitForTimeout(600);
    log(`  pestana ${tab}: panel visible=${await page.getByRole('tabpanel').first().isVisible()}`);
    await shot(page, OUT, `mascotas-${name}`, log);
  }
  log('## Alta de mascota (UI)');
  await page.getByRole('tab', { name: 'Registro', exact: true }).click().catch(() => undefined);
  await page.getByRole('button', { name: 'Nueva mascota' }).click();
  await page.getByLabel(/^Nombre/).fill('Toby');
  await page.locator('#new-pet-species').selectOption('CANINE');
  await typeDate(page, page.locator('#new-pet-birthDate'), '2021-03-04');
  await page.locator('#new-pet-sex').selectOption('FEMALE').catch(() => undefined);
  await page.locator('#new-pet-breedCode').selectOption({ index: 1 }).catch(() => undefined);
  await shot(page, OUT, 'alta-mascota-formulario', log);
  await page.getByRole('button', { name: /^Guardar|^Crear|^Registrar/ }).first().click();
  await page.waitForTimeout(1200);
  log(`  tras alta: opciones del riel=${await page.getByRole('option').count()}`);
  log('## Edicion');
  await page.getByRole('option').filter({ hasText: 'Luna' }).click();
  await page.getByRole('button', { name: 'Editar', exact: true }).click();
  await shot(page, OUT, 'edicion-mascota', log);
  await page.getByRole('button', { name: 'Cancelar' }).first().click().catch(() => undefined);
  log('## Vistas publicas (sin sesion)');
  const pub = await browser.newContext({ baseURL: 'http://127.0.0.1:5500', viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const pp = await pub.newPage();
  pp.on('console', (m) => { if (m.type() === 'error') s.errs.push(`pub ${pp.url()} :: ${m.text()}`); });
  for (const [name, url] of [['qr-emergencia', s.emergencyUrl], ['cuidador', s.careUrl], ['ficha-compartida', s.sharedUrl]] as const) {
    await pp.goto(url); await pp.waitForLoadState('networkidle'); await pp.waitForTimeout(800);
    log(`  ${name} ${url.replace(/[A-Za-z0-9_-]{20,}/, '<token>')}: h1=${await pp.locator('h1').first().textContent().catch(() => null)}`);
    await shot(pp, OUT, name, log);
  }
  log(`## Errores de consola: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 15)) log(`  ${e.slice(0, 200)}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
