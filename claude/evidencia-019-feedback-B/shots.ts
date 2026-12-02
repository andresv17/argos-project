/**
 * Capturas 320/1280 de la mision feedback-B (019, puntos E, F, G, H). Local, Google simulado, puertos aislados via E2E_API_PORT/E2E_WEB_PORT.
 * MODE=web|admin, ONLY=regex de nombre de pantalla, TAG=prefijo de archivo.
 */
import { mkdirSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from '@playwright/test';
import { apiPost, seedActiveAccount } from '../../tests/e2e/visual/e2e-support.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const R = 'claude/evidencia-019-feedback-B';
mkdirSync(R, { recursive: true });
const WIDTHS = [320, 1280] as const;
const ONLY = new RegExp(process.env['ONLY'] ?? '.');
const TAG = process.env['TAG'] ?? '';
interface Screen { name: string; ctx: BrowserContext; go: (p: Page) => Promise<void>; }
async function run(screens: Screen[]): Promise<void> {
  for (const s of screens.filter((x) => ONLY.test(x.name))) {
    const page = await s.ctx.newPage();
    const slug = s.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: 900 });
      try { await s.go(page); await page.waitForTimeout(600); } catch (e) { console.log(`FALLO ${s.name}@${w}: ${String(e).split('\n')[0]?.slice(0, 160)}`); continue; }
      const ov = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await page.screenshot({ path: `${R}/${TAG}${slug}-${w}.png`, fullPage: true });
      console.log(`OK ${s.name}@${w} overflowX=${ov}`);
    }
    await page.close();
  }
}
const MODE = process.env['MODE'] ?? 'web';
const lib = MODE === 'web' ? await import('../evidencia-019-bloqueB-baseline/lib.ts') : (undefined as never);
const SIM_WEB_URL = lib?.SIM_WEB_URL ?? '';
const seedAndLogin = lib?.seedAndLogin;
const startHarness = lib?.startHarness;
const sim = MODE === 'web' ? await startHarness() : (undefined as never);
const asim = MODE === 'admin' ? await startAdminGoogleSim() : (undefined as never);
const browser = await chromium.launch();
try {
  const gotoUrl = (u: string) => async (p: Page): Promise<void> => { await p.goto(u); await p.waitForLoadState('networkidle'); };
  const mk = (base: string): Promise<BrowserContext> => browser.newContext({ baseURL: base, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  if (MODE === 'web') {
  const s = await seedAndLogin(browser, sim, 'resp019');
  const user = s.ctx;
  await apiPost(user.request, '/households', { name: 'Casa Central' }, 201).catch((e) => console.log(`  (hogar: ${String(e).slice(0, 80)})`));
  const anon = await mk(SIM_WEB_URL);
  // Cuenta invitada con una invitacion de Tipi pendiente (para /solicitudes y el panel de avisos).
  const PASS = 'Clave-Segura-2026!';
  await seedActiveAccount(sim.databasePath, 'invitada', 'Ines Invitada', PASS);
  const inv = await mk(SIM_WEB_URL);
  const ip = await inv.newPage();
  await ip.goto('/login');
  await ip.getByLabel('Usuario').fill('invitada');
  await ip.getByLabel('Contraseña').fill(PASS);
  await ip.getByRole('button', { name: 'Entrar' }).click();
  await ip.waitForURL(/\/$/, { timeout: 15000 });
  const hh = await user.request.post('/api/households', { headers: { 'X-Argos-Request': '1' }, data: { name: 'Los Girasoles' } });
  const hb = (await hh.json()) as { id?: string; household?: { id?: string } };
  const hid = hb.household?.id ?? hb.id;
  const ir = await user.request.post(`/api/households/${hid}/invitations`, { headers: { 'X-Argos-Request': '1' }, data: { username: 'invitada', roleOnJoin: 'READER' } });
  console.log(`invitacion=${ir.status()}`);
  await ip.close();
  // cuenta para onboarding (/elige-usuario)
  const gctx = await mk(SIM_WEB_URL);
  sim.next = { kind: 'login', sub: 'google-sub-resp019', email: 'resp019@example.com' };
  const gp = await gctx.newPage();
  await gp.goto('/login');
  await gp.getByRole('link', { name: /Google/ }).first().click();
  await gp.waitForURL(/elige-usuario/, { timeout: 15000 });
  const eligeUrl = gp.url().replace(SIM_WEB_URL, '');
  await gp.close();

  const tab = (name: string) => async (p: Page): Promise<void> => { await p.goto('/households'); await p.waitForLoadState('networkidle'); await p.getByRole('tab', { name, exact: true }).click(); await p.waitForTimeout(400); };
  const web: Screen[] = [
    { name: 'web login', ctx: anon, go: gotoUrl('/login') },
    { name: 'web register', ctx: anon, go: gotoUrl('/register') },
    { name: 'web elige-usuario', ctx: gctx, go: gotoUrl(eligeUrl) },
    { name: 'web estado pendiente', ctx: anon, go: gotoUrl('/solicitud-en-revision') },
    { name: 'web estado rechazada', ctx: anon, go: gotoUrl('/solicitud-no-aprobada') },
    { name: 'web terminos', ctx: anon, go: gotoUrl('/terminos') },
    { name: 'web privacidad', ctx: anon, go: gotoUrl('/privacidad') },
    { name: 'web acerca-de', ctx: anon, go: gotoUrl('/acerca-de') },
    { name: 'web publico emergencia QR', ctx: anon, go: gotoUrl(s.emergencyUrl) },
    { name: 'web publico cuidador', ctx: anon, go: gotoUrl(s.careUrl) },
    { name: 'web publico ficha compartida', ctx: anon, go: gotoUrl(s.sharedUrl) },
    { name: 'web mascotas', ctx: user, go: gotoUrl('/') },
    { name: 'web alta mascota', ctx: user, go: async (p) => { await p.goto('/'); await p.waitForLoadState('networkidle'); const b = p.getByRole('button', { name: /Agregar|Nueva|Añadir/ }).first(); if (await b.count()) { await b.click(); await p.waitForTimeout(400); } } },
    { name: 'web album', ctx: user, go: gotoUrl(`/mascotas/${s.petId}/album`) },
    { name: 'web resumen clinico', ctx: user, go: gotoUrl(`/mascotas/${s.petId}/resumen`) },
    { name: 'web tipis resumen', ctx: user, go: tab('Resumen') },
    { name: 'web tipis mascotas', ctx: user, go: tab('Mascotas') },
    { name: 'web tipis compartir', ctx: user, go: tab('Compartir') },
    { name: 'web tipis modo cuidador', ctx: user, go: tab('Modo cuidador') },
    { name: 'web tipis album', ctx: user, go: tab('Álbum') },
    { name: 'web tipis escena', ctx: user, go: tab('Escena') },
    { name: 'web tipis miembros', ctx: user, go: tab('Miembros') },
    { name: 'web respaldo', ctx: user, go: gotoUrl('/backup') },
    { name: 'web perfil', ctx: user, go: gotoUrl('/cuenta') },
    { name: 'web solicitudes vacio', ctx: user, go: gotoUrl('/solicitudes') },
    { name: 'web solicitudes con invitacion', ctx: inv, go: gotoUrl('/solicitudes') },
    { name: 'web panel avisos', ctx: inv, go: async (p) => { await p.goto('/'); await p.waitForLoadState('networkidle'); await p.locator('#notif-button').click(); await p.waitForTimeout(800); } },
  ];

  await run(web);
  } else {
  // Admin: contexto autenticado con Google simulado
  const actx = await mk(ADMIN_SIM_WEB_URL);
  for (const [u, n] of [['pendiente1', 'Persona Pendiente Uno'], ['pendiente2', 'Persona Pendiente Dos']] as const) {
    await actx.request.post('/api/auth/register', { headers: { 'X-Argos-Request': '1' }, data: { adultDeclaration: true, username: u, displayName: n, password: 'Clave-Segura-2026!', confirmPassword: 'Clave-Segura-2026!' } });
  }
  const actxAnon = await mk(ADMIN_SIM_WEB_URL);
  const ap = await actx.newPage();
  asim.next = { kind: 'login', sub: 'google-sub-resp019', email: ADMIN_EMAIL };
  await ap.goto('/admin');
  await ap.getByRole('link', { name: 'Entrar con Google' }).click();
  await ap.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  await ap.close();
  const atab = (label: string) => async (p: Page): Promise<void> => { await p.goto('/admin'); await p.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 }); await p.getByRole('navigation', { name: 'Secciones de administración' }).getByRole('link', { name: label, exact: true }).click(); await p.waitForLoadState('networkidle'); await p.waitForTimeout(400); };
  const admin: Screen[] = [
    { name: 'admin acceso', ctx: actxAnon, go: gotoUrl('/admin') },
    ...['Solicitudes', 'Parámetros', 'Visitas y QR', 'Perfiles y roles', 'Sugerencias', 'Términos y privacidad', 'Acerca de'].map((l) => ({ name: `admin ${l}`, ctx: actx, go: atab(l) })),
  ];

  await run(admin);
  }
} finally {
  await browser.close();
  await sim?.stop();
  await asim?.stop();
}
process.exit(0);
