/**
 * Feedback D (019, Keymaker): capturas 320/1280 de hero de mascota (ubicacion = Tipis), boton Editar, Acerca de con/sin sesion y Visitas y QR (admin).
 * MODE=web|admin. Ejecutar: MODE=web E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-019-feedback-D/capturas.ts
 */
import { chromium, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const R = 'claude/evidencia-019-feedback-D';
const MODE = process.env['MODE'] ?? 'web';
const shot = async (p: Page, name: string): Promise<void> => {
  for (const w of [320, 1280]) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(500);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${R}/${name}-${w}.png`, fullPage: true });
    console.log(`OK ${name}@${w} overflowX=${ov}`);
  }
};
const browser = await chromium.launch();
try {
  if (MODE === 'web') {
    const lib = await import('../evidencia-019-bloqueB-baseline/lib.ts');
    const sim = await lib.startHarness();
    try {
      const s = await lib.seedAndLogin(browser, sim, 'capc019');
      const H = { 'X-Argos-Request': '1' };
      for (const name of ['Casa Central', 'Los Girasoles']) {
        const r = await s.ctx.request.post('/api/households', { headers: H, data: { name } });
        const b = (await r.json()) as any; const id = b.household?.id ?? b.id;
        await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${id}`, { headers: H });
      }
      const p = s.page;
      await p.goto('/'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
      console.log('ubicacion:', await p.getByTestId('pet-hero-location').textContent());
      await shot(p, 'hero-mascota-ubicacion');
      await p.getByRole('button', { name: 'Editar', exact: true }).first().click(); await p.waitForTimeout(500);
      await shot(p, 'editar-mascota');
      await p.goto('/'); await p.waitForLoadState('networkidle');
      await p.goto('/acerca-de'); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
      console.log('acerca con sesion: nav principal =', await p.getByRole('navigation', { name: 'Principal' }).count());
      await shot(p, 'acerca-de-con-sesion');
      const anon = await browser.newContext({ baseURL: lib.SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
      const ap = await anon.newPage();
      await ap.goto('/acerca-de'); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(800);
      console.log('acerca sin sesion: url =', ap.url(), 'nav principal =', await ap.getByRole('navigation', { name: 'Principal' }).count());
      await shot(ap, 'acerca-de-sin-sesion');
      console.log('errores:', s.errs.slice(0, 4).join(' | '));
    } finally { await sim.stop?.(); }
  } else {
    const asim = await startAdminGoogleSim();
    try {
      const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
      const ap = await actx.newPage();
      asim.next = { kind: 'login', sub: 'google-sub-capc019', email: ADMIN_EMAIL };
      await ap.goto('/admin');
      await ap.getByRole('link', { name: 'Entrar con Google' }).click();
      await ap.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
      await ap.getByRole('navigation', { name: 'Secciones de administración' }).getByRole('link', { name: 'Visitas y QR', exact: true }).click();
      await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(600);
      await ap.getByRole('button', { name: /Generar QR/ }).click().catch((e) => console.log('sin generar', String(e).slice(0, 80)));
      await ap.waitForTimeout(800);
      await shot(ap, 'admin-visitas-qr');
    } finally { await asim.stop?.(); }
  }
} finally { await browser.close(); }
process.exit(0);
