import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, e2eDatabasePath, householdIdByName, registerViaApi, seedActiveAccount } from '../visual/e2e-support.ts';

/**
 * T2336 (Feature 017, Bloque C, GH #120; `/keymaker`): E2E dirigido y accesibilidad con la app REAL (Chromium, `playwright.config.ts`: API y SPA en puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`, base SQLite nueva).
 * Dos cuentas con una Manada compartido: (1) «Mis mascotas» sin ajenas y manadas en orden (principal primero, resto alfabetico `es`); (2) crear una Manada con mascotas propias; (3) «Miembros» a 320/1024/1280 sin
 * scroll horizontal y con las medidas del acta /sati T2330 §6 (reflow, objetivos >= 48 px, columna de acciones, campo de invitar, separadores); (4) foco y anuncio del panel «Asignar mis mascotas» tras recargar
 * (MEDIA-1 de T2333); (5) axe sin violaciones serious/critical en las vistas del Bloque C. Cubre la medida real de BAJA-1 de T2335 (nombre de 40 caracteres sin espacios).
 *
 * @implements REQ-MPT17-001, REQ-MPT17-002, REQ-MPT17-003, REQ-MPT17-004, REQ-MPT17-005, NFR-017-004
 * Cubre SC-017-005
 */
const PW = 'ClaveE2E2026!';
const LONG = 'Abcdefghijklmnopqrstuvwxyzabcdefghijklmn'; // 40 caracteres sin espacios
const WIDTHS = [320, 1024, 1280] as const;
const TIPI_MAIN = 'Zeta Principal';
const tag = randomUUID().slice(0, 6);
const u = { ana: `ana.t36.${tag}`, beto: `beto.t36.${tag}`, carla: `carla.t36.${tag}`, dora: `dora.t36.${tag}`, eva: `eva.t36.${tag}` };

test.describe.configure({ mode: 'serial', timeout: 240_000 });

let anaCtx: BrowserContext;
let betoCtx: BrowserContext;
let ana: Page;
let beto: Page;
let mainId: string;
let lunaId: string;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(200_000);
  anaCtx = await browser.newContext();
  betoCtx = await browser.newContext();
  await registerViaApi(anaCtx.request, u.ana, 'Ana', PW);
  await registerViaApi(betoCtx.request, u.beto, 'Beto', PW);
  await seedActiveAccount(e2eDatabasePath(), u.carla, 'Carla', PW);
  await seedActiveAccount(e2eDatabasePath(), u.dora, LONG, PW);
  await seedActiveAccount(e2eDatabasePath(), u.eva, 'Eva', PW);
  lunaId = await createPetViaApi(anaCtx.request, 'Luna', 'CANINE');
  await createPetViaApi(anaCtx.request, 'Mishi', 'FELINE');
  await createPetViaApi(anaCtx.request, LONG, 'FELINE');
  await createPetViaApi(betoCtx.request, 'Rocky', 'CANINE');
  await apiPost(anaCtx.request, '/households', { name: TIPI_MAIN }); // el mas antiguo: el principal
  mainId = await householdIdByName(anaCtx.request, TIPI_MAIN);
  await apiPost(anaCtx.request, '/households', { name: 'Alfa' });
  for (const [who, role] of [[u.beto, 'CAREGIVER'], [u.carla, 'ADMIN'], [u.dora, 'READER']] as const) {
    await apiCall(anaCtx.request, 'POST', `/households/${mainId}/invitations`, { username: who, roleOnJoin: role });
  }
  for (const who of [u.beto, u.carla, u.dora]) {
    const ctx = who === u.beto ? betoCtx : await browser.newContext();
    if (who !== u.beto) await apiPost(ctx.request, '/auth/login', { username: who, password: PW }, 200);
    expect((await apiCall(ctx.request, 'POST', `/invitations/${mainId}/accept`)).status).toBeLessThan(300);
    if (who !== u.beto) await ctx.close();
  }
  await apiCall(anaCtx.request, 'POST', `/households/${mainId}/invitations`, { username: u.eva, roleOnJoin: 'READER' });
  expect((await apiCall(anaCtx.request, 'PUT', `/pets/${lunaId}/assignments/${mainId}`)).status).toBeLessThan(300);
  ana = await anaCtx.newPage();
  beto = await betoCtx.newPage();
});
test.afterAll(async () => {
  await anaCtx?.close();
  await betoCtx?.close();
});

