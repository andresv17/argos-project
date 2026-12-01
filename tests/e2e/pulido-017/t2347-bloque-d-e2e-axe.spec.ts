import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { abrirRegistro } from '../helpers/registro.ts';
import { createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';

/**
 * T2347 [TEST] (Feature 017, Bloque D, GH #126; `/keymaker`): e2e + accesibilidad (axe) del Bloque D en Chromium real a 320 / 1024 / 1280 px (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`).
 * Criterios de navegador del acta /sati T2340 §6: G2-G6, H1-H8, C1/C3/C4, P1-P3, F1-F4. El popup NATIVO del calendario no es operable por Playwright (H-17-D4: queda manual, quickstart §D):
 * aqui se cubre el contrato observable (foco, nombre accesible, valor), reproduciendo lo que hace el navegador al elegir (`input` + `change` en el input oculto).
 *
 * @implements REQ-PAR17-001, REQ-PAR17-002, REQ-PAR17-003, REQ-PAR17-004, REQ-PAR17-005, NFR-017-004, SC-017-006
 */
const PW = 'ClaveE2E2026!';
const WIDTHS = [320, 1024, 1280] as const;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];

test.describe.configure({ mode: 'serial', timeout: 180_000 });

for (const width of WIDTHS) {
  test.describe(`Bloque D a ${width}px`, () => {
    let context: BrowserContext;
    let page: Page;

    test.beforeAll(async ({ browser }) => {
      context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'es-CO', timezoneId: 'America/Bogota' });
      await registerViaApi(context.request, `t2347.${width}.${randomUUID().slice(0, 6)}`, 'Dueña T2347', PW);
      await createPetViaApi(context.request, 'Argos', 'CANINE');
      page = await context.newPage();
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Argos', level: 2 })).toBeVisible();
    });
    test.afterAll(async () => {
      await context?.close();
    });

    const date = (id: string): Locator => page.locator(`#${id}`);
    const kg = (): Locator => page.locator('input[name="weightKg"]');
    const hscroll = (): Promise<{ sw: number; cw: number }> => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    /** Violaciones serious/critical de axe en toda la pagina (formato legible para el mensaje de fallo). */
    const axeSerious = async (): Promise<string[]> => {
      const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
    };
    const chart = (): Promise<{ vbW: number; renderedW: number; scale: number; minFontPx: number; xTicks: number; yTicks: number; overlaps: number; hasPeso: boolean; hasFecha: boolean; titles: number; role: string | null; aria: string | null; describedby: string | null }> =>
      page.evaluate(() => {
        const s = document.querySelector('figure svg') as SVGSVGElement;
        const vb = s.viewBox.baseVal;
        const rw = s.getBoundingClientRect().width;
        const scale = rw / vb.width;
        const texts = Array.from(s.querySelectorAll('text'));
        const rects = texts.map((t) => t.getBoundingClientRect());
        let overlaps = 0;
        for (let i = 0; i < rects.length; i++)
          for (let j = i + 1; j < rects.length; j++) {
            const a = rects[i]!;
            const b = rects[j]!;
            if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps++;
          }
        const label = (t: Element): string => t.textContent ?? '';
        return {
          vbW: vb.width,
          renderedW: rw,
          scale,
          minFontPx: Math.min(...texts.map((t) => parseFloat(getComputedStyle(t).fontSize) * scale)),
          xTicks: texts.filter((t) => /^\d{2}\/\d{2}\/\d{2,4}$/.test(label(t))).length,
          yTicks: texts.filter((t) => /^[\d.,]+$/.test(label(t))).length,
          overlaps,
          hasPeso: texts.some((t) => label(t) === 'Peso (kg)'),
          hasFecha: texts.some((t) => label(t) === 'Fecha'),
          titles: s.querySelectorAll('title').length,
          role: s.getAttribute('role'),
          aria: s.getAttribute('aria-label'),
          describedby: s.getAttribute('aria-describedby'),
        };
      });

    async function registrarPeso(d: string, m: string, y: string, value: string): Promise<void> {
      if (!(await date('weights-recordedAt').isVisible())) await page.locator('summary', { hasText: 'Registrar peso' }).first().click();
      await expect(date('weights-recordedAt')).toBeVisible();
      await date('weights-recordedAt').getByLabel('Día').fill(d);
      await date('weights-recordedAt').getByLabel('Mes').fill(m);
      await date('weights-recordedAt').getByLabel('Año').fill(y);
      await kg().fill(value);
      await page.locator('form').filter({ has: kg() }).locator('button[type="submit"]').click();
    }

    test(`[REQ-PAR17-001][REQ-PAR17-002][F1][P1][P2] peso: el calendario devuelve el foco al boton «Abrir calendario de Fecha» y las flechas del campo mueven 0,1 (${width}px)`, async () => {
      await abrirRegistro(page, 'Peso');
      await expect(date('weights-recordedAt')).toBeVisible();
      const button = date('weights-recordedAt').getByRole('button', { name: 'Abrir calendario de Fecha', exact: true });
      await expect(button).toHaveCount(1);
      await date('weights-recordedAt').locator('input[type="date"]').evaluate((el) => {
        const i = el as HTMLInputElement;
        i.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, '2026-03-14');
        i.dispatchEvent(new Event('input', { bubbles: true }));
        i.dispatchEvent(new Event('change', { bubbles: true }));
      });
      await expect(button, 'el calendario se cierra: el foco vuelve al boton').toBeFocused();
      const focus = await page.evaluate(() => ({ type: document.activeElement?.getAttribute('type') ?? null, hidden: document.activeElement?.closest('[aria-hidden="true"]') != null }));
      expect(focus).toEqual({ type: 'button', hidden: false });
      const describedBy = await button.getAttribute('aria-describedby');
      await expect(page.locator(`[id="${describedBy}"]`)).toHaveText('Fecha elegida: 14/03/2026');
      await expect(date('weights-recordedAt').getByLabel('Día')).toHaveValue('14');
      // P1/P2: step 0,1, tipo number, alto >= 48 px, flechas.
      await expect(kg()).toHaveAttribute('step', '0.1');
      await expect(kg()).toHaveAttribute('type', 'number');
      expect((await kg().boundingBox())!.height).toBeGreaterThanOrEqual(48);
      await kg().fill('10');
      await kg().focus();
      await page.keyboard.press('ArrowUp');
      await expect(kg()).toHaveValue('10.1');
      await page.keyboard.press('ArrowDown');
      await expect(kg()).toHaveValue('10');
      expect(await axeSerious(), `axe peso (formulario) a ${width}px`).toEqual([]);
      const h = await hscroll();
      expect(h.sw).toBeLessThanOrEqual(h.cw);
    });

    test(`[REQ-PAR17-003][H1][G2][G3][G6] grafica: de 0 a 1 medicion el viewBox sigue al contenedor (sin recargar); con 3 mediciones ejes, marcas, escala 0,95-1,05 y fuente >= 12 px (${width}px)`, async () => {
      await expect(page.locator('figure svg')).toHaveCount(0); // 0 mediciones: sin grafica
      await registrarPeso('10', '01', '2026', '10');
      await expect(page.locator('figure svg')).toHaveCount(1);
      const one = await chart(); // H1: el figure aparece tras montar el componente sin mediciones
      const container = await page.evaluate(() => document.querySelector('figure')!.clientWidth);
      console.log(`T2347 grafica ${width}px 1 medicion: viewBox=${one.vbW} contenedor=${container} escala=${one.scale.toFixed(3)} fuenteEfectiva=${one.minFontPx.toFixed(2)}`);
      expect(one.scale, 'escala con 1 medicion (sin recargar)').toBeGreaterThanOrEqual(0.95);
      expect(one.scale).toBeLessThanOrEqual(1.05);
      expect(one.vbW).toBe(Math.min(720, Math.max(240, Math.round(container))));
      expect(one.minFontPx).toBeGreaterThanOrEqual(11.99);
      await registrarPeso('10', '02', '2026', '10.5');
      await expect(page.getByRole('table', { name: 'Evolución de peso' }).locator('tbody tr')).toHaveCount(2);
      await registrarPeso('10', '03', '2026', '11');
      await expect(page.getByRole('table', { name: 'Evolución de peso' }).locator('tbody tr')).toHaveCount(3);
      const m = await chart();
      console.log(`T2347 grafica ${width}px 3 mediciones: viewBox=${m.vbW} renderizado=${m.renderedW.toFixed(1)} escala=${m.scale.toFixed(3)} fuenteEfectiva=${m.minFontPx.toFixed(2)} marcasX=${m.xTicks} marcasY=${m.yTicks} solapes=${m.overlaps}`);
      expect(m.role).toBe('img');
      expect(m.hasPeso, 'rotulo «Peso (kg)» en un text del svg').toBe(true);
      expect(m.hasFecha, 'rotulo «Fecha» en un text del svg').toBe(true);
      expect(m.aria).toContain('Peso (kg)');
      expect(m.aria).toContain('Fecha');
      expect(m.titles, 'sin <title> por punto').toBe(0);
      expect(typeof m.describedby).toBe('string');
      await expect(page.locator(`[id="${m.describedby}"]`)).toContainText('Evolución de peso');
      expect(m.scale).toBeGreaterThanOrEqual(0.95);
      expect(m.scale).toBeLessThanOrEqual(1.05);
      expect(m.minFontPx).toBeGreaterThanOrEqual(11.99);
      expect(m.xTicks).toBeGreaterThanOrEqual(2);
      expect(m.xTicks).toBeLessThanOrEqual(8);
      expect(m.yTicks).toBeGreaterThanOrEqual(3);
      expect(m.yTicks).toBeLessThanOrEqual(5);
      expect(m.overlaps).toBe(0);
      const h = await hscroll();
      expect(h.sw, `scroll horizontal peso a ${width}px`).toBeLessThanOrEqual(h.cw);
      expect(await axeSerious(), `axe peso (grafica y tabla) a ${width}px`).toEqual([]);
    });

    test(`[REQ-PAR17-004][REQ-PAR17-005][H1][H2][H4][H7][C1][C3][P3] sintoma con hora: Hora/Minuto solo con Sintoma, pegar 09:30, listado «a las 09:30», al salir de Sintoma se descarta la hora (${width}px)`, async () => {
      await abrirRegistro(page, 'Parámetros');
      const sel = page.locator('select[name="category"]');
      if (!(await sel.isVisible())) await page.locator('summary', { hasText: 'Registrar parámetro' }).first().click();
      await expect(sel).toBeVisible();
      // C1: marcador deshabilitado y orden de categorias (alta).
      const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => ({ t: x.textContent, v: (x as HTMLOptionElement).value, d: (x as HTMLOptionElement).disabled })));
      expect(opts.map((o) => o.t)).toEqual(['Elige una categoría', 'Síntoma', 'Cambio de dieta', 'Alergia', 'Cirugía', 'Comportamiento', 'Otro']);
      expect(opts[0]).toMatchObject({ v: '', d: true });
      expect(opts.slice(1).every((o) => !o.d)).toBe(true);
      await expect(sel).toHaveValue('');
      // C3: teclado con el select enfocado.
      await sel.focus();
      // El marcador esta deshabilitado: la entrada por teclado (type-ahead; en macOS la flecha abre el popup nativo) llega a «Síntoma» y «Otro» sin pasar por el marcador.
      await page.keyboard.press('S');
      await expect(sel.locator('option:checked')).toHaveText('Síntoma');
      // El buffer de busqueda por prefijo del select (~1 s) no es observable: se reintenta la tecla hasta que la seleccion cambia (aserciones con reintento, sin espera fija).
      const typeAhead = async (key: string, label: string): Promise<void> => {
        await expect(async () => {
          await page.keyboard.press(key);
          await expect(sel.locator('option:checked')).toHaveText(label, { timeout: 300 });
        }).toPass({ intervals: [0, 1100, 1100, 1100], timeout: 8000 });
      };
      await typeAhead('O', 'Otro');
      await typeAhead('S', 'Síntoma');
      // H1: Hora/Minuto solo con Sintoma.
      await sel.selectOption('OTHER');
      await expect(page.getByLabel('Hora', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Minuto', { exact: true })).toHaveCount(0);
      await sel.selectOption('SYMPTOM');
      const hh = page.getByLabel('Hora', { exact: true });
      const mm = page.getByLabel('Minuto', { exact: true });
      await expect(hh).toHaveCount(1);
      await expect(mm).toHaveCount(1);
      await expect(page.getByRole('group', { name: /Hora \(opcional\)/ })).toHaveCount(1);
      expect((await hh.boundingBox())!.height).toBeGreaterThanOrEqual(48);
      // H4: pegar 09:30.
      await hh.focus();
      await hh.evaluate((el) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', '09:30');
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await expect(hh).toHaveValue('09');
      await expect(mm).toHaveValue('30');
      // Al salir de Sintoma se descarta la hora y al volver esta vacia.
      await sel.selectOption('OTHER');
      await sel.selectOption('SYMPTOM');
      await expect(page.getByLabel('Hora', { exact: true })).toHaveValue('');
      await expect(page.getByLabel('Minuto', { exact: true })).toHaveValue('');
      await page.getByLabel('Hora', { exact: true }).focus();
      await page.getByLabel('Hora', { exact: true }).evaluate((el) => {
        const dt = new DataTransfer();
        dt.setData('text/plain', '09:30');
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      await expect(page.getByLabel('Minuto', { exact: true })).toHaveValue('30');
      const h0 = await hscroll();
      expect(h0.sw, `scroll horizontal formulario de sintoma a ${width}px`).toBeLessThanOrEqual(h0.cw);
      expect(await axeSerious(), `axe formulario de sintoma relleno a ${width}px`).toEqual([]);
      // Guardar.
      const form = page.locator('form').filter({ has: sel });
      const pd = form.locator('#customParameters-recordedAt');
      await pd.getByLabel('Día').fill('05');
      await pd.getByLabel('Mes').fill('03');
      await pd.getByLabel('Año').fill('2026');
      await form.locator('input[name="title"]').fill('Tos');
      await form.locator('[name="description"]').fill('Tos seca');
      const n = await form.locator('select').count();
      for (let i = 0; i < n; i++) {
        const s = form.locator('select').nth(i);
        if ((await s.getAttribute('name')) === 'category') continue;
        const values = await s.locator('option:not([disabled])').evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
        if (values.length > 0 && (await s.inputValue()) === '') await s.selectOption(values[0]!);
      }
      await form.locator('button[type="submit"]').click();
      const item = page.locator('li').filter({ hasText: 'Tos' }).first();
      await expect(item).toContainText('2026-03-05 · a las 09:30');
      const h1 = await hscroll();
      expect(h1.sw, `scroll horizontal lista de parametros a ${width}px`).toBeLessThanOrEqual(h1.cw);
      expect(await axeSerious(), `axe lista de parametros a ${width}px`).toEqual([]);
    });

    test(`[REQ-PAR17-005][C1] edicion de un parametro: las categorias van en orden y SIN marcador «Elige una categoria»; axe del formulario de edicion (${width}px)`, async () => {
      await page.getByRole('button', { name: /^Editar parámetro Tos/ }).click();
      const edit = page.getByRole('form', { name: /^Editar parámetro/ });
      await expect(edit).toHaveCount(1);
      const sel = edit.locator('select[name="category"]');
      await expect(sel).toBeVisible();
      const opts = await sel.locator('option').evaluateAll((o) => o.map((x) => x.textContent));
      expect(opts).toEqual(['Síntoma', 'Cambio de dieta', 'Alergia', 'Cirugía', 'Comportamiento', 'Otro']);
      await expect(sel).toHaveValue('SYMPTOM');
      await expect(edit.getByLabel('Hora', { exact: true })).toHaveValue('09');
      await expect(edit.getByLabel('Minuto', { exact: true })).toHaveValue('30');
      const h = await hscroll();
      expect(h.sw, `scroll horizontal edicion a ${width}px`).toBeLessThanOrEqual(h.cw);
      expect(await axeSerious(), `axe edicion de sintoma a ${width}px`).toEqual([]);
    });
  });
}
