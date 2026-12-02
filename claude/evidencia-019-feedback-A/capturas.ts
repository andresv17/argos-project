/**
 * Feedback A/B/C/D (019, Keymaker): capturas locales 320/1280 de Mascotas, Perfil, Acceso, Acerca de y boton de archivo.
 * Ejecutar: OUT=claude/evidencia-019-feedback-A/<dir> E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-019-feedback-A/capturas.ts
 */
import { chromium } from '@playwright/test';
import { seedAndLogin, shot, startHarness, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = process.env['OUT'] ?? 'claude/evidencia-019-feedback-A/previo';
const log = (s: string): void => console.log(s);
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const ap = await anon.newPage();
  await ap.goto('/login'); await ap.waitForLoadState('networkidle');
  await shot(ap, OUT, 'acceso-login', log);
  log(`  login placeholder usuario: ${await ap.getByLabel('Usuario').getAttribute('placeholder')}`);
  await ap.goto('/register'); await ap.waitForLoadState('networkidle');
  await shot(ap, OUT, 'acceso-registro', log);
  log(`  registro inputs: ${JSON.stringify(await ap.locator('input').evaluateAll((l) => l.map((i) => ({ id: i.id, v: (i as HTMLInputElement).value, p: (i as HTMLInputElement).placeholder }))))}`);
  const s = await seedAndLogin(browser, sim, 'bloquea');
  const page = s.page;
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  await shot(page, OUT, 'mascotas-ficha', log);
  for (const [name, tab] of [['compartir', 'Compartir'], ['propietarios', 'Propietarios'], ['cuidador', 'Modo cuidador'], ['album', 'Álbum']] as const) {
    await page.getByRole('tab', { name: tab, exact: true }).click().catch(() => log(`  (sin pestana ${tab})`));
    await page.waitForTimeout(800);
    await shot(page, OUT, `mascotas-${name}`, log);
  }
  await page.goto('/households'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  await shot(page, OUT, 'tipis', log);
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  const tabs = await page.getByRole('tab').allTextContents();
  log(`  perfil pestanas: ${JSON.stringify(tabs)}`);
  const box = async (): Promise<string> => JSON.stringify(await page.locator('main').first().evaluate((m) => { const r = (m.firstElementChild ?? m).getBoundingClientRect(); return { x: Math.round(r.x), w: Math.round(r.width) }; }));
  for (const t of tabs) {
    await page.getByRole('tab', { name: t.trim(), exact: true }).click(); await page.waitForTimeout(500);
    log(`  perfil «${t.trim()}» caja ${await box()}`);
    await shot(page, OUT, `perfil-${t.trim().toLowerCase().replace(/[^a-z]+/g, '-')}`, log);
  }
  await page.goto('/acerca-de'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  await shot(page, OUT, 'acerca-de', log);
  await page.goto('/backup'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  await shot(page, OUT, 'respaldo-boton-archivo', log);
  const btns = await page.locator('button, label').evaluateAll((l) => l.map((b) => ({ t: (b.textContent ?? '').trim().slice(0, 30), bg: getComputedStyle(b).backgroundColor })).filter((b) => b.t));
  log(`  respaldo botones: ${JSON.stringify(btns)}`);
  log(`  errores consola: ${s.errs.slice(0, 5).join(' | ')}`);
} finally { await browser.close(); await sim.stop?.(); }
