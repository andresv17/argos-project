/**
 * T2613 (019, Keymaker): barra flotante oscura, menu de perfil y AdminNav. Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueB/T2613.ts
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createPetViaApi, seedActiveAccount } from '../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = 'claude/evidencia-019-bloqueB';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startAdminGoogleSim();
const browser = await chromium.launch();
try {
  await seedActiveAccount(sim.databasePath, 'blob019', 'Bea Barra Diecinueve', 'Clave-Segura-2026!');
  const ctx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => errs.push(`PAGEERROR ${e.message}`));
  const shot = async (name: string): Promise<void> => {
    for (const w of [1280, 320]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
      const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      log(`  captura ${name}-${w}.png overflowX=${o}`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };
  await page.goto('/login');
  await page.getByLabel('Usuario').fill('blob019');
  await page.getByLabel('Contraseña').fill('Clave-Segura-2026!');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/$/, { timeout: 15000 });
  await createPetViaApi(ctx.request, 'Luna', 'CANINE');
  await page.reload(); await page.waitForLoadState('networkidle');
  log('## Barra');
  const hd = await page.evaluate(() => { const h = document.querySelector('header')!; const cs = getComputedStyle(h); const r = h.getBoundingClientRect(); return { bg: cs.backgroundColor, pos: cs.position, radius: cs.borderTopLeftRadius, y: Math.round(r.top), w: Math.round(r.width) }; });
  log(`  header: ${JSON.stringify(hd)}`);
  const logo = await page.locator('header img').first().evaluate((i) => ({ src: i.getAttribute('src'), ok: (i as HTMLImageElement).naturalWidth > 0 }));
  log(`  logo: ${JSON.stringify(logo)} wordmark=${await page.locator('header p span').first().textContent()}`);
  await shot('mascotas-barra');
  log('## Enlaces de la barra');
  for (const [label, re] of [['Solicitudes', /\/solicitudes$/], ['Tipis', /\/households$/], ['Respaldo', /\/backup$/], ['Mascotas', /\/$/], ['Acerca de', /\/acerca-de$/]] as const) {
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: new RegExp(label) }).click();
    await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    const cur = label === 'Acerca de' ? '(pagina publica fuera del marco, preexistente)' : await page.getByRole('navigation', { name: 'Principal' }).locator('[aria-current="page"]').first().textContent();
    log(`  ${label}: url=${page.url().replace(ADMIN_SIM_WEB_URL, '')} ok=${re.test(page.url())} activo="${cur?.trim()}"`);
    if (label !== 'Mascotas') await shot('nav-' + label.toLowerCase().replace(/ /g, '-'));
    if (label === 'Acerca de') await page.goto('/');
  }
  log('## Menu de perfil');
  const trig = page.getByRole('button', { name: /^Perfil de / });
  log(`  cerrado: expanded=${await trig.getAttribute('aria-expanded')} items=${await page.getByRole('menuitem').count()}`);
  await trig.click();
  log(`  abierto: expanded=${await trig.getAttribute('aria-expanded')} items=${JSON.stringify(await page.getByRole('menuitem').allTextContents())} foco=${await page.evaluate(() => document.activeElement?.textContent)}`);
  await shot('menu-perfil-abierto');
  await page.keyboard.press('ArrowDown');
  log(`  ArrowDown foco=${await page.evaluate(() => document.activeElement?.textContent)}`);
  await page.keyboard.press('Escape');
  log(`  Esc: cerrado=${(await page.getByRole('menuitem').count()) === 0} foco en disparador=${await trig.evaluate((e) => e === document.activeElement)}`);
  await trig.click(); await page.mouse.click(10, 600);
  log(`  clic fuera: cerrado=${(await page.getByRole('menuitem').count()) === 0}`);
  await trig.click(); await page.getByRole('menuitem', { name: 'Perfil' }).click();
  await page.waitForURL(/\/cuenta$/);
  log(`  Perfil -> ${page.url().replace(ADMIN_SIM_WEB_URL, '')} cerrado=${(await page.getByRole('menuitem').count()) === 0}`);
  await page.setViewportSize({ width: 320, height: 900 });
  await trig.click();
  await page.screenshot({ path: `${OUT}/menu-perfil-abierto-320-viewport.png` });
  const pr = await page.getByRole('menu').boundingBox();
  log(`  320: panel x=${Math.round(pr!.x)} w=${Math.round(pr!.width)} dentro=${pr!.x >= 0 && pr!.x + pr!.width <= 320}`);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 900 });
  log('## Campana');
  await page.getByRole('button', { name: /avisos|notificaciones/i }).first().click();
  await page.screenshot({ path: `${OUT}/campana-abierta-1280.png` });
  log(`  panel campana visible=${await page.locator('#notification-panel, [id*="notification"]').first().isVisible().catch(() => false)}`);
  await page.keyboard.press('Escape');
  log('## Cerrar sesion');
  await trig.click(); await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
  await page.waitForURL(/\/login$/);
  log(`  -> ${page.url().replace(ADMIN_SIM_WEB_URL, '')} sesion=${(await page.request.get('/api/auth/me')).status()}`);

  log('## /admin');
  const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const ap = await actx.newPage();
  ap.on('console', (m) => { if (m.type() === 'error') errs.push(`admin ${ap.url()} :: ${m.text()}`); });
  sim.next = { kind: 'login', sub: 'google-sub-blob019', email: ADMIN_EMAIL };
  await ap.goto('/admin');
  await ap.getByRole('link', { name: 'Entrar con Google' }).click();
  await ap.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  const ah = await ap.evaluate(() => { const h = document.querySelector('header')!; const cs = getComputedStyle(h); const n = getComputedStyle(document.querySelector('nav[aria-label="Secciones de administración"]')!); return { header: cs.backgroundColor, nav: n.backgroundColor, logo: document.querySelector('header img')!.getAttribute('src') }; });
  log(`  ${JSON.stringify(ah)}`);
  for (const label of ['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de']) {
    const tab = ap.getByRole('navigation', { name: 'Secciones de administración' }).getByText(label, { exact: true }).first();
    if ((await tab.count()) === 0) { log(`  ${label}: NO visible`); continue; }
    await tab.click(); await ap.waitForLoadState('networkidle');
    const cur = await ap.locator('nav[aria-label="Secciones de administración"] [aria-current="page"]').textContent();
    log(`  ${label}: activo="${cur?.trim()}" url=${ap.url().replace(ADMIN_SIM_WEB_URL, '')}`);
  }
  for (const w of [1280, 320]) { await ap.setViewportSize({ width: w, height: 900 }); await ap.waitForTimeout(200); await ap.screenshot({ path: `${OUT}/admin-barra-${w}.png`, fullPage: true }); log(`  admin ${w} overflowX=${await ap.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}`); }
  await ap.setViewportSize({ width: 1280, height: 900 });
  await ap.getByRole('button', { name: 'Cerrar sesión' }).click();
  await ap.getByRole('link', { name: 'Entrar con Google' }).waitFor({ timeout: 15000 });
  log('  admin Cerrar sesion OK');
  log(`## Errores de consola: ${errs.length}`);
  for (const e of errs.slice(0, 20)) log(`  ${e.slice(0, 220)}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
