import AxeBuilder from '@axe-core/playwright';
import Database from 'better-sqlite3';
import { expect, test, type Page, type Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openParameterBlocks } from './parameters-blocks.ts';

/**
 * T2097 (Feature 015, Bloque G, `[GH:#111]`): e2e de métricas públicas, captura de visitas y «Visitas y QR» a 320, 1024 y 1280 px (SC-015-046..052).
 * Dos métodos, igual que T2081: (a) la captura de `?src=` (H-G1) corre contra el BACKEND REAL del `webServer` (SQLite temporal nueva) y se verifica en la base; sin navegador de tercero;
 * (b) `/login` con cifras y `/admin` (visitas, QR, editores) usan `page.route` porque no hay Google real para la sesión de administración (el servidor lo cubren T2091/T2094).
 * @implements REQ-PUB15-002, REQ-PUB15-003, REQ-PUB15-004, INV-PUB15-001, INV-PUB15-002, NFR-015-001; SC-015-046..052
 */
const WIDTHS = [320, 1024, 1280] as const;
const ME = '00000000-0000-4000-8000-000000000001';
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'];

const json = (body: unknown, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
const param = (o: Record<string, unknown>) => ({ valueType: 'INTEGER', value: '10', default: '10', source: 'DATABASE', constraints: {}, writable: true, lastEditedAt: null, lastEditedBy: null, etag: '"etag0000000000aa"', ...o });
const BLOCKS = { STYLE_BASE_TEXT: 'Estilo base.', HOUSEHOLD_WITH_PHOTO: 'Hogar {photoRef}.', HOUSEHOLD_GENERIC: 'Tipi.', PRESERVATION_BLOCK: 'Preservar.', PIXEL_REDRAW_RULE: 'Pixeles.', STYLE_CLOSING: 'Cierre.' };
// SVG de QR mínimo en el formato del servidor (`M<x> <y>h1v1h-1z`, viewBox cuadrado) para que la descarga PNG y la vista previa funcionen.
const QR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 5" shape-rendering="crispEdges"><path fill="#000" d="M0 0h1v1h-1zM2 0h1v1h-1zM4 0h1v1h-1zM1 2h1v1h-1zM3 3h1v1h-1zM0 4h1v1h-1zM4 4h1v1h-1z"/></svg>';

interface Fake {
  readonly calls: string[];
  readonly bodies: Map<string, unknown[]>;
  readonly headers: Map<string, Record<string, string>[]>;
  threshold: { value: string; etag: number };
  sources: { value: string; etag: number };
  visitRequests: { from: string; to: string }[];
}

/** API de administración simulada con estado: rol raíz, visitas por rango, QR y los dos parámetros del Bloque G con `If-Match`. */
async function installAdmin(page: Page): Promise<Fake> {
  const fake: Fake = { calls: [], bodies: new Map(), headers: new Map(), threshold: { value: '10', etag: 0 }, sources: { value: 'instagram,facebook,folleto', etag: 0 }, visitRequests: [] };
  const etag = (prefix: string, n: number) => `"${prefix}-${String(n).padStart(4, '0')}0000"`;
  const thresholdView = () => param({ key: 'public.stats_threshold', value: fake.threshold.value, default: '10', constraints: { min: 10, max: 10000 }, etag: etag('thr', fake.threshold.etag) });
  const sourcesView = () => param({ key: 'public.promo_sources', valueType: 'STRING', value: fake.sources.value, default: 'instagram,facebook,whatsapp,folleto,veterinaria', constraints: {}, etag: etag('src', fake.sources.etag) });
  const catalog = () => [
    param({ key: 'album.max_photos_per_pet', constraints: { min: 1, max: 50 } }),
    param({ key: 'scene.enabled', valueType: 'BOOLEAN', value: 'true', default: 'true', constraints: { allowed: ['true', 'false'] } }),
    param({ key: 'scene.global_quota_max', value: '50', default: '50', constraints: { min: 1, max: 111 } }),
    param({ key: 'scene.provider_model', valueType: 'STRING', value: 'gemini-2.5-flash-image', default: 'gemini-2.5-flash-image', constraints: { allowed: ['gemini-2.5-flash-image', 'gemini-3.1-flash-image'] } }),
    param({ key: 'scene.provider_driver', valueType: 'STRING', value: 'vertex', default: 'vertex', constraints: { allowed: ['vertex'] } }),
    param({ key: 'scene.prompt.blocks', valueType: 'JSON_BLOCKS', value: JSON.stringify(BLOCKS), default: JSON.stringify(BLOCKS), constraints: { maxBlockLength: 1000 } }),
    param({ key: 'care.absence_min_inactive_days', value: '30', default: '30', constraints: { min: 14, max: 180 } }),
    thresholdView(),
    sourcesView(),
  ];
  const dayDiff = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

  await page.route('**/api/admin/**', async (route: Route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const sub = url.pathname.replace('/api/admin', '');
    fake.calls.push(`${method} ${sub}`);
    const key = `${method} ${sub}`;
    if (method !== 'GET') {
      fake.bodies.set(key, [...(fake.bodies.get(key) ?? []), request.postDataJSON() as unknown]);
      fake.headers.set(key, [...(fake.headers.get(key) ?? []), request.headers()]);
    }
    if (sub === '/session') return route.fulfill(json({ authenticated: true, adminId: ME, expiresAt: '2030-01-01T00:30:00Z', idleExpiresAt: '2030-01-01T00:10:00Z' }));
    if (sub === '/me') return route.fulfill(json({ adminId: ME, role: 'SUPER_ADMIN', isRoot: true }));
    if (sub === '/pending-count') return route.fulfill(json({ pending: 0, warning: false }));
    if (sub === '/promo/visits') {
      const from = url.searchParams.get('from') ?? '';
      const to = url.searchParams.get('to') ?? '';
      fake.visitRequests.push({ from, to });
      const span = dayDiff(from, to);
      if (span === 0) return route.fulfill(json({ rows: [{ src: 'instagram', total: 3 }] }));
      if (span === 6) return route.fulfill(json({ rows: [{ src: 'instagram', total: 5 }, { src: 'OTRAS', total: 2 }] }));
      return route.fulfill(json({ rows: [{ src: 'instagram', total: 9 }, { src: 'facebook', total: 1 }, { src: 'OTRAS', total: 4 }] }));
    }
    if (sub === '/promo/qr' && method === 'POST') {
      const { src } = request.postDataJSON() as { src: string };
      return route.fulfill(json({ url: `https://tipi.example/?src=${src}`, qrSvg: QR_SVG }));
    }
    if (sub === '/parameters') return route.fulfill(json({ items: catalog() }));
    if (sub === '/parameters/public.stats_threshold' && method === 'PUT') {
      const { value } = request.postDataJSON() as { value: string };
      if (request.headers()['if-match'] !== etag('thr', fake.threshold.etag)) return route.fulfill({ status: 412, contentType: 'application/problem+json', body: JSON.stringify({ title: 'Precondition Failed', status: 412 }) });
      fake.threshold = { value, etag: fake.threshold.etag + 1 };
      return route.fulfill(json(thresholdView()));
    }
    if (sub === '/parameters/public.promo_sources' && method === 'PUT') {
      const { value } = request.postDataJSON() as { value: string };
      if (request.headers()['if-match'] !== etag('src', fake.sources.etag)) return route.fulfill({ status: 412, contentType: 'application/problem+json', body: JSON.stringify({ title: 'Precondition Failed', status: 412 }) });
      fake.sources = { value, etag: fake.sources.etag + 1 };
      return route.fulfill(json(sourcesView()));
    }
    if (sub.includes('images')) return route.fulfill(json({ imagesFit: [] }));
    return route.fulfill(json({ items: [], nextCursor: null }));
  });
  return fake;
}

async function noOverflow(page: Page, where: string): Promise<void> {
  const m = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth, b: document.body.scrollWidth }));
  expect(m.s, `${where}: scrollWidth html`).toBeLessThanOrEqual(m.c);
  expect(m.b, `${where}: scrollWidth body`).toBeLessThanOrEqual(m.c);
}

