/**
 * T2730/T2740 (020, Keymaker): linea base y barrido del bloque E. Uso:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-E/capturas.ts base|final
 * Harness aislado (user sim 3500/5800), SQLite temporal. Anchos 320/360/390/640; mide desborde horizontal y menus dentro del viewport.
 */
import { execSync } from 'node:child_process';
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
  // T2740: minimos de cuerpo (>= 14 px) y tactil (>= 44 px) a 320 y 640, y titular de la ficha a 1024 (hallazgo «Lun/a» de sati)
  await page.getByRole('tab', { name: 'Resumen', exact: true }).first().click().catch(() => undefined);
  await page.evaluate('window.__name = (f) => f');
  for (const w of [320, 640]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(300);
    const m = await page.evaluate(() => {
      const vis = (e: Element): boolean => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
      const smallText = Array.from(document.querySelectorAll('main p, main label, main li, main a, main button, header a, header button')).filter(vis).map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 24), fs: parseFloat(getComputedStyle(e).fontSize) })).filter((x) => x.fs < 14 && x.t.length > 0);
      const smallTouch = Array.from(document.querySelectorAll('header button, header a, main button, main [role="option"], main [role="tab"]')).filter(vis).map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return { t: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => x.h < 44 || x.w < 44);
      return { smallText: smallText.slice(0, 12), smallTouch: smallTouch.slice(0, 15), nSmallText: smallText.length, nSmallTouch: smallTouch.length };
    });
    log(`MIN|${w}|texto<14px: ${m.nSmallText} ${JSON.stringify(m.smallText)}|tactil<44px: ${m.nSmallTouch} ${JSON.stringify(m.smallTouch)}`);
  }
  await page.setViewportSize({ width: 1024, height: 800 }); await page.waitForTimeout(400);
  const title = await page.evaluate(() => { const h2 = document.getElementById('pet-title'); if (!h2) return 'sin h2'; const lh = parseFloat(getComputedStyle(h2).lineHeight); return `h=${Math.round(h2.getBoundingClientRect().height)} lineHeight=${lh} lineas=${Math.round(h2.getBoundingClientRect().height / lh)} texto=${h2.textContent}`; });
  log(`PASO|titular de la ficha a 1024: ${title}`);
  log(`PASO|css: ${await page.evaluate(() => { let n = 0; let has = 0; for (const ss of Array.from(document.styleSheets)) { try { for (const r of Array.from(ss.cssRules)) { n++; if (r.cssText.includes('.p-card') || r.cssText.includes('text-pet-title')) has++; } } catch { /* cross-origin */ } } return `reglas=${n} con-tokens=${has} hojas=${document.styleSheets.length}`; })}`);
  log(`PASO|alertas-card: ${await page.evaluate(() => { const e = document.querySelector('[aria-labelledby="alerts-title"]'); if (!e) return 'none'; const c = getComputedStyle(e); return `pad=${c.padding} cls=${e.className}`; })}`);
  log(`PASO|reglas-padding: ${await page.evaluate(() => { const e = document.querySelector('[aria-labelledby="alerts-title"]'); const out: string[] = []; const walk = (rules: CSSRuleList): void => { for (const r of Array.from(rules)) { const rr = r as CSSStyleRule & { cssRules?: CSSRuleList }; if (rr.selectorText && e && e.matches(rr.selectorText) && /padding/.test(rr.cssText)) out.push(rr.cssText.slice(0, 120)); else if (rr.cssRules && !rr.selectorText) walk(rr.cssRules); } }; for (const ss of Array.from(document.styleSheets)) walk(ss.cssRules); return out.join(' || ') + ' | inline=' + (e?.getAttribute('style') ?? ''); })}`);
  log(`PASO|selectores: ${await page.evaluate(() => { const out: string[] = []; const walk = (rules: CSSRuleList): void => { for (const r of Array.from(rules)) { const rr = r as CSSStyleRule & { cssRules?: CSSRuleList }; if (rr.selectorText && /p-card|pet-title|pt-card/.test(rr.selectorText)) out.push(rr.cssText.slice(0, 90)); if (rr.cssRules) walk(rr.cssRules); } }; for (const ss of Array.from(document.styleSheets)) walk(ss.cssRules); return out.join(' || '); })}`);
  log(`PASO|css-servido: ${await page.evaluate(async () => { const r = await fetch('/src/presentation/web/styles.css'); const t = await r.text(); return `status=${r.status} len=${t.length} p-card=${t.includes('.p-card')} pet-title=${t.includes('.text-pet-title')} pt=${t.includes('.p-6')}`; })}`);
  log(`PASO|proc5800: ${execSync("for p in $(lsof -ti :5500); do ps -o pid=,lstart=,command= -p $p; lsof -a -d cwd -p $p -Fn | tail -1; done").toString().replace(/\n/g, ' ; ')}`);
  log(`PASO|tokens: ${await page.evaluate(() => ['--space-card', '--text-pet-title', '--radius-hero'].map((v) => `${v}=${getComputedStyle(document.documentElement).getPropertyValue(v)}`).join(' '))}; h2 fs=${await page.evaluate(() => { const h2 = document.getElementById('pet-title'); return h2 ? `${getComputedStyle(h2).fontSize} cls=${h2.className}` : 'none'; })}`);
  await page.screenshot({ path: `${OUT}/ficha-hero-1024.png` });
  log(`## Errores de consola/pagina: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 20)) log(`ERR|${e.slice(0, 220)}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