const overflow = (page: Page): Promise<{ sw: number; cw: number; culprits: string[] }> =>
  page.evaluate(() => {
    const cw = document.documentElement.clientWidth;
    const culprits = [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > cw + 1).slice(0, 6).map((e) => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').slice(0, 60)}[${(e.textContent ?? '').slice(0, 20)}]@${Math.round(e.getBoundingClientRect().right)}`);
    return { sw: document.documentElement.scrollWidth, cw, culprits };
  });
const sized = async (pages: Page[], width: number): Promise<void> => {
  for (const p of pages) await p.setViewportSize({ width, height: 900 });
};

/** axe (WCAG 2.2 A/AA): devuelve las violaciones serious/critical como texto y deja una linea con el recuento total por vista y ancho. */
async function axeSeriousAt(page: Page, view: string, width: number): Promise<string[]> {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = result.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  console.log(`AXE ${view} @${width}px: violaciones=${result.violations.length} serious/critical=${serious.length} ${serious.map((v) => `${v.id}[${v.nodes.map((n) => n.target.join(' ')).join(' | ')}]`).join('; ')}`);
  return serious.map((v) => `${view}@${width}px ${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

async function openTipisMain(page: Page): Promise<void> {
  await page.goto('/households');
  await page.getByRole('heading', { level: 1, name: 'Manadas' }).waitFor();
  await page.getByRole('form', { name: 'Crear Manada' }).waitFor();
  const nav = page.getByRole('navigation', { name: 'Mis Manadas' });
  if (await nav.count() > 0) await nav.getByRole('button', { name: TIPI_MAIN }).click();
}
async function openTab(page: Page, name: 'Miembros' | 'Mascotas'): Promise<void> {
  await page.getByRole('tab', { name, exact: true }).click();
}

test('[REQ-MPT17-001] «Mis mascotas» muestra solo mascotas propias (Beto: Rocky, sin Luna de Ana) y Luna aparece bajo la Manada compartido', async () => {
  await beto.goto('/');
  await beto.getByRole('tablist', { name: 'Contexto de mascotas' }).waitFor();
  const mine = beto.getByRole('listbox', { name: 'Mascotas' }).getByRole('option');
  await expect(mine).toHaveCount(1);
  await expect(mine.first()).toContainText('Rocky');
  await expect(beto.getByRole('option', { name: /Luna/ })).toHaveCount(0);
  await beto.getByRole('tab', { name: TIPI_MAIN }).click();
  await expect(beto.getByRole('listbox', { name: 'Mascotas' }).getByRole('option', { name: /Luna/ })).toHaveCount(1);
  // Ana (titular de Luna, Mishi y la de 40 caracteres): las ve todas en «Mis mascotas».
  await ana.goto('/');
  await ana.getByRole('tablist', { name: 'Contexto de mascotas' }).waitFor();
  await expect(ana.getByRole('listbox', { name: 'Mascotas' }).getByRole('option')).toHaveCount(3);
});

test('[REQ-MPT17-002] las manadas salen con el principal primero y el resto alfabetico (selector de contexto y «Mis Manadas»)', async () => {
  await ana.goto('/');
  const tabs = ana.getByRole('tablist', { name: 'Contexto de mascotas' }).getByRole('tab');
  await expect(tabs).toHaveText(['Mis mascotas', TIPI_MAIN, 'Alfa']);
  await ana.goto('/households');
  await ana.getByRole('heading', { level: 1, name: 'Manadas' }).waitFor();
  await expect(ana.getByRole('navigation', { name: 'Mis Manadas' }).getByRole('button')).toHaveText([TIPI_MAIN, 'Alfa']);
});

test('[REQ-MPT17-003] crear una Manada con mascotas propias: se crea y solo quedan asignadas las marcadas', async () => {
  await ana.goto('/households');
  const form = ana.getByRole('form', { name: 'Crear Manada' });
  await form.waitFor();
  await expect(form.getByRole('checkbox')).toHaveCount(3);
  await form.getByLabel('Nombre de la nueva Manada').fill('Beta Con Mascotas');
  await form.getByRole('checkbox', { name: /Mishi/ }).check();
  await form.getByRole('checkbox', { name: new RegExp(LONG) }).check();
  await form.getByRole('button', { name: 'Crear Manada' }).click();
  await expect(ana.getByRole('navigation', { name: 'Mis Manadas' }).getByRole('button', { name: 'Beta Con Mascotas' })).toBeVisible({ timeout: 15_000 });
  const betaId = await householdIdByName(anaCtx.request, 'Beta Con Mascotas');
  const pets = await apiCall<{ pets: Array<{ profile: { name: string } }> }>(anaCtx.request, 'GET', `/households/${betaId}/pets`);
  expect(pets.body.pets.map((p) => p.profile.name).sort()).toEqual([LONG, 'Mishi'].sort());
  await expect(ana.getByRole('navigation', { name: 'Mis Manadas' }).getByRole('button')).toHaveText([TIPI_MAIN, 'Alfa', 'Beta Con Mascotas']);
});

test('[REQ-MPT17-005] «Miembros» a 320/1024/1280: sin scroll horizontal y con las medidas de sati §6 (acciones, invitar, objetivos de 48 px, separadores)', async () => {
  for (const width of WIDTHS) {
    await sized([ana], width);
    await openTipisMain(ana);
    await openTab(ana, 'Miembros');
    await ana.getByRole('heading', { name: /Miembros actuales/ }).waitFor();
    await ana.getByRole('form', { name: 'Invitar miembro' }).waitFor();
    await expect(ana.getByRole('list', { name: `Miembros de ${TIPI_MAIN}` }).getByRole('listitem').filter({ hasText: LONG })).toHaveCount(1);
    const o = await overflow(ana);
    expect(o.sw, `reflow @${width} ${JSON.stringify(o.culprits)}`).toBeLessThanOrEqual(o.cw);

    const m = await ana.evaluate(() => {
      const ul = document.querySelector('ul[aria-label^="Miembros de"]')!;
      const ulr = ul.getBoundingClientRect();
      const lis = [...ul.querySelectorAll(':scope > li')].map((li) => {
        const kids = [...li.children] as HTMLElement[];
        const info = kids[0]!.getBoundingClientRect();
        const acts = kids.filter((k) => k.tagName === 'SPAN').pop()!.getBoundingClientRect();
        const lir = li.getBoundingClientRect();
        return { name: (kids[0]!.textContent ?? '').slice(0, 14), liW: lir.width, liLeft: lir.left, actW: acts.width, actLeft: acts.left, actTop: acts.top, infoTop: info.top, infoBottom: info.bottom, actRight: acts.right, liRight: lir.right, actH: acts.height, infoRight: info.right };
      });
      const h4 = [...document.querySelectorAll('h4')].map((h) => h.textContent ?? '');
      // Cada h4 tras el primero: el ancestro mas cercano con borde superior de 1 px y su relleno superior (separacion respecto de la seccion anterior).
      const seps = [...document.querySelectorAll('h4')].slice(1).map((h) => {
        let el: HTMLElement | null = h.parentElement;
        while (el !== null && !(getComputedStyle(el).borderTopWidth === '1px' && getComputedStyle(el).borderTopStyle === 'solid')) el = el.parentElement;
        return el === null ? -1 : parseFloat(getComputedStyle(el).paddingTop);
      });
      void ulr;
      return { lis, h4, seps };
    });
    // §6.5 columna de acciones
    for (const l of m.lis.filter((x) => x.actH > 0)) {
      if (width < 640) {
        expect(l.actTop, `acciones bajo la info @${width} ${l.name}`).toBeGreaterThanOrEqual(l.infoBottom - 1);
        expect(Math.abs(l.actW - l.liW), `acciones a todo el ancho @${width} ${l.name}`).toBeLessThanOrEqual(2);
      } else {
        expect(Math.abs(l.actRight - l.liRight), `borde derecho acciones @${width} ${l.name}`).toBeLessThanOrEqual(1);
        expect(Math.abs(l.actTop - l.infoTop), `parte superior acciones/info @${width} ${l.name}`).toBeLessThanOrEqual(2);
        expect(l.actLeft, `acciones a la derecha de la info @${width} ${l.name}`).toBeGreaterThanOrEqual(l.infoRight - 1);
      }
    }
    // §6.6 encabezados en orden literal y separadores
    expect(m.h4.map((t) => t.replace(/\s+\(\d+\)/, ''))).toEqual(['Miembros actuales', 'Invitaciones enviadas', 'Invitar a una persona']);
    for (const pt of m.seps) expect(pt, `separacion >= 24 px @${width}`).toBeGreaterThanOrEqual(24);

    // §6.2 objetivos >= 48 px (botones, selects, campo de invitar), separacion vertical >= 8 px entre apilados
    const targets = await ana.evaluate(() => {
      const root = document.querySelector('[role=tabpanel]')!;
      return [...root.querySelectorAll('button, select, input:not([type=checkbox]):not([type=hidden]), a[href]')]
        .filter((e) => (e as HTMLElement).offsetParent !== null)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return { label: (e.getAttribute('aria-label') ?? e.textContent ?? e.tagName).trim().slice(0, 30), h: r.height, top: r.top, bottom: r.bottom, left: r.left, right: r.right };
        });
    });
    expect(targets.length).toBeGreaterThan(4);
    for (const t of targets) expect(t.h, `objetivo "${t.label}" @${width}`).toBeGreaterThanOrEqual(47.5);
    for (let i = 1; i < targets.length; i += 1) {
      const a = targets[i - 1]!;
      const b = targets[i]!;
      const stacked = b.top >= a.bottom - 0.5 && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4;
      if (stacked) expect(b.top - a.bottom, `separacion vertical "${a.label}"/"${b.label}" @${width}`).toBeGreaterThanOrEqual(7.5);
    }

    // §6.7 campo de invitar: 320 una columna al 100 %; >= 768 «Invitar por usuario» y «Rol al unirse» en la misma fila y el boton debajo, a la izquierda
    const inv = await ana.evaluate(() => {
      const f = document.querySelector('form[aria-label="Invitar miembro"]')!;
      const fr = f.getBoundingClientRect();
      const lab = [...f.querySelectorAll('label')].filter((l) => /Invitar por usuario|Rol al unirse/.test(l.textContent ?? '')).map((l) => l.getBoundingClientRect());
      const b = f.querySelector('button[type=submit]')!.getBoundingClientRect();
      return { fl: fr.left, fw: fr.width, lab: lab.map((r) => ({ top: r.top, left: r.left, w: r.width, bottom: r.bottom })), b: { left: b.left, top: b.top, h: b.height } };
    });
    expect(inv.lab).toHaveLength(2);
    if (width < 768) {
      for (const l of inv.lab) expect(l.w, `campo de invitar al 100 % @${width}`).toBeGreaterThanOrEqual(inv.fw - 2);
      expect(inv.lab[1]!.top).toBeGreaterThanOrEqual(inv.lab[0]!.bottom - 1);
    } else {
      expect(Math.abs(inv.lab[0]!.top - inv.lab[1]!.top), `etiquetas en la misma fila @${width}`).toBeLessThanOrEqual(1);
      expect(inv.b.top).toBeGreaterThanOrEqual(Math.max(inv.lab[0]!.bottom, inv.lab[1]!.bottom) - 1);
      expect(Math.abs(inv.b.left - inv.fl), `boton Invitar alineado a la izquierda @${width}`).toBeLessThanOrEqual(2);
    }
    console.log(`MIEMBROS @${width}px: sw=${o.sw} cw=${o.cw}; li=${m.lis.length}; objetivos=${targets.length} (min ${Math.min(...targets.map((t) => t.h)).toFixed(1)} px); h4=${JSON.stringify(m.h4)}; paddings=${JSON.stringify(m.seps)}`);
  }
});

test('[REQ-MPT17-003][MEDIA-1 T2333] panel «Asignar mis mascotas»: tras asignar y recargar la lista el foco queda en el h4 y el mensaje role=status sigue visible', async () => {
  await sized([ana], 1024);
  await openTipisMain(ana);
  await openTab(ana, 'Mascotas');
  const panel = ana.getByRole('region', { name: 'Asignar mis mascotas' });
  await panel.waitFor();
  const reloads: string[] = [];
  ana.on('response', (r) => { if (/\/api\/households\/[^/]+\/pets(\?|$)/.test(r.url()) && r.request().method() === 'GET') reloads.push(r.url()); });
  await panel.getByRole('checkbox', { name: /Mishi/ }).check();
  await panel.getByRole('button', { name: 'Asignar a la Manada' }).click();
  const status = ana.getByRole('status').filter({ hasText: '1 mascota asignada a esta Manada.' });
  await expect(status).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => reloads.length, { timeout: 15_000 }).toBeGreaterThan(0); // la lista de mascotas de la Manada se recargo tras la asignacion
  await ana.waitForTimeout(800);
  await expect(ana.getByRole('heading', { level: 4, name: 'Asignar mis mascotas' })).toBeFocused();
  await expect(status).toBeVisible();
  await expect(ana.getByRole('list', { name: `Mascotas de ${TIPI_MAIN}` }).getByText('Mishi')).toBeVisible();
});

test('[REQ-MPT17-004] aviso de consulta: variante A (titular) con el boton «Gestionar en Mis mascotas» de 48 px; variante B (no titular) sin boton', async () => {
  for (const width of WIDTHS) {
    await sized([ana, beto], width);
    await ana.goto('/');
    await ana.getByRole('tab', { name: TIPI_MAIN }).click();
    const bannerA = ana.getByRole('region', { name: 'Vista de consulta' });
    await bannerA.waitFor();
    await expect(ana.locator('#pet-title')).toHaveText('Luna'); // la ficha ya es la de la Manada (no la mascota activa del contexto anterior)
    await expect(bannerA).toContainText('usa «Gestionar en Mis mascotas»');
    const button = bannerA.getByRole('button', { name: 'Gestionar en Mis mascotas' });
    const h = (await button.boundingBox())!.height;
    expect(h, `boton Gestionar @${width}`).toBeGreaterThanOrEqual(47.5);
    const oa = await overflow(ana);
    expect(oa.sw, JSON.stringify(oa.culprits)).toBeLessThanOrEqual(oa.cw);
    await beto.goto('/');
    await beto.getByRole('tab', { name: TIPI_MAIN }).click();
    const bannerB = beto.getByRole('region', { name: 'Vista de consulta' });
    await bannerB.waitFor();
    await expect(bannerB).not.toContainText('Gestionar');
    await expect(bannerB.getByRole('button')).toHaveCount(0);
    const ob = await overflow(beto);
    expect(ob.sw, JSON.stringify(ob.culprits)).toBeLessThanOrEqual(ob.cw);
  }
});

test('[NFR-017-004] axe: sin violaciones serious/critical en las vistas del Bloque C (320/1024/1280)', async () => {
  const findings: string[] = [];
  for (const width of WIDTHS) {
    await sized([ana, beto], width);
    await ana.goto('/households');
    await ana.getByRole('form', { name: 'Crear Manada' }).waitFor();
    await ana.getByRole('checkbox').first().waitFor();
    findings.push(...(await axeSeriousAt(ana, 'Manadas-crear-con-selector', width)));
    await openTipisMain(ana);
    await openTab(ana, 'Miembros');
    await ana.getByRole('form', { name: 'Invitar miembro' }).waitFor();
    findings.push(...(await axeSeriousAt(ana, 'Manadas-Miembros', width)));
    await openTab(ana, 'Mascotas');
    await ana.getByRole('region', { name: 'Asignar mis mascotas' }).or(ana.getByText('Todas tus mascotas ya están en esta Manada.')).first().waitFor();
    findings.push(...(await axeSeriousAt(ana, 'Manadas-Mascotas-panel', width)));
    await ana.goto('/');
    await ana.getByRole('listbox', { name: 'Mascotas' }).waitFor();
    findings.push(...(await axeSeriousAt(ana, 'Mis-mascotas', width)));
    await ana.getByRole('tab', { name: TIPI_MAIN }).click();
    await ana.getByRole('region', { name: 'Vista de consulta' }).waitFor();
    findings.push(...(await axeSeriousAt(ana, 'Aviso-consulta-A', width)));
    await beto.goto('/');
    await beto.getByRole('tab', { name: TIPI_MAIN }).click();
    await beto.getByRole('region', { name: 'Vista de consulta' }).waitFor();
    findings.push(...(await axeSeriousAt(beto, 'Aviso-consulta-B', width)));
  }
  expect(findings).toEqual([]);
});
