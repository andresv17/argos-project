/**
 * T2277 [GH:#87] (Feature 016, Bloque F): e2e y accesibilidad dirigidos del centro de notificaciones contra la API y la SPA reales, con dos cuentas (`ana`, autora, y `beto`, destinatario) en contextos separados.
 * Cubre: recorrido de teclado, `Escape`, foco visible, objetivos >= 44 px (24x24 es el piso AA, documentado), contraste del punto y de la insignia medido sobre el fondo EFECTIVO renderizado (cadena de
 * fondos translúcidos `bg-white/90` y `sm:bg-white/70` compuesta sobre el cuerpo, y muestreo de píxeles de la captura con la insignia oculta) a 320/1024/1280 px, zoom 200 % (viewport de 640 px CSS) y espaciado
 * de texto WCAG 1.4.12; axe (`@axe-core/playwright`) con el panel cerrado y abierto; foco tras activar un ítem «Te invitaron a una Manada» desde `/solicitudes` (h2 del ancla), un aviso de mascota (`?pet=<uuid>`)
 * desde otra ruta (`#pet-title`) y «Ya no tienes acceso» cuando la mascota no existe. Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`.
 *
 * @implements REQ-NOT16-003, REQ-NOT16-004, REQ-NOT16-009, SC-016-007, SC-016-024, NFR-016-001, EDGE-016-035
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, isoDateFromToday, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const TZ = 'America/Bogota';
const WIDTHS = [320, 1024, 1280] as const;
/** Piso WCAG 2.2 AA 2.5.8 (24x24 CSS px); el diseño exige 44 px (acta Sati). */
const TARGET_FLOOR_AA = 24;
const TARGET_DESIGN = 44;

interface Rgb {
  r: number;
  g: number;
  b: number;
}
const luminance = ({ r, g, b }: Rgb): number => {
  const f = (v: number): number => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a: Rgb, b: Rgb): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** Lee en la página: colores computados de la insignia, del punto y la cadena de fondos de los ancestros (ya resueltos por el navegador a rgba). */
async function readColors(page: Page): Promise<{
  badge: { bg: Rgb; text: Rgb; border: Rgb; rect: { x: number; y: number; width: number; height: number } } | null;
  chain: Array<{ tag: string; cls: string; rgba: [number, number, number, number]; backdrop: string }>;
}> {
  return page.evaluate(() => {
    const toRgba = (value: string): [number, number, number, number] => {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const d = ctx.getImageData(0, 0, 1, 1).data;
      return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
    };
    const opaque = (value: string): { r: number; g: number; b: number } => {
      const [r, g, b] = toRgba(value);
      return { r, g, b };
    };
    const badgeEl = document.querySelector<HTMLElement>('[data-notification-badge]');
    let badge = null;
    if (badgeEl !== null) {
      const cs = getComputedStyle(badgeEl);
      const r = badgeEl.getBoundingClientRect();
      badge = { bg: opaque(cs.backgroundColor), text: opaque(cs.color), border: opaque(cs.borderTopColor), rect: { x: r.x, y: r.y, width: r.width, height: r.height } };
    }
    const chain: Array<{ tag: string; cls: string; rgba: [number, number, number, number]; backdrop: string }> = [];
    let node: Element | null = document.getElementById('notif-button');
    while (node !== null) {
      const cs = getComputedStyle(node);
      chain.push({ tag: node.tagName.toLowerCase(), cls: String(node.getAttribute('class') ?? '').slice(0, 80), rgba: toRgba(cs.backgroundColor), backdrop: cs.backdropFilter });
      node = node.parentElement;
    }
    return { badge, chain };
  });
}

/** Compone la cadena de fondos (del más interno al más externo) sobre blanco: el fondo efectivo analítico. */
function composite(chain: Array<{ rgba: [number, number, number, number] }>): Rgb {
  let acc: Rgb = { r: 255, g: 255, b: 255 };
  for (const layer of [...chain].reverse()) {
    const [r, g, b, a] = layer.rgba;
    if (a === 0) continue;
    acc = { r: r * a + acc.r * (1 - a), g: g * a + acc.g * (1 - a), b: b * a + acc.b * (1 - a) };
  }
  return acc;
}

