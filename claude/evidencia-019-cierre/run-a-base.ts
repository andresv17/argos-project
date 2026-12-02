/**
 * T2606 + T2610 (019, Keymaker): linea base local de funcionalidad y comprobacion de /brand/*.
 * Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-baseline/baseline.ts
 * Levanta API+Vite aislados (3600/5600 = base+200, harness Google simulado del admin), siembra una cuenta, recorre y captura 320/1280.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { apiPost, createPetViaApi, seedActiveAccount } from '../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = 'claude/evidencia-019-cierre/a-base';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startAdminGoogleSim();
const browser = await chromium.launch();
try {
  await seedActiveAccount(sim.databasePath, 'base019', 'Base Diecinueve', 'Clave-Segura-2026!');
  const ctx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const page = await ctx.newPage();
  const consoleErrors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => consoleErrors.push(`${page.url()} :: PAGEERROR ${e.message}`));
  const shot = async (name: string): Promise<void> => {
    for (const w of [1280, 320]) {
      await page.setViewportSize({ width: w, height: 900 });
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      log(`  captura ${name}-${w}.png overflowX=${overflow}`);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  };

  // /brand/* (T2606)
  const brand = ['tipi-icono-app', 'tipi-logo-horizontal-crema', 'tipi-logo-horizontal', 'tipi-logo-vertical-crema', 'tipi-logo-vertical', 'tipi-simbolo-crema', 'tipi-simbolo-simple-crema', 'tipi-simbolo-simple', 'tipi-simbolo', 'tipi-notif-con-novedades', 'tipi-notif-sin-novedades'];
  log('## /brand/*');
  for (const f of brand) {
    const r = await ctx.request.get(`/brand/${f}.svg`);
    const body = await r.text();
    log(`  /brand/${f}.svg -> ${r.status()} ${r.headers()['content-type']} rect1F3D36=${/<rect[^>]*1F3D36/.test(body)}`);
  }
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 700 });
    const imgs = ['tipi-logo-horizontal-crema', 'tipi-logo-vertical-crema', 'tipi-simbolo-crema', 'tipi-simbolo-simple-crema'].map((f) => `<img src="${ADMIN_SIM_WEB_URL}/brand/${f}.svg" style="height:${w === 320 ? 70 : 120}px;margin:8px">`).join('');
    await page.setContent(`<body style="margin:0;background:#121623;padding:12px">${imgs}</body>`);
    await page.waitForTimeout(500);
    const ok = await page.evaluate(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
    log(`  fondo #121623 ancho ${w}: imagenes cargadas=${ok}`);
    await page.screenshot({ path: `${OUT}/brand-crema-sobre-121623-${w}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 900 });

  // Login (T2610)
  log('## Recorrido web');
  await page.goto('/login');
  await shot('login');
  await page.getByLabel('Usuario').fill('base019');
  await page.getByLabel('Contraseña').fill('Clave-Segura-2026!');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/$/, { timeout: 15000 });
  log('  login OK -> /');
  await createPetViaApi(ctx.request, 'Luna', 'CANINE');
  await apiPost(ctx.request, '/households', { name: 'Casa Base' }, 201).catch((e) => log(`  (crear hogar por API omitido: ${String(e).slice(0, 80)})`));
  for (const [name, path] of [['mascotas', '/'], ['hogares', '/households'], ['perfil', '/cuenta'], ['respaldo', '/backup'], ['solicitudes', '/solicitudes'], ['acerca-de', '/acerca-de']] as const) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const h1 = await page.locator('h1, h2').first().textContent().catch(() => null);
    log(`  ${name} (${path}) -> titulo: ${h1?.trim()}`);
    await shot(name);
  }
  await page.goto('/');
  await page.getByText('Luna').first().click().catch(() => log('  (ficha de Luna: sin enlace directo)'));
  await page.waitForLoadState('networkidle');
  log(`  ficha mascota url=${page.url()}`);
  await shot('ficha-mascota');

  // Admin
  log('## /admin');
  const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const ap = await actx.newPage();
  ap.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`admin ${ap.url()} :: ${m.text()}`); });
  sim.next = { kind: 'login', sub: 'google-sub-base019', email: ADMIN_EMAIL };
  await ap.goto('/admin');
  for (const w of [1280, 320]) { await ap.setViewportSize({ width: w, height: 900 }); await ap.screenshot({ path: `${OUT}/admin-acceso-${w}.png`, fullPage: true }); }
  await ap.setViewportSize({ width: 1280, height: 900 });
  await ap.getByRole('link', { name: 'Entrar con Google' }).click();
  await ap.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  log('  login admin (Google simulado) OK');
  for (const label of ['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de']) {
    const tab = ap.getByRole('navigation', { name: 'Secciones de administración' }).getByText(label, { exact: true }).first();
    if ((await tab.count()) === 0) { log(`  ${label}: NO visible`); continue; }
    await tab.click();
    await ap.waitForLoadState('networkidle');
    log(`  ${label}: OK url=${ap.url().replace(ADMIN_SIM_WEB_URL, '')}`);
    for (const w of [1280, 320]) {
      await ap.setViewportSize({ width: w, height: 900 });
      await ap.waitForTimeout(200);
      const slug = label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-');
      await ap.screenshot({ path: `${OUT}/admin-${slug}-${w}.png`, fullPage: true });
    }
    await ap.setViewportSize({ width: 1280, height: 900 });
  }
  log(`## Errores de consola/pagina: ${consoleErrors.length}`);
  for (const e of consoleErrors.slice(0, 20)) log(`  ${e.slice(0, 220)}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
