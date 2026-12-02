/** T2682: detalle de las violaciones color-contrast de /admin (elemento, colores, ratio). E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-cierre/axe-detalle-admin.ts */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';
const sim = await startAdminGoogleSim();
const b = await chromium.launch();
const out: string[] = [];
try {
  const ctx = await b.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const p = await ctx.newPage();
  sim.next = { kind: 'login', sub: 'google-sub-detalle', email: ADMIN_EMAIL };
  await p.goto('/admin');
  await p.getByRole('link', { name: 'Entrar con Google' }).click();
  await p.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  for (const tab of ['', '?tab=perfiles']) {
    await p.goto('/admin' + tab); await p.waitForLoadState('networkidle'); await p.waitForTimeout(500);
    const r = await new AxeBuilder({ page: p }).withTags(['wcag2aa', 'wcag21aa']).include('body').analyze();
    for (const v of r.violations) for (const n of v.nodes) out.push(`${tab || '(solicitudes)'} ${v.impact} ${v.id}\n  html=${n.html.slice(0, 260)}\n  ${n.any.map((a) => a.message).join(' | ')}`);
  }
} finally { await b.close(); await sim.stop(); writeFileSync('claude/evidencia-019-cierre/a11y/detalle-contraste-admin.txt', out.join('\n') + '\n'); }
process.exit(0);