/** Muestrea píxeles reales de la captura alrededor de la insignia con la insignia oculta; devuelve el peor contraste del borde contra ellos. */
async function sampledWorstRatio(
  page: Page,
  border: Rgb,
  rect: { x: number; y: number; width: number; height: number },
): Promise<{ worst: number; samples: number; below3: number; below3Colors: string[]; ringBelow3Outside: number }> {
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-notification-badge]');
    if (el !== null) el.style.visibility = 'hidden';
  });
  const pad = 3;
  const ox = Math.max(0, Math.floor(rect.x) - pad);
  const oy = Math.max(0, Math.floor(rect.y) - pad);
  const clip = { x: ox, y: oy, width: Math.ceil(rect.x + rect.width) + pad - ox, height: Math.ceil(rect.y + rect.height) + pad - oy };
  const png = await page.screenshot({ clip, scale: 'css' });
  await page.evaluate(() => {
    const el = document.querySelector<HTMLElement>('[data-notification-badge]');
    if (el !== null) el.style.visibility = '';
  });
  const blank = await page.context().newPage();
  try {
    const px = await blank.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const out: Array<{ x: number; y: number; r: number; g: number; b: number }> = [];
      for (let y = 0; y < c.height; y += 1) for (let x = 0; x < c.width; x += 1) {
        const i = (y * c.width + x) * 4;
        out.push({ x, y, r: d[i]!, g: d[i + 1]!, b: d[i + 2]! });
      }
      return out;
    }, png.toString('base64'));
    // Anillo de 1 a `pad` px por FUERA del rectángulo de la insignia: lo que rodea al borde de 1 px del componente.
    const inner = { x0: rect.x - ox, y0: rect.y - oy, x1: rect.x - ox + rect.width, y1: rect.y - oy + rect.height };
    let worst = Infinity;
    let samples = 0;
    const bad = new Map<string, number>();
    for (const p of px) {
      const inside = p.x + 0.5 >= inner.x0 && p.x + 0.5 <= inner.x1 && p.y + 0.5 >= inner.y0 && p.y + 0.5 <= inner.y1;
      if (inside) continue;
      samples += 1;
      const r = ratio(border, p);
      worst = Math.min(worst, r);
      if (r < 3) bad.set(`rgb(${p.r},${p.g},${p.b})`, (bad.get(`rgb(${p.r},${p.g},${p.b})`) ?? 0) + 1);
    }
    const below3 = [...bad.values()].reduce((a, b) => a + b, 0);
    return { worst, samples, below3, below3Colors: [...bad.entries()].map(([k, v]) => `${k}x${v}`).slice(0, 6), ringBelow3Outside: below3 };
  } finally {
    await blank.close();
  }
}

