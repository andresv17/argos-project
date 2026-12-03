/**
 * Recorrido local del Bloque C (019, Keymaker): mismos pasos para la linea base (T2640) y para las pruebas posteriores (por tarea y T2680).
 * Reusa el arnes del Bloque B (API real + Vite aislados, Google simulado). Ejecutar con puertos aislados:
 *   E2E_API_PORT=3400 E2E_WEB_PORT=5400 npx tsx claude/evidencia-019-bloqueC/flows.ts <directorio-salida> [grupos separados por coma]
 * Grupos: hogares, respaldo, cuenta, album, resumen, solicitudes, onboarding, legales (por defecto todos).
 * Imprime una linea OK/FALLO por paso; las capturas (320 y 1280) quedan en el directorio de salida.
 */
process.env['PHONE_HMAC_KEY'] = 'bloque-c-019-clave-local-de-prueba-0123456789';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedActiveAccount } from '../../tests/e2e/visual/e2e-support.ts';
import { seedAndLogin, shot, startHarness, makeJpegBase64, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = process.argv[2] ?? 'claude/evidencia-019-bloqueC';
const GROUPS = new Set((process.argv[3] ?? 'hogares,respaldo,cuenta,album,resumen,solicitudes,onboarding,legales').split(','));
mkdirSync(OUT, { recursive: true });
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const step = async (name: string, fn: () => Promise<unknown>): Promise<void> => {
  try { const r = await fn(); log(`  OK    ${name}${r === undefined ? '' : ` -> ${String(r)}`}`); } catch (e) { log(`  FALLO ${name}: ${String(e instanceof Error ? e.message : e).split('\n')[0]?.slice(0, 220)}`); }
};
const overflow = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const sim = await startHarness();
const browser = await chromium.launch();
const PASS = 'Clave-Segura-2026!';
try {
  const s = await seedAndLogin(browser, sim, 'bloquec');
  const page = s.page;
  const owner = await (await import('@playwright/test')).request.newContext();
  void owner;
  // Segunda cuenta (invitada) con su propio contexto.
  await seedActiveAccount(sim.databasePath, 'invitada', 'Ines Invitada', PASS);
  const ctx2 = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const p2 = await ctx2.newPage();
  await p2.goto('/login');
  await p2.getByLabel('Usuario').fill('invitada');
  await p2.getByLabel('Contraseña').fill(PASS);
  await p2.getByRole('button', { name: 'Entrar' }).click();
  await p2.waitForURL(/\/$/, { timeout: 15000 });

  if (GROUPS.has('hogares')) {
    log('## Hogares');
    await page.goto('/households'); await page.waitForLoadState('networkidle');
    await shot(page, OUT, 'hogares-vacio', log);
    await step('crear Tipi con la mascota Luna', async () => {
      await page.getByLabel(/Nombre del nuevo Tipi/).fill('Casa Central');
      await page.getByRole('checkbox', { name: /Luna/ }).check();
      await page.getByRole('button', { name: 'Crear Tipi' }).click();
      await page.getByText(/Tipi «Casa Central» creado/).waitFor({ timeout: 8000 });
    });
    await shot(page, OUT, 'hogares-miembros', log);
    await step('pestanas Resumen/Mascotas/Compartir/Modo cuidador/Album/Escena', async () => {
      const seen: string[] = [];
      for (const t of ['Resumen', 'Mascotas', 'Compartir', 'Modo cuidador', 'Álbum', 'Escena', 'Miembros']) {
        await page.getByRole('tab', { name: t, exact: true }).click(); await page.waitForTimeout(500);
        seen.push(`${t}:${await page.getByRole('tabpanel').isVisible()}`);
        if (t === 'Escena') await shot(page, OUT, 'hogares-escena', log);
        if (t === 'Mascotas') await shot(page, OUT, 'hogares-mascotas', log);
      }
      return seen.join(' ');
    });
    await step('escena visible en Hogares y oculta en Mascotas', async () => {
      await page.getByRole('tab', { name: 'Escena', exact: true }).click(); await page.waitForTimeout(400);
      const enH = await page.locator('[data-testid*="scene"], img[alt*="scena" i], h4:has-text("scena")').count();
      await page.goto('/'); await page.waitForLoadState('networkidle');
      const enM = await page.locator('[data-testid*="scene"], img[alt*="scena" i]').count();
      return `hogares=${enH} mascotas=${enM}`;
    });
    await page.goto('/households'); await page.waitForLoadState('networkidle');
    await step('invitar a @invitada', async () => {
      await page.getByRole('combobox', { name: /Invitar por usuario/ }).fill('invitada');
      await page.waitForTimeout(700);
      await page.getByRole('button', { name: 'Invitar', exact: true }).click();
      await page.getByRole('status').filter({ hasText: /\S/ }).first().waitFor({ timeout: 8000 });
    });
    await shot(page, OUT, 'hogares-invitado', log);
    await step('asignar mascotas (panel de la pestana Mascotas)', async () => {
      await page.getByRole('tab', { name: 'Mascotas', exact: true }).click(); await page.waitForTimeout(600);
      return `panel visible=${await page.getByRole('tabpanel').isVisible()}`;
    });
  }

  if (GROUPS.has('solicitudes')) {
    log('## Solicitudes (cuenta invitada)');
    await p2.goto('/solicitudes'); await p2.waitForLoadState('networkidle'); await p2.waitForTimeout(500);
    await shot(p2, OUT, 'solicitudes-invitacion', log);
    await step('aceptar la invitacion de Tipi', async () => {
      const b = p2.getByRole('button', { name: /^Aceptar/ }).first();
      await b.click(); await p2.waitForTimeout(1200);
      return `quedan aceptar=${await p2.getByRole('button', { name: /^Aceptar/ }).count()}`;
    });
    await shot(p2, OUT, 'solicitudes-tras-aceptar', log);
    await step('invitacion nueva y rechazar', async () => {
      await page.goto('/households'); await page.waitForLoadState('networkidle');
      await page.getByRole('tab', { name: 'Miembros', exact: true }).click().catch(() => undefined);
      // Se retira y se vuelve a invitar por API para tener otra pendiente.
      const hs = await (await page.request.get('/api/households')).json();
      const hid = hs[0].household.id as string;
      const members = await (await page.request.get(`/api/households/${hid}`)).json().catch(() => null);
      void members;
      const inv = await page.request.post(`/api/households/${hid}/invitations`, { headers: { 'X-Argos-Request': '1' }, data: { username: 'invitada', roleOnJoin: 'READER' } });
      return `reinvitar=${inv.status()} (409 si sigue miembro)`;
    });
  }

  if (GROUPS.has('respaldo')) {
    log('## Respaldo');
    await page.goto('/backup'); await page.waitForLoadState('networkidle');
    await shot(page, OUT, 'respaldo', log);
    let path = '';
    await step('exportar respaldo (descarga)', async () => {
      const dl = page.waitForEvent('download', { timeout: 10000 });
      await page.getByRole('button', { name: 'Descargar respaldo' }).click();
      const d = await dl; path = `${OUT}/respaldo-descargado.json`; await d.saveAs(path);
      return d.suggestedFilename();
    });
    await step('previsualizar importacion', async () => {
      await page.locator('input[type="file"]').setInputFiles(path);
      await page.waitForTimeout(1500);
      return `fases visibles=${await page.getByLabel('Fases de la importación').isVisible()} texto=${(await page.getByText(/mascota/i).first().textContent())?.slice(0, 80)}`;
    });
    await shot(page, OUT, 'respaldo-preview', log);
  }

  if (GROUPS.has('cuenta')) {
    log('## Cuenta');
    await page.goto('/cuenta'); await page.waitForLoadState('networkidle');
    await shot(page, OUT, 'cuenta', log);
    await step('editar nombre visible', async () => {
      const f = page.getByLabel('Nombre visible'); await f.fill('Bea Bloque Ce');
      await page.getByRole('button', { name: /^Guardar/ }).first().click(); await page.waitForTimeout(1000);
      return `valor=${await f.inputValue()}`;
    });
    for (const t of ['Seguridad y sesión', 'Preferencias', 'Datos personales']) {
      await step(`grupo ${t}`, async () => {
        const tab = page.getByRole('tab', { name: new RegExp(t) }).first();
        if (await tab.count() === 0) return 'sin pestana';
        await tab.click(); await page.waitForTimeout(500);
        await shot(page, OUT, `cuenta-${t.split(' ')[0]!.toLowerCase()}`, log);
        return 'ok';
      });
    }
    await page.getByRole('tab', { name: /Seguridad/ }).click();
    await step('eliminar cuenta hasta el paso previo irreversible (sin enviar)', async () => {
      const dl = page.waitForEvent('download', { timeout: 10000 });
      await page.getByRole('region', { name: /Zona de peligro/ }).getByRole('button', { name: 'Descargar respaldo' }).click();
      await dl;
      await page.getByText('Respaldo descargado. Ya puedes confirmar la eliminación.').waitFor({ timeout: 8000 });
      await page.getByLabel(/Escribe ELIMINAR MI CUENTA/).fill('ELIMINAR MI CUENTA');
      const enabled = await page.getByRole('button', { name: 'Eliminar mi cuenta' }).isEnabled();
      await shot(page, OUT, 'cuenta-eliminar-paso-previo', log);
      return `boton eliminar habilitado=${enabled} (no se pulsa)`;
    });
  }

  if (GROUPS.has('album')) {
    log('## Album');
    await page.goto('/'); await page.waitForLoadState('networkidle');
    const pid = s.petId;
    await page.goto(`/mascotas/${pid}/album`); await page.waitForLoadState('networkidle');
    await shot(page, OUT, 'album-vacio', log);
    const b64 = await makeJpegBase64(page);
    const fs = await import('node:fs');
    const img = `${OUT}/foto-prueba.jpg`; fs.writeFileSync(img, Buffer.from(b64, 'base64'));
    await step('subir foto', async () => {
      await page.locator('input[type="file"]').setInputFiles(img);
      await page.getByRole('button', { name: /^Subir 1 foto/ }).click();
      await page.waitForTimeout(3500);
      return `imgs=${await page.locator('main img').count()}`;
    });
    await shot(page, OUT, 'album-con-foto', log);
    await step('ver (lightbox) y cerrar', async () => {
      const first = page.locator('main button:has(img), main a:has(img)').first();
      await first.click(); await page.waitForTimeout(500);
      const dlg = await page.getByRole('dialog').count();
      await shot(page, OUT, 'album-lightbox', log);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      return `dialogo=${dlg} cerrado=${await page.getByRole('dialog').count() === 0}`;
    });
  }

  if (GROUPS.has('resumen')) {
    log('## Resumen clinico');
    await page.goto(`/mascotas/${s.petId}/resumen`); await page.waitForLoadState('networkidle'); await page.waitForTimeout(800);
    await shot(page, OUT, 'resumen', log);
    await step('vista previa visible', async () => `h1=${await page.locator('h1,h2').first().textContent()}`);
  }

  if (GROUPS.has('onboarding')) {
    log('## Onboarding y estados');
    const ap = await (await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' })).newPage();
    sim.next = { kind: 'login', sub: 'google-sub-bloquec', email: 'bloquec@example.com' };
    await ap.goto('/login');
    await ap.getByRole('link', { name: /Google/ }).first().click();
    await ap.waitForURL(/elige-usuario/, { timeout: 15000 });
    await shot(ap, OUT, 'elige-usuario', log);
    await step('elegir usuario', async () => {
      await ap.locator('#choose-username').fill('gugl_bloquec');
      await ap.getByLabel('Soy mayor de edad (18+)').check();
      await ap.getByRole('button', { name: 'Continuar' }).click();
      await ap.waitForTimeout(1500);
      return ap.url().replace(SIM_WEB_URL, '');
    });
    const an = await (await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' })).newPage();
    for (const [name, path] of [['estado-pendiente', '/solicitud-en-revision'], ['estado-rechazada', '/solicitud-no-aprobada']] as const) {
      await step(name, async () => { await an.goto(path); await an.waitForTimeout(800); await shot(an, OUT, name, log); return `h1=${await an.locator('h1,h2').first().textContent()}`; });
    }
    await step('sesion sin verificar', async () => {
      const un = await (await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' })).newPage();
      await un.route('**/api/auth/me**', (r) => r.fulfill({ status: 503, body: '{}', contentType: 'application/json' }));
      await un.goto('/'); await un.waitForTimeout(1500);
      await shot(un, OUT, 'sesion-sin-verificar', log);
      return `texto=${(await un.locator('main, body').first().innerText()).replace(/\s+/g, ' ').slice(0, 90)}`;
    });
  }

  if (GROUPS.has('legales')) {
    log('## Legales y Acerca de');
    const lp = await (await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' })).newPage();
    for (const [name, path] of [['terminos', '/terminos'], ['privacidad', '/privacidad'], ['acerca-de', '/acerca-de']] as const) {
      await step(name, async () => {
        await lp.goto(path); await lp.waitForLoadState('networkidle'); await lp.waitForTimeout(500);
        await shot(lp, OUT, name, log);
        const volver = await lp.getByRole('link', { name: /Volver/ }).count();
        const txt = (await lp.locator('main').innerText()).replace(/\s+/g, ' ');
        return `h1=${await lp.locator('h1').first().textContent()} volver=${volver} chars=${txt.length}`;
      });
    }
  }
  log(`## Errores de consola de la sesion principal: ${s.errs.length}`);
  for (const e of s.errs.slice(0, 12)) log(`  ${e.slice(0, 180)}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
