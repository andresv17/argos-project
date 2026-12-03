/**
 * T2624 (019, Keymaker): /login y /register (solo Google, logo al final, cifras +N). Ejecutar: E2E_API_PORT=3500 E2E_WEB_PORT=5500 npx tsx claude/evidencia-019-bloqueB-fix2/T2624.ts
 */
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { shot, startHarness, SIM_WEB_URL } from '../evidencia-019-bloqueB-baseline/lib.ts';

const OUT = 'claude/evidencia-019-bloqueB-fix2';
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${page.url()} :: ${m.text()}`); });
  // Cifras: se simulan con la ruta publica (umbral +50 lo decide el servidor/hook; aqui forzamos la respuesta para ver el estilo y tambien el caso sin cifras)
  for (const mode of ['sin-cifras', 'con-cifras'] as const) {
    if (mode === 'con-cifras') await page.route('**/api/public/stats', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ owners: 1234, pets: 2345 }) }));
    log(`## /login ${mode}`);
    await page.goto('/login'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
    const info = await page.evaluate(() => ({
      apple: document.body.innerText.match(/apple/gi)?.length ?? 0,
      google: [...document.querySelectorAll('a')].filter((a) => /Continuar con Google/.test(a.textContent ?? '')).length,
      stats: document.querySelector('[data-testid="public-stats"]')?.textContent ?? null,
      h1alt: document.querySelector('h1 img')?.getAttribute('alt'),
      externalImgs: [...document.images].filter((i) => /^https?:/.test(i.getAttribute('src') ?? '')).length,
      logoY: Math.round(document.querySelector('h1')!.getBoundingClientRect().top),
      formY: Math.round(document.querySelector('form')!.getBoundingClientRect().top),
      tabs: [...document.querySelectorAll('nav[aria-label="Acceso"] a')].map((a) => `${a.textContent}:${a.getAttribute('aria-current')}`),
    }));
    log(`  1280: ${JSON.stringify(info)}`);
    await shot(page, OUT, `login-${mode}`, log);
    await page.setViewportSize({ width: 320, height: 900 });
    const m = await page.evaluate(() => ({ logoY: Math.round(document.querySelector('[data-testid="auth-logo-footer"]')!.getBoundingClientRect().top), formY: Math.round(document.querySelector('form')!.getBoundingClientRect().top) }));
    log(`  320 (logo debe quedar DEBAJO del formulario): ${JSON.stringify(m)} -> ${m.logoY > m.formY ? 'OK' : 'FALLA'}`);
    await page.setViewportSize({ width: 1280, height: 900 });
  }
  log('## /register');
  await page.goto('/register'); await page.waitForLoadState('networkidle');
  log(`  apple=${await page.getByText(/apple/i).count()} google=${await page.getByRole('link', { name: 'Continuar con Google' }).count()} stats=${await page.getByTestId('public-stats').count()}`);
  await shot(page, OUT, 'register', log);
  log('## Inicio con Google (simulado)');
  sim.next = { kind: 'login', sub: 'google-sub-t2624', email: 't2624@example.com' };
  await page.goto('/login');
  await page.getByRole('link', { name: 'Continuar con Google' }).click();
  await page.waitForURL(/elige-usuario/, { timeout: 15000 });
  log(`  -> ${page.url().replace(SIM_WEB_URL, '')}`);
  await shot(page, OUT, 'elige-usuario', log);
  log(`## Errores de consola: ${errs.length}`);
  for (const e of errs.slice(0, 10)) log(`  ${e.slice(0, 160)}`);
} finally {
  await browser.close(); await sim.stop();
  writeFileSync(`${OUT}/resultado-T2624.txt`, results.join('\n') + '\n');
}
process.exit(0);
