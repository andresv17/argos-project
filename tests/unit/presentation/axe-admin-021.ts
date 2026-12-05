/**
 * Harness axe para las vistas de /admin renderizadas en estatico (Feature 021, T3123/T3143): CSS real del portal (Tailwind compilado de `src/presentation/admin/styles.css`),
 * Chromium de Playwright y `@axe-core/playwright` con las mismas etiquetas WCAG 2.1 A/AA que `tests/e2e/visual/e2e-support.ts`. Espera las animaciones finitas (fade-in del StatusBubble)
 * antes de analizar. Sin reglas propias ni desactivadas. Si no hay Chromium instalado, `HAS_CHROMIUM` es falso y las pruebas se omiten (como qr-a6-print-012).
 */
import AxeBuilder from '@axe-core/playwright';
import { existsSync, readFileSync } from 'node:fs';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { chromium, type Browser } from 'playwright';

export const HAS_CHROMIUM = (() => {
  try {
    return existsSync(chromium.executablePath());
  } catch {
    return false;
  }
})();

export const AXE_WIDTHS = [320, 1280] as const;

export async function startAxeBrowser(): Promise<{ browser: Browser; css: string }> {
  const source = readFileSync('src/presentation/admin/styles.css', 'utf8');
  const css = (await postcss([tailwindcss]).process(source, { from: 'src/presentation/admin/styles.css' })).css;
  return { browser: await chromium.launch(), css };
}

/** Devuelve las violaciones de axe (todas las de impacto) como texto legible; se espera la lista vacia. */
export async function axeFindings(browser: Browser, css: string, screen: string, markup: string): Promise<string[]> {
  const findings: string[] = [];
  const page = await (await browser.newContext()).newPage();
  try {
    for (const width of AXE_WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${screen}</title><style>${css}</style></head><body><main>${markup}</main></body></html>`);
      await page.evaluate(async () => {
        const finite = () => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
        for (let round = 0; round < 5 && finite().length > 0; round += 1) await Promise.allSettled(finite().map((a) => a.finished));
      });
      const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const v of result.violations) findings.push(`${screen}@${width}px ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    }
  } finally {
    await page.context().close();
  }
  return findings;
}
