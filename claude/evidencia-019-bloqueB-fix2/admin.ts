/** Captura /admin (draft 12) a 320 y 1280. Ejecutar: E2E_API_PORT=3500 E2E_WEB_PORT=5500 npx tsx claude/evidencia-019-bloqueB-fix2/admin.ts */
import { chromium } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';
const sim = await startAdminGoogleSim();
const browser = await chromium.launch();
try {
  for (const w of [320]) {
    const ctx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: w, height: 800 }, locale: 'es-CO' });
    const page = await ctx.newPage();
    sim.next = { kind: 'login', sub: `google-sub-admin-fx2-${w}`, email: ADMIN_EMAIL };
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Entrar con Google' }).click();
    await page.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 20000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `claude/evidencia-019-bloqueB-fix2/admin-${w}.png` });
    console.log(w, 'overflowX', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    await ctx.close();
  }
} finally { await browser.close(); await sim.stop(); }
process.exit(0);
