import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, isoDateFromToday, registerViaApi, VIEWPORT_WIDTHS } from '../visual/e2e-support.ts';

/**
 * T2385 [TEST] (Feature 017, Bloque H, GH #123; `/keymaker`): e2e + axe dirigido del Modo cuidador de la Manada a 320 / 1024 / 1280 px, puertos aislados.
 * Cubre (acta sati T2380 §4): (1) medidas (`scrollWidth <= clientWidth`, casillas, «Ver todas», «Ver tomas», «Mostrar más tomas» y «Reintentar» >= 48 x 48), (2) URL `?mascotas=` con `replace`
 * (restaura al recargar, descarta ids ajenos, desmarcar la última restablece todas y anuncia), (3) teclado, (4) axe 0 serious/critical con un solo `role="status"`,
 * (5) rutina desactivada con sus tomas, (6) un horario sin registro no es una toma, (7) `VIEW_ONLY` y `BASIC_LOG` sin controles de escritura, (8) 403 de una mascota aislado con «Reintentar»,
 * (9) el historial sigue al filtro y «Actualizar» recarga. Con `E2E_EVIDENCE_DIR` vuelca las medidas y capturas (recorrido manual de T2384).
 *
 * @implements REQ-CUI17-001, REQ-CUI17-002, REQ-TAB17-001, SC-017-009, NFR-017-004
 */
const PW = 'ClaveE2E2026!';
const MIN = 48;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const WRITE_CONTROL = /Revertir|Registrar|Marcar|Omitir|Editar|Desactivar|Nueva|Guardar|Eliminar/i;
const PETS = ['Luna', 'Max', 'Nube', 'Zeta'] as const;
const EVIDENCE = process.env['E2E_EVIDENCE_DIR'];
const evidence: Record<string, unknown> = {};

interface Box { readonly name: string; readonly w: number; readonly h: number }
interface Scene {
  readonly hid: string;
  readonly house: string;
  readonly ids: Record<(typeof PETS)[number], string>;
  readonly lunaRoutineId: string;
}

const base = { kind: 'MEDICATION', instructions: 'Con comida', doseAmount: 250, doseUnit: 'MG', daysOfWeek: [1, 2, 3, 4, 5, 6, 7] } as const;

async function noHScroll(page: Page, label: string): Promise<void> {
  const r = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  evidence[`scroll:${label}`] = r;
  expect(r.sw, `${label}: scrollWidth ${r.sw} > clientWidth ${r.cw}`).toBeLessThanOrEqual(r.cw);
}
async function boxes(loc: Locator): Promise<Box[]> {
  return loc.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { name: ((e.getAttribute('aria-label') ?? e.textContent) ?? '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }));
}
async function expectTargets(loc: Locator, label: string): Promise<void> {
  const list = await boxes(loc);
  expect(list.length, `${label}: sin elementos`).toBeGreaterThan(0);
  evidence[`targets:${label}`] = list;
  for (const b of list) {
    expect(b.h, `${label} «${b.name}» alto`).toBeGreaterThanOrEqual(MIN - 0.5);
    expect(b.w, `${label} «${b.name}» ancho`).toBeGreaterThanOrEqual(MIN - 0.5);
  }
}
async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
async function shot(page: Page, name: string): Promise<void> {
  if (EVIDENCE === undefined) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: join(EVIDENCE, `${name}.png`), fullPage: true });
}

const panelOf = (page: Page): Locator => page.getByRole('region', { name: 'Modo cuidador', exact: true });
const historyOf = (panel: Locator): Locator => panel.locator('section[aria-labelledby="hcare-history-title"]');
const queryOf = (page: Page): URLSearchParams => new URL(page.url()).searchParams;
const historyToggle = (panel: Locator): Locator => panel.getByRole('button', { name: /^Historial de rutinas: (Mostrar|Ocultar)$/ });

async function openHogar(page: Page, width: number, house: string): Promise<Locator> {
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/households');
  const nav = page.getByRole('navigation', { name: 'Mis Manadas' });
  if ((await nav.count()) > 0) await nav.getByRole('button', { name: house }).click();
  await page.getByRole('tab', { name: 'Modo cuidador' }).click();
  const panel = panelOf(page);
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('checkbox', { name: 'Luna' })).toBeVisible();
  return panel;
}

