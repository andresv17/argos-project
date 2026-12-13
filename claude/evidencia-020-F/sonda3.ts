/** T2822 sonda 3: huecos entre bloques en la vista del cuidador y listbox asociado al campo de invitacion. E2E_API_PORT=4600 E2E_WEB_PORT=6600 */
import { appendFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const OUT = 'claude/evidencia-020-F/resultado.txt'; const log = (s: string): void => { console.log(s); appendFileSync(OUT, s + '\n'); };
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif20'); const page = s.page; await s.ctx.addInitScript('window.__name = (f) => f');
  const anon = await browser.newContext({ baseURL: page.url().split('/').slice(0, 3).join('/'), locale: 'es-CO' }); await anon.addInitScript('window.__name = (f) => f'); const ap = await anon.newPage();
  for (const w of [320, 640, 1024]) {
    await ap.setViewportSize({ width: w, height: 900 }); await ap.goto(s.careUrl); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(900);
    const r = await ap.evaluate(() => {
      const hs = Array.from(document.querySelectorAll('h1,h2,h3,h4,[role=heading]')).filter((h) => h.getBoundingClientRect().height > 0 && /Historial|Rutinas|Pendientes|Hora/i.test(h.textContent ?? ''));
      const card = (h: Element): Element => { let n: Element = h; while (n.parentElement && n.parentElement.tagName !== 'MAIN' && n.parentElement.children.length === 1) n = n.parentElement; return n.closest('section,article,div[class*=rounded]') ?? n; };
      const rows = hs.map((h) => { const c = card(h).getBoundingClientRect(); return { t: (h.textContent ?? '').trim().slice(0, 26), top: Math.round(c.top + scrollY), bottom: Math.round(c.bottom + scrollY) }; });
      return { dump: document.body.innerText.slice(0, 200).replace(/\n/g,' / '), rows, over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    const g = r.rows.map((x, i) => i ? `${r.rows[i - 1]!.t}->${x.t}: ${x.top - r.rows[i - 1]!.bottom}px` : '').filter(Boolean);
    log(`P3b|${w}|texto: ${r.dump}`); log(`P3b|${w}|cuidador huecos: ${g.join(' ; ')}|overflow=${r.over}`);
  }
  await page.setViewportSize({ width: 1024, height: 900 }); await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  await page.getByRole('tab', { name: 'Propietarios', exact: true }).first().click(); await page.waitForTimeout(600);
  const f = page.getByLabel(/Invitar a otro propietario por su usuario o correo/); await f.fill(''); await f.pressSequentially('persona.ajena@ejemplo.com', { delay: 20 }); await page.waitForTimeout(900);
  log(`P6b|co-propiedad|rol=${await f.getAttribute('role')}|aria-controls=${await f.getAttribute('aria-controls')}|aria-expanded=${await f.getAttribute('aria-expanded')}|listbox del campo visible=${await page.locator('[role=listbox]:visible').evaluateAll((els) => els.map((e) => `${e.id}:${e.querySelectorAll('[role=option]').length}:${(e.parentElement?.className ?? '').toString().slice(0, 25)}:${e.getAttribute('aria-label') ?? ''}`).join(',') )}`);
  await f.fill('per'); await page.waitForTimeout(900);
  log(`P6b|co-propiedad control: usuario parcial «per» -> opciones=${await page.locator('[role=listbox] [role=option]').count()} aria-expanded=${await f.getAttribute('aria-expanded')}`);
} finally { await browser.close(); await sim.stop?.(); }
process.exit(0);
