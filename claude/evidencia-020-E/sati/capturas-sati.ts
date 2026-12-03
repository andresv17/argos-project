/** T2741 (020, Sati): barrido 320/640/768/1024/1280 del bloque E. E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-E/sati/capturas-sati.ts */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../../evidencia-019-bloqueB-baseline/lib.ts';
import { createPetViaApi } from '../../../tests/e2e/visual/e2e-support.ts';
const OUT = 'claude/evidencia-020-E/sati'; const WIDTHS = [320, 640, 768, 1024, 1280];
const res: string[] = []; const log = (s: string): void => { res.push(s); console.log(s); };
const H = { 'X-Argos-Request': '1' };
const lum = (c: number[]): number => { const f = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
const metrics = async (p: Page, tag: string): Promise<void> => {
  await p.evaluate('window.__name = (f) => f');
  const m = await p.evaluate(() => {
    const vis = (e: Element): boolean => { const r = (e as HTMLElement).getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const touch = Array.from(document.querySelectorAll('header button, header a, main button, main a, main [role="tab"], main [role="option"], main input, main select')).filter(vis).map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return { t: (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 28), w: Math.round(r.width), h: Math.round(r.height) }; }).filter((x) => (x.h < 44 || x.w < 44) && x.t !== 'Saltar al contenido');
    const parse = (s: string): number[] => (s.match(/[\d.]+/g) ?? []).map(Number);
    const bgOf = (e: Element): number[] => { let n: Element | null = e; while (n) { const b = parse(getComputedStyle(n).backgroundColor); if (b.length >= 3 && (b[3] ?? 1) > 0.9) return b; n = n.parentElement; } return [255, 255, 255]; };
    const low: string[] = [];
    for (const e of Array.from(document.querySelectorAll('header *, main *'))) {
      if (![...e.childNodes].some((c) => c.nodeType === 3 && (c.textContent ?? '').trim())) continue; if (!vis(e)) continue;
      const cs = getComputedStyle(e); const fg = parse(cs.color); const bg = bgOf(e);
      const L = (c: number[]): number => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
      const a = fg[3] ?? 1; const fgm = fg.slice(0, 3).map((v, i) => v * a + bg[i] * (1 - a));
      const l1 = L(fgm); const l2 = L(bg); const cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const fs = parseFloat(cs.fontSize); const large = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700);
      if (cr < (large ? 3 : 4.5)) low.push(`${(e.textContent ?? '').trim().slice(0, 24)}|${cr.toFixed(2)}|${fs}px`);
    }
    return { touch: touch.slice(0, 12), low: [...new Set(low)].slice(0, 8), over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
  });
  log(`MET|${tag}|overflowX=${m.over}|tactil<44: ${JSON.stringify(m.touch)}|contraste<AA: ${JSON.stringify(m.low)}`);
};
const shot = async (p: Page, name: string, scrollY = 0): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 800 }); await p.waitForTimeout(300);
    if (scrollY) { await p.evaluate((y) => window.scrollTo(0, y), scrollY); await p.waitForTimeout(150); }
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: !scrollY });
    await metrics(p, `${name}-${w}`);
    if (scrollY) await p.evaluate(() => window.scrollTo(0, 0));
  }
};
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duena020'); const page = s.page;
  await page.setViewportSize({ width: 390, height: 800 });
  for (const n of ['Nube Esponjosa de la Montana', 'Rocco', 'Tomasa Maria', 'Simba']) await createPetViaApi(s.ctx.request, n, 'CANINE');
  const r = await s.ctx.request.post('/api/households', { headers: H, data: { name: 'Casa Sati E' } }); const hb = (await r.json()) as any;
  await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${hb.household?.id ?? hb.id}`, { headers: H });
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, locale: 'es-CO' }); const ap = await anon.newPage();
  await ap.goto('/login'); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(500); await shot(ap, 'login'); await anon.close();
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await shot(page, 'mascotas'); await shot(page, 'mascotas-scroll', 400);
  // DOM/foco de la cabecera por ancho
  for (const w of [320, 1280]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(300);
    const info = await page.evaluate(() => Array.from(document.querySelectorAll('header a, header button')).map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return `${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 18)}@x${Math.round(r.left)}y${Math.round(r.top)}`; }));
    log(`DOMORDER|${w}|${info.join(' > ')}|pos=${await page.evaluate(() => getComputedStyle(document.querySelector('header') as Element).position)}`);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); const seq: string[] = [];
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); seq.push(await page.evaluate(() => { const a = document.activeElement as HTMLElement; const r = a.getBoundingClientRect(); return `${(a.getAttribute('aria-label') ?? a.textContent ?? '').trim().slice(0, 16)}@x${Math.round(r.left)}y${Math.round(r.top)}`; })); }
    log(`FOCO|${w}|${seq.join(' > ')}`);
    const rail = await page.evaluate(() => Array.from(document.querySelectorAll('[role="option"],[aria-label*="Mascota"]')).slice(0, 3).map((e) => `${(e.getAttribute('aria-label') ?? '').slice(0, 70)}|${(e as HTMLElement).innerText.replace(/\n/g, ' / ').slice(0, 50)}`));
    log(`RIEL|${w}|${JSON.stringify(rail)}`);
  }
  const prof = page.getByRole('button', { name: /^Perfil de/ }); await prof.click(); await page.waitForTimeout(400); await shot(page, 'menu-perfil'); await page.keyboard.press('Escape');
  for (const [route, name] of [['/households', 'tipis'], ['/cuenta', 'cuenta']] as const) { await page.goto(route); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500); await shot(page, name); }
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  await page.getByRole('tab', { name: 'Resumen', exact: true }).first().click().catch(() => undefined); await page.waitForTimeout(400);
  const btns = []; for (const w of WIDTHS) { await page.setViewportSize({ width: w, height: 800 }); await page.waitForTimeout(250); btns.push(`${w}:` + (await page.getByRole('button', { name: /^(Editar|Compartir|Transferir propiedad|Eliminar)/ }).evaluateAll((els) => els.map((e) => { const r = (e as HTMLElement).getBoundingClientRect(); return `${(e.textContent ?? '').trim().slice(0, 8)} ${Math.round(r.width)}x${Math.round(r.height)} ${getComputedStyle(e).fontSize}`; })).then((a) => a.join(';')))); }
  log(`BOTONES|${btns.join(' || ')}`);
  await shot(page, 'ficha-resumen');
  const title = await page.evaluate(() => { const h = document.getElementById('pet-title'); return h ? Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).lineHeight)) : -1; }); log(`TITULAR 1280 lineas=${title}`);
} finally { await browser.close(); await sim.stop?.(); writeFileSync(`${OUT}/resultado.txt`, res.join('\n') + '\n'); }
process.exit(0);