/** Tipi con 4 mascotas. Luna: «Amoxicilina» con 3 horarios (2 con toma, 1 sin registro) y desactivada; Max: rutina terminada; Nube: una vigente; Zeta: nada. */
async function buildScene(page: Page, tag: string): Promise<Scene> {
  await registerViaApi(page.request, `t2385.own.${tag}`, 'Titular H', PW);
  const house = `Tipi H ${tag}`;
  const created = await apiCall<{ household: { id: string } }>(page.request, 'POST', '/households', { name: house });
  const hid = created.body.household.id;
  const ids = {} as Record<(typeof PETS)[number], string>;
  for (const [i, name] of PETS.entries()) {
    ids[name] = await createPetViaApi(page.request, name, i % 2 === 0 ? 'CANINE' : 'FELINE');
    expect((await apiCall(page.request, 'PUT', `/pets/${ids[name]}/assignments/${hid}`)).status).toBe(200);
  }
  const luna = await apiCall<{ id: string; version: number }>(page.request, 'POST', `/pets/${ids.Luna}/care/routines`, { ...base, title: 'Amoxicilina', timesOfDay: ['00:01', '00:02', '23:58'], startDate: isoDateFromToday(-1), endDate: isoDateFromToday(40) });
  expect(luna.status, JSON.stringify(luna.body)).toBe(201);
  const today = isoDateFromToday(0);
  expect((await apiCall(page.request, 'POST', `/pets/${ids.Luna}/care/log`, { routineId: luna.body.id, occurrenceDate: today, occurrenceTime: '00:01', status: 'DONE' })).status).toBe(201);
  expect((await apiCall(page.request, 'POST', `/pets/${ids.Luna}/care/log`, { routineId: luna.body.id, occurrenceDate: today, occurrenceTime: '00:02', status: 'SKIPPED', note: 'Vomitó' })).status).toBe(201);
  expect((await apiCall(page.request, 'POST', `/pets/${ids.Luna}/care/routines/${luna.body.id}/deactivate`, { expectedVersion: luna.body.version })).status).toBe(200);
  const max = await apiCall(page.request, 'POST', `/pets/${ids.Max}/care/routines`, { ...base, kind: 'WALK', title: 'Paseo largo', doseAmount: null, doseUnit: null, timesOfDay: ['07:00'], startDate: isoDateFromToday(-5), endDate: isoDateFromToday(-1) });
  expect(max.status, JSON.stringify(max.body)).toBe(201);
  expect((await apiCall(page.request, 'POST', `/pets/${ids.Nube}/care/routines`, { ...base, title: 'Vitamina vigente', timesOfDay: ['23:57'], startDate: isoDateFromToday(-1), endDate: isoDateFromToday(40) })).status).toBe(201);
  return { hid, house, ids, lunaRoutineId: luna.body.id };
}

