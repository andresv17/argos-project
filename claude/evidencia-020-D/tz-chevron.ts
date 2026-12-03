/** 020 (Keymaker): la flecha de zona horaria abre la lista al PRIMER clic (sin foco previo en el campo). Uso: E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-D/tz-chevron.ts */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';

const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenotz020');
  const page = s.page;
  await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);
  const chev = page.locator('[data-tz-chevron]').first();
  const expanded = async (): Promise<string | null> => chev.locator('xpath=preceding-sibling::input').getAttribute('aria-expanded');
  await chev.click(); await page.waitForTimeout(200);
  const first = await expanded();
  console.log(`TZ|tras 1er clic en la flecha: aria-expanded=${first}`);
  await chev.click(); await page.waitForTimeout(200);
  console.log(`TZ|tras 2o clic (cierra): aria-expanded=${await expanded()}`);
  await chev.click(); await page.waitForTimeout(200);
  console.log(`TZ|tras 3er clic (abre): aria-expanded=${await expanded()}`);
  process.exitCode = first === 'true' ? 0 : 1;
} finally {
  await browser.close();
  await sim.stop?.();
}
process.exit(process.exitCode ?? 0);
