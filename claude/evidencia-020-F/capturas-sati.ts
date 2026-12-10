/** T2822 (020, Sati): mediciones DOM del bloque F a 320/640/1024. E2E_API_PORT=4600 E2E_WEB_PORT=6600 npx tsx claude/evidencia-020-F/capturas-sati.ts (harness 4700/6700). Solo resultado.txt; sin PNG. */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const OUT = 'claude/evidencia-020-F/resultado.txt'; const WIDTHS = [320, 640, 1024];
const res: string[] = []; const log = (s: string): void => { res.push(s); console.log(s); };
const H = { 'X-Argos-Request': '1' };
const over = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const touch = async (p: Page, sel: string, tag: string): Promise<void> => {
  await p.evaluate('window.__name = (f) => f');
  const m = await p.evaluate((s) => Array.from(document.querySelectorAll(s)).flatMap((root) => Array.from(root.querySelectorAll('button,a,[role=tab],input:not([type=file]),select,textarea,summary'))).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((e) => { const r = e.getBoundingClientRect(); return `${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 26)}|${Math.round(r.width)}x${Math.round(r.height)}${r.width < 44 || r.height < 44 ? '|<44' : ''}`; }), sel);
  log(`${tag}|CTL|${m.join(' ; ')}`);
};
const contrast = async (p: Page, texts: string[], tag: string): Promise<void> => {
  await p.evaluate('window.__name = (f) => f');
  const out = await p.evaluate((ts) => {
    const parse = (v: string): number[] => (v.match(/[\d.]+/g) ?? []).map(Number);
    const L = (c: number[]): number => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0]! + 0.7152 * f[1]! + 0.0722 * f[2]!; };
    const bgOf = (e: Element): number[] => { let n: Element | null = e; while (n) { const b = parse(getComputedStyle(n).backgroundColor); if (b.length >= 3 && (b[3] ?? 1) > 0.9) return b; n = n.parentElement; } return [255, 255, 255]; };
    return ts.map((t) => {
      const el = Array.from(document.querySelectorAll('h1,h2,h3,p,span,label,button,summary,li,div')).filter((e) => (e.textContent ?? '').trim().startsWith(t) && [...e.childNodes].some((c) => c.nodeType === 3)).pop();
      if (!el) return `${t}|NO ENCONTRADO`;
      const cs = getComputedStyle(el); const fg = parse(cs.color); const bg = bgOf(el); const a = fg[3] ?? 1;
      const fgm = fg.slice(0, 3).map((v, i) => v * a + bg[i]! * (1 - a)); const l1 = L(fgm); const l2 = L(bg); const cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      const fs = parseFloat(cs.fontSize); const large = fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700);
      return `${t}|${fs}px|${cr.toFixed(2)}${cr < (large ? 3 : 4.5) ? '|FALLA' : '|AA'}`;
    });
  }, texts);
  log(`${tag}|CONTRASTE|${out.join(' ; ')}`);
};
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satif20'); const page = s.page; const req = s.ctx.request;
  await s.ctx.addInitScript('window.__name = (f) => f');
  const post = async (path: string, data: unknown): Promise<number> => (await req.post(`/api${path}`, { headers: H, data })).status();
  // desparasitaciones: la segunda con la misma marca/tipo reemplaza a la primera (SUPERSEDED)
  const d1 = await post(`/pets/${s.petId}/records/dewormings`, { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-01-10', nextSuggestedDoseAt: '2026-04-10', notes: 'primera' });
  const d2 = await post(`/pets/${s.petId}/records/dewormings`, { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-04-12', nextSuggestedDoseAt: '2026-07-12', notes: 'segunda' });
  log(`SEED|desparasitaciones ${d1},${d2}`);
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  log(`TABS|${JSON.stringify(await page.getByRole('tab').allInnerTexts())}`);
  // ---- 4 y 5: Salud + desparasitacion antigua
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300);
    const salud = await page.getByRole('tab', { name: 'Salud', exact: true }).count(); const par = await page.getByRole('tab', { name: 'Parámetros', exact: true }).count();
    log(`P4|${w}|tab Salud=${salud}|tab Parámetros=${par}|overflow=${await over(page)}`);
  }
  await page.getByRole('tab', { name: 'Desparasitación' }).first().click(); await page.waitForTimeout(500);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300);
    const sum = page.locator('summary', { hasText: /^Registros anteriores/ }).first(); const has = await sum.count();
    if (has) { const open = await sum.evaluate((e) => (e.parentElement as HTMLDetailsElement).open); if (!open) await sum.click(); await page.waitForTimeout(300); }
    const det = page.locator('details', { hasText: 'Registros anteriores' }).first();
    const btns = has ? await det.getByRole('button').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return `${(e.textContent ?? '').trim()}|${Math.round(r.width)}x${Math.round(r.height)}`; })) : [];
    log(`P5|${w}|acordeon=${has}|botones=${JSON.stringify(btns)}|overflow=${await over(page)}`);
    if (w === 320) { await contrast(page, ['Registros anteriores'], 'P5'); const eb = det.getByRole('button', { name: /Editar/ }).first(); if (await eb.count()) { await eb.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); log(`P5|FOCO|${await eb.evaluate((e) => { const c = getComputedStyle(e); return `outline=${c.outlineStyle} ${c.outlineWidth}|shadow=${c.boxShadow.slice(0, 60)}`; })}`); } }
  }
  // ---- 1: scroll al cambiar de pestaña (posicion fija 400 px; clic sin que Playwright desplace)
  await page.reload(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 700 }); await page.waitForTimeout(300);
    const clickTab = async (nm: string): Promise<void> => { await page.evaluate((n) => { (Array.from(document.querySelectorAll('[role=tab]')).find((e) => (e.textContent ?? '').trim() === n) as HTMLElement).click(); }, nm); };
    const cur = async (): Promise<{ y: number; max: number; h: number }> => page.evaluate(() => ({ y: Math.round(scrollY), max: document.documentElement.scrollHeight - innerHeight, h: document.documentElement.scrollHeight }));
    await clickTab('Compartir'); await page.waitForTimeout(500);
    const seq = ['Propietarios', 'Modo cuidador', 'Compartir', 'QR', 'Álbum', 'Registro', 'Modo cuidador', 'Propietarios'];
    for (const Y of [400, 900]) for (const nm of seq) {
      await page.evaluate((y) => window.scrollTo(0, y), Y); await page.waitForTimeout(250);
      const before = await cur(); await clickTab(nm); const t0 = await cur(); await page.waitForTimeout(800); const after = await cur();
      const exp = Math.min(before.y, after.max);
      log(`P1|${w}|Y=${Y}|->${nm}|scrollY antes=${before.y} (alto ${before.h}) inmediato=${t0.y} final=${after.y} (alto ${after.h}, max ${after.max})|${Math.abs(after.y - exp) <= 2 ? 'conserva' : 'SALTA'}`);
    }
  }
  // ---- 3: panel Modo cuidador (propietario) y vista de cuidador
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300);
    await page.getByRole('tab', { name: 'Modo cuidador', exact: true }).first().click(); await page.waitForTimeout(700);
    const heads = await page.locator('h2,h3').allInnerTexts();
    log(`P3|${w}|panel titulos=${JSON.stringify(heads.filter((h) => /Cuidador|Enlaces|Qué puede/i.test(h)))}|subtitulo=${(await page.getByText('Qué puede hacer cada cuidador').count())}|overflow=${await over(page)}`);
    const tips = page.getByRole('button', { name: /^Ayuda:/ });
    const n = await tips.count();
    for (let i = 0; i < n; i++) {
      const t = tips.nth(i); if (!(await t.isVisible())) continue;
      await t.scrollIntoViewIfNeeded(); await t.focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
      const foco = await t.evaluate((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return `${(e.getAttribute('aria-label') ?? '')}|${Math.round(r.width)}x${Math.round(r.height)}|outline=${c.outlineStyle} ${c.outlineWidth}|shadow=${c.boxShadow.slice(0, 50)}|focoReal=${document.activeElement === e}`; });
      await t.press('Enter'); await page.waitForTimeout(350);
      const note = page.locator('[role=note]').first(); const vis = (await note.count()) ? await note.evaluate((e) => { const r = e.getBoundingClientRect(); return `x${Math.round(r.left)}..${Math.round(r.right)} de ${window.innerWidth}|dentro=${r.left >= 0 && r.right <= window.innerWidth}`; }) : 'sin panel';
      const exp = await t.getAttribute('aria-expanded'); await page.keyboard.press('Escape'); await page.waitForTimeout(150);
      const exp2 = await t.getAttribute('aria-expanded');
      log(`P3|${w}|InfoTip ${i}|${foco}|abre(Enter) expanded=${exp} panel ${vis}|Esc expanded=${exp2}`);
    }
    const og = await page.evaluate(() => { const rows = Array.from(document.querySelectorAll('section')).filter((e) => e.parentElement?.tagName === 'SECTION' && e.querySelector('h2,h3') && e.getBoundingClientRect().height > 0).map((e) => ({ t: (e.querySelector('h2,h3')?.textContent ?? '').trim().slice(0, 26), top: e.getBoundingClientRect().top + scrollY, bottom: e.getBoundingClientRect().bottom + scrollY })); const g: string[] = []; for (let i = 1; i < rows.length; i++) g.push(`${rows[i - 1]!.t} -> ${rows[i]!.t}: ${Math.round(rows[i]!.top - rows[i - 1]!.bottom)}px`); return g; });
    log(`P3|${w}|huecos panel propietario: ${og.join(' ; ')}`);
    log(`P3|${w}|«Hora de Bogotá» en panel propietario=${/Hora de Bogotá/.test(await page.locator('main').innerText())}`);
    await touch(page, '[id*="care"]', `P3|${w}|panel`);
    await contrast(page, ['Cuidadores registrados en tu tipi', 'Qué puede hacer cada cuidador', 'Enlaces temporales para cuidadores no registrados'], `P3|${w}`);
  }
  // vista del cuidador
  const anon = await browser.newContext({ baseURL: page.url().split('/').slice(0, 3).join('/'), locale: 'es-CO' }); await anon.addInitScript('window.__name = (f) => f'); const ap = await anon.newPage();
  for (const w of WIDTHS) {
    await ap.setViewportSize({ width: w, height: 900 }); await ap.goto(s.careUrl); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(900);
    const txt = await ap.locator('body').innerText();
    log(`P3|${w}|vista cuidador: 'Hora de Bogotá'=${/Hora de Bogotá/.test(txt)}|'hora de Bogotá' (inline)=${/hora de Bogotá/.test(txt)}|overflow=${await over(ap)}`);
    const gaps = await ap.evaluate(() => {
      const secs = Array.from(document.querySelectorAll('section')).filter((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && e.querySelector('h2,h3') && !e.parentElement?.closest('section'); });
      const rows = secs.map((e) => ({ t: (e.querySelector('h2,h3')?.textContent ?? '').trim().slice(0, 28), top: e.getBoundingClientRect().top + scrollY, bottom: e.getBoundingClientRect().bottom + scrollY }));
      const g: string[] = []; for (let i = 1; i < rows.length; i++) g.push(`${rows[i - 1]!.t} -> ${rows[i]!.t}: ${Math.round(rows[i]!.top - rows[i - 1]!.bottom)}px`); return g;
    });
    log(`P3|${w}|huecos entre tarjetas: ${gaps.join(' ; ')}`);
  }
  await anon.close();
  // ---- 2: cambiar contrasena
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
    await page.getByText('Seguridad y sesión', { exact: true }).first().click(); await page.waitForTimeout(500);
    const g = await page.evaluate(() => {
      const f = document.querySelector('[data-testid="password-fields"]')!; const ins = Array.from(f.querySelectorAll('input')); const labs = Array.from(f.querySelectorAll('label'));
      const r = (e: Element) => e.getBoundingClientRect();
      return { inputs: ins.map((i) => `top${Math.round(r(i).top + scrollY)} h${Math.round(r(i).height)} left${Math.round(r(i).left)} w${Math.round(r(i).width)}`), labels: labs.map((l) => `h${Math.round(r(l).height)} ${(l.textContent ?? '').trim().slice(0, 22)}`), cols: getComputedStyle(f).gridTemplateColumns };
    });
    const [a, b] = g.inputs.map((x) => x.match(/top(\d+) h(\d+) left(\d+)/)!.slice(1).map(Number));
    const stacked = a![2] === b![2];
    log(`P2|${w}|cols=${g.cols}|${g.inputs.join(' || ')}|etiquetas ${g.labels.join(' || ')}|alturas iguales=${a![1] === b![1]}|${stacked ? 'apiladas (mismo left)' : `misma fila top ${a![0]} vs ${b![0]}: ${a![0] === b![0] ? 'alineadas' : 'DESALINEADAS'}`}|overflow=${await over(page)}`);
    if (w === 320) { await contrast(page, ['Cambiar contraseña', 'Contraseña actual', 'Contraseña nueva'], 'P2'); await touch(page, '#password-title + form', 'P2|320'); }
  }
  // ---- 6: invitacion por correo
  const probar = async (w: number, sel: () => ReturnType<Page['locator']>, tag: string): Promise<void> => {
    const f = sel(); await f.scrollIntoViewIfNeeded(); await f.fill(''); await page.waitForTimeout(200); await f.pressSequentially('persona.ajena@ejemplo.com', { delay: 25 }); await page.waitForTimeout(900);
    const opts = await page.locator('[role=listbox] [role=option]').count(); const optTxt = await page.locator('[role=listbox]').allInnerTexts(); const lb = await page.locator('[role=listbox]').count();
    const val = await f.inputValue(); const inv = await f.getAttribute('aria-invalid');
    const r = await f.boundingBox();
    log(`P6|${w}|${tag}|valor aceptado=${val === 'persona.ajena@ejemplo.com'}|opciones=${opts}|listbox=${lb} texto=${JSON.stringify(optTxt)}|valor=${val.length}car|aria-invalid=${inv}|campo ${Math.round(r!.width)}x${Math.round(r!.height)}|overflow=${await over(page)}`);
    await f.fill('');
  };
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(250);
    await page.getByRole('tab', { name: 'Propietarios', exact: true }).first().click(); await page.waitForTimeout(600);
    await probar(w, () => page.getByLabel(/Invitar a otro propietario por su usuario o correo/), 'co-propiedad');
  }
  const hh = await s.ctx.request.post('/api/households', { headers: H, data: { name: 'Casa Sati F' } }); log(`SEED|tipi ${hh.status()}`);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: 900 }); await page.goto('/households'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700);
    await probar(w, () => page.getByLabel(/Invitar por usuario o correo/).first(), 'Tipi');
  }
  log(`ERRORES_CONSOLA|${JSON.stringify(s.errs.slice(0, 5))}`);
} catch (e) { log(`EXCEPCION|${(e as Error).message.slice(0, 400)}`); } finally { await browser.close(); await sim.stop?.(); writeFileSync(OUT, res.join('\n') + '\n'); }
process.exit(0);
