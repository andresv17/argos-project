/** T2783 + T2799 (020, Sati): medidas y capturas (PNG fuera del repo, en SATI_SHOTS) de los bloques C y D. E2E_API_PORT=4200 E2E_WEB_PORT=6200 SATI_SHOTS=<dir> npx tsx claude/evidencia-020-C/capturas-sati.ts (harness 4300/6300 y admin 4400/6400). */
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, makeJpegBase64 } from '../evidencia-019-bloqueB-baseline/lib.ts';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const SHOTS = process.env['SATI_SHOTS'] ?? '/tmp/sati-shots'; mkdirSync(SHOTS, { recursive: true });
const C: string[] = []; const D: string[] = [];
let cur = C; const log = (s: string): void => { cur.push(s); console.log(s); };
const WIDTHS = [320, 640, 1024];
const shot = async (p: Page, name: string): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(350);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${SHOTS}/${name}-${w}.png`, fullPage: false }); log(`CAP|${name}-${w}|overflowX=${o}`);
  }
};
/** Contraste AA del texto visible y objetivos tactiles dentro de `sel`. */
const metrics = async (p: Page, sel: string, tag: string): Promise<void> => {
  await p.evaluate('window.__name = (f) => f');
  const m = await p.evaluate((s) => {
    const parse = (v: string): number[] => (v.match(/[\d.]+/g) ?? []).map(Number);
    const L = (c: number[]): number => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0]! + 0.7152 * f[1]! + 0.0722 * f[2]!; };
    const bgOf = (e: Element): number[] => { let n: Element | null = e; while (n) { const b = parse(getComputedStyle(n).backgroundColor); if (b.length >= 3 && (b[3] ?? 1) > 0.9) return b; n = n.parentElement; } return [255, 255, 255]; };
    const vis = (e: Element): boolean => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
    const roots = Array.from(document.querySelectorAll(s)); const txt: string[] = []; const touch: string[] = [];
    for (const root of roots) {
      for (const e of [root, ...Array.from(root.querySelectorAll('*'))]) {
        if (![...e.childNodes].some((c) => c.nodeType === 3 && (c.textContent ?? '').trim()) || !vis(e)) continue;
        const cs = getComputedStyle(e); const fg = parse(cs.color); const bg = bgOf(e); const a = fg[3] ?? 1;
        const fgm = fg.slice(0, 3).map((v, i) => v * a + bg[i]! * (1 - a)); const l1 = L(fgm); const l2 = L(bg);
        const cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); const fs = parseFloat(cs.fontSize);
        txt.push(`${(e.textContent ?? '').trim().slice(0, 28)}|${fs}px|${cr.toFixed(2)}${cr < ((fs >= 24 || (fs >= 18.66 && parseInt(cs.fontWeight) >= 700)) ? 3 : 4.5) ? '|FALLA' : ''}`);
      }
      for (const c of Array.from(root.querySelectorAll('button,a,[role=tab],[role=option],input:not([type=file]),select,textarea'))) { if (!vis(c)) continue; const r = c.getBoundingClientRect(); touch.push(`${((c.getAttribute('aria-label') ?? c.textContent) ?? '').trim().slice(0, 28)}|${Math.round(r.width)}x${Math.round(r.height)}${r.width < 44 || r.height < 44 ? '|<44' : ''}`); }
    }
    return { txt: [...new Set(txt)], touch };
  }, sel);
  for (const t of m.txt) log(`${tag}|TXT|${t}`); for (const t of m.touch) log(`${tag}|CTL|${t}`);
};
const focusRing = async (p: Page, loc: ReturnType<Page['locator']>, tag: string): Promise<void> => {
  await loc.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
  log(`FOCO|${tag}|${await loc.evaluate((e) => { const c = getComputedStyle(e); return `outline=${c.outlineStyle} ${c.outlineWidth}|shadow=${c.boxShadow.slice(0, 70)}`; })}`);
};

const keyBak = process.env['PHONE_HMAC_KEY']; delete process.env['PHONE_HMAC_KEY'];
const asim = await startAdminGoogleSim(); process.env['PHONE_HMAC_KEY'] = keyBak;
const sim = await startHarness(); const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'satic20'); const page = s.page; const H = { 'X-Argos-Request': '1' };
  const b64 = await makeJpegBase64(page); const files = [] as { name: string; mimeType: string; buffer: Buffer }[];
  for (let i = 0; i < 12; i++) files.push({ name: `foto-secreta-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') });
  if (process.env['ONLY_D'] === undefined) {
  // ---------- C: album ----------
  cur = C;
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto(`/mascotas/${s.petId}/album`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  log(`PASO|album inicial: ${JSON.stringify((await page.locator('main').innerText()).slice(0, 300))}`);
  await page.locator('input[type=file]').first().setInputFiles(files.slice(0, 3)); log(`PASO|botones: ${JSON.stringify(await page.getByRole('button').allInnerTexts())}`); await page.getByRole('button', { name: /^Subir/ }).first().click(); await page.waitForTimeout(5000);
  await page.locator('input[type=file]').first().setInputFiles(files); await page.waitForTimeout(800);
  log(`PASO|tras seleccionar 12 con 3 ya subidas: ${JSON.stringify(await page.locator('[role=status],[role=alert]').allInnerTexts())}`);
  await shot(page, 'album-tanda');
  await page.getByRole('button', { name: /^Subir/ }).first().click(); await page.waitForTimeout(9000);
  const bodyTxt = await page.locator('main').innerText();
  log(`PASO|tras subir 3 + seleccionar 12: ${JSON.stringify(bodyTxt.slice(0, 900))}`);
  log(`PASO|aviso tanda: ${JSON.stringify(await page.locator('[role=status],[role=alert]').allInnerTexts())}`);
  log(`PASO|nombre de archivo en el texto de la pagina: ${/foto-secreta/.test(bodyTxt)}; en tarjetas (li con imagen): ${/foto-secreta/.test((await page.locator('li:has(img)').allInnerTexts()).join(' '))}`);
  log(`PASO|contador: ${JSON.stringify(bodyTxt.match(/\d+ de \d+ fotos[^\n]*/g))}`);
  log(`PASO|mensaje lleno: ${JSON.stringify(bodyTxt.match(/[^\n]*Elimina[^\n]*/g))}`);
  await shot(page, 'album');
  await metrics(page, 'main', 'ALB');
  // lightbox
  const trig = page.getByRole('button', { name: /^Ampliar foto/ }).first();
  log(`PASO|disparadores de lightbox: ${await page.getByRole('button', { name: /^Ampliar foto/ }).count()}`);
  await trig.click(); await page.waitForTimeout(1200);
  const dlg = page.getByRole('dialog');
  log(`PASO|dialogo: ${await dlg.count()}; toolbar: ${JSON.stringify(await dlg.getByRole('button').allInnerTexts())}`);
  const img = dlg.locator('img').first(); log(`PASO|lightbox img box: ${JSON.stringify(await img.boundingBox())}`);
  for (const w of WIDTHS) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300); log(`PASO|toolbar 1x a ${w}: ${JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('[role=toolbar] button')).map((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return `${b.getAttribute('aria-label') ?? b.textContent}:${e === b || b.contains(e) ? 'visible' : 'TAPADO'}`; })))}`); }
  await shot(page, 'lightbox-1x');
  await metrics(page, '[role=dialog]', 'LB');
  const zin = dlg.getByRole('button', { name: 'Acercar' });
  const b1 = await zin.boundingBox(); await page.waitForTimeout(300); const b2 = await zin.boundingBox(); log(`PASO|boton Acercar estabilidad: ${JSON.stringify(b1)} -> ${JSON.stringify(b2)}`);
  await zin.click({ force: true }); await zin.click({ force: true }); await page.waitForTimeout(400);
  log(`PASO|escala tras 2 clics en +: ${JSON.stringify(await dlg.locator('[aria-live=polite]').allInnerTexts())}`);
  const covered = async (tag: string): Promise<void> => log(`PASO|toolbar tapada (${tag}) ${JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('[role=toolbar] button')).map((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return `${b.getAttribute('aria-label') ?? b.textContent}:${e === b || b.contains(e) ? 'visible' : 'TAPADO'}@${Math.round(r.top)}`; })))}; backdrop=${await page.evaluate(() => { const d = document.querySelector('[role=dialog]'); return d ? getComputedStyle(d).backgroundColor : 'n/a'; })}`);
  for (const w of WIDTHS) { await page.setViewportSize({ width: w, height: 900 }); await page.waitForTimeout(300); await covered(`zoom 1.5x a ${w}`); }
  await shot(page, 'lightbox-zoom');
  await page.keyboard.press('0'); await page.waitForTimeout(300);
  log(`PASO|tras tecla 0: ${JSON.stringify(await dlg.locator('[aria-live=polite]').allInnerTexts())}`);
  await focusRing(page, dlg.getByRole('button', { name: 'Acercar' }), 'lightbox Acercar');
  await focusRing(page, dlg.getByRole('button', { name: 'Descargar' }), 'lightbox Descargar');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  log(`PASO|Esc cierra: dialogos=${await page.getByRole('dialog').count()}; foco vuelve a: ${await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? 'otro')}`);
  // Mi cuenta
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.locator('#avatar-file').setInputFiles({ name: 'yo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }); await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Usar esta foto' }).click(); await page.waitForTimeout(2500);
  log(`PASO|boton Eliminar foto: ${await page.getByRole('button', { name: 'Eliminar foto' }).count()}; ampliar perfil: ${await page.getByRole('button', { name: 'Ampliar tu foto de perfil' }).count()}`);
  await shot(page, 'cuenta-con-foto');
  await metrics(page, 'main', 'CTA');
  await page.getByRole('button', { name: 'Eliminar foto' }).first().click(); await page.waitForTimeout(500);
  log(`PASO|confirmacion: ${JSON.stringify(await page.getByRole('alertdialog').allInnerTexts().catch(() => []))}; dialog=${await page.getByRole('alertdialog').count()}`);
  await shot(page, 'cuenta-confirma');
  await metrics(page, '[role=alertdialog]', 'CTAD');
  log(`PASO|foco dentro del dialogo: ${await page.evaluate(() => document.activeElement?.textContent?.trim())}`);
  await page.getByRole('button', { name: 'Sí, eliminar foto' }).click(); await page.waitForTimeout(1800);
  log(`PASO|tras eliminar: estado=${JSON.stringify(await page.getByRole('status').allInnerTexts())}; ampliar perfil=${await page.getByRole('button', { name: 'Ampliar tu foto de perfil' }).count()}`);
  await shot(page, 'cuenta-sin-foto');
  // Acerca de: admin sube foto + pie
  const actx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' }); const adm = await actx.newPage();
  asim.next = { kind: 'login', sub: 'google-sub-satic20', email: ADMIN_EMAIL };
  await adm.goto('/admin'); await adm.waitForLoadState('networkidle'); await adm.getByRole('link', { name: 'Entrar con Google' }).click();
  await adm.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  await adm.getByRole('navigation', { name: 'Secciones de administración' }).getByText('Acerca de', { exact: true }).first().click(); await adm.waitForTimeout(800);
  await adm.locator('#about-photo').setInputFiles({ name: 'about.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }); await adm.waitForTimeout(2500);
  await adm.locator('#about-alt').fill('Equipo de ARGOS cuidando mascotas en el parque'); await adm.getByRole('button', { name: 'Guardar texto' }).click(); await adm.waitForTimeout(1800);
  log(`PASO|admin about: etiqueta campo=${JSON.stringify(await adm.locator('label[for=about-alt]').innerText())}; boton eliminar=${await adm.getByRole('button', { name: 'Eliminar foto' }).count()}`);
  await shot(adm, 'admin-acerca');
  await metrics(adm, '#about-heading + *, section[aria-labelledby=about-heading]', 'ADM');
  await adm.getByRole('button', { name: 'Eliminar foto' }).first().click(); await adm.waitForTimeout(500);
  log(`PASO|admin confirmacion: ${JSON.stringify(await adm.getByRole('alertdialog').allInnerTexts().catch(() => []))}`);
  await shot(adm, 'admin-acerca-confirma');
  await metrics(adm, '[role=alertdialog]', 'ADMD');
  await adm.keyboard.press('Escape'); await adm.waitForTimeout(300); log(`PASO|Esc cierra confirmacion admin: ${await adm.getByRole('alertdialog').count()}`);
  await actx.close();
  // pagina publica
  const pub = await browser.newContext({ baseURL: `http://127.0.0.1:${new URL(page.url()).port}`, viewport: { width: 1024, height: 900 }, locale: 'es-CO' }); const pp = await pub.newPage();
  log('PASO|/acerca-de publica en el origen del admin (la foto vive en su base)');
  await pub.close();
  const aboutPage = await (await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, locale: 'es-CO' })).newPage();
  await aboutPage.goto('/acerca-de'); await aboutPage.waitForLoadState('networkidle'); await aboutPage.waitForTimeout(900);
  log(`PASO|acerca-de: figcaption=${JSON.stringify(await aboutPage.locator('figcaption').allInnerTexts())}; img alt=${JSON.stringify(await aboutPage.locator('figure img').evaluateAll((l) => l.map((i) => i.getAttribute('alt'))))}`);
  await shot(aboutPage, 'acerca-publica');
  await metrics(aboutPage, 'figure', 'ABT');
  void pp;
  }
  // ---------- D ----------
  cur = D;
  await page.goto('/solicitudes'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(700);
  const tips = page.getByRole('button', { name: /^Ayuda:/ });
  log(`PASO|InfoTips en Solicitudes: ${await tips.count()}; etiquetas=${JSON.stringify(await tips.evaluateAll((l) => l.map((e) => e.getAttribute('aria-label'))))}`);
  await page.setViewportSize({ width: 320, height: 700 });
  for (let i = 0; i < (await tips.count()); i++) {
    await tips.nth(i).scrollIntoViewIfNeeded(); await tips.nth(i).click(); await page.waitForTimeout(300);
    const note = page.getByRole('note').first(); const nb = await note.boundingBox(); const bb = await tips.nth(i).boundingBox();
    log(`TIP|${i}|boton=${JSON.stringify(bb && { w: Math.round(bb.width), h: Math.round(bb.height) })}|panel=${JSON.stringify(nb && { x: Math.round(nb.x), r: Math.round(nb.x + nb.width), y: Math.round(nb.y), b: Math.round(nb.y + nb.height) })}|dentro=${nb !== null && nb.x >= 0 && nb.x + nb.width <= 320 && nb.y >= 0 && nb.y + nb.height <= 700}|expanded=${await tips.nth(i).getAttribute('aria-expanded')}|describedby=${await tips.nth(i).getAttribute('aria-describedby')}`);
    log(`TIPTXT|${i}|${JSON.stringify(await note.innerText())}`);
    if (i === 0) { await page.screenshot({ path: `${SHOTS}/tip-320.png` }); await metrics(page, '[role=note]', 'TIP'); }
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    log(`TIP|${i}|Esc cierra=${(await page.getByRole('note').count()) === 0}|foco en boton=${await tips.nth(i).evaluate((e) => e === document.activeElement)}`);
  }
  await focusRing(page, tips.first(), 'InfoTip');
  for (const w of [640, 1024]) { await page.setViewportSize({ width: w, height: 900 }); await tips.first().scrollIntoViewIfNeeded(); await tips.first().click(); await page.waitForTimeout(300); const nb = await page.getByRole('note').first().boundingBox(); log(`TIP|${w}|panel=${JSON.stringify(nb && { x: Math.round(nb.x), r: Math.round(nb.x + nb.width) })}`); await page.screenshot({ path: `${SHOTS}/tip-${w}.png` }); await page.keyboard.press('Escape'); }
  await page.setViewportSize({ width: 320, height: 900 }); await page.waitForTimeout(300);
  log(`PASO|desborde solicitudes 320: ${await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)}; anchos > 320: ${JSON.stringify(await page.evaluate(() => Array.from(document.querySelectorAll('body *')).filter((e) => e.getBoundingClientRect().right > 321).slice(0, 6).map((e) => `${e.tagName}.${String(e.className).slice(0, 50)}|${Math.round(e.getBoundingClientRect().right)}`)))}`);
  // sintomas: zona horaria
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  log(`PASO|pestanas: ${JSON.stringify(await page.getByRole('tab').allTextContents())}`);
  await page.getByRole('tab', { name: 'Parámetros', exact: true }).click(); await page.waitForTimeout(600);
  log(`PASO|botones parametros: ${JSON.stringify((await page.getByRole('button').allInnerTexts()).slice(0, 25))}`);
  const add = page.getByRole('button', { name: /Nuevo|Agregar|Añadir|Registrar|Crear/i }).first();
  if ((await add.count()) > 0) { await add.click(); await page.waitForTimeout(600); }
  const cat = page.getByLabel('Categoría'); log(`PASO|categoria: ${await cat.count()}`);
  if ((await cat.count()) > 0) { await cat.selectOption('SYMPTOM').catch(async () => cat.selectOption({ label: 'Síntoma' })); await page.waitForTimeout(500); }
  const tz = page.getByRole('combobox', { name: /Zona horaria/ });
  log(`PASO|selector de zona: ${await tz.count()}`);
  if ((await tz.count()) > 0) {
    await tz.scrollIntoViewIfNeeded(); await tz.click(); await tz.fill('lon'); await page.waitForTimeout(400);
    log(`PASO|opciones tras 'lon': ${JSON.stringify((await page.getByRole('listbox', { name: /Zona horaria/ }).getByRole('option').allInnerTexts()).slice(0, 6))}`);
    await shot(page, 'zona-abierta'); await metrics(page, '[aria-label^="Zona horaria"][role=listbox]', 'TZ'); await metrics(page, 'div:has(> #' + (await tz.getAttribute('id')) + ')', 'TZF');
    const lb = page.getByRole('listbox', { name: /Zona horaria/ }); const r = await lb.boundingBox(); log(`PASO|listbox a 1024: ${JSON.stringify(r)}`);
    await page.setViewportSize({ width: 320, height: 800 }); await tz.scrollIntoViewIfNeeded(); await tz.click(); await tz.fill('b'); await page.waitForTimeout(300); const r2 = await page.getByRole('listbox', { name: /Zona horaria/ }).boundingBox(); log(`PASO|listbox a 320: ${JSON.stringify(r2)} dentro=${r2 !== null && r2.x >= 0 && r2.x + r2.width <= 320}`);
    await page.screenshot({ path: `${SHOTS}/zona-320.png` }); await page.keyboard.press('Escape'); await focusRing(page, tz, 'zona horaria');
  }
  // indicativo: Mi cuenta
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  const cc = page.getByRole('combobox', { name: /País o región/ }); log(`PASO|selector de pais: ${await cc.count()}`);
  const ccBtn = page.getByRole('button', { name: 'Mostrar países' });
  if ((await ccBtn.count()) > 0) { await ccBtn.first().scrollIntoViewIfNeeded(); await ccBtn.first().click(); await page.waitForTimeout(500); }
  const groups = await page.locator('[aria-label="Países"][role=listbox] [role=group]').evaluateAll((l) => l.map((g) => `${g.getAttribute('aria-labelledby')}:${(g.textContent ?? '').slice(0, 60)}`));
  log(`PASO|grupos del listbox: ${JSON.stringify(groups)}`);
  log(`PASO|primeras opciones: ${JSON.stringify((await page.getByRole('listbox', { name: 'Países' }).getByRole('option').allInnerTexts()).slice(0, 5))}; total=${await page.getByRole('listbox', { name: 'Países' }).getByRole('option').count()}; 'Otro país'=${await page.getByText(/Otro país/).count()}`);
  await shot(page, 'indicativo-abierto'); await metrics(page, '[aria-label="Países"][role=listbox]', 'CC');
  await focusRing(page, cc, 'combobox pais');
  await page.setViewportSize({ width: 320, height: 800 }); await page.waitForTimeout(300); await cc.scrollIntoViewIfNeeded(); await cc.focus(); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500);
  const lb2 = await page.locator('[aria-label="Países"][role=listbox]').first().boundingBox(); log(`PASO|listbox pais 320: ${JSON.stringify(lb2)} dentro=${lb2 !== null && lb2.x >= 0 && lb2.x + lb2.width <= 320}`);
  await page.screenshot({ path: `${SHOTS}/indicativo-320.png` });
  log(`## Errores consola: ${s.errs.length}`); for (const e of s.errs.slice(0, 8)) log(`ERR|${e.slice(0, 180)}`);
} catch (e) { log(`FALLO|${String((e as Error).stack).slice(0, 600)}`); } finally {
  await browser.close(); await sim.stop?.(); await asim.stop?.();
  writeFileSync('claude/evidencia-020-C/resultado.txt', C.join('\n') + '\n'); writeFileSync('claude/evidencia-020-D/resultado.txt', D.join('\n') + '\n');
}
process.exit(0);
