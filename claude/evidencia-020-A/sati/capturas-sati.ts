/**
 * T2723 (020, Sati): acta de fidelidad visual bloque A. Ejecutar:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-A/sati/capturas-sati.ts
 * Harness aislados (user 3500/5500, admin 3600/5600), SQLite temporal. Solo lectura de producto.
 */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../../evidencia-019-bloqueB-baseline/lib.ts';
import { seedActiveAccount, createPetViaApi } from '../../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = 'claude/evidencia-020-A/sati';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const H = { 'X-Argos-Request': '1' };
const shot = async (p: Page, name: string, screen: string): Promise<void> => {
  for (const w of [320, 640, 1024]) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(350);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    log(`CAP|${name}-${w}.png|${w}|${screen}|overflowX=${o}`);
  }
  await p.setViewportSize({ width: 1024, height: 900 });
};
// contraste del texto del primer elemento que casa con el selector (fondo efectivo componiendo alfas hacia arriba)
const contrast = async (p: Page, label: string, sel: string, text?: RegExp): Promise<void> => {
  const loc = text ? p.locator(sel).filter({ hasText: text }).first() : p.locator(sel).first();
  if ((await loc.count()) === 0) { log(`WCAG|${label}|NO ENCONTRADO`); return; }
  const r = await loc.evaluate(new Function('el', `
    const parse = (c) => { const m = c.match(/[0-9.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
    const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const layers = []; let n = el;
    while (n) { const b = parse(getComputedStyle(n).backgroundColor); if (b[3] > 0) layers.push(b); n = n.parentElement; }
    let bg = [255, 255, 255, 1]; for (const l of layers.reverse()) bg = [0, 1, 2].map((i) => l[i] * l[3] + bg[i] * (1 - l[3])).concat([1]);
    const cs = getComputedStyle(el); let fg = parse(cs.color);
    fg = [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat([1]);
    const a = L(fg), b2 = L(bg); const ratio = (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05);
    return { ratio: Math.round(ratio * 100) / 100, fg: cs.color, bg: 'rgb(' + bg.slice(0, 3).map(Math.round).join(',') + ')', px: cs.fontSize, w: cs.fontWeight };
  `) as any) as { ratio: number; fg: string; bg: string; px: string; w: string };
  log(`WCAG|${label}|ratio=${r.ratio}|texto=${r.fg}|fondo=${r.bg}|${r.px}/${r.w}|${r.ratio >= 4.5 ? 'AA' : 'FALLA AA'}`);
};
const keyBak = process.env['PHONE_HMAC_KEY'];
delete process.env['PHONE_HMAC_KEY'];
const asim = await startAdminGoogleSim();
process.env['PHONE_HMAC_KEY'] = keyBak;
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duena020');
  const page = s.page; await page.setViewportSize({ width: 1024, height: 900 });
  const mk = async (name: string): Promise<string> => { const r = await s.ctx.request.post('/api/households', { headers: H, data: { name } }); const b = (await r.json()) as any; return b.household?.id ?? b.id; };
  const hid = await mk('Casa Base A'); const hempty = await mk('Casa Vacia');
  await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${hid}`, { headers: H });
  await createPetViaApi(s.ctx.request, 'Nube', 'FELINE');
  await seedActiveAccount(sim.databasePath, 'lector020', 'Leo Lector', 'Clave-Segura-2026!');
  const mctx = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const mp = await mctx.newPage();
  await mp.goto('/login'); await mp.getByLabel('Usuario').fill('lector020'); await mp.getByLabel('Contraseña').fill('Clave-Segura-2026!');
  await mp.getByRole('button', { name: 'Entrar' }).click(); await mp.waitForURL(/\/$/, { timeout: 15000 });
  log(`PASO|invitar lector READER ${(await s.ctx.request.post(`/api/households/${hid}/invitations`, { headers: H, data: { username: 'lector020', roleOnJoin: 'READER' } })).status()}; aceptar ${(await mctx.request.post(`/api/invitations/${hid}/accept`, { headers: H })).status()}`);

  // 1. riel +
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await shot(page, 'riel-mas-cerrado', 'Mis mascotas: riel con + cerrado');
  await contrast(page, 'Beta AppShell (barra)', '[data-testid="beta-badge"] span');
  const plus = page.getByRole('button', { name: 'Nueva mascota' });
  await plus.click(); await page.waitForTimeout(500);
  log(`PASO|1er clic: aria-expanded=${await plus.getAttribute('aria-expanded')} formulario=${await page.getByRole('heading', { name: 'Nueva mascota' }).count()}`);
  await shot(page, 'riel-mas-abierto', 'Mis mascotas: + abierto');
  const focoAntes = await plus.evaluate((e) => e === document.activeElement);
  await plus.click(); await page.waitForTimeout(500);
  log(`PASO|2do clic: aria-expanded=${await plus.getAttribute('aria-expanded')} formulario=${await page.getByRole('heading', { name: 'Nueva mascota' }).count()} foco en +=${await plus.evaluate((e) => e === document.activeElement)} (foco tras 1er clic=${focoAntes})`);
  await shot(page, 'riel-mas-recerrado', 'Mis mascotas: + tras 2do clic (cerrado)');
  const badge = page.getByTestId('beta-badge').first();
  await shot(page, 'beta-appshell', 'AppShell con insignia Beta');
  log(`PASO|beta aria-label=${await badge.getAttribute('aria-label')} role=${await badge.getAttribute('role')} foco-tab=no interactivo`);

  // 2. aviso Ficha de X
  await page.getByRole('tab', { name: 'Casa Base A', exact: true }).click(); await page.waitForTimeout(800);
  await page.getByRole('option', { name: /^Luna/ }).click().catch(() => undefined); await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Gestionar en Mis mascotas' }).click(); await page.waitForTimeout(700);
  log(`PASO|aviso tras gestionar: ${JSON.stringify(await page.getByRole('status').allTextContents())}`);
  await shot(page, 'aviso-ficha-visible', 'Mis mascotas: aviso Ficha de Luna visible');
  await contrast(page, 'Aviso Ficha de X', '[role="status"]', /Ficha de/);
  await page.getByRole('tab', { name: 'Álbum', exact: true }).click(); await page.waitForTimeout(500);
  log(`PASO|aviso tras cambiar pestaña: ${JSON.stringify(await page.getByRole('status').allTextContents())}`);
  await shot(page, 'aviso-tras-cambiar-pestana', 'Mis mascotas > Álbum tras cambiar pestaña (aviso debe haber desaparecido)');

  // 3. Tipis: escena sin mascotas, burbuja Dueño
  await page.goto('/households'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900);
  await shot(page, 'tipis-burbuja-dueno', 'Tipis (titular): burbuja Dueño neutra');
  await contrast(page, 'Burbuja Dueño en Tipis', 'span', /Dueño/);
  log(`PASO|tabs=${(await page.getByRole('tab').allTextContents()).join('|')}`);
  await page.getByRole('navigation', { name: 'Mis tipis' }).getByRole('button', { name: 'Casa Vacia' }).click();
  await page.waitForTimeout(700);
  await page.getByRole('tab', { name: 'Escena', exact: true }).first().click().catch(() => log('NOTA|sin pestaña Escena')); await page.waitForTimeout(900);
  await shot(page, 'escena-sin-mascotas', 'Tipis > Escena en hogar sin mascotas');
  const reg = page.getByRole('region', { name: 'Mi Tipi' });
  log(`PASO|escena sin mascotas: texto=${JSON.stringify((await reg.innerText().catch(() => '')).slice(0, 700))}`);
  for (const b of await reg.getByRole('button').all()) log(`PASO|boton «${(await b.innerText()).trim()}» disabled=${await b.isDisabled()} aria-disabled=${await b.getAttribute('aria-disabled')}`);
  await contrast(page, 'Sugerencia fotos', 'p', /Te sugerimos cargar las fotos/);
  await contrast(page, 'Motivo NO_PETS', 'p', /Agrega al menos una mascota/);
  await contrast(page, 'Boton generar deshabilitado (informativo, exento 1.4.3)', 'button:disabled', /Crear imagen|Generar/);

  // 4. READER: Tipi ajeno y vacunacion
  await mp.goto('/'); await mp.waitForLoadState('networkidle');
  await mp.getByRole('tab', { name: 'Casa Base A', exact: true }).click(); await mp.waitForTimeout(800);
  await mp.getByRole('option', { name: /^Luna/ }).click().catch(() => undefined); await mp.waitForTimeout(800);
  await shot(mp, 'tipi-ajeno-reader', 'READER > Tipi ajeno: Luna (sin alertas)');
  const body = await mp.locator('body').innerText();
  log(`PASO|READER: «Alertas:»=${(body.match(/Alertas:/g) ?? []).length}; «Sin alertas»=${(body.match(/Sin alertas/g) ?? []).length}; «alertas activas»=${(body.match(/alertas activas/g) ?? []).length}; «Todo al día»=${(body.match(/Todo al día/g) ?? []).length}; «Estado de vacunación»=${await mp.getByText('Estado de vacunación').count()}; «Dueño»=${(body.match(/Dueño/g) ?? []).length}`);
  // 5. Estado de vacunacion sin Dueño duplicado: titular en su ficha
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  await page.getByRole('option', { name: /^Luna/ }).click().catch(() => undefined); await page.waitForTimeout(700);
  const bt = await page.locator('body').innerText();
  log(`PASO|titular ficha Luna: «Dueño»=${(bt.match(/Dueño/g) ?? []).length}; «Estado de vacunación»=${await page.getByText('Estado de vacunación').count()}`);
  await shot(page, 'estado-vacunacion-titular', 'Mis mascotas: Estado de vacunación (titular)');
  // 5b. Dueño en ficha de Tipi ajeno para miembro con permisos de alertas: se omite (T2710 ya lo cubre)
  await mp.goto('/households'); await mp.waitForLoadState('networkidle'); await mp.waitForTimeout(800);
  await shot(mp, 'tipis-reader-burbuja-dueno', 'READER > Tipis: burbuja Dueño');

  // 6. Admin
  const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const adm = await actx.newPage();
  asim.next = { kind: 'login', sub: 'google-sub-sati020', email: ADMIN_EMAIL };
  await adm.goto('/admin'); await adm.waitForLoadState('networkidle');
  await shot(adm, 'beta-admin-acceso', '/admin acceso con Beta');
  await adm.getByRole('link', { name: 'Entrar con Google' }).click();
  await adm.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  await adm.waitForTimeout(500);
  await shot(adm, 'beta-admin-portal', '/admin portal con Beta');
  await contrast(adm, 'Beta /admin (barra)', '[data-testid="beta-badge"] span');
  log(`PASO|admin beta count=${await adm.getByTestId('beta-badge').count()} aria=${await adm.getByTestId('beta-badge').first().getAttribute('aria-label')}`);
  // Beta en vistas publicas
  const pub = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const pp = await pub.newPage(); await pp.goto('/login'); await pp.waitForLoadState('networkidle');
  await shot(pp, 'beta-login', '/login con Beta');
  await contrast(pp, 'Beta /login', '[data-testid="beta-badge"] span');
} finally {
  await browser.close(); await sim.stop?.(); await asim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
