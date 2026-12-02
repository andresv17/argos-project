import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2374 [TEST] (Feature 017, Bloque G, GH #128; `/keymaker`): e2e + axe dirigido de «Mi perfil» por subsecciones a 320 / 1024 / 1280 px, puertos aislados.
 * Cubre G1 (tres pestañas desde J4 — T2469: «Legal y acerca de» retirado; `?tab=legal` cae a Datos con `replace` y los enlaces legales siguen en el pie, un solo panel visible), G2 (`?tab=` y recarga, valor invalido cae a Datos), G3 (`#notificaciones`), G5 (teclado: flechas, Home/End, roving tabindex),
 * G7 (alto >= 48 px, separacion >= 4 px, sin scroll horizontal, lateral desde 1024, encima a 320) y G8 (axe: una pasada por grupo, 0 serious/critical).
 *
 * @implements REQ-PRF17-001, REQ-PRF17-002, REQ-PRF17-003, SC-017-009, NFR-017-004
 */
const PW = 'ClaveE2E2026!';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const GROUPS = [
  { tab: 'datos', label: /Datos personales/ },
  { tab: 'seguridad', label: /Seguridad y sesión/ },
  { tab: 'preferencias', label: /Preferencias/ },
] as const;

async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
async function noHScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  expect(r.sw, `scrollWidth ${r.sw} > ${r.iw}`).toBeLessThanOrEqual(r.iw);
}
const visiblePanels = (page: Page) => page.evaluate(() => Array.from(document.querySelectorAll('[role=tabpanel]')).filter((e) => !(e as HTMLElement).hidden).map((e) => e.id));

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`Bloque G (Mi perfil por subsecciones) a ${width} px`, () => {
    test.describe.configure({ timeout: 120_000 });

    test(`${width} px: tres pestañas, un panel visible, recarga conserva ?tab=, invalido cae a Datos, #notificaciones`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2374.nav.${width}.${info.project.name}`, 'Dueña G', PW);
      await page.goto('/cuenta');
      await expect(page.getByRole('tab')).toHaveCount(3);
      for (const { tab, label } of GROUPS) {
        await page.getByRole('tab', { name: label }).click();
        await expect(page).toHaveURL(tab === 'datos' ? /\/cuenta(\?tab=datos)?$/ : new RegExp(`[?&]tab=${tab}$`));
        await expect(page.getByRole('tab', { name: label })).toHaveAttribute('aria-selected', 'true');
        expect((await visiblePanels(page)).length).toBe(1);
        await noHScroll(page);
      }
      await page.goto('/cuenta?tab=seguridad');
      await page.reload();
      await expect(page.getByRole('tab', { name: /Seguridad y sesión/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('heading', { name: /Zona de peligro/ })).toBeVisible();
      await page.goto('/cuenta?tab=zzz');
      await expect(page.getByRole('tab', { name: /Datos personales/ })).toHaveAttribute('aria-selected', 'true');
      await page.goto('/cuenta#notificaciones');
      await expect(page.getByRole('tab', { name: /Preferencias/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#notificaciones-title')).toBeVisible();
      // J4 (REQ-PRF17-005, EDGE-017-030): el valor retirado `legal` se normaliza con `replace` (sin entrada nueva de historial); el hash `#notificaciones` se conserva y abre Preferencias.
      await page.goto('/cuenta');
      const before = await page.evaluate(() => history.length);
      await page.goto('/cuenta?tab=legal');
      await expect(page).toHaveURL(/\/cuenta$/);
      await expect(page.getByRole('tab', { name: /Datos personales/ })).toHaveAttribute('aria-selected', 'true');
      expect(await page.evaluate(() => history.length)).toBeLessThanOrEqual(before + 1);
      await page.goto('/cuenta?tab=legal&x=1');
      await expect(page).toHaveURL(/\/cuenta\?x=1$/);
      await page.goto('/cuenta?tab=legal#notificaciones');
      await expect(page.getByRole('tab', { name: /Preferencias/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page).toHaveURL(/#notificaciones$/);
      // P2/P4: sin «Legal y acerca de» en /cuenta; el pie conserva Términos y Privacidad.
      await expect(page.getByText('Legal y acerca de')).toHaveCount(0);
      await expect(page.getByRole('navigation', { name: 'Legal' }).getByRole('link', { name: 'Términos de uso' })).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Legal' }).getByRole('link', { name: 'Política de privacidad' })).toBeVisible();
    });

    test(`${width} px: teclado (flechas circulares, Home/End, roving tabindex, Tab va al panel visible)`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2374.kbd.${width}.${info.project.name}`, 'Dueña G Tec', PW);
      await page.goto('/cuenta');
      const tabs = page.getByRole('tab');
      await expect(tabs).toHaveCount(3);
      await tabs.nth(0).focus();
      const tabindexes = () => page.evaluate(() => Array.from(document.querySelectorAll('[role=tab]')).map((e) => e.getAttribute('tabindex')));
      expect(await tabindexes()).toEqual(['0', '-1', '-1']);
      await page.keyboard.press('ArrowDown');
      await expect(tabs.nth(1)).toBeFocused();
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
      await page.keyboard.press('End');
      await expect(tabs.nth(2)).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(tabs.nth(0)).toBeFocused();
      await page.keyboard.press('ArrowUp');
      await expect(tabs.nth(2)).toBeFocused();
      await page.keyboard.press('Home');
      await expect(tabs.nth(0)).toBeFocused();
      await page.keyboard.press('ArrowRight');
      await expect(tabs.nth(1)).toBeFocused();
      await page.keyboard.press('ArrowLeft');
      await expect(tabs.nth(0)).toBeFocused();
      expect(await tabindexes()).toEqual(['0', '-1', '-1']);
      await page.keyboard.press('Tab');
      const inVisiblePanel = await page.evaluate(() => {
        const active = document.activeElement;
        const panel = active?.closest('[role=tabpanel]') as HTMLElement | null;
        return panel === null ? 'fuera' : panel.hidden ? 'oculto' : 'visible';
      });
      expect(inVisiblePanel).not.toBe('oculto');
    });

    test(`${width} px: medidas G7 (alto >= 48, separacion >= 4, lateral desde 1024, encima a 320) y axe por grupo`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await registerViaApi(page.request, `t2374.g7.${width}.${info.project.name}`, 'Dueña G7', PW);
      for (const { tab } of GROUPS) {
        await page.goto(`/cuenta?tab=${tab}`);
        await expect(page.getByRole('tab', { selected: true })).toBeVisible();
        await noHScroll(page);
        const boxes = await page.getByRole('tab').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; }));
        expect(boxes).toHaveLength(3);
        for (const [i, b] of boxes.entries()) {
          expect(b.h, `pestaña ${i} alto`).toBeGreaterThanOrEqual(47.5);
          if (i > 0) expect(b.y - boxes[i - 1]!.bottom, `separacion ${i - 1}-${i}`).toBeGreaterThanOrEqual(3.5);
        }
        const panelBox = (await page.locator('[role=tabpanel]:not([hidden])').boundingBox())!;
        if (width >= 1024) {
          expect(Math.max(...boxes.map((b) => b.right)), 'lateral: pestañas a la izquierda del panel').toBeLessThanOrEqual(panelBox.x + 1);
        } else {
          expect(Math.max(...boxes.map((b) => b.bottom)), 'movil: pestañas encima del panel').toBeLessThanOrEqual(panelBox.y + 1);
        }
        expect(await axeSerious(page), `axe grupo ${tab}`).toEqual([]);
      }
    });
  });
}