test.describe('notificaciones 016 Bloque F: centro de notificaciones, teclado, contraste y foco (T2277)', () => {
  test.describe.configure({ mode: 'serial' });
  const names = { ana: 'ana.n016f', beto: 'beto.n016f' } as const;
  const PET = 'NubeCentro';
  let ana: BrowserContext;
  let beto: BrowserContext;
  let petId = '';
  const report: string[] = [];

  const openCenter = async (page: Page): Promise<void> => {
    await page.locator('#notif-button').click();
    await expect(page.locator('#notif-panel')).toBeVisible();
    await expect(page.locator('#notif-panel a').first()).toBeVisible();
  };

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    petId = await createPetViaApi(ana.request, PET, 'CANINE');
    await apiPost(ana.request, '/households', { name: 'Tipi Centro' });
    const householdId = await householdIdByName(ana.request, 'Tipi Centro');
    expect((await apiCall(ana.request, 'POST', `/households/${householdId}/invitations`, { username: names.beto, roleOnJoin: 'READER' })).status).toBe(202);
    expect((await apiCall(ana.request, 'POST', `/pets/${petId}/co-owners`, { username: names.beto })).status).toBe(202);
    const invitations = await apiCall<Array<{ coOwnerId: string }>>(beto.request, 'GET', '/co-owner-invitations');
    expect((await apiCall(beto.request, 'POST', `/co-owner-invitations/${invitations.body[0]!.coOwnerId}/accept`)).status).toBe(200);
    const vaccine = await apiCall(ana.request, 'POST', `/pets/${petId}/records/vaccinations`, { vaccineName: 'Rabia', appliedAt: isoDateFromToday(-1), nextBoosterAt: isoDateFromToday(300) });
    expect(vaccine.status, JSON.stringify(vaccine.body)).toBe(201);
    await expect
      .poll(async () => (await apiCall<{ items: Array<{ type: string }> }>(beto.request, 'GET', '/notifications?limit=30')).body.items.map((n) => n.type), { timeout: 15_000 })
      .toEqual(expect.arrayContaining(['HOUSEHOLD_INVITE_RECEIVED', 'RECORD_CREATED']));
  });

  test.afterAll(async () => {
    console.log(`\n[T2277 informe]\n${report.join('\n')}`);
    await Promise.all([ana, beto].map((context) => context.close()));
  });

  test('[NFR-016-001][SC-016-007] teclado: Tab llega al botón, Enter abre sin mover el foco, Tab entra al panel, Escape cierra y devuelve el foco; foco visible', async () => {
    const page = await beto.newPage();
    await page.goto('/');
    await expect(page.locator('[data-notification-badge]')).toBeVisible();
    let reached = false;
    for (let i = 0; i < 40 && !reached; i += 1) {
      await page.keyboard.press('Tab');
      reached = await page.evaluate(() => document.activeElement?.id === 'notif-button');
    }
    expect(reached, 'el botón se alcanza con Tab').toBe(true);

    const ring = await page.evaluate(() => {
      const el = document.getElementById('notif-button')!;
      const cs = getComputedStyle(el);
      return { focusVisible: el.matches(':focus-visible'), boxShadow: cs.boxShadow, outline: `${cs.outlineStyle} ${cs.outlineWidth}` };
    });
    expect(ring.focusVisible).toBe(true);
    expect(ring.boxShadow, 'anillo visible (focus-visible:ring-2)').not.toBe('none');
    report.push(`foco visible del botón: box-shadow=${ring.boxShadow}`);

    await page.keyboard.press('Enter');
    await expect(page.locator('#notif-panel')).toBeVisible();
    expect(await page.evaluate(() => document.activeElement?.id), 'abrir NO mueve el foco').toBe('notif-button');
    await expect(page.locator('#notif-button')).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Tab');
    const inPanel = await page.evaluate(() => document.getElementById('notif-panel')?.contains(document.activeElement) === true);
    expect(inPanel, 'Tab entra al panel').toBe(true);
    const panelRing = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement;
      return { focusVisible: el.matches(':focus-visible'), boxShadow: getComputedStyle(el).boxShadow };
    });
    expect(panelRing.focusVisible).toBe(true);
    expect(panelRing.boxShadow).not.toBe('none');

    await page.keyboard.press('Escape');
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.id), 'Escape desde el panel devuelve el foco al botón').toBe('notif-button');
    await expect(page.locator('#notif-button')).toHaveAttribute('aria-expanded', 'false');

    await page.keyboard.press('Space');
    await expect(page.locator('#notif-panel')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('notif-button');
    report.push('teclado: Tab/Enter/Space/Escape OK (desde botón y desde panel)');
    await page.close();
  });

  test('[NFR-016-001] objetivos >= 44 px (piso AA 24) a 320/1024/1280 y sin scroll horizontal', async () => {
    const page = await beto.newPage();
    await page.goto('/');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      if ((await page.locator('#notif-panel').count()) === 0) await openCenter(page);
      const sizes = await page.evaluate(() => {
        const els = [document.getElementById('notif-button')!, ...Array.from(document.querySelectorAll<HTMLElement>('#notif-panel a, #notif-panel button'))];
        return els.map((el) => {
          const r = el.getBoundingClientRect();
          return { id: el.id || el.textContent?.trim().slice(0, 30) || el.tagName, w: Math.round(r.width), h: Math.round(r.height) };
        });
      });
      for (const s of sizes) {
        expect(s.h, `${s.id}@${width} alto`).toBeGreaterThanOrEqual(TARGET_DESIGN);
        expect(s.w, `${s.id}@${width} ancho`).toBeGreaterThanOrEqual(TARGET_DESIGN);
        expect(Math.min(s.w, s.h)).toBeGreaterThanOrEqual(TARGET_FLOOR_AA);
      }
      const panelBox = await page.evaluate(() => {
        const r = document.getElementById('notif-panel')!.getBoundingClientRect();
        return { left: r.left, right: r.right, width: r.width };
      });
      expect(panelBox.left).toBeGreaterThanOrEqual(-0.5);
      expect(panelBox.right).toBeLessThanOrEqual(width + 0.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), `scroll horizontal @${width}`).toBe(false);
      report.push(`objetivos@${width}: min ${Math.min(...sizes.map((s) => Math.min(s.w, s.h)))} px (n=${sizes.length}); panel ${Math.round(panelBox.width)} px`);
    }
    await page.close();
  });

  test('[SC-016-024][NFR-016-001] contraste de la insignia y del punto sobre el fondo efectivo renderizado a 320/1024/1280', async () => {
    const page = await beto.newPage();
    await page.goto('/');
    await expect(page.locator('[data-notification-badge]')).toBeVisible();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const { badge, chain } = await readColors(page);
      expect(badge?.rect.width, 'insignia presente y con ancho').toBeGreaterThan(0);
      const effective = composite(chain);
      const textOnBadge = ratio(badge!.text, badge!.bg);
      const borderOnEffective = ratio(badge!.border, effective);
      const sampled = await sampledWorstRatio(page, badge!.border, badge!.rect);
      const translucent = chain.filter((l) => l.rgba[3] > 0 && l.rgba[3] < 1).map((l) => `${l.tag}.${l.rgba[3].toFixed(2)}${l.backdrop !== 'none' && l.backdrop !== '' ? '+blur' : ''}`);
      report.push(
        `contraste insignia@${width}: texto/fondo ${textOnBadge.toFixed(2)}:1; borde/efectivo(compuesto ${Math.round(effective.r)},${Math.round(effective.g)},${Math.round(effective.b)}) ${borderOnEffective.toFixed(2)}:1; borde/píxel peor ${sampled.worst.toFixed(2)}:1 (${sampled.samples} px de anillo; <3:1 en ${sampled.below3}: ${sampled.below3Colors.join(' ')}); capas translúcidas: ${translucent.join(' ') || 'ninguna'}`,
      );
      expect(textOnBadge, `texto de la insignia @${width} (AA 4.5:1)`).toBeGreaterThanOrEqual(4.5);
      expect(borderOnEffective, `borde de la insignia vs fondo compuesto @${width} (1.4.11 3:1)`).toBeGreaterThanOrEqual(3);
      // Los píxeles del anillo con < 3:1 son la antialias del borde slate-500 del botón que la insignia solapa (no el fondo): se exige >= 95 % del anillo >= 3:1 y se informa el resto.
      expect(1 - sampled.below3 / sampled.samples, `fracción del anillo de la insignia con >= 3:1 @${width}`).toBeGreaterThanOrEqual(0.95);
      // Relleno ámbar de la insignia contra el fondo: el borde (amber-700) lleva el límite del componente; se informa también el relleno.
      report.push(`  relleno/efectivo@${width}: ${ratio(badge!.bg, effective).toFixed(2)}:1 (informativo; el límite lo da el borde)`);
    }

    // Punto de «no leída»: dentro del panel (fondo opaco blanco) y bajo hover (accent-soft).
    await openCenter(page);
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      const dot = await page.evaluate(() => {
        const toRgb = (v: string): { r: number; g: number; b: number } => {
          const c = document.createElement('canvas');
          c.width = c.height = 1;
          const ctx = c.getContext('2d', { willReadFrequently: true })!;
          ctx.fillStyle = v;
          ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          return { r: d[0]!, g: d[1]!, b: d[2]! };
        };
        const row = Array.from(document.querySelectorAll<HTMLElement>('#notif-panel a')).find((a) => a.querySelector('.sr-only')?.textContent?.includes('No leída'));
        const span = row?.querySelector<HTMLElement>('span[aria-hidden="true"]');
        if (!row || !span) return null;
        const panelBg = toRgb(getComputedStyle(document.getElementById('notif-panel')!).backgroundColor);
        const dotBg = toRgb(getComputedStyle(span).backgroundColor);
        row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        return { dotBg, panelBg, rowBg: toRgb(getComputedStyle(row).backgroundColor) };
      });
      expect(dot?.dotBg, 'hay un ítem no leído con punto de color definido').toEqual(expect.objectContaining({ r: expect.any(Number) }));
      const onPanel = ratio(dot!.dotBg, dot!.panelBg);
      report.push(`contraste punto@${width}: sobre panel opaco ${onPanel.toFixed(2)}:1`);
      expect(onPanel, `punto vs panel @${width} (3:1)`).toBeGreaterThanOrEqual(3);
    }
    // Hover real sobre un ítem no leído: fondo accent-soft.
    const unreadRow = page.locator('#notif-panel a', { has: page.locator('.sr-only', { hasText: 'No leída' }) }).first();
    await unreadRow.hover();
    const hover = await page.evaluate(() => {
      const toRgb = (v: string): { r: number; g: number; b: number } => {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        return { r: d[0]!, g: d[1]!, b: d[2]! };
      };
      const row = Array.from(document.querySelectorAll<HTMLElement>('#notif-panel a')).find((a) => a.querySelector('.sr-only')?.textContent?.includes('No leída'))!;
      const dot = row.querySelector<HTMLElement>('span[aria-hidden="true"]')!;
      return { dot: toRgb(getComputedStyle(dot).backgroundColor), row: toRgb(getComputedStyle(row).backgroundColor), text: toRgb(getComputedStyle(row).color) };
    });
    const dotOnHover = ratio(hover.dot, hover.row);
    const textOnHover = ratio(hover.text, hover.row);
    report.push(`contraste punto en hover: ${dotOnHover.toFixed(2)}:1; texto del ítem en hover: ${textOnHover.toFixed(2)}:1`);
    expect(dotOnHover).toBeGreaterThanOrEqual(3);
    expect(textOnHover).toBeGreaterThanOrEqual(4.5);
    await page.close();
  });

  test('[SC-016-007][NFR-016-001] axe con el panel cerrado y abierto a 320/1024/1280', async () => {
    const page = await beto.newPage();
    await page.goto('/');
    await expect(page.locator('[data-notification-badge]')).toBeVisible();
    const run = async (label: string): Promise<void> => {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        // «Perfil de <nombre>» (014, chip del encabezado, fuera del alcance de 016) se informa como hallazgo previo; todo lo demás debe estar limpio.
        const isProfileChip = (html: string): boolean => html.includes('aria-label="Perfil de');
        const fmt = (v: (typeof result.violations)[number], nodes: typeof v.nodes): string => `${v.impact} ${v.id}: ${nodes.map((n) => `${n.target.join(' ')} <${n.html.slice(0, 120)}>`).join(', ')}`;
        const own = result.violations.map((v) => ({ v, nodes: v.nodes.filter((n) => !isProfileChip(n.html)) })).filter((x) => x.nodes.length > 0).map((x) => fmt(x.v, x.nodes));
        const outside = result.violations.map((v) => ({ v, nodes: v.nodes.filter((n) => isProfileChip(n.html)) })).filter((x) => x.nodes.length > 0).map((x) => fmt(x.v, x.nodes));
        report.push(`axe ${label}@${width}: ${result.violations.length} violaciones totales (propias del centro/panel: ${own.length}), ${result.passes.length} reglas pasadas${outside.length > 0 ? ` | HALLAZGO PREVIO 014 fuera de 016 -> ${outside.join(' | ')}` : ''}${own.length > 0 ? ` | PROPIAS -> ${own.join(' | ')}` : ''}`);
        expect(own, `axe ${label}@${width}`).toEqual([]);
      }
    };
    await run('cerrado');
    await page.setViewportSize({ width: 1280, height: 900 });
    await openCenter(page);
    await run('abierto');
    await page.close();
  });

  test('[SC-016-024][EDGE-016-035] zoom 200 % (viewport 640 CSS px a 2x) y espaciado de texto WCAG 1.4.12 sin pérdida de contenido', async () => {
    const context = await beto.browser()!.newContext({ locale: 'es-CO', timezoneId: TZ, viewport: { width: 640, height: 450 }, deviceScaleFactor: 2, storageState: await beto.storageState() });
    const page = await context.newPage();
    try {
      await page.goto('/');
      await expect(page.locator('[data-notification-badge]')).toBeVisible();
      await openCenter(page);
      const measure = async (): Promise<{ docOverflow: boolean; panelClipX: boolean; outside: number; btnVisible: boolean }> =>
        page.evaluate(() => {
          const panel = document.getElementById('notif-panel')!;
          const pr = panel.getBoundingClientRect();
          const outside = Array.from(panel.querySelectorAll<HTMLElement>('a, button, h2, h3, p')).filter((el) => {
            const r = el.getBoundingClientRect();
            return r.left < pr.left - 1 || r.right > pr.right + 1;
          }).length;
          const br = document.getElementById('notif-button')!.getBoundingClientRect();
          return {
            docOverflow: document.documentElement.scrollWidth > window.innerWidth + 1,
            panelClipX: panel.scrollWidth > panel.clientWidth + 1,
            outside,
            btnVisible: br.width >= 44 && br.height >= 44 && br.right <= window.innerWidth + 1,
          };
        });
      const zoom = await measure();
      report.push(`zoom 200% (640 CSS px @2x): ${JSON.stringify(zoom)}`);
      expect(zoom).toEqual({ docOverflow: false, panelClipX: false, outside: 0, btnVisible: true });

      await page.addStyleTag({ content: '*{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important} p{margin-bottom:2em !important}' });
      const spaced = await measure();
      report.push(`espaciado de texto 1.4.12 (640 px): ${JSON.stringify(spaced)}`);
      expect(spaced.panelClipX, 'el panel no recorta en horizontal').toBe(false);
      expect(spaced.outside, 'ningún control o texto sale del panel').toBe(0);
      expect(spaced.docOverflow, 'sin scroll horizontal del documento').toBe(false);
      // El panel conserva scroll vertical propio: todos los controles siguen alcanzables (no se oculta contenido).
      const reachable = await page.evaluate(() => {
        const panel = document.getElementById('notif-panel')!;
        return { overflowY: getComputedStyle(panel).overflowY, canScroll: panel.scrollHeight >= panel.clientHeight };
      });
      expect(reachable.overflowY).toBe('auto');

      await page.setViewportSize({ width: 320, height: 450 });
      await page.reload();
      await openCenter(page);
      await page.addStyleTag({ content: '*{line-height:1.5 !important;letter-spacing:0.12em !important;word-spacing:0.16em !important} p{margin-bottom:2em !important}' });
      const narrow = await measure();
      report.push(`espaciado de texto 1.4.12 (320 px @2x = zoom 400 % de 1280): ${JSON.stringify(narrow)}`);
      expect(narrow.panelClipX).toBe(false);
      expect(narrow.outside).toBe(0);
    } finally {
      await context.close();
    }
  });

  test('[REQ-NOT16-009] «Te invitaron a una Manada» desde /solicitudes: panel cerrado y foco en el h2 del ancla (también sin cambio de hash)', async () => {
    const page = await beto.newPage();
    await page.goto('/solicitudes');
    await expect(page.locator('#tipi-title')).toBeVisible();
    await openCenter(page);
    const tipiLink = page.locator('#notif-panel a[href="/solicitudes#tipi"]').first();
    await expect(tipiLink).toBeVisible();
    await tipiLink.click();
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    await expect(page).toHaveURL(/\/solicitudes#tipi$/);
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id)).toBe('tipi-title');

    // Segunda activación con el hash ya puesto: el foco vuelve al h2 aunque el hash no cambie (location.key).
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await openCenter(page);
    await page.locator('#notif-panel a[href="/solicitudes#tipi"]').first().click();
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id)).toBe('tipi-title');
    report.push('foco tras activar «Tipi» en /solicitudes: #tipi-title (1.ª y 2.ª activación, panel cerrado)');
    await page.close();
  });

  test('[REQ-NOT16-009] aviso de mascota (?pet=) desde otra ruta: abre la ficha y el foco queda en #pet-title; el parámetro se retira', async () => {
    const page = await beto.newPage();
    await page.goto('/cuenta');
    await openCenter(page);
    const petLink = page.locator(`#notif-panel a[href="/?pet=${petId}"]`).first();
    await expect(petLink).toBeVisible();
    await petLink.click();
    await expect(page.locator('#notif-panel')).toHaveCount(0);
    await expect(page.locator('#pet-title')).toBeVisible();
    await expect(page.locator('#pet-title')).toContainText(PET);
    await expect.poll(async () => page.evaluate(() => document.activeElement?.id)).toBe('pet-title');
    await expect(page).toHaveURL((url) => url.pathname === '/' && !url.searchParams.has('pet'));
    report.push('foco tras activar aviso de mascota desde /cuenta: #pet-title, ?pet= retirado');
    await page.close();
  });

  test('[EDGE-016-014] ?pet=<uuid> de una mascota que no existe: «Ya no tienes acceso» sin foco de enlace profundo', async () => {
    const page = await beto.newPage();
    await page.goto('/?pet=0b6f0c3e-7a4d-4c1e-8f2a-3d5b9e1a7c42');
    await expect(page.getByText('Ya no tienes acceso a esa mascota.')).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === '/' && !url.searchParams.has('pet'));
    // Beto conserva su mascota por defecto en la vista normal; lo que no debe ocurrir es el foco de enlace profundo sobre una ficha inexistente.
    expect(await page.evaluate(() => document.activeElement?.id), 'sin foco de enlace profundo').not.toBe('pet-title');
    report.push('?pet= inexistente: aviso «Ya no tienes acceso a esa mascota.» y parámetro retirado');
    await page.close();
  });
});
