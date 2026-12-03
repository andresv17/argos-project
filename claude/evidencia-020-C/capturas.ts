/**
 * T2770 (020, Keymaker): linea base del bloque C SIN capturas PNG (decision de Neo): mide con el DOM. Uso:
 * E2E_API_PORT=3700 E2E_WEB_PORT=5700 npx tsx claude/evidencia-020-C/capturas.ts base|final
 * Lightbox de mascota y de perfil (tamano renderizado), controles del lightbox, album, Mi cuenta y Acerca de.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from '@playwright/test';
import { seedAndLogin, startHarness, makeJpegBase64 } from '../evidencia-019-bloqueB-baseline/lib.ts';

const MODE = process.argv[2] === 'final' ? 'final' : 'base';
const OUT = `claude/evidencia-020-C/${MODE}`;
mkdirSync(OUT, { recursive: true });
const results: string[] = [];
const log = (s: string): void => { results.push(s); console.log(s); };
const sim = await startHarness();
const browser = await chromium.launch();
try {
  const s = await seedAndLogin(browser, sim, 'duenoc020');
  const page: Page = s.page;
  const b64 = await makeJpegBase64(page);
  const put = await page.evaluate(async (data) => {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const r = await fetch('/api/account/avatar', { method: 'PUT', headers: { 'X-Argos-Request': '1', 'Content-Type': 'image/jpeg' }, body: new Blob([bin], { type: 'image/jpeg' }) });
    return r.status;
  }, b64);
  log(`PASO|PUT /account/avatar: ${put}`);
  for (const w of [320, 640, 1024]) {
    await page.setViewportSize({ width: w, height: 900 });
    // Lightbox de mascota
    await page.goto('/'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
    const petBtn = page.getByRole('button', { name: /Ampliar foto de perfil de Luna/ });
    if ((await petBtn.count()) > 0) {
      await petBtn.first().click(); await page.waitForTimeout(700);
      const img = page.locator('dialog img').first();
      if (w === 1024) {
        const box0 = await img.boundingBox();
        await page.keyboard.press('+'); await page.keyboard.press('+'); await page.waitForTimeout(150);
        const box2 = await img.boundingBox();
        await page.keyboard.press('0'); await page.waitForTimeout(100);
        const box3 = await img.boundingBox();
        await img.dblclick(); await page.waitForTimeout(150);
        const boxD = await img.boundingBox();
        await img.dblclick(); await page.waitForTimeout(150);
        log(`ZOOM|1024|ancho 1x=${box0?.width}; tras '+' '+' =${box2?.width}; tras '0' =${box3?.width}; doble clic=${boxD?.width}; barra=${JSON.stringify(await page.locator('dialog [role=toolbar] button').allTextContents())}`);
        const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null);
        await page.getByRole('button', { name: 'Descargar' }).click();
        const d = await dl;
        log(`DESCARGA|archivo=${d === null ? 'NO' : d.suggestedFilename()}`);
      }
      log(`MED|${w}|lightbox mascota|render=${JSON.stringify(await img.boundingBox())}|natural=${await img.evaluate((i) => (i as HTMLImageElement).naturalWidth)}|controles=${JSON.stringify(await page.locator('dialog button').allTextContents())}`);
      await page.keyboard.press('Escape');
    } else log(`MED|${w}|lightbox mascota|sin disparador`);
    // Lightbox de Mi cuenta
    await page.goto('/cuenta'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
    const accBtn = page.getByRole('button', { name: /Ampliar tu foto de perfil/ });
    if ((await accBtn.count()) > 0) {
      await accBtn.first().click(); await page.waitForTimeout(700);
      const img = page.locator('dialog img').first();
      log(`MED|${w}|lightbox cuenta|render=${JSON.stringify(await img.boundingBox())}|natural=${await img.evaluate((i) => (i as HTMLImageElement).naturalWidth)}`);
      await page.keyboard.press('Escape');
    } else log(`MED|${w}|lightbox cuenta|sin disparador (url ${page.url()})`);
    log(`MED|${w}|Mi cuenta: boton Eliminar foto = ${await page.getByRole('button', { name: 'Eliminar foto' }).count()}; Quitar foto = ${await page.getByRole('button', { name: 'Quitar foto' }).count()}`);
    if (w === 1024) {
      await page.getByRole('button', { name: 'Eliminar foto' }).click(); await page.waitForTimeout(200);
      log(`CONFIRM|alertdialog=${await page.getByRole('alertdialog').count()}`);
      await page.getByRole('button', { name: 'Sí, eliminar foto' }).click(); await page.waitForTimeout(800);
      log(`CONFIRM|tras confirmar: Eliminar foto=${await page.getByRole('button', { name: 'Eliminar foto' }).count()}; /api/account/avatar/meta=${JSON.stringify(await page.evaluate(async () => (await (await fetch('/api/account/avatar/meta')).json())))}`);
    }
  }
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/?tab=album'); await page.waitForLoadState('networkidle'); await page.waitForTimeout(600);
  log(`MED|album (0 fotos): texto=${JSON.stringify((await page.locator('main').innerText()).slice(0, 400))}`);
  await page.goto('/acerca-de'); await page.waitForLoadState('networkidle');
  log(`MED|/acerca-de: status ok; figcaption=${await page.locator('figcaption').count()}; img=${await page.locator('img').count()}`);
  log(`## Errores de consola/pagina: ${s.errs.length}`);
} finally {
  await browser.close(); await sim.stop?.();
  writeFileSync(`${OUT}/resultado.txt`, results.join('\n') + '\n');
}
process.exit(0);
