/**
 * Recorrido local del Bloque D (019, Keymaker): /admin con Google simulado (misma base que T2610). Linea base (T2660) y pruebas posteriores usan los MISMOS pasos.
 * Ejecutar (puertos aislados 3500/5500):
 *   E2E_API_PORT=3300 E2E_WEB_PORT=5300 npx tsx claude/evidencia-019-bloqueD/flows.ts <directorio-salida> [grupos separados por coma]
 * Grupos: acceso, solicitudes, perfiles, parametros, promo, sugerencias, legal, acerca. Imprime OK/FALLO por paso; capturas de viewport (no full-page) a 320 y 1280.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim } from '../../tests/e2e/admin/admin-google-sim-support.ts';

const OUT = process.argv[2] ?? 'claude/evidencia-019-bloqueD';
const GROUPS = new Set((process.argv[3] ?? 'acceso,solicitudes,perfiles,parametros,promo,sugerencias,legal,acerca').split(','));
mkdirSync(OUT, { recursive: true });
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const step = async (name: string, fn: () => Promise<unknown>): Promise<void> => {
  try { const r = await fn(); log(`  OK    ${name}${r === undefined ? '' : ` -> ${String(r)}`}`); } catch (e) { log(`  FALLO ${name}: ${String(e instanceof Error ? e.message : e).split('\n')[0]?.slice(0, 220)}`); }
};
const overflow = (p: Page): Promise<number> => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const shot = async (p: Page, name: string): Promise<void> => {
  const cur = p.viewportSize() ?? { width: 1280, height: 900 };
  for (const w of [1280, 320]) {
    await p.setViewportSize({ width: w, height: 900 });
    await p.waitForTimeout(250);
    await p.evaluate(() => window.scrollTo(0, 0));
    await p.screenshot({ path: `${OUT}/${name}-${w}.png` });
    log(`  captura ${name}-${w} overflow=${await overflow(p)}`);
  }
  await p.setViewportSize(cur);
};
const nav = (p: Page) => p.getByRole('navigation', { name: 'Secciones de administración' });

const sim = await startAdminGoogleSim();
const browser = await chromium.launch();
const consoleErrors: string[] = [];
try {
  const ctx = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`${page.url().replace(ADMIN_SIM_WEB_URL, '')} :: ${m.text().slice(0, 160)}`); });
  page.on('pageerror', (e) => consoleErrors.push(`pageerror :: ${String(e).slice(0, 160)}`));

  // Dos solicitudes pendientes reales (registro por API, sin aprobar).
  for (const [u, n] of [['pendiente1', 'Persona Pendiente Uno'], ['pendiente2', 'Persona Pendiente Dos']] as const) {
    const r = await ctx.request.post('/api/auth/register', { headers: { 'X-Argos-Request': '1' }, data: { adultDeclaration: true, username: u, displayName: n, password: 'Clave-Segura-2026!', confirmPassword: 'Clave-Segura-2026!' } });
    log(`  siembra registro ${u}: ${r.status()}`);
  }

  const login = async (): Promise<void> => {
    sim.next = { kind: 'login', sub: 'google-sub-bloque-d', email: ADMIN_EMAIL };
    await page.goto('/admin');
    await page.getByRole('link', { name: 'Entrar con Google' }).click();
    await page.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
  };

  if (GROUPS.has('acceso')) {
    log('## Acceso');
    await page.goto('/admin'); await page.waitForLoadState('networkidle');
    await shot(page, 'acceso');
    await step('pantalla de acceso solo con Google', async () => {
      const link = await page.getByRole('link', { name: 'Entrar con Google' }).count();
      const pw = await page.locator('input[type="password"]').count();
      if (link !== 1 || pw !== 0) throw new Error(`google=${link} password=${pw}`);
    });
    await step('login Google simulado -> shell', login);
  } else {
    await login();
  }
  const goTab = async (label: string): Promise<void> => { await nav(page).getByRole('link', { name: label, exact: true }).click(); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500); };
  const confirmIfAsked = async (): Promise<void> => {
    const c = page.getByRole('button', { name: /^(Confirmar|Sí)/ });
    if (await c.count()) { await c.first().click(); await page.waitForTimeout(1200); }
  };

  if (GROUPS.has('solicitudes')) {
    log('## Solicitudes y disputas');
    await goTab('Solicitudes');
    await shot(page, 'solicitudes');
    await step('listar solicitudes pendientes', async () => `aprobar=${await page.getByRole('button', { name: /Aprobar/ }).count()} rechazar=${await page.getByRole('button', { name: /Rechazar/ }).count()}`);
    await step('aprobar una solicitud', async () => {
      const before = await page.getByRole('button', { name: /Aprobar/ }).count();
      await page.getByRole('button', { name: /Aprobar/ }).first().click(); await page.waitForTimeout(800);
      await confirmIfAsked(); await page.waitForTimeout(800);
      return `antes=${before} despues=${await page.getByRole('button', { name: /Aprobar/ }).count()}`;
    });
    await step('rechazar la otra solicitud', async () => {
      await page.getByRole('button', { name: /Rechazar/ }).first().click(); await page.waitForTimeout(800);
      await confirmIfAsked(); await page.waitForTimeout(800);
      return `pendientes=${await page.getByRole('button', { name: /Aprobar/ }).count()}`;
    });
    await step('Disputas dentro de Solicitudes', async () => `encabezados disputas=${await page.getByRole('heading', { name: /Disputas/ }).count()}`);
    await shot(page, 'solicitudes-resueltas');
  }

  if (GROUPS.has('perfiles')) {
    log('## Perfiles y roles');
    await goTab('Perfiles y roles');
    await shot(page, 'perfiles');
    await step('alta de administrador de prueba', async () => {
      await page.locator('#adm-email').fill('delegado.prueba@example.com');
      await page.locator('#adm-email-confirm').fill('delegado.prueba@example.com');
      await page.locator('form[aria-labelledby="invite-heading"] button[type="submit"]').click();
      await page.waitForTimeout(1500);
      return `filas=${await page.getByRole('list', { name: 'Administradores delegados' }).locator('li').count()}`;
    });
    await shot(page, 'perfiles-alta');
    await step('baja (cancelar invitacion) del administrador de prueba', async () => {
      await page.getByRole('button', { name: /^Cancelar invitación:/ }).click(); await page.waitForTimeout(600);
      await confirmIfAsked();
      return `filas=${await page.getByRole('list', { name: 'Administradores delegados' }).locator('li').count()}`;
    });
    await shot(page, 'perfiles-baja');
  }

  if (GROUPS.has('parametros')) {
    log('## Parametros y limites');
    await goTab('Parámetros');
    await shot(page, 'parametros');
    await step('editar y guardar un parametro (tope de fotos)', async () => {
      await page.getByRole('button', { name: /Fotos del álbum/ }).click(); await page.waitForTimeout(300);
      await page.getByRole('textbox').first().fill('14');
      await page.getByRole('button', { name: 'Guardar tope de fotos' }).click();
      await page.getByRole('status').filter({ hasText: 'Tope de fotos guardado.' }).first().waitFor({ timeout: 8000 });
    });
    await step('limites de escena visibles', async () => `h3=${await page.getByRole('heading', { level: 3 }).count()} acordeones=${await page.locator('button[aria-expanded]').count()}`);
    await step('abrir un acordeon de escenas', async () => { await page.getByRole('button', { name: /Escenas con inteligencia artificial/ }).click(); await page.waitForTimeout(300); });
    await shot(page, 'parametros-guardado');
  }

  if (GROUPS.has('promo')) {
    log('## Visitas QR');
    await goTab('Visitas y QR');
    await shot(page, 'promo');
    await step('generar QR', async () => {
      await page.locator('main form button[type="submit"]').first().click(); await page.waitForTimeout(1500);
      return `descargar=${await page.getByRole('button', { name: /Descargar/ }).count()}`;
    });
    await shot(page, 'promo-qr');
  }

  if (GROUPS.has('sugerencias')) {
    log('## Sugerencias');
    await goTab('Sugerencias');
    await step('estado de sugerencias', async () => `texto=${await page.getByText('Aún no hay bandeja de sugerencias.').count()}`);
    await shot(page, 'sugerencias');
  }

  if (GROUPS.has('legal')) {
    log('## Terminos y privacidad');
    await goTab('Términos y privacidad');
    await step('enlaces a Terminos y Privacidad', async () => `terminos=${await page.getByRole('link', { name: 'Abrir Términos de uso' }).count()} privacidad=${await page.getByRole('link', { name: 'Abrir Política de privacidad' }).count()}`);
    await shot(page, 'legal');
  }

  if (GROUPS.has('acerca')) {
    log('## Acerca de');
    await goTab('Acerca de');
    await shot(page, 'acerca');
    await step('lectura de Acerca de', async () => `h2=${await page.getByRole('heading', { level: 2 }).allInnerTexts()}`);
  }
  if (GROUPS.has('acceso')) {
    log('## Caducidad de sesion');
    await step('caducidad de sesion: aviso a los 25 min (reloj simulado)', async () => {
      await page.clock.install();
      await page.reload(); await page.getByRole('heading', { level: 1, name: 'Administración' }).waitFor({ timeout: 15000 });
      await page.clock.fastForward('26:00');
      await page.getByTestId('session-expiry-warning').waitFor({ timeout: 5000 });
      return (await page.getByTestId('session-expiry-warning').innerText()).slice(0, 80);
    });
    await shot(page, 'acceso-aviso-caducidad');
  }
  log(`## Errores de consola/pagina: ${consoleErrors.length}`);
  for (const e of consoleErrors.slice(0, 20)) log(`  ${e}`);
} finally {
  await browser.close();
  await sim.stop();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
