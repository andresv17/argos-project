/**
 * T2730/T2740 (020, Keymaker): linea base y barrido del bloque E. Uso:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-E/capturas.ts base|final
 * Harness aislado (user sim 3500/5500), SQLite temporal. Anchos 320/360/390/640; mide desborde horizontal y menus dentro del viewport.
 */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';
import { createPetViaApi } from '../../tests/e2e/visual/e2e-support.ts';

const MODE = process.argv[2] === 'final' ? 'final' : 'base';
const OUT = `claude/evidencia-020-E/${MODE}`;
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const WIDTHS = [320, 360, 390, 640];
const H = { 'X-Argos-Request': '1' };
const shot = async (p: Page, name: string, screen: string, scrollY = 0): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(300);
    if (scrollY > 0) { await p.evaluate((y) => window.scrollTo(0, y), scrollY); await p.waitForTimeout(150); }
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const menu = await p.evaluate(() => {
      const el = document.querySelector('[role="menu"],[data-notification-panel],[aria-label="Notificaciones"]') as HTMLElement | null;
      if (!el) return 'sin-menu';
      const r = el.getBoundingClientRect(); return `menu l=${Math.round(r.left)} r=${Math.round(r.right)} vw=${window.innerWidth} dentro=${r.left >= 0 && r.right <= window.innerWidth}`;
    });
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: scrollY === 0 });
    log(`CAP|${name}-${w}.png|${w}|${screen}|overflowX=${o}|${menu}`);
    if (scrollY > 0) await p.evaluate(() => window.scrollTo(0, 0));
  }
};
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duena020');
  const page = s.page;
  await page.setViewportSize({ width: 390, height: 800 });
  for (const n of ['Nube Esponjosa de la Montana', 'Rocco', 'Tomasa Maria', 'Simba']) await createPetViaApi(s.ctx.request, n, 'CANINE');
  const r = await s.ctx.request.post('/api/households', { headers: H, data: { name: 'Casa Base E' } });
  const hb = (await r.json()) as any; const hid: string = hb.household?.id ?? hb.id;
  await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${hid}`, { headers: H });
  // publicas
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, locale: 'es-CO' }); const ap = await anon.newPage();
  await ap.goto('/login'); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(500);
  await shot(ap, 'login', 'Acceso /login');
  await ap.goto('/privacidad'); await ap.waitForLoadState('networkidle'); await shot(ap, 'privacidad', 'Legal /privacidad');
  await anon.close();
  // autenticadas
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await shot(page, 'mascotas-inicio', 'Mis mascotas: cabecera + riel con 5 mascotas');
  await shot(page, 'mascotas-scroll', 'Mis mascotas tras scroll 400 px (barra superior)', 400);
  const bell = page.getByRole('button', { name: /Notificaciones/ }).first();
  if ((await bell.count()) > 0) { await bell.click().catch(() => undefined); await page.waitForTimeout(500); await shot(page, 'panel-notificaciones', 'Panel de notificaciones abierto'); await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
  await page.mouse.click(5, 5);
  const prof = page.getByRole('button', { name: /^Perfil de/ });
  await prof.click(); await page.waitForTimeout(400);
  await shot(page, 'menu-perfil', 'Menu de perfil abierto');
  await page.keyboard.press('Escape');
  for (const [route, name] of [['/households', 'tipis'], ['/solicitudes', 'solicitudes'], ['/backup', 'respaldo'], ['/cuenta', 'cuenta']] as const) {
    await page.goto(route); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500); await shot(page, name, `Ruta ${route}`);
  }
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  for (const t of ['Compartir', 'Álbum']) { const tab = page.getByRole('tab', { name: t, exact: true }); if ((await tab.count()) > 0) { await tab.click(); await page.waitForTimeout(400); await shot(page, `ficha-${t === 'Álbum' ? 'album' : 'compartir'}`, `Ficha > ${t}`); } }
  await page.getByRole('tab', { name: 'Resumen', exact: true }).first().click().catch(() => undefined); await page.waitForTimeout(400);
  const btns = await page.getByRole('button', { name: /^(Editar|Compartir|Transferir propiedad|Eliminar)/ }).evaluateAll((els) => els.map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return `${(e.textContent ?? '').trim()}:${Math.round(r.width)}x${Math.round(r.height)} fs=${getComputedStyle(e).fontSize}`; }));
  log(`PASO|botones de la ficha a 640: ${JSON.stringify(btns)}`);
  await shot(page, 'ficha-resumen', 'Ficha de mascota con los cuatro botones');
  log(`## Errores de consola/pagina: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 20)) log(`ERR|${e.slice(0, 220)}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
