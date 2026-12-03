/**
 * Bloque A (019, Keymaker): recorrido local tras T2611/T2612/T2614..T2617 (mismo guion que T2610) + comprobaciones de tipografia, capitalizacion, marca y Volver.
 * Ejecutar: E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueA/baseline.ts
 * Levanta API+Vite aislados (3600/5600 = base+200, harness Google simulado del admin), siembra una cuenta, recorre y captura 320/1280.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { apiPost, createPetViaApi, seedActiveAccount } from '../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = 'claude/evidencia-019-bloqueA';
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


  const sweep = async (label: string, pg = page): Promise<void> => {
    const r = await pg.evaluate(() => {
      const fams = new Set<string>(); let upper = 0; const weights = new Set<string>();
      for (const el of Array.from(document.querySelectorAll('body *'))) {
        const cs = getComputedStyle(el);
        if (!(el as HTMLElement).innerText && el.children.length > 0) continue;
        fams.add(cs.fontFamily.split(',')[0]!.trim().replace(/"/g, ''));
        weights.add(cs.fontWeight);
        if (cs.textTransform !== 'none') upper++;
      }
      const h = document.querySelector('h1, h2');
      const attrs = Array.from(document.querySelectorAll('[alt],[aria-label],[title]')).map((e) => `${e.getAttribute('alt') ?? ''} ${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('title') ?? ''}`).join(' ');
      return { body: getComputedStyle(document.body).fontFamily.split(',')[0]!.replace(/"/g, ''), bodyW: getComputedStyle(document.body).fontWeight, h: h ? [getComputedStyle(h).fontFamily.split(',')[0]!.replace(/"/g, ''), getComputedStyle(h).fontWeight] : null, fams: [...fams], weights: [...weights], upper, argos: /argos/i.test(document.body.innerText + ' ' + document.title + ' ' + attrs), title: document.title };
    });
    log(`  [barrido] ${label}: body=${r.body}/${r.bodyW} h=${JSON.stringify(r.h)} familias=${JSON.stringify(r.fams)} pesos=${JSON.stringify(r.weights)} text-transform!=none:${r.upper} argos-visible:${r.argos} title="${r.title}"`);
  };

  // Login (T2610)
  log('## Recorrido web');
  await page.goto('/login');
  await page.waitForLoadState('networkidle'); await sweep('login');
  for (const w of [320, 768, 1024, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/login-ancho-${w}.png`, fullPage: true }); }
  await page.setViewportSize({ width: 1280, height: 900 });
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
    await sweep(name);
    await shot(name);
  }
  await page.goto('/');
  await page.getByText('Luna').first().click().catch(() => log('  (ficha de Luna: sin enlace directo)'));
  await page.waitForLoadState('networkidle');
  log(`  ficha mascota url=${page.url()}`);
  await shot('ficha-mascota');


  // Cuatro anchos (T2612) y formularios (T2614)
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  for (const w of [320, 768, 1024, 1280]) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(200); await page.screenshot({ path: `${OUT}/mascotas-ancho-${w}.png`, fullPage: true }); }
  await page.setViewportSize({ width: 1280, height: 900 });
  log('## Formularios (T2614): foco, error, deshabilitado');
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle');
  const firstInput = page.locator('main input:not([type=checkbox]):not([type=file])').first();
  if ((await firstInput.count()) > 0) {
    await firstInput.focus();
    const f = await firstInput.evaluate((el) => { const cs = getComputedStyle(el); return { radius: cs.borderTopLeftRadius, bg: cs.backgroundColor, ring: cs.boxShadow.slice(0, 60) }; });
    log(`  campo enfocado: radio=${f.radius} fondo=${f.bg} anillo=${f.ring}`);
    await shot('formulario-foco');
  }
  // Volver (T2617): /terminos, /privacidad, /acerca-de dentro de sesion
  log('## Volver (T2617)');
  for (const path of ['/terminos', '/privacidad', '/acerca-de']) {
    await page.goto(path); await page.waitForLoadState('networkidle');
    const back = page.getByRole('link', { name: /^Volver/ }).first();
    if ((await back.count()) === 0) { log(`  ${path}: sin Volver (pagina dentro del marco)`); continue; }
    const box = await back.boundingBox(); const h1 = await page.locator('h1').first().boundingBox();
    log(`  ${path}: Volver x=${Math.round(box!.x)} y=${Math.round(box!.y)} h=${Math.round(box!.height)} href=${await back.getAttribute('href')} antesDelH1=${box!.y < (h1?.y ?? 1e9)}`);
    await shot('volver-' + path.slice(1));
  }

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
    await sweep('admin ' + label, ap);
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
