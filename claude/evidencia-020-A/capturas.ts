/**
 * T2710 (020, Keymaker): linea base del bloque A. Ejecutar:
 * E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-020-A/capturas.ts
 * Harness aislado (user sim 3500/5500), SQLite temporal, dos cuentas sembradas (duena y miembro). Sin internet, sin secretos. Sin codigo de producto tocado.
 */
import { writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, makeJpegBase64, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';
import { seedActiveAccount, createPetViaApi } from '../../tests/e2e/visual/e2e-support.ts';

const OUT = 'claude/evidencia-020-A';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const WIDTHS = [320, 640, 1024];
const H = { 'X-Argos-Request': '1' };
const shot = async (p: Page, name: string, screen: string): Promise<void> => {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(350);
    const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await p.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    log(`CAP|${name}-${w}.png|${w}|${screen}|overflowX=${o}`);
  }
  await p.setViewportSize({ width: 1024, height: 900 });
};
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duena020');
  const page = s.page;
  await page.setViewportSize({ width: 1024, height: 900 });
  const r = await s.ctx.request.post('/api/households', { headers: H, data: { name: 'Casa Base A' } });
  const hb = (await r.json()) as any; const hid: string = hb.household?.id ?? hb.id;
  await s.ctx.request.put(`/api/pets/${s.petId}/assignments/${hid}`, { headers: H });
  // segunda mascota propia, sin Tipi, para el riel con varias
  await createPetViaApi(s.ctx.request, 'Nube', 'FELINE');
  // foto del hogar (JPEG real)
  const b64 = await makeJpegBase64(page);
  const put = await page.evaluate(async ({ id, data }) => {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const x = await fetch(`/api/households/${id}/photo`, { method: 'PUT', headers: { 'X-Argos-Request': '1', 'Content-Type': 'image/jpeg' }, body: new Blob([bin], { type: 'image/jpeg' }) });
    return `${x.status} ${await x.text()}`;
  }, { id: hid, data: b64 });
  log(`PASO|PUT /api/households/<id>/photo -> ${put.slice(0, 160)}`);

  // 1. riel con +
  await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
  await shot(page, 'riel-mas-cerrado', 'Mis mascotas: riel con + (formulario cerrado)');
  const plus = page.getByRole('button', { name: 'Nueva mascota' });
  log(`PASO|boton + aria-expanded antes=${await plus.getAttribute('aria-expanded')}`);
  await plus.click(); await page.waitForTimeout(500);
  log(`PASO|tras 1er clic: aria-expanded=${await plus.getAttribute('aria-expanded')}; formulario visible=${await page.getByRole('heading', { name: 'Nueva mascota' }).count()}`);
  await shot(page, 'riel-mas-abierto', 'Mis mascotas: tras clic en + (formulario de alta abierto)');
  await plus.click().catch(() => log('PASO|2do clic en + no posible')); await page.waitForTimeout(500);
  log(`PASO|tras 2do clic en +: formulario visible=${await page.getByRole('heading', { name: 'Nueva mascota' }).count()} (T2711 espera que cierre)`);
  await shot(page, 'riel-mas-segundo-clic', 'Mis mascotas: tras 2do clic en + (estado actual)');

  // 2. segunda cuenta, invitada y aceptada
  await seedActiveAccount(sim.databasePath, 'miembro020', 'Mia Miembro', 'Clave-Segura-2026!');
  const mctx = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1024, height: 900 }, locale: 'es-CO' });
  const mp = await mctx.newPage();
  mp.on('console', (m) => { if (m.type() === 'error') s.errs.push(`miembro ${mp.url()} :: ${m.text()}`); });
  await mp.goto('/login');
  await mp.getByLabel('Usuario').fill('miembro020'); await mp.getByLabel('Contraseña').fill('Clave-Segura-2026!');
  await mp.getByRole('button', { name: 'Entrar' }).click(); await mp.waitForURL(/\/$/, { timeout: 15000 });
  const inv = await s.ctx.request.post(`/api/households/${hid}/invitations`, { headers: H, data: { username: 'miembro020', roleOnJoin: 'ADMIN' } });
  log(`PASO|invitar miembro020 como ADMIN -> ${inv.status()}`);
  const acc = await mctx.request.post(`/api/invitations/${hid}/accept`, { headers: H });
  log(`PASO|miembro020 acepta -> ${acc.status()}`);

  // 3. Tipis (duena): burbuja Dueno y foto del hogar
  await page.goto('/households'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(900);
  await shot(page, 'tipis-duena-burbuja-dueno', 'Tipis (duena): burbuja Dueno en miembros y mascotas');
  const verFoto = page.getByRole('button', { name: /Ver foto/ });
  log(`PASO|Tipis duena: botones «Ver foto» visibles=${await verFoto.count()}`);
  // Hogares: pestanas
  const tabs = await page.getByRole('tab').allTextContents(); log(`PASO|pestañas en Tipis: ${tabs.join(' | ')}`);
  for (const t of ['Escena', 'Foto']) {
    const tab = page.getByRole('tab', { name: t, exact: false }).first();
    if ((await tab.count()) === 0) { log(`NOTA|no hay pestaña «${t}»`); continue; }
    await tab.click(); await page.waitForTimeout(900);
    await shot(page, `tipis-duena-${t.toLowerCase()}`, `Tipis (duena) > ${t}`);
    const vf = page.getByRole('button', { name: /Ver foto/ }).first();
    if ((await vf.count()) > 0) {
      const reqs: string[] = [];
      const on = (rq: any) => { if (/photo/.test(rq.url())) reqs.push(`${rq.method()} ${new URL(rq.url()).pathname}`); };
      const onr = async (rs: any) => { if (/photo/.test(rs.url())) reqs.push(`  -> ${rs.status()} ${new URL(rs.url()).pathname}`); };
      page.on('request', on); page.on('response', onr);
      await vf.click(); await page.waitForTimeout(1500);
      page.off('request', on); page.off('response', onr);
      log(`PASO|clic «Ver foto del hogar»: red ${JSON.stringify(reqs)}; miniatura img=${await page.getByRole('img', { name: /Miniatura de la foto del hogar/ }).count()}; alert=${await page.getByRole('alert').allTextContents()}`);
      await shot(page, 'foto-hogar-tras-ver-foto', 'Tipis > Escena: tras clic en «Ver foto»');
    }
  }
  // Escena: estado
  await page.getByRole('tab', { name: 'Escena', exact: true }).first().click().catch(() => undefined); await page.waitForTimeout(700);
  await shot(page, 'escena-hogares', 'Tipis > Escena (estado actual del driver local)');
  log(`PASO|escena: botones=${JSON.stringify(await page.getByRole('region', { name: 'Mi Tipi' }).getByRole('button').allTextContents())}`);

  // 4. Aviso «Ficha de XXXX en Mis mascotas» (miembro ADMIN no es titular; el titular ve el enlace). Duena en Tipi ajeno: usar miembro como dueña de otra mascota.
  const mpet = await createPetViaApi(mctx.request, 'Rocco', 'CANINE');
  log(`PASO|miembro020 crea mascota propia Rocco ${mpet.slice(0, 8)}… y la asigna a Casa Base A`);
  const asg = await mctx.request.put(`/api/pets/${mpet}/assignments/${hid}`, { headers: H }); log(`PASO|asignar -> ${asg.status()}`);
  // titular (duena) en su propio Tipi: consulta con «Gestionar en Mis mascotas»
  await page.goto('/'); await page.waitForLoadState('networkidle');
  await page.getByRole('tab', { name: 'Casa Base A', exact: true }).click(); await page.waitForTimeout(800);
  await page.getByRole('option', { name: /^Luna/ }).click().catch(() => undefined); await page.waitForTimeout(500);
  await shot(page, 'tipi-ficha-consulta-titular', 'Mascotas > Tipi Casa Base A: Luna en consulta (titular)');
  const manage = page.getByRole('button', { name: 'Gestionar en Mis mascotas' });
  log(`PASO|«Gestionar en Mis mascotas» visible=${await manage.count()}`);
  await manage.click(); await page.waitForTimeout(700);
  log(`PASO|aviso: ${JSON.stringify(await page.getByRole('status').allTextContents())}`);
  await shot(page, 'aviso-ficha-en-mis-mascotas', 'Mis mascotas: aviso «Ficha de Luna en Mis mascotas.» tras gestionar');
  for (const t of ['Compartir', 'Álbum']) { await page.getByRole('tab', { name: t, exact: true }).click(); await page.waitForTimeout(500);
    log(`PASO|tras cambiar a «${t}»: avisos=${JSON.stringify(await page.getByRole('status').allTextContents())}`); }
  await shot(page, 'aviso-persiste-tras-cambiar-pestana', 'Mis mascotas > Álbum: el aviso tras cambiar de pestaña (estado actual)');
  await page.getByRole('option', { name: /^Nube/ }).click().catch(() => undefined); await page.waitForTimeout(500);
  log(`PASO|tras cambiar a mascota Nube: avisos=${JSON.stringify(await page.getByRole('status').allTextContents())}`);
  await shot(page, 'aviso-persiste-tras-cambiar-mascota', 'Mis mascotas > Nube: el aviso tras cambiar de mascota (estado actual)');

  // 5. Tipi ajeno (miembro): Dueno, Estado de vacunacion y alertas, sobre Luna (de la duena)
  await mp.goto('/'); await mp.waitForLoadState('networkidle');
  await mp.getByRole('tab', { name: 'Casa Base A', exact: true }).click(); await mp.waitForTimeout(800);
  await mp.getByRole('option', { name: /^Luna/ }).click().catch(() => undefined); await mp.waitForTimeout(800);
  await shot(mp, 'tipi-ajeno-luna-consulta', 'Cuenta miembro020 > Tipi ajeno: Luna (dueña otra cuenta)');
  log(`PASO|miembro: «Estado de vacunación» visible=${await mp.getByText('Estado de vacunación').count()}; «Dueño:»=${JSON.stringify(await mp.getByText(/Dueño:/).allTextContents())}`);
  const ad = await mp.getByRole('region').allTextContents(); log(`PASO|miembro: regiones=${ad.length}`);
  await mp.goto('/households'); await mp.waitForLoadState('networkidle'); await mp.waitForTimeout(900);
  await shot(mp, 'tipis-miembro-burbuja-dueno', 'Cuenta miembro020 > Tipis: burbuja Dueno (Tipi ajeno)');
  log(`## Errores de consola/pagina: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 20)) log(`ERR|${e.slice(0, 220)}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