const axeViolations = async (page: Page, include?: string): Promise<string[]> => {
  let builder = new AxeBuilder({ page }).withTags(AXE_TAGS);
  if (include !== undefined) builder = builder.include(include);
  return (await builder.analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
};

const dbPath = (): string => process.env['ARGOS_E2E_DATABASE'] ?? '';
function visitTotals(): Map<string, number> {
  const db = new Database(dbPath(), { readonly: true, fileMustExist: true });
  try {
    const rows = db.prepare('SELECT src, SUM(count) AS n FROM promo_visits GROUP BY src').all() as { src: string; n: number }[];
    return new Map(rows.map((r) => [r.src, r.n]));
  } finally {
    db.close();
  }
}
const sum = (m: Map<string, number>): number => [...m.values()].reduce((a, b) => a + b, 0);

for (const width of WIDTHS) {
  test.describe(`métricas y QR promocionales a ${width} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test(`[SC-015-047, INV-PUB15-002] /login muestra las dos cifras solo si ambas llegan; sin cifras no hay bloque (${width})`, async ({ page }) => {
      const requests: { url: string; credentials: string | null }[] = [];
      let body: unknown = { owners: 120, pets: 340 };
      await page.route('**/api/public/stats', async (route) => {
        requests.push({ url: route.request().url(), credentials: route.request().headers()['cookie'] ?? null });
        await route.fulfill(json(body));
      });
      await page.goto('/login');
      const block = page.getByTestId('public-stats');
      await expect(block).toBeVisible();
      await expect(block).toContainText('120');
      await expect(block).toContainText('dueños confían en nosotros');
      await expect(block).toContainText('340');
      await expect(block).toContainText('mascotas registradas');
      // Vite dev monta con StrictMode (efectos dobles solo en desarrollo): 1 consulta en producción, 2 como máximo aquí; nunca más.
      expect(requests.length, 'una consulta por montaje (<= 2 con StrictMode de desarrollo)').toBeLessThanOrEqual(2);
      expect(requests[0]?.credentials, 'sin cookie en la consulta pública').toBeNull();
      await noOverflow(page, `login con cifras ${width}`);
      expect(await axeViolations(page)).toEqual([]);

      // Una cifra null (bajo el umbral) oculta el bloque entero; también un fallo del servidor.
      for (const variant of [{ owners: null, pets: 340 }, { owners: 120, pets: null }, { owners: null, pets: null }]) {
        body = variant;
        await page.goto('about:blank');
        await page.goto('/login');
        await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
        await expect(page.getByTestId('public-stats')).toHaveCount(0);
        await expect(page.getByText('dueños confían en nosotros')).toHaveCount(0);
        await noOverflow(page, `login sin cifras ${width}`);
      }
      await page.unroute('**/api/public/stats');
      await page.route('**/api/public/stats', (route) => route.fulfill({ status: 500, contentType: 'text/plain', body: 'boom' }));
      await page.goto('about:blank');
      await page.goto('/login');
      await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
      await expect(page.getByTestId('public-stats')).toHaveCount(0);
    });

    test(`[SC-015-048, SC-015-049, SC-015-050, H-G1] /?src= sin sesión envía un solo POST sin cookie ni Referer, deja la URL sin src y solo guarda fuente, día y conteo (${width})`, async ({ page, context }) => {
      const posts: { body: string; cookie: string | undefined; referer: string | undefined; marker: string | undefined; status: number | null }[] = [];
      page.on('response', (response) => {
        const req = response.request();
        if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/public/visits') {
          posts.push({ body: req.postData() ?? '', cookie: req.headers()['cookie'], referer: req.headers()['referer'], marker: req.headers()['x-argos-request'], status: response.status() });
        }
      });
      const before = visitTotals();

      await page.goto('/?src=instagram');
      await expect(page).toHaveURL(/\/login$/); // sin sesión: /login y SIN `src` en la URL
      await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
      await expect.poll(() => posts.length, { message: 'un solo POST tras el primer render' }).toBe(1);
      await page.waitForTimeout(500);
      expect(posts.length, 'exactamente un POST (sin duplicado por StrictMode ni por la redirección)').toBe(1);
      expect(JSON.parse(posts[0]?.body ?? '{}')).toEqual({ src: 'instagram' });
      expect(posts[0]?.status).toBe(204);
      expect(posts[0]?.cookie, 'sin cookie').toBeUndefined();
      expect(posts[0]?.referer ?? '', 'sin Referer (referrerPolicy no-referrer)').toBe('');
      expect(posts[0]?.marker).toBe('1');
      expect(await context.cookies(), 'la visita no crea cookies (INV-PUB15-001)').toEqual([]);

      // Fuente inválida: se cuenta en OTRAS y su valor nunca se guarda; `/` sin src no envía nada.
      await page.goto('about:blank');
      await page.goto('/?src=zz%20!!');
      await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
      await expect.poll(() => posts.length).toBe(2);
      await page.goto('about:blank');
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible();
      await page.waitForTimeout(400);
      expect(posts.length, '`/` sin src no envía POST').toBe(2);
      await noOverflow(page, `login tras captura ${width}`);

      const after = visitTotals();
      expect(sum(after) - sum(before), 'dos visitas sumadas').toBe(2);
      expect((after.get('instagram') ?? 0) - (before.get('instagram') ?? 0), 'instagram +1').toBe(1);
      expect((after.get('OTRAS') ?? 0) - (before.get('OTRAS') ?? 0), 'OTRAS +1').toBe(1);
      expect([...after.keys()].some((k) => k.includes('zz') || k.includes('!')), 'el valor inválido no se guarda').toBe(false);
      // Estructura de la tabla: solo (src, day, count), sin IP, agente ni cookie.
      const db = new Database(dbPath(), { readonly: true, fileMustExist: true });
      try {
        const columns = (db.prepare("PRAGMA table_info('promo_visits')").all() as { name: string }[]).map((c) => c.name).sort();
        expect(columns).toEqual(['count', 'day', 'src']);
      } finally {
        db.close();
      }
    });

    test(`[SC-015-051] /admin «Visitas y QR»: rangos Hoy/7/400, fuente OTRAS, select con la lista blanca, QR por data: URI y descargas SVG y PNG (${width})`, async ({ page }) => {
      const fake = await installAdmin(page);
      await page.goto('/admin#promocion');
      await expect(page.getByRole('heading', { name: 'Visitas y QR promocionales' })).toBeVisible();
      const list = page.getByTestId('promo-visits');
      await expect(list).toBeVisible();

      // Tres lecturas por día de Bogotá: Hoy (0 días), 7 (6 días de diferencia) y 400 (399 días de diferencia).
      // StrictMode de desarrollo repite el efecto de carga: 3 lecturas en producción, 6 como máximo aquí, siempre con los mismos tres rangos.
      expect([3, 6]).toContain(fake.visitRequests.length);
      const days = [...new Set(fake.visitRequests.map((r) => Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000)))].sort((a, b) => a - b);
      expect(days).toEqual([0, 6, 399]);
      for (const r of fake.visitRequests) expect(r.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);

      const instagram = page.getByTestId('promo-row-instagram');
      await expect(instagram).toBeVisible();
      await expect(instagram).toContainText('3');
      await expect(instagram).toContainText('5');
      await expect(instagram).toContainText('9');
      await expect(page.getByTestId('promo-row-OTRAS')).toContainText('Otras fuentes');
      // La fuente con 1 visita se muestra: /admin no aplica umbral (VR-4).
      await expect(page.getByTestId('promo-row-facebook')).toContainText('1');
      await noOverflow(page, `visitas ${width}`);

      // Select alimentado por la lista blanca (incluye fuentes con 0 visitas) y generación del QR.
      const select = page.getByLabel('Fuente', { exact: true });
      await expect(select.locator('option')).toHaveText(['instagram', 'facebook', 'folleto']);
      await select.selectOption('folleto');
      await page.getByRole('button', { name: 'Generar QR' }).click();
      const result = page.getByTestId('promo-qr-result');
      await expect(result).toBeVisible();
      expect(fake.bodies.get('POST /promo/qr')).toEqual([{ src: 'folleto' }]);
      expect(fake.headers.get('POST /promo/qr')?.[0]?.['x-argos-request']).toBe('1');
      await expect(page.getByTestId('promo-qr-url')).toHaveText('https://tipi.example/?src=folleto');
      const img = result.getByRole('img', { name: 'Código QR de la fuente folleto' });
      await expect(img).toBeVisible();
      expect(await img.getAttribute('src')).toMatch(/^data:image\/svg\+xml/);
      await expect(result.getByRole('heading', { name: 'QR de folleto' })).toBeFocused();
      await noOverflow(page, `qr ${width}`);

      // Descargas por data: URI (nunca blob:): SVG y PNG con el nombre de la fuente.
      const svgDownload = page.waitForEvent('download');
      await result.getByRole('button', { name: 'Descargar SVG' }).click();
      const svg = await svgDownload;
      expect(svg.suggestedFilename()).toMatch(/folleto.*\.svg$/);
      expect(svg.url()).toMatch(/^data:image\/svg\+xml/);
      const svgPath = await svg.path();
      expect(typeof svgPath, 'archivo SVG descargado').toBe('string');
      expect(readFileSync(svgPath as string, 'utf8')).toContain('<svg');
      const pngDownload = page.waitForEvent('download');
      await result.getByRole('button', { name: 'Descargar PNG' }).click();
      const png = await pngDownload;
      expect(png.suggestedFilename()).toMatch(/folleto.*\.png$/);
      expect(png.url()).toMatch(/^data:image\/png/);
      const pngPath = await png.path();
      expect(readFileSync(pngPath as string).subarray(0, 4).toString('hex'), 'firma PNG').toBe('89504e47');
      await expect(page.getByText('Descarga lista.', { exact: false }).or(page.getByRole('status').filter({ hasText: /descarga/i })).first()).toBeVisible();

      // Cambiar la fuente descarta la vista previa anterior.
      await select.selectOption('instagram');
      await expect(result).toHaveCount(0);
      await noOverflow(page, `visitas tras cambio ${width}`);
      expect(await axeViolations(page)).toEqual([]);
    });

    test(`[SC-015-047, REQ-PUB15-004] #parametros: umbral y lista blanca con If-Match, validación sin PUT y 412 con recarga (${width})`, async ({ page }) => {
      const fake = await installAdmin(page);
      await page.goto('/admin#parametros');
      await openParameterBlocks(page);
      const threshold = page.getByTestId('param-public.stats_threshold');
      await expect(threshold).toBeVisible();
      await threshold.scrollIntoViewIfNeeded();
      const input = threshold.getByLabel('Mínimo de cuentas para mostrar las cifras');
      await expect(input).toHaveValue('10');

      // 9 está fuera del rango 10..10000: error junto al campo y ningún PUT.
      await input.fill('9');
      await threshold.getByRole('button', { name: 'Guardar' }).click();
      await expect(threshold.getByRole('alert')).toContainText('entre 10 y 10000');
      await expect(input).toBeFocused();
      expect(fake.bodies.get('PUT /parameters/public.stats_threshold')).toBeUndefined();

      await input.fill('50');
      await threshold.getByRole('button', { name: 'Guardar' }).click();
      await expect(threshold.getByRole('status')).toHaveText('Umbral guardado.');
      expect(fake.bodies.get('PUT /parameters/public.stats_threshold')).toEqual([{ value: '50' }]);
      expect(fake.headers.get('PUT /parameters/public.stats_threshold')?.[0]?.['if-match']).toBe('"thr-00000000"');
      expect(fake.headers.get('PUT /parameters/public.stats_threshold')?.[0]?.['x-argos-request']).toBe('1');
      // El siguiente guardado lleva el etag nuevo.
      await input.fill('60');
      await threshold.getByRole('button', { name: 'Guardar' }).click();
      await expect(threshold.getByRole('status')).toHaveText('Umbral guardado.');
      expect(fake.headers.get('PUT /parameters/public.stats_threshold')?.[1]?.['if-match']).toBe('"thr-00010000"');

      const sources = page.getByTestId('param-public.promo_sources');
      await sources.scrollIntoViewIfNeeded();
      const field = sources.getByLabel('Fuentes permitidas');
      await expect(field).toHaveValue('instagram,facebook,folleto');
      await field.fill('Instagram, otras');
      await sources.getByRole('button', { name: 'Guardar' }).click();
      await expect(sources.getByRole('alert')).toContainText('otras');
      expect(fake.bodies.get('PUT /parameters/public.promo_sources')).toBeUndefined();
      await field.fill('instagram,tiktok');
      await sources.getByRole('button', { name: 'Guardar' }).click();
      await expect(sources.getByRole('status')).toHaveText('Fuentes guardadas.');
      expect(fake.bodies.get('PUT /parameters/public.promo_sources')).toEqual([{ value: 'instagram,tiktok' }]);
      expect(fake.headers.get('PUT /parameters/public.promo_sources')?.[0]?.['if-match']).toBe('"src-00000000"');

      // Un etag viejo (otro administrador editó antes) devuelve 412: aviso y recarga del valor vigente.
      fake.sources = { value: 'instagram,whatsapp', etag: 7 };
      await field.fill('instagram');
      await sources.getByRole('button', { name: 'Guardar' }).click();
      await expect(sources.getByRole('alert')).toBeVisible();
      await expect(field).toHaveValue('instagram,whatsapp');
      await noOverflow(page, `parametros ${width}`);
      expect(await axeViolations(page)).toEqual([]);
    });
  });
}
