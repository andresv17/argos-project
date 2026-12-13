/** T2759 (020, Sati): capturas y medidas WCAG del bloque B. Uso: E2E_API_PORT=3900 E2E_WEB_PORT=5900 npx tsx claude/evidencia-020-B/sati/capturas-sati.ts (harness 4000/6000 aislado). */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../../evidencia-019-bloqueB-baseline/lib.ts';
import { createPetViaApi } from '../../../tests/e2e/visual/e2e-support.ts';
import { EMERGENCY_NOTICE_VERSION } from '../../../src/presentation/web/emergency-texts.ts';

const OUT = 'claude/evidencia-020-B/sati';
const res: string[] = []; const log = (s: string): void => { res.push(s); console.log(s); };
const H = { 'X-Argos-Request': '1' };
const WIDTHS = [320, 640, 1024];
const shot = async (p: Page, name: string): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(300);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true }); log(`CAP|${name}-${w}.png|overflowX=${o}`);
  }
};
/** Medidas: contraste de cada texto visible dentro de `sel`, y alto/ancho de controles. */
const measure = async (p: Page, sel: string, tag: string): Promise<void> => {
  await p.evaluate('window.__name = window.__name || ((f) => f)');
  const r = await p.evaluate((s) => {
    const lum = (c: number[]): number => { const f = (v: number): number => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!); };
    const parse = (v: string): number[] | null => { const m = v.match(/rgba?\(([^)]+)\)/); if (!m) return null; const a = m[1]!.split(/[ ,/]+/).map(Number); return a.length > 3 && a[3] === 0 ? null : a; };
    const bg = (e: Element | null): number[] => { while (e) { const c = parse(getComputedStyle(e).backgroundColor); if (c && (c[3] ?? 1) > 0.9) return c; e = e.parentElement; } return [255, 255, 255]; };
    const out: string[] = [];
    document.querySelectorAll(s).forEach((root) => {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const seen = new Set<Element>();
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const el = n.parentElement; if (!el || seen.has(el) || !(n.textContent ?? '').trim()) continue; seen.add(el);
        const rect = el.getBoundingClientRect(); if (rect.width === 0) continue;
        const fg = parse(getComputedStyle(el).color); if (!fg) continue; const b = bg(el);
        const l1 = lum(fg), l2 = lum(b); const cr = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        out.push(`TXT|${(n.textContent ?? '').trim().slice(0, 40)}|${getComputedStyle(el).fontSize}|${cr.toFixed(2)}`);
      }
      root.querySelectorAll('button,a,[role=tab],input,select,textarea').forEach((c) => { const r2 = c.getBoundingClientRect(); if (r2.width > 0) out.push(`CTL|${(c.textContent ?? c.getAttribute('aria-label') ?? '').trim().slice(0, 30)}|${Math.round(r2.width)}x${Math.round(r2.height)}`); });
    });
    return out;
  }, sel);
  for (const l of r) log(`${tag}|${l}`);
};
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenasati20');
  const page = s.page;
  // Memoria: tercera mascota fallecida
  const memId = await createPetViaApi(s.ctx.request, 'Recuerdo', 'CANINE');
  const pr = await s.ctx.request.patch(`/api/pets/${memId}`, { headers: { ...H, 'If-Match': '"1"' }, data: { lifeStatus: 'DECEASED', deceasedAt: '2026-06-10' } });
  log(`PASO|marcar fallecida: ${pr.status()} ${(await pr.text()).slice(0, 200)}`);
  // Perfil activo: mascota con ficha apagada
  const offId = await createPetViaApi(s.ctx.request, 'Sin Ficha', 'FELINE'); log(`PASO|mascota sin ficha: ${offId.slice(0, 6)}`);
  // sin foto con ficha activa
  const bareId = await createPetViaApi(s.ctx.request, 'Sin Foto', 'CANINE');
  await s.ctx.request.put(`/api/pets/${bareId}/critical-allergies`, { headers: H, data: { criticalAllergies: ['Polen'] } });
  const act = await s.ctx.request.post(`/api/pets/${bareId}/emergency-card/activate`, { headers: H, data: { consentAccepted: true, noticeVersion: EMERGENCY_NOTICE_VERSION, showMyPhone: true } });
  const bareUrl = `/e/${String(((await act.json()) as { url?: string }).url ?? '').split('/e/')[1] ?? ''}`;
  // publica
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, locale: 'es-CO' }); const ap = await anon.newPage();
  for (const [n, u] of [['publica-con-foto', s.emergencyUrl], ['publica-sin-foto', bareUrl]] as const) {
    await ap.goto(u); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(500);
    await shot(ap, n);
    log(`PASO|${n}: img=${await ap.locator('img').count()}; alt=${JSON.stringify(await ap.locator('img').evaluateAll((l) => l.map((i) => i.getAttribute('alt'))))}`);
    await ap.setViewportSize({ width: 1024, height: 900 });
    log(`PASO|${n}: texto visible=${JSON.stringify((await ap.locator('main').innerText().catch(async () => ap.locator('body').innerText())).slice(0, 700))}`);
    await measure(ap, 'body', `W-${n}`);
  }
  await anon.close();
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  const pick = async (name: string): Promise<void> => {
    await page.goto('/'); await page.waitForLoadState('networkidle');
    const opt = page.getByRole('option', { name: new RegExp(name) }).first();
    if ((await opt.count()) > 0) await opt.click(); else await page.getByText(name, { exact: false }).first().click();
    await page.waitForTimeout(700);
  };
  const badgeOf = async (): Promise<string> => (await page.getByTestId('pet-hero-status').first().textContent().catch(() => null)) ?? 'n/a';
  for (const [nm, tag] of [['Luna', 'emergencia'], ['Sin Ficha', 'perfil'], ['Recuerdo', 'memoria']] as const) {
    await pick(nm); log(`PASO|badge ${tag} (${nm}): ${await badgeOf()}`);
    await shot(page, `badge-${tag}`);
    await measure(page, '[data-testid=pet-hero-status]', `B-${tag}`);
  }
  await pick('Luna');
  log(`PASO|orden pestanas: ${JSON.stringify(await page.getByRole('tab').allTextContents())}`);
  // Compartir
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.getByRole('tab', { name: 'Compartir', exact: true }).click(); await page.waitForTimeout(500);
  log(`PASO|botones Compartir: ${JSON.stringify(await page.getByRole('button').allTextContents())}`);
  await shot(page, 'compartir');
  await measure(page, '[role=tabpanel]', 'C');
  // vista previa
  const crear = page.getByRole('button', { name: /Crear|Nuevo|Compartir resumen|enlace/i });
  log(`PASO|candidatos formulario: ${JSON.stringify(await crear.allTextContents())}`);
    const prev = page.getByRole('button', { name: 'Ver vista previa del resumen' });
  log(`PASO|vista previa controles: ${await prev.count()}`);
  if ((await prev.count()) > 0) {
    await prev.first().scrollIntoViewIfNeeded(); await shot(page, 'vista-previa-cta');
    await prev.first().focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
    const fo = await prev.first().evaluate((e) => { const c = getComputedStyle(e); const bg = c.backgroundColor; return `bg=${bg}|color=${c.color}|outline=${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}|shadow=${c.boxShadow.slice(0, 80)}`; });
    log(`PASO|foco vista previa: ${fo}`);
    await page.screenshot({ path: `${OUT}/vista-previa-foco-1024.png`, clip: { x: 0, y: Math.max(0, ((await prev.first().boundingBox())?.y ?? 0) - 80), width: 1024, height: 200 } });
    await measure(page, '[data-testid=summary-preview-cta]', 'V');
  }
  // QR
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.getByRole('tab', { name: 'QR', exact: true }).click(); await page.waitForTimeout(600);
  await shot(page, 'qr');
  await measure(page, '[role=tabpanel]', 'Q');
  const tabs = page.getByRole('tab', { name: 'QR', exact: true }); await tabs.focus(); await page.keyboard.press('Tab'); await tabs.focus();
  log(`PASO|foco pestana QR: ${await tabs.evaluate((e) => { const c = getComputedStyle(e); return `outline=${c.outlineStyle} ${c.outlineWidth} ${c.outlineColor}|shadow=${c.boxShadow.slice(0, 90)}`; })}`);
  log(`PASO|alergias criticas en QR: ${await page.getByText(/alergia/i).count()}; en Compartir (tras volver): n/a`);
  log(`## Errores: ${s.errs.length}`); for (const e of s.errs.slice(0, 10)) log(`ERR|${e.slice(0, 200)}`);
} finally { await browser.close(); await sim.stop?.(); writeFileSync(`${OUT}/resultado.txt`, res.join('\n') + '\n'); }
process.exit(0);
