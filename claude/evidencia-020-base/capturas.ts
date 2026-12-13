/**
 * T2706 (020, Keymaker): linea base local global 320/640/1024. Ejecutar:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-base/capturas.ts
 * Harness aislados (user sim 3500/5500, admin sim 3600/5600), cuentas sembradas en SQLite temporal. Nada sale a internet.
 */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = 'claude/evidencia-020-base';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const WIDTHS = [320, 640, 1024];
const shot = async (p: Page, name: string, screen: string): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(350);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    log(`CAP|${name}-${w}.png|${w}|${screen}|overflowX=${o}`);
  }
  await p.setViewportSize({ width: 1024, height: 900 });
};
const keyBak = process.env['PHONE_HMAC_KEY'];
delete process.env['PHONE_HMAC_KEY']; // el sim de admin no usa el QR y no define ARGOS_PUBLIC_BASE_URL
const asim = await startAdminGoogleSim();
process.env['PHONE_HMAC_KEY'] = keyBak;
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const ap = await anon.newPage();
  const errs: string[] = [];
  ap.on('console', (m) => { if (m.type() === 'error') errs.push(`${ap.url()} :: ${m.text()}`); });
  for (const path of ['/login', '/register']) {
    await ap.goto(path); await ap.waitForLoadState('networkidle');
    await shot(ap, 'login-flujo' + path.replace('/', '-'), `Acceso ${path}`);
  }
  sim.next = { kind: 'login', sub: 'google-sub-base020', email: 'base020@example.com' };
  await ap.goto('/login');
  await ap.getByRole('link', { name: /Google/ }).first().click();
  await ap.waitForURL(/elige-usuario/, { timeout: 15000 });
  await shot(ap, 'login-flujo-google-elige-usuario', 'Acceso: Google simulado, elegir usuario');

  const s = await seedAndLogin(browser, sim, 'base020');
  const page = s.page; s.errs.push(...errs);
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await shot(page, 'mascotas-ficha', 'Mascotas (ficha de Luna, riel)');
  for (const [tab, name] of [['Modo cuidador', 'care'], ['Compartir', 'compartir'], ['Álbum', 'album']] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click(); await page.waitForTimeout(600);
    await shot(page, `mascotas-${name}`, `Ficha > ${tab}`);
  }
  await page.getByRole('button', { name: 'Editar', exact: true }).first().click().catch(() => log('NOTA|boton Editar no disponible en la pestaña actual'));
  await page.goto('/'); await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Editar', exact: true }).first().click().catch(() => undefined);
  await page.waitForTimeout(500);
  await shot(page, 'mascotas-edicion', 'Ficha > Editar mascota');
  await page.getByRole('button', { name: 'Nueva mascota' }).click().catch(() => log('NOTA|boton "Nueva mascota" no hallado (el + del riel es lo que cambia en 020)'));
  await page.waitForTimeout(500);
  await shot(page, 'mascotas-alta', 'Alta de mascota (formulario)');
  const H = { 'X-Argos-Request': '1' };
  const r = await s.ctx.request.post('/api/households', { headers: H, data: { name: 'Casa Base' } });
  const hb = (await r.json()) as any; const hid = hb.household?.id ?? hb.id;
  if (hid) await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${hid}`, { headers: H });
  for (const [name, path, screen] of [['tipis', '/households', 'Tipis (hogares)'], ['mi-cuenta', '/cuenta', 'Mi cuenta'], ['solicitudes', '/solicitudes', 'Solicitudes'], ['respaldo', '/backup', 'Respaldo'], ['acerca-de-con-sesion', '/acerca-de', 'Acerca de (con sesion)']] as const) {
    await page.goto(path); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700);
    await shot(page, name, screen);
  }
  log('## Vistas publicas (sin sesion)');
  const pub = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const pp = await pub.newPage();
  pp.on('console', (m) => { if (m.type() === 'error') s.errs.push(`pub ${pp.url()} :: ${m.text()}`); });
  for (const [name, url, screen] of [['publico-qr-emergencia', s.emergencyUrl, 'Vista publica QR /e/<token>'], ['publico-cuidador', s.careUrl, 'Vista publica cuidador /c/#<token>'], ['publico-ficha-compartida', s.sharedUrl, 'Vista publica ficha compartida /shared/<token>'], ['publico-acerca-de', '/acerca-de', 'Acerca de (sin sesion)']] as const) {
    await pp.goto(url); await pp.waitForLoadState('networkidle'); await pp.waitForTimeout(900);
    await shot(pp, name, screen);
  }
  log('## Admin');
  const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const adm = await actx.newPage();
  adm.on('console', (m) => { if (m.type() === 'error') s.errs.push(`admin ${adm.url()} :: ${m.text()}`); });
  asim.next = { kind: 'login', sub: 'google-sub-base020', email: ADMIN_EMAIL };
  await adm.goto('/admin'); await adm.waitForLoadState('networkidle');
  await shot(adm, 'admin-acceso', '/admin acceso (sin sesion)');
  await adm.getByRole('link', { name: 'Entrar con Google' }).click();
  await adm.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  for (const label of ['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de']) {
    const tab = adm.getByRole('navigation', { name: 'Secciones de administración' }).getByText(label, { exact: true }).first();
    if ((await tab.count()) === 0) { log(`FALTA|admin ${label}: pestaña no visible en 1024`); continue; }
    await tab.click(); await adm.waitForLoadState('networkidle'); await adm.waitForTimeout(500);
    const slug = label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-');
    await shot(adm, `admin-${slug}`, `/admin > ${label}`);
  }
  log(`## Errores de consola/pagina: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 20)) log(`ERR|${e.slice(0, 220)}`);
} finally {
  await browser.close(); await sim.stop?.(); await asim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
