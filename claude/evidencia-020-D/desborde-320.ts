/** Acta sati D-1: mide el desborde horizontal de /solicitudes a 320 px. E2E_API_PORT=3731 E2E_WEB_PORT=5731 npx tsx claude/evidencia-020-D/desborde-320.ts */
import { chromium } from '@playwright/test';
import { seedAndLogin, startHarness } from '../evidencia-019-bloqueB-baseline/lib.ts';
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenod020');
  for (const w of [320, 360]) {
    await s.page.setViewportSize({ width: w, height: 900 });
    await s.page.goto('/solicitudes'); await s.page.waitForLoadState('networkidle'); await s.page.waitForTimeout(500);
    console.log(`DESBORDE|${w}|scrollWidth=${await s.page.evaluate(() => document.documentElement.scrollWidth)}|viewport=${w}`);
  }
} finally { await browser.close(); await sim.close?.(); process.exit(0); }