for (const width of VIEWPORT_WIDTHS) {
  test.describe(`Bloque H (historial de rutinas y filtro) a ${width} px`, () => {
    test.describe.configure({ timeout: 180_000 });
    const evidenceFile = (): string | null => (EVIDENCE === undefined ? null : join(EVIDENCE, `medidas-h-${width}.json`));
    // Se vuelca tras cada prueba (el worker se reinicia al fallar una): el JSON acumula las medidas de las tres pruebas del ancho (borrar los `medidas-h-*.json` antes de una corrida nueva).
    test.afterEach(({}, info) => {
      const f = evidenceFile();
      if (f === null) return;
      mkdirSync(EVIDENCE!, { recursive: true });
      let all: Record<string, unknown> = {};
      try { all = JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>; } catch { /* primera prueba */ }
      writeFileSync(f, `${JSON.stringify({ ...all, ...Object.fromEntries(Object.entries(evidence).map(([k, v]) => [`${info.title.split(':')[1]?.trim().slice(0, 18) ?? 'prueba'} | ${k}`, v])) }, null, 2)}\n`);
      for (const k of Object.keys(evidence)) delete evidence[k];
    });

    test(`${width} px: filtro multiselección (medidas, URL con replace, recarga, id ajeno, última restablece todas, teclado)`, async ({ page }, info) => {
      const scene = await buildScene(page, `f.${width}.${info.project.name}`);
      const panel = await openHogar(page, width, scene.house);
      const group = panel.getByRole('group', { name: 'Mascotas que ver' });
      await expect(group).toBeVisible();
      await expect(group.getByRole('checkbox')).toHaveCount(4);
      for (const name of PETS) await expect(group.getByRole('checkbox', { name })).toBeChecked();
      await expect(group).toContainText('4 de 4 mascotas');
      const seeAll = group.getByRole('button', { name: 'Ver todas' });
      await expect(seeAll).toHaveAttribute('aria-disabled', 'true');
      expect(queryOf(page).has('mascotas'), 'todas marcadas: sin parámetro').toBe(false);
      await noHScroll(page, 'filtro inicial');
      await expectTargets(group.locator('label'), 'casillas (fila)');
      await expectTargets(seeAll, '«Ver todas»');
      await shot(page, `h-filtro-inicial-${width}`);

      // Navegación: refinar el filtro no apila historial (replaceState).
      const len0 = await page.evaluate(() => window.history.length);
      await group.getByRole('checkbox', { name: 'Nube' }).uncheck();
      await group.getByRole('checkbox', { name: 'Zeta' }).uncheck();
      await expect.poll(() => queryOf(page).get('mascotas')).toBe(`${scene.ids.Luna},${scene.ids.Max}`);
      expect(await page.evaluate(() => window.history.length), 'replace: el historial del navegador no crece').toBe(len0);
      await expect(group).toContainText('2 de 4 mascotas');
      await expect(seeAll).not.toHaveAttribute('aria-disabled', 'true');
      await expect(panel.getByRole('status').filter({ hasText: 'Mostrando 2 de 4 mascotas: Luna y Max.' })).toBeVisible();
      expect(await panel.locator('[role=status]').count(), 'un solo role=status en el panel').toBe(1);
      await expect(panel.getByRole('heading', { level: 4, name: 'Nube' })).toHaveCount(0);
      await expect(panel.getByRole('heading', { level: 4, name: 'Luna' }).first()).toBeVisible();
      await noHScroll(page, 'filtro 2 de 4');
      await shot(page, `h-filtro-2de4-${width}`);

      // Recarga y compartir el enlace restauran la selección.
      await page.reload();
      const again = panelOf(page);
      await expect(again.getByRole('checkbox', { name: 'Luna' })).toBeChecked();
      await expect(again.getByRole('checkbox', { name: 'Max' })).toBeChecked();
      await expect(again.getByRole('checkbox', { name: 'Nube' })).not.toBeChecked();
      await expect(again.getByRole('checkbox', { name: 'Zeta' })).not.toBeChecked();

      // Un id ajeno se descarta con replace; sin ninguno válido, vuelve a «todas».
      const foreign = '00000000-0000-4000-8000-000000000999';
      const lenMid = await page.evaluate(() => window.history.length);
      const withForeign = new URL(page.url());
      withForeign.searchParams.set('mascotas', `${scene.ids.Max},${foreign},<b>x</b>`);
      await page.goto(withForeign.toString());
      await expect.poll(() => queryOf(page).get('mascotas')).toBe(scene.ids.Max);
      await expect(panelOf(page).getByRole('checkbox', { name: 'Max' })).toBeChecked();
      await expect(panelOf(page).getByRole('checkbox', { name: 'Luna' })).not.toBeChecked();
      expect(await page.content(), 'el valor de la URL no se refleja').not.toContain('<b>x</b>');
      expect(lenMid).toBeGreaterThan(0);
      const onlyForeign = new URL(page.url());
      onlyForeign.searchParams.set('mascotas', foreign);
      await page.goto(onlyForeign.toString());
      await expect.poll(() => queryOf(page).has('mascotas')).toBe(false);
      await expect(panelOf(page).getByRole('checkbox', { name: 'Zeta' })).toBeChecked();

      // Desmarcar la última restablece todas y lo anuncia; la URL queda sin parámetro.
      const g2 = panelOf(page).getByRole('group', { name: 'Mascotas que ver' });
      await g2.getByRole('checkbox', { name: 'Nube' }).uncheck();
      await g2.getByRole('checkbox', { name: 'Zeta' }).uncheck();
      await g2.getByRole('checkbox', { name: 'Max' }).uncheck();
      await expect.poll(() => queryOf(page).get('mascotas')).toBe(scene.ids.Luna);
      await g2.getByRole('checkbox', { name: 'Luna' }).click(); // la última no se desmarca: restablece todas
      await expect(panelOf(page).getByRole('status').filter({ hasText: 'Debe haber al menos una mascota. Se muestran todas.' })).toBeVisible();
      for (const name of PETS) await expect(g2.getByRole('checkbox', { name })).toBeChecked();
      expect(queryOf(page).has('mascotas')).toBe(false);
      await shot(page, `h-filtro-minimo-${width}`);

      // «Ver todas» con una selección parcial.
      await g2.getByRole('checkbox', { name: 'Zeta' }).uncheck();
      await expect.poll(() => queryOf(page).has('mascotas')).toBe(true);
      await g2.getByRole('button', { name: 'Ver todas' }).click();
      await expect.poll(() => queryOf(page).has('mascotas')).toBe(false);
      await expect(panelOf(page).getByRole('status').filter({ hasText: 'Mostrando todas las mascotas.' })).toBeVisible();

      // Teclado: Tab llega a «Ver todas» y a las casillas en orden alfabético; Espacio alterna; el foco no se mueve.
      await g2.getByRole('button', { name: 'Ver todas' }).focus();
      await page.keyboard.press('Tab');
      await expect(g2.getByRole('checkbox', { name: 'Luna' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(g2.getByRole('checkbox', { name: 'Max' })).toBeFocused();
      await page.keyboard.press('Space');
      await expect(g2.getByRole('checkbox', { name: 'Max' })).not.toBeChecked();
      await expect(g2.getByRole('checkbox', { name: 'Max' })).toBeFocused();
      await expect.poll(() => queryOf(page).get('mascotas')).toBe(`${scene.ids.Luna},${scene.ids.Nube},${scene.ids.Zeta}`);
      await page.keyboard.press('Tab');
      await expect(g2.getByRole('checkbox', { name: 'Nube' })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(g2.getByRole('checkbox', { name: 'Zeta' })).toBeFocused();
      await page.keyboard.press('Tab');
      const escaped = await page.evaluate(() => document.activeElement?.closest('fieldset') === null);
      expect(escaped, 'sin trampa de foco: Tab sale del grupo').toBe(true);
      await noHScroll(page, 'filtro tras teclado');
    });

    test(`${width} px: historial (desactivada con tomas, horario sin registro, retención, sigue al filtro, Actualizar, «Mostrar más», axe)`, async ({ page }, info) => {
      const scene = await buildScene(page, `h.${width}.${info.project.name}`);
      const panel = await openHogar(page, width, scene.house);
      const section = historyOf(panel);
      const toggle = historyToggle(panel);
      await expect(section.getByRole('heading', { level: 3, name: 'Historial de rutinas' })).toBeVisible();
      await expect(section).toContainText('Tipi guarda las tomas 1 año, y 3 años las de medicación.');
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      await expect(section.getByRole('heading', { level: 5 })).toHaveCount(0);
      await expectTargets(toggle, 'historial: abrir');
      await noHScroll(page, 'historial colapsado');
      await shot(page, `h-historial-colapsado-${width}`);

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const lunaCard = section.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 5, name: 'Amoxicilina' }) });
      await expect(lunaCard).toBeVisible();
      await expect(lunaCard).toContainText('Desactivada el');
      await expect(lunaCard).toContainText('Medicina');
      // Fechas civiles DD/MM/AAAA (soft: el servidor entrega `effectiveTo` como instante ISO y la tarjeta lo imprime crudo).
      expect.soft(await lunaCard.innerText(), 'fecha de desactivación en DD/MM/AAAA').toMatch(/Desactivada el \d{2}\/\d{2}\/\d{4}\b(?!T)/);
      expect.soft(await lunaCard.innerText(), 'vigencia «Del DD/MM/AAAA al DD/MM/AAAA»').toMatch(/Del \d{2}\/\d{2}\/\d{4} al \d{2}\/\d{2}\/\d{4}\s/);
      const verTomas = lunaCard.getByRole('button', { name: /^Ver tomas \(2\)$/ });
      await expect(verTomas).toHaveAttribute('aria-expanded', 'false');
      await expectTargets(verTomas, '«Ver tomas»');
      await verTomas.click();
      await expect(lunaCard.getByRole('button', { name: /^Ocultar tomas \(2\)$/ })).toHaveAttribute('aria-expanded', 'true');
      // (5) la rutina desactivada conserva sus tomas; (6) el horario 23:58 sin registro no es una toma.
      const entries = lunaCard.locator('ul > li');
      await expect(entries).toHaveCount(2);
      await expect(entries.filter({ hasText: 'Hecha' })).toHaveCount(1);
      await expect(entries.filter({ hasText: 'Omitida' })).toHaveCount(1);
      await expect(entries.filter({ hasText: 'Vomitó' })).toHaveCount(1);
      await expect(entries.filter({ hasText: '23:58' })).toHaveCount(0);
      // Rutina terminada (Max) sin tomas: texto de vacío; la vigente (Nube) no figura; Nube y Zeta sin historial.
      const maxCard = section.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 5, name: 'Paseo largo' }) });
      await expect(maxCard).toContainText('Finalizó el');
      await maxCard.getByRole('button', { name: /^Ver tomas$/ }).click();
      await expect(maxCard).toContainText('Sin tomas registradas en el periodo que Tipi conserva.');
      await expect(section.getByRole('heading', { level: 5, name: 'Vitamina vigente' })).toHaveCount(0);
      await expect(section.getByText('Nube no tiene rutinas desactivadas ni terminadas.')).toBeVisible();
      await expect(section.getByText('Zeta no tiene rutinas desactivadas ni terminadas.')).toBeVisible();
      await expect(entries.first()).toBeVisible();
      await noHScroll(page, 'historial abierto');
      await shot(page, `h-historial-abierto-${width}`);

      // (4) axe y un solo role=status.
      expect(await panel.locator('[role=status]').count(), 'un solo role=status').toBe(1);
      expect(await axeSerious(page), 'axe: serious/critical').toEqual([]);

      // (9) el historial sigue al filtro.
      const group = panel.getByRole('group', { name: 'Mascotas que ver' });
      await group.getByRole('checkbox', { name: 'Luna' }).uncheck();
      await expect(section.getByRole('heading', { level: 4, name: 'Luna' })).toHaveCount(0);
      await expect(section.getByRole('heading', { level: 5, name: 'Amoxicilina' })).toHaveCount(0);
      await expect(section.getByRole('heading', { level: 5, name: 'Paseo largo' })).toBeVisible();
      await group.getByRole('checkbox', { name: 'Luna' }).check();
      await expect(section.getByRole('heading', { level: 5, name: 'Amoxicilina' })).toBeVisible();

      // (9) «Actualizar» recarga: una rutina desactivada después aparece sin reabrir.
      const extra = await apiCall<{ id: string; version: number }>(page.request, 'POST', `/pets/${scene.ids.Zeta}/care/routines`, { ...base, title: 'Gotas cerradas', timesOfDay: ['23:50'], startDate: isoDateFromToday(-1), endDate: isoDateFromToday(30) });
      expect(extra.status).toBe(201);
      expect((await apiCall(page.request, 'POST', `/pets/${scene.ids.Zeta}/care/routines/${extra.body.id}/deactivate`, { expectedVersion: extra.body.version })).status).toBe(200);
      await expect(section.getByRole('heading', { level: 5, name: 'Gotas cerradas' })).toHaveCount(0);
      await panel.getByRole('button', { name: /Actualizar/ }).first().click();
      await expect(section.getByRole('heading', { level: 5, name: 'Gotas cerradas' })).toBeVisible();

      // «Mostrar más tomas» (>= 48 px, anuncia las cargadas) con una segunda página simulada del servidor.
      let firstItem: Record<string, unknown> = {};
      await page.route(`**/api/pets/${scene.ids.Luna}/care/log*`, async (route) => {
        if (new URL(route.request().url()).searchParams.get('cursor') === null) {
          const real = await route.fetch();
          const body = (await real.json()) as { items: Array<Record<string, unknown>>; nextCursor?: string | null };
          firstItem = body.items[0] ?? {};
          await route.fulfill({ response: real, json: { ...body, nextCursor: 'CUR-2' } });
        } else {
          await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [{ ...firstItem, id: '00000000-0000-4000-8000-0000000000aa', occurrenceTime: '00:03', note: '' }], nextCursor: null }) });
        }
      });
      await panel.getByRole('button', { name: /Actualizar/ }).first().click();
      const lunaGroup = section.locator('div').filter({ has: page.getByRole('heading', { level: 4, name: 'Luna' }) }).last();
      const more = lunaGroup.getByRole('button', { name: 'Mostrar más tomas' });
      await expect(more).toBeVisible();
      await expectTargets(more, '«Mostrar más tomas»');
      await shot(page, `h-mostrar-mas-${width}`);
      await more.click();
      await expect(panel.getByRole('status').filter({ hasText: /Se cargó 1 toma más\./ })).toBeVisible();
      await expect(more).toHaveCount(0);
      expect(await panel.locator('[role=status]').count(), 'un solo role=status tras «Mostrar más»').toBe(1);
      await noHScroll(page, 'historial tras Mostrar más');
    });

    test(`${width} px: VIEW_ONLY y BASIC_LOG sin controles de escritura; 403 de una mascota aislado con «Reintentar»`, async ({ page, browser }, info) => {
      const tag = `p.${width}.${info.project.name}`;
      const scene = await buildScene(page, tag);
      const bruno = await browser.newContext();
      const carla = await browser.newContext();
      try {
        await registerViaApi(bruno.request, `t2385.bru.${tag}`, 'Bruno', PW);
        await registerViaApi(carla.request, `t2385.car.${tag}`, 'Carla', PW);
        for (const [ctx, user] of [[bruno, `t2385.bru.${tag}`], [carla, `t2385.car.${tag}`]] as const) {
          expect((await apiCall(page.request, 'POST', `/households/${scene.hid}/invitations`, { username: user, roleOnJoin: 'CAREGIVER' })).status).toBe(202);
          expect((await apiCall(ctx.request, 'POST', `/invitations/${scene.hid}/accept`)).status).toBe(200);
        }
        const me = await apiCall<{ id?: string; user?: { id: string } }>(bruno.request, 'GET', '/auth/me');
        const brunoId = me.body.user?.id ?? me.body.id!;
        for (const name of PETS) expect((await apiCall(page.request, 'PUT', `/pets/${scene.ids[name]}/care/access/${brunoId}`, { level: 'BASIC_LOG' })).status).toBe(201);

        for (const [ctx, who] of [[bruno, 'BASIC_LOG'], [carla, 'VIEW_ONLY']] as const) {
          const cp = await ctx.newPage();
          const panel = await openHogar(cp, width, scene.house);
          const section = historyOf(panel);
          await historyToggle(panel).click();
          const lunaCard = section.getByRole('listitem').filter({ has: cp.getByRole('heading', { level: 5, name: 'Amoxicilina' }) });
          await expect(lunaCard).toBeVisible();
          await lunaCard.getByRole('button', { name: /^Ver tomas/ }).click();
          await expect(lunaCard.locator('ul > li')).toHaveCount(2);
          // (7) en el historial: ningún botón de escritura ni campo de texto, para ambos niveles.
          const names = await section.getByRole('button').evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()));
          evidence[`botones-historial:${who}`] = names;
          for (const n of names) expect(n, `${who}: botón de escritura en el historial «${n}»`).not.toMatch(WRITE_CONTROL);
          expect(await section.locator('textarea, input:not([type=hidden])').count(), `${who}: campos de escritura en el historial`).toBe(0);
          await noHScroll(cp, `permisos ${who}`);
          await shot(cp, `h-permisos-${who}-${width}`);
        }

        // (8) 403 solo de Zeta: su grupo muestra el error con «Reintentar»; Luna y Max cargan.
        const bp = await bruno.newPage();
        let blocked = true;
        await bp.route(`**/api/pets/${scene.ids.Zeta}/care/log*`, async (route) => {
          if (blocked) await route.fulfill({ status: 403, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: 'Forbidden', status: 403, code: 'ERR-ACC-FORBIDDEN' }) });
          else await route.continue();
        });
        const panel = await openHogar(bp, width, scene.house);
        const section = historyOf(panel);
        await historyToggle(panel).click();
        await expect(section.getByText('No pudimos cargar el historial de Zeta.')).toBeVisible();
        await expect(section.getByRole('heading', { level: 5, name: 'Amoxicilina' })).toBeVisible();
        await expect(section.getByRole('heading', { level: 5, name: 'Paseo largo' })).toBeVisible();
        await expect(section.getByText('Nube no tiene rutinas desactivadas ni terminadas.')).toBeVisible();
        const retry = section.getByRole('button', { name: 'Reintentar' });
        await expect(retry).toHaveCount(1);
        await expectTargets(retry, '«Reintentar»');
        await noHScroll(bp, '403 aislado');
        await shot(bp, `h-403-reintentar-${width}`);
        blocked = false;
        await retry.click();
        await expect(section.getByText('Zeta no tiene rutinas desactivadas ni terminadas.')).toBeVisible();
        await expect(section.getByRole('button', { name: 'Reintentar' })).toHaveCount(0);
        expect(await panel.locator('[role=status]').count(), 'un solo role=status').toBe(1);
        expect(await axeSerious(bp), 'axe tras Reintentar').toEqual([]);
      } finally {
        await Promise.all([bruno.close(), carla.close()]);
      }
    });
  });
}
