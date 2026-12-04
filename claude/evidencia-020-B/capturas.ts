/**
 * T2750/T2757 (020, Keymaker): linea base y barrido final del bloque B. Uso:
 * E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-B/capturas.ts base|final
 * Harness aislado (user sim 3800/5800), SQLite temporal. Ficha, Compartir (QR), pestana QR (final), /e/:token con y sin foto, badge y vista previa.
 */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';
import { createPetViaApi } from '../../tests/e2e/visual/e2e-support.ts';
import { EMERGENCY_NOTICE_VERSION } from '../../src/presentation/web/emergency-texts.ts';

const MODE = process.argv[2] === 'final' ? 'final' : 'base';
const OUT = `claude/evidencia-020-B/${MODE}`;
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const WIDTHS = [320, 640, 1024];
const H = { 'X-Argos-Request': '1' };
const shot = async (p: Page, name: string, screen: string): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(300);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    log(`CAP|${name}-${w}.png|${w}|${screen}|overflowX=${o}`);
  }
};
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenab020');
  const page = s.page;
  await page.setViewportSize({ width: 1024, height: 900 });
  // segunda mascota SIN foto con ficha activa
  const bareId = await createPetViaApi(s.ctx.request, 'Sin Foto', 'CANINE');
  await s.ctx.request.put(`/api/pets/${bareId}/critical-allergies`, { headers: H, data: { criticalAllergies: ['Polen'] } });
  const act = await s.ctx.request.post(`/api/pets/${bareId}/emergency-card/activate`, { headers: H, data: { consentAccepted: true, noticeVersion: EMERGENCY_NOTICE_VERSION, showMyPhone: true } });
  log(`PASO|activar ficha sin foto: ${act.status()}`);
  const bareUrl = `/e/${String(((await act.json()) as { url?: string }).url ?? '').split('/e/')[1] ?? ''}`;
  const anon = await browser.newContext({ baseURL: SIM_WEB_URL, locale: 'es-CO' }); const ap = await anon.newPage();
  const aerrs: string[] = []; ap.on('console', (m) => { if (m.type() === 'error') aerrs.push(m.text().slice(0, 160)); });
  await ap.goto(s.emergencyUrl); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(500);
  await shot(ap, 'publica-con-foto', 'Ficha publica /e/:token de mascota con foto de perfil');
  log(`PASO|publica-con-foto: <img> en la pagina = ${await ap.locator('img').count()}; carga real (naturalWidth) = ${await ap.locator('img').first().evaluate((i) => (i as HTMLImageElement).naturalWidth).catch(() => -1)}`);
  await ap.goto(bareUrl); await ap.waitForLoadState('networkidle'); await ap.waitForTimeout(500);
  await shot(ap, 'publica-sin-foto', 'Ficha publica /e/:token de mascota sin foto');
  log(`PASO|publica-sin-foto: <img> en la pagina = ${await ap.locator('img').count()}`);
  await anon.close();
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  const tabs = await page.getByRole('tab').allTextContents();
  log(`PASO|pestanas: ${JSON.stringify(tabs)}`);
  await page.getByRole('tab', { name: 'Resumen', exact: true }).first().click().catch(() => undefined); await page.waitForTimeout(400);
  const badge = await page.evaluate(() => Array.from(document.querySelectorAll('span,div,p')).map((e) => (e.textContent ?? '').trim()).filter((t) => /^(Perfil activo|Emergencia activa|En memoria)$/.test(t)));
  log(`PASO|badge del hero: ${JSON.stringify(badge)}`);
  await shot(page, 'ficha-resumen', 'Ficha de mascota (badge del hero)');
  const prev = page.getByRole('link', { name: /Vista previa/i }).or(page.getByRole('button', { name: /Vista previa/i }));
  log(`PASO|vista previa del resumen: ${await prev.count()} control(es); texto=${JSON.stringify(await prev.allTextContents())}`);
  for (const t of ['Compartir', 'QR']) {
    const tab = page.getByRole('tab', { name: t, exact: true });
    if ((await tab.count()) > 0) { await tab.click(); await page.waitForTimeout(500); await shot(page, `ficha-${t.toLowerCase()}`, `Pestana ${t}`);
      if (t === 'Compartir') log(`PASO|aviso literal de Compartir: ${await page.getByText('Si quieres compartir la información de varias de tus mascotas, puedes hacerlo desde tu tipi.').count()}`);
      if (t === 'QR') log(`PASO|aviso de privacidad de la pestana QR: ${await page.getByText(/muestra la foto principal de tu mascota/).count()}; panel QR en Compartir: ${await page.getByRole('tab', { name: 'Compartir', exact: true }).count()}`); }
    else log(`PASO|pestana ${t}: no existe`);
  }
  log(`## Errores de consola/pagina: ${s.errs.length + aerrs.length}`);
  for (const e of [...s.errs, ...aerrs].slice(0, 20)) log(`ERR|${e.slice(0, 220)}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
