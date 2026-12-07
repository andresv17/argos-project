import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type BrowserContext, type Locator, type Page, type Route } from '@playwright/test';
import { createPetViaApi, registerViaApi, apiCall, apiPost } from '../visual/e2e-support.ts';
import { makeImage, openClientPage } from '../media/media-support.ts';

/**
 * T2355 [TEST] (Feature 017, Bloque E, GH #122; `/keymaker`): e2e + accesibilidad (axe) del `ImageLightbox` y del cargador multiple del album en Chromium real a 320 / 1024 / 1280 px (puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`).
 * Criterios del acta /sati T2350 §4: G2, G5, L2-L7, L9-L12, U7-U12 (lo que T2354 dejo sin medir). El documento se sirve con la directiva `img-src 'self' data:` de la CSP de produccion (la de la SPA servida por la API), de modo que
 * toda violacion `securitypolicyviolation` hace fallar (H-17-E2: nada de `blob:`). Ver tambien el hallazgo del lightbox de «Archivos» (S6) en el commit: no esta montado en produccion y no se mide aqui.
 *
 * @implements REQ-MED17-001, REQ-MED17-002, EDGE-017-003, EDGE-017-006, NFR-017-004, SC-017-007
 */
const PW = 'ClaveE2E2026!';
const WIDTHS = [320, 1024, 1280] as const;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'];
const CSRF = { 'X-Argos-Request': '1' } as const;
const UPLOAD_URL = '**/api/pets/*/media?kind=PHOTO*';
const ACCESS_RE = /\/api\/pets\/[^/]+\/media\/[^/]+\/access$/;
const LIST = 'ul[aria-label="Fotos por subir"]';

test.describe.configure({ mode: 'serial', timeout: 180_000 });

const hscroll = (page: Page): Promise<{ sw: number; cw: number }> => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
const problem = (code: string, status: number): { status: number; contentType: string; body: string } => ({ status, contentType: 'application/problem+json', body: JSON.stringify({ type: 'about:blank', title: code, status, code }) });

/** Violaciones serious/critical de axe en la pagina completa (con el `dialog` modal abierto, axe evalua el documento con el resto inerte). */
async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.impact} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** Aplica al documento la directiva `img-src` de la CSP de produccion y registra `securitypolicyviolation`. */
async function withCsp(ctx: BrowserContext): Promise<void> {
  await ctx.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI.slice(0, 60)}`));
  });
  await ctx.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const r = await route.fetch();
    return route.fulfill({ response: r, headers: { ...r.headers(), 'content-security-policy': "img-src 'self' data:" } });
  });
}
const cspViolations = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

for (const width of WIDTHS) {
  test.describe(`Bloque E (lightbox y cargador) a ${width}px`, () => {
    let ctx: BrowserContext;
    let page: Page;
    let png: Buffer;
    let small: Buffer;
    let petId = '';
    let householdId = '';

    test.beforeAll(async ({ browser }) => {
      ctx = await browser.newContext({ viewport: { width, height: 800 }, locale: 'es-CO', timezoneId: 'America/Bogota' });
      await withCsp(ctx);
      await registerViaApi(ctx.request, `t2355.${width}.${randomUUID().slice(0, 6)}`, 'Dueña T2355', PW);
      page = await ctx.newPage();
      page.setDefaultTimeout(10_000);
      await openClientPage(page);
      png = (await makeImage(page, 'image/png', 480, 360))!;
      small = (await makeImage(page, 'image/png', 64, 64))!;
      petId = await createPetViaApi(ctx.request, 'Argos', 'CANINE');
      expect((await ctx.request.put(`/api/pets/${petId}/avatar`, { headers: { ...CSRF, 'Content-Type': 'image/png' }, data: png })).status()).toBe(200);
      const square = (await makeImage(page, 'image/png', 256, 256))!; // la foto de la cuenta exige un recorte cuadrado
      expect((await ctx.request.put('/api/account/avatar', { headers: { ...CSRF, 'Content-Type': 'image/png' }, data: square })).status()).toBe(200);
      for (let i = 0; i < 3; i += 1) expect(await seed(petId, `seed${i}.png`)).toBe(201);
      const created = await apiPost<{ household: { id: string } }>(ctx.request, '/households', { name: 'Casa T2355' });
      householdId = created.household.id;
      await apiCall(ctx.request, 'PUT', `/pets/${petId}/assignments/${householdId}`);
      const notice = await apiCall<{ noticeVersion: string; providerId: string; scopes: string[] }>(ctx.request, 'GET', '/scene-consent/notice');
      await ctx.request.post('/api/scene-consent', { headers: CSRF, data: { noticeVersion: notice.body.noticeVersion, providerId: notice.body.providerId, scopes: notice.body.scopes } });
      await ctx.request.post(`/api/households/${householdId}/scene/generate`, { headers: { ...CSRF, 'Idempotency-Key': randomUUID() }, data: { action: 'UPDATE' } });
      await expect
        .poll(async () => {
          const s = await apiCall<{ status: string; imageTag: string | null }>(ctx.request, 'GET', `/households/${householdId}/scene`);
          return s.body.status !== 'generating' && Boolean(s.body.imageTag);
        }, { intervals: [200], timeout: 10_000 })
        .toBe(true);
    });
    test.afterAll(async () => {
      await ctx?.close();
    });

    async function seed(pet: string, name: string): Promise<number> {
      const r = await ctx.request.post(`/api/pets/${pet}/media?kind=PHOTO`, { headers: { ...CSRF, 'Content-Type': 'application/octet-stream', 'X-Argos-Filename': encodeURIComponent(name) }, data: png });
      return r.status();
    }
    async function freshAlbum(photos: number): Promise<string> {
      const pet = await createPetViaApi(ctx.request, `Mascota ${randomUUID().slice(0, 4)}`, 'FELINE');
      for (let i = 0; i < photos; i += 1) expect(await seed(pet, `p${i}.png`)).toBe(201);
      return pet;
    }
    async function gotoAlbum(pet: string): Promise<void> {
      await page.goto(`/mascotas/${pet}/album`);
      await expect(page.locator('#album-count')).toBeVisible();
    }
    const albumTrigger = (n = 1): Locator => page.getByRole('button', { name: new RegExp(`^Ampliar foto ${n} de`) });
    /**
     * El navegador reutiliza en memoria la imagen de la miniatura (misma URL) y el lightbox no llega a la red, asi que `page.route` no la veria. Con la cache HTTP desactivada y las miniaturas sin `src`
     * (solo en el DOM de la prueba; el estado de React conserva la URL) la apertura del lightbox pide la imagen por la red, que es el comportamiento de una URL firmada cuyo acceso ya caduco.
     */
    async function forceLightboxNetwork(): Promise<void> {
      await (await ctx.newCDPSession(page)).send('Network.setCacheDisabled', { cacheDisabled: true });
      await page.waitForLoadState('networkidle');
    }
    const stripThumbs = (): Promise<void> => page.evaluate(() => document.querySelectorAll('ul img').forEach((i) => i.removeAttribute('src')));

    /** Abre el lightbox con el teclado sobre el disparador y espera la imagen decodificada. */
    async function openLightbox(trigger: Locator): Promise<Locator> {
      await trigger.scrollIntoViewIfNeeded();
      await trigger.focus();
      await page.keyboard.press('Enter');
      const dlg = page.locator('dialog[open]');
      await expect(dlg).toHaveCount(1);
      await expect(dlg.locator('img')).toBeVisible();
      await expect.poll(() => dlg.locator('img').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      return dlg;
    }

    // ---------------------------------------------------------------- G2, L2-L6, L9, L10: axe y teclado en cada superficie
    const SURFACES = ['ficha', 'album', 'cuenta', 'hogar', 'escena'] as const;
    for (const surface of SURFACES) {
      test(`[G2][L2][L3][L4][L5][L6][L9][L10] ${surface}: lightbox abierto con 0 axe serious/critical, foco en «Cerrar», Tab contenido, Escape y fondo cierran y el foco vuelve (${width}px)`, async () => {
        let trigger: Locator;
        if (surface === 'ficha') {
          await page.goto('/');
          await expect(page.getByRole('heading', { name: 'Argos', level: 2 })).toBeVisible();
          trigger = page.getByRole('button', { name: /^Ampliar foto de perfil de Argos/ });
        } else if (surface === 'album') {
          await gotoAlbum(petId);
          trigger = albumTrigger();
        } else if (surface === 'cuenta') {
          await page.goto('/cuenta?tab=datos');
          trigger = page.getByRole('button', { name: 'Ampliar tu foto de perfil' });
        } else if (surface === 'hogar') {
          await page.goto('/households');
          await page.getByRole('tab', { name: 'Escena' }).click();
          const section = page.getByRole('region', { name: 'Foto del Hogar' });
          await expect(section).toBeVisible();
          if ((await section.getByRole('button', { name: 'Ampliar', exact: true }).count()) === 0) {
            await section.locator('input[type="file"]').setInputFiles({ name: 'hogar.png', mimeType: 'image/png', buffer: png });
            await section.getByRole('button', { name: /Subir foto|Reemplazar foto/ }).click();
            await section.getByRole('button', { name: 'Ver foto' }).click();
          }
          trigger = section.getByRole('button', { name: 'Ampliar', exact: true });
        } else {
          await page.goto('/households');
          await page.getByRole('tab', { name: 'Escena' }).click();
          trigger = page.getByRole('button', { name: 'Ampliar la imagen de Mi Manada' }).first();
        }
        await expect(trigger).toBeVisible();
        await trigger.scrollIntoViewIfNeeded();
        await trigger.focus();
        const scrollBefore = await page.evaluate(() => window.scrollY);
        const dlg = await openLightbox(trigger);
        // L2: nombre, foco y trampa de Tab.
        const labelledBy = await dlg.getAttribute('aria-labelledby');
        await expect(page.locator(`[id="${labelledBy}"]`)).not.toHaveText('');
        const cerrar = dlg.getByRole('button', { name: 'Cerrar', exact: true });
        await expect(cerrar).toBeFocused();
        for (let i = 0; i < 4; i += 1) {
          await page.keyboard.press('Tab');
          expect(await page.evaluate(() => document.activeElement?.closest('dialog') != null || document.activeElement === document.body), 'Tab no sale del dialog').toBe(true);
        }
        // L5/L6: «Cerrar» >= 48 px dentro del viewport; imagen dentro del viewport; alt no vacio.
        const geo = await page.evaluate(() => {
          const d = document.querySelector('dialog[open]')!;
          const c = Array.from(d.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cerrar')!.getBoundingClientRect();
          const i = d.querySelector('img')!;
          const r = i.getBoundingClientRect();
          return { cw: c.width, ch: c.height, cIn: c.left >= 0 && c.top >= 0 && c.right <= innerWidth && c.bottom <= innerHeight, iIn: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5, alt: i.alt, overlap: c.left < r.right && r.left < c.right && c.top < r.bottom && r.top < c.bottom };
        });
        expect(geo.cw).toBeGreaterThanOrEqual(48);
        expect(geo.ch).toBeGreaterThanOrEqual(48);
        expect(geo.cIn).toBe(true);
        expect(geo.iIn).toBe(true);
        expect(geo.alt.length).toBeGreaterThan(0);
        expect(geo.overlap, '«Cerrar» no tapa la imagen').toBe(false);
        const open = await hscroll(page);
        expect(open.sw).toBeLessThanOrEqual(open.cw);
        // G2: axe con el lightbox abierto.
        expect(await axeSerious(page), `axe ${surface} (lightbox abierto) a ${width}px`).toEqual([]);
        // L3: clic en la imagen no cierra; Escape cierra; el foco vuelve al disparador (L4) y el scroll se conserva (L10).
        await dlg.locator('img').click({ position: { x: 4, y: 4 }, force: true });
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        await expect(trigger).toBeFocused();
        expect(await page.evaluate(() => ({ y: window.scrollY, ov: document.documentElement.style.overflow }))).toEqual({ y: scrollBefore, ov: '' });
        // L3: clic en el fondo cierra.
        await trigger.focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await page.mouse.click(2, 2);
        await expect(page.locator('dialog[open]')).toHaveCount(0);
        await expect(trigger).toBeFocused();
        const closed = await hscroll(page);
        expect(closed.sw).toBeLessThanOrEqual(closed.cw);
        expect(await cspViolations(page), `violaciones CSP en ${surface}`).toEqual([]);
      });
    }

    // ---------------------------------------------------------------- G5
    test(`[G5] prefers-reduced-motion: sin animacion ni transicion en el dialog, el fondo, el marcador de carga y los iconos de estado; con no-preference el marcador si anima (${width}px)`, async () => {
      const pet = await freshAlbum(1);
      // Se retrasa la imagen firmada para observar el marcador de carga (unico movimiento del lightbox).
      let release: () => void = () => undefined;
      const gate = new Promise<void>((r) => {
        release = r;
      });
      const holdImage = async (route: Route): Promise<void> => {
        await gate;
        await route.continue();
      };
      await ctx.route('**/__dev/media/**', holdImage);
      const motion = (): Promise<{ dialog: [string, string]; backdrop: [string, string]; pulse: [string, string] | null }> =>
        page.evaluate(() => {
          const d = document.querySelector('dialog[open]') as HTMLElement;
          const bd = getComputedStyle(d, '::backdrop');
          const ph = d.querySelector('div[aria-hidden="true"].aspect-square');
          const cs = ph ? getComputedStyle(ph) : null;
          return { dialog: [getComputedStyle(d).animationName, getComputedStyle(d).transitionDuration], backdrop: [bd.animationName, bd.transitionDuration], pulse: cs ? [cs.animationName, cs.transitionDuration] : null };
        });
      try {
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await gotoAlbum(pet);
        await albumTrigger().focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('dialog[open] div[aria-hidden="true"].aspect-square')).toHaveCount(1);
        const normal = await motion();
        expect(normal.pulse![0], 'control: sin preferencia, el marcador de carga anima').not.toBe('none');
        await page.keyboard.press('Escape');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await albumTrigger().focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('dialog[open] div[aria-hidden="true"].aspect-square')).toHaveCount(1);
        const reduced = await motion();
        console.log(`T2355 G5 ${width}px lightbox reduce:`, JSON.stringify(reduced), 'control:', JSON.stringify(normal));
        expect(reduced.dialog).toEqual(['none', '0s']);
        expect(reduced.backdrop).toEqual(['none', '0s']);
        expect(reduced.pulse).toEqual(['none', '0s']);
      } finally {
        release();
        await ctx.unroute('**/__dev/media/**', holdImage);
      }
      await page.keyboard.press('Escape');
      // Iconos de estado del cargador (PREPARING gira, UPLOADING pulsa) con reduce.
      let releaseUp: () => void = () => undefined;
      const gateUp = new Promise<void>((r) => {
        releaseUp = r;
      });
      const holdUpload = async (route: Route): Promise<void> => {
        if (route.request().method() !== 'POST') return route.continue();
        await gateUp;
        return route.continue();
      };
      await ctx.route(UPLOAD_URL, holdUpload);
      try {
        await gotoAlbum(pet);
        await page.locator('#album-file').setInputFiles([{ name: 'a.png', mimeType: 'image/png', buffer: small }, { name: 'b.png', mimeType: 'image/png', buffer: small }]);
        await page.getByRole('button', { name: 'Subir 2 fotos', exact: true }).click();
        await expect(page.locator(`${LIST} li`).first().getByText('Subiendo…')).toBeVisible();
        const icons = await page.evaluate((sel) => Array.from(document.querySelectorAll(`${sel} li svg`)).map((s) => [getComputedStyle(s).animationName, getComputedStyle(s).transitionDuration]), LIST);
        expect(icons.length).toBeGreaterThanOrEqual(2);
        for (const icon of icons) expect(icon).toEqual(['none', '0s']);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        const control = await page.evaluate((sel) => Array.from(document.querySelectorAll(`${sel} li svg`)).map((s) => getComputedStyle(s).animationName), LIST);
        console.log(`T2355 G5 ${width}px iconos de estado reduce:`, JSON.stringify(icons), 'control no-preference:', JSON.stringify(control));
        expect(control.some((n) => n !== 'none'), 'control: sin preferencia, algun icono anima').toBe(true);
      } finally {
        releaseUp();
        await ctx.unroute(UPLOAD_URL, holdUpload);
        await page.emulateMedia({ reducedMotion: null });
      }
      await expect(page.getByRole('button', { name: 'Terminar' })).toBeVisible();
    });

    // ---------------------------------------------------------------- L7
    test(`[L7][L9] EDGE-017-006: un 403 de la imagen se reintenta solo una vez con acceso nuevo; dos fallos muestran alert + «Reintentar»; 404 de acceso = «ya no esta disponible»; 403 de acceso = «sin permiso» (${width}px)`, async () => {
      const pet = await freshAlbum(5); // una foto por escenario: el navegador no vuelve a pedir una imagen ya cargada
      await gotoAlbum(pet);
      await forceLightboxNetwork();
      let accessCalls = 0;
      let imageCalls = 0;
      let imageFailures = 0; // cuantas GET de imagen devolver 403 antes de dejar pasar
      let accessMode: 'ok' | '404' | '403' = 'ok';
      const imgHandler = async (route: Route): Promise<void> => {
        imageCalls += 1;
        if (imageFailures > 0) {
          imageFailures -= 1;
          return route.fulfill({ status: 403, contentType: 'text/plain', body: 'expired' });
        }
        return route.continue();
      };
      const accessHandler = async (route: Route): Promise<void> => {
        if (!ACCESS_RE.test(new URL(route.request().url()).pathname)) return route.fallback();
        accessCalls += 1;
        if (accessMode === '404') return route.fulfill(problem('ERR-MEDIA-NOT-FOUND', 404));
        if (accessMode === '403') return route.fulfill(problem('ERR-ACCESS-FORBIDDEN', 403));
        return route.continue();
      };
      await ctx.route('**/__dev/media/**', imgHandler);
      await ctx.route('**/api/pets/*/media/*/access', accessHandler);
      const reset = (): void => {
        accessCalls = 0;
        imageCalls = 0;
      };
      try {
        const dlg = page.locator('dialog[open]');
        // Linea base: apertura sin fallo (cuantas peticiones de acceso e imagen cuesta abrir una vez).
        reset();
        await stripThumbs();
        await openLightbox(albumTrigger());
        const base = { access: accessCalls, image: imageCalls };
        console.log(`T2355 L7 ${width}px linea base apertura: acceso=${base.access} imagen=${base.image}`);
        await page.keyboard.press('Escape');
        await expect(dlg).toHaveCount(0);
        // (a) primer GET de la imagen 403, siguiente 200: un solo reintento automatico, sin alert, imagen decodificada.
        reset();
        imageFailures = 1;
        await stripThumbs();
        await openLightbox(albumTrigger(2));
        await expect(page.getByRole('alert')).toHaveCount(0);
        console.log(`T2355 L7 ${width}px (a) 403 y luego 200: acceso=${accessCalls} imagen=${imageCalls}`);
        expect(base.access, 'linea base: abrir no pide acceso').toBe(0);
        expect(base.image, 'linea base: abrir pide la imagen una vez').toBe(1);
        expect(accessCalls, '(a) exactamente 1 acceso (el reintento automatico)').toBe(1);
        expect(imageCalls, '(a) 2 GET de imagen: el 403 y el reintento').toBe(2);
        await page.keyboard.press('Escape');
        await expect(dlg).toHaveCount(0);
        // (b) dos fallos seguidos: alert con el texto LOAD y «Reintentar»; con 200 la imagen aparece y el alert se va.
        reset();
        imageFailures = 2;
        await stripThumbs();
        await albumTrigger(3).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('alert')).toHaveCount(1);
        await expect(page.getByRole('alert')).toContainText('No pudimos cargar la imagen.');
        const retry = page.getByRole('alert').getByRole('button', { name: 'Reintentar' });
        await expect(retry).toBeVisible();
        expect(accessCalls, '(b) un solo reintento automatico, no un bucle').toBe(1);
        expect(imageCalls, '(b) dos GET de imagen fallidos').toBe(2);
        expect(await dlg.locator('img:visible').count(), '(b) ninguna imagen visible rota').toBe(0);
        expect(await axeSerious(page), 'axe del estado de error').toEqual([]);
        await retry.click();
        await expect(dlg.locator('img')).toBeVisible();
        await expect.poll(() => dlg.locator('img').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
        await expect(page.getByRole('alert')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(dlg).toHaveCount(0);
        // (c) la imagen falla y el acceso del reintento responde 404: GONE sin boton ni segundo reintento.
        reset();
        accessMode = '404';
        imageFailures = 1; // la imagen falla, el reintento automatico pide el acceso y este responde 404
        await stripThumbs();
        await albumTrigger(4).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('alert')).toContainText('Esta imagen ya no está disponible.');
        await expect(page.getByRole('alert').getByRole('button')).toHaveCount(0);
        expect(accessCalls, '(c) sin reintento automatico').toBe(1);
        await page.keyboard.press('Escape');
        await expect(dlg).toHaveCount(0);
        // (d) igual con acceso 403: FORBIDDEN sin boton.
        reset();
        accessMode = '403';
        imageFailures = 1;
        await stripThumbs();
        await albumTrigger(5).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('alert')).toContainText('No tienes permiso para ver esta imagen.');
        await expect(page.getByRole('alert').getByRole('button')).toHaveCount(0);
        expect(accessCalls, '(d) sin reintento automatico').toBe(1);
        await page.keyboard.press('Escape');
        await expect(dlg).toHaveCount(0);
        expect(await cspViolations(page)).toEqual([]);
      } finally {
        await ctx.unroute('**/__dev/media/**', imgHandler);
        await ctx.unroute('**/api/pets/*/media/*/access', accessHandler);
      }
    });

    // ---------------------------------------------------------------- L11, L12
    test(`[L11][L12] peticiones: abrir y cerrar el lightbox del album solo toca el origen, 0 violaciones CSP, sin errores de consola; sin imagen no hay disparador (${width}px)`, async () => {
      const pet = await freshAlbum(2);
      await gotoAlbum(pet);
      await forceLightboxNetwork();
      const origin = new URL(page.url()).origin;
      const seen: Array<{ method: string; url: string }> = [];
      const consoleErrors: string[] = [];
      const onReq = (r: { method(): string; url(): string }): void => {
        seen.push({ method: r.method(), url: r.url() });
      };
      const onConsole = (m: { type(): string; text(): string }): void => {
        if (m.type() === 'error') consoleErrors.push(m.text());
      };
      page.on('request', onReq);
      page.on('console', onConsole);
      await stripThumbs();
      await openLightbox(albumTrigger());
      await page.keyboard.press('Escape');
      await expect(page.locator('dialog[open]')).toHaveCount(0);
      page.off('request', onReq);
      page.off('console', onConsole);
      const foreign = seen.filter((r) => !r.url.startsWith(origin) && !r.url.startsWith('data:'));
      const access = seen.filter((r) => ACCESS_RE.test(new URL(r.url).pathname));
      const nonGet = seen.filter((r) => r.method !== 'GET');
      console.log(`T2355 L11 ${width}px peticiones=${seen.length} acceso=${access.length} ajenas=${foreign.length} noGET=${nonGet.length}: ${seen.map((r) => `${r.method} ${new URL(r.url).pathname}`).join(' | ')}`);
      expect(foreign, 'ninguna peticion a un host ajeno al origen').toEqual([]);
      expect(seen.filter((r) => r.url.includes('/__dev/media/')).length, 'la imagen se pide una vez').toBe(1);
      expect(access.length, 'sin peticiones de acceso: el lightbox usa la URL ya cargada del album (solo el reintento de L7 las pide)').toBe(0);
      expect(nonGet, 'abrir y cerrar no emite escrituras').toEqual([]);
      expect(await cspViolations(page)).toEqual([]);
      expect(consoleErrors).toEqual([]);
      // L12: avatar sin foto (iniciales) no ofrece «Ampliar»; el avatar con foto si.
      const bare = await createPetViaApi(ctx.request, 'Sinfoto', 'CANINE');
      await page.goto('/');
      await page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').filter({ hasText: 'Sinfoto' }).first().click();
      await expect(page.getByRole('heading', { name: 'Sinfoto', level: 2 })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Ampliar foto de perfil de Sinfoto/ })).toHaveCount(0);
      expect(bare.length).toBeGreaterThan(0);
    });

    // ---------------------------------------------------------------- U7-U12 + G2 cargador
    /** Elige 5 fotos (4 PNG validas + una .gif) con nombres largos, falla f3 con 500 y deja la tanda terminada. */
    test(`[G2][U7][U8][U10][U11][U12] cargador: 5 fotos con una invalida; axe en cada estado, foco, anuncios, geometria de la fila y reintento por foto (${width}px)`, async () => {
      const pet = await freshAlbum(0);
      await gotoAlbum(pet);
      let failF3 = true;
      let inflight = 0;
      let maxInflight = 0;
      const puts: string[] = [];
      const handler = async (route: Route): Promise<void> => {
        if (route.request().method() !== 'POST') return route.continue();
        const name = decodeURIComponent(route.request().headers()['x-argos-filename'] ?? '');
        puts.push(name);
        inflight += 1;
        maxInflight = Math.max(maxInflight, inflight);
        await new Promise((r) => setTimeout(r, 500));
        try {
          if (name.endsWith('f3.png') && failF3) {
            failF3 = false;
            return await route.fulfill(problem('ERR-INTERNAL-UNEXPECTED', 500));
          }
          return await route.continue();
        } finally {
          inflight -= 1;
        }
      };
      await ctx.route(UPLOAD_URL, handler);
      try {
        const long = (n: string): string => `${'nombre-largo-sin-espacios-'.repeat(2)}${n}`.slice(0, 60);
        await page.locator('#album-file').setInputFiles([
          { name: long('f1.png'), mimeType: 'image/png', buffer: small },
          { name: long('f2.png'), mimeType: 'image/png', buffer: small },
          { name: long('f3.png'), mimeType: 'image/png', buffer: small },
          { name: long('f4.png'), mimeType: 'image/png', buffer: small },
          { name: 'mala.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a....') },
        ]);
        const subir = page.getByRole('button', { name: 'Subir 4 fotos', exact: true });
        await expect(subir).toBeEnabled();
        // Estado «antes de subir» (la .gif ya salio con su texto y solo «Quitar»).
        await expect(page.locator(LIST).getByText('No se subió: formato no admitido. Usa JPEG, PNG o WebP.')).toBeVisible();
        expect(await axeSerious(page), `axe cargador antes de subir a ${width}px`).toEqual([]);
        await subir.click();
        await expect(page.getByRole('heading', { name: 'Subida de fotos' })).toBeFocused(); // U8
        await expect(page.locator(LIST).getByText('Subiendo…').first()).toBeVisible();
        expect(await axeSerious(page), `axe cargador subiendo a ${width}px`).toEqual([]);
        await expect(page.getByRole('button', { name: 'Terminar' })).toBeVisible({ timeout: 30_000 });
        expect(maxInflight, 'concurrencia maxima 2').toBe(2);
        const rows = page.locator(`${LIST} > li`);
        await expect(rows).toHaveCount(5);
        // U10: anuncios.
        const live = await page.evaluate((sel) => ({ statuses: document.querySelectorAll(`section:has(${sel}) [role="status"]`).length, alerts: document.querySelectorAll('[role="alert"]').length, progress: (() => { const p = document.querySelector(`section:has(${sel}) progress`) as HTMLProgressElement; return [p.value, p.max]; })() }), LIST);
        expect(live).toEqual({ statuses: 1, alerts: 0, progress: [4, 4] });
        await expect(page.getByRole('status').filter({ hasText: 'Terminó: 3 subidas y 2 sin subir' })).toBeVisible();
        expect(await axeSerious(page), `axe cargador con errores a ${width}px`).toEqual([]);
        // U11: geometria de las filas con acciones (f3 fallo reintentable; mala.gif solo «Quitar»).
        const geo = await page.evaluate((sel) => {
          const out: Array<Record<string, number | string | boolean>> = [];
          const ul = document.querySelector(sel) as HTMLElement;
          const ulR = ul.getBoundingClientRect();
          for (const li of Array.from(ul.querySelectorAll(':scope > li'))) {
            const btns = Array.from(li.querySelectorAll('button')) as HTMLElement[];
            if (btns.length === 0) continue;
            const info = li.querySelector(':scope > div') as HTMLElement;
            const act = btns[0]!.parentElement as HTMLElement;
            const lr = li.getBoundingClientRect();
            const ir = info.getBoundingClientRect();
            const ar = act.getBoundingClientRect();
            const cs = getComputedStyle(li);
            const rects = btns.map((b) => b.getBoundingClientRect());
            let gap = 999;
            if (rects.length === 2) gap = Math.max(rects[1]!.left - rects[0]!.right, rects[1]!.top - rects[0]!.bottom);
            out.push({
              name: li.querySelector('p')!.textContent!.slice(0, 20),
              nBtn: btns.length,
              minBtnH: Math.min(...rects.map((r) => r.height)),
              gap,
              column: ar.top >= ir.bottom - 0.5,
              topDelta: ar.top - ir.top,
              rightToContent: lr.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) - ar.right,
              rightToLi: lr.right - ar.right,
              liToList: ulR.right - lr.right,
              liOverflow: lr.right > ulR.right + 0.5,
              actBeyondLi: ar.right > lr.right + 0.5,
            });
          }
          return out;
        }, LIST);
        console.log(`T2355 U11 ${width}px:`, JSON.stringify(geo));
        expect(geo.length).toBeGreaterThanOrEqual(2);
        for (const g of geo) {
          expect(g['minBtnH'], 'botones >= 48 px de alto').toBeGreaterThanOrEqual(48);
          expect(g['liOverflow']).toBe(false);
          expect(g['actBeyondLi']).toBe(false);
          expect(Math.abs(g['liToList'] as number), 'la fila llena la lista').toBeLessThanOrEqual(1);
          if (g['nBtn'] === 2) expect(g['gap'] as number, 'botones separados >= 8 px').toBeGreaterThanOrEqual(8);
          if (width < 640) expect(g['column'], '320: acciones debajo de la informacion (una columna)').toBe(true);
          else {
            expect(Math.abs(g['topDelta'] as number), '>= 1024: acciones arriba, a la altura de la informacion (+-2 px)').toBeLessThanOrEqual(2);
            expect(Math.abs(g['rightToContent'] as number), '>= 1024: borde derecho de las acciones = borde derecho del contenido de la fila (+-1 px)').toBeLessThanOrEqual(1);
          }
        }
        expect((await hscroll(page)).sw).toBeLessThanOrEqual((await hscroll(page)).cw);
        // U7: «Reintentar f3» reenvia solo esa fila (1 POST mas) y U8: el foco queda en la fila.
        const before = puts.length;
        await page.locator(`${LIST} button[aria-label^="Reintentar nombre"]`).first().click();
        await expect(page.getByRole('status').filter({ hasText: 'Terminó: 4 subidas y 1 sin subir' })).toBeVisible();
        expect(puts.length - before, 'el reintento envia solo la fila fallida').toBe(1);
        await expect(page.getByRole('button', { name: /^Reintentar/ })).toHaveCount(0);
        // U7: la .gif (formato) solo ofrece «Quitar».
        const gifRow = rows.filter({ hasText: 'mala.gif' });
        await expect(gifRow.getByRole('button')).toHaveCount(1);
        await expect(gifRow.getByRole('button', { name: 'Quitar mala.gif' })).toBeVisible();
        // U8: «Terminar» devuelve el foco al selector; U12: recarga conserva las 4.
        await page.getByRole('button', { name: 'Terminar' }).click();
        await expect(page.locator('#album-file')).toBeFocused();
        await page.reload();
        await expect(page.locator('#album-count')).toHaveText('4 de 10 fotos');
        expect(await cspViolations(page)).toEqual([]);
      } finally {
        await ctx.unroute(UPLOAD_URL, handler);
      }
    });

    // ---------------------------------------------------------------- U9
    test(`[U9] el album se llena durante la tanda: el selector se oculta pero la lista, los resultados y «Terminar» siguen visibles y el contador se reconcilia (${width}px)`, async () => {
      const pet = await freshAlbum(8); // cupo previo: 2
      await gotoAlbum(pet);
      await expect(page.locator('#album-count')).toHaveText('8 de 10 fotos');
      await page.locator('#album-file').setInputFiles([{ name: 'n1.png', mimeType: 'image/png', buffer: small }, { name: 'n2.png', mimeType: 'image/png', buffer: small }]);
      await page.getByRole('button', { name: 'Subir 2 fotos', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Terminar' })).toBeVisible({ timeout: 30_000 });
      await expect(page.locator('#album-count')).toHaveText('10 de 10 fotos');
      await expect(page.getByText('Álbum lleno', { exact: true })).toBeVisible();
      await expect(page.locator('#album-file'), 'el selector se oculta al llenarse').toHaveCount(0);
      const rows = page.locator(`${LIST} > li`);
      await expect(rows).toHaveCount(2);
      await expect(rows.filter({ hasText: 'Subida' })).toHaveCount(2);
      await expect(page.getByRole('status').filter({ hasText: 'Listo: 2 fotos subidas.' })).toBeVisible();
      expect((await apiCall<{ photoCount: number }>(ctx.request, 'GET', `/pets/${pet}/album/limits`)).body.photoCount).toBe(10);
      expect(await axeSerious(page), `axe album lleno con lista a ${width}px`).toEqual([]);
      await page.getByRole('button', { name: 'Terminar' }).click();
      await expect(page.locator(LIST)).toHaveCount(0);
      await expect(page.locator('#album-count')).toHaveText('10 de 10 fotos');
    });

    // ---------------------------------------------------------------- 429 y 409
    test(`[U5] 429: la foto espera 2, 4 y 8 s (no es fallo) y a la cuarta respuesta queda «servicio ocupado» con «Reintentar» (${width}px)`, async () => {
      test.setTimeout(120_000);
      const pet = await freshAlbum(0);
      await gotoAlbum(pet);
      const stamps: number[] = [];
      const handler = async (route: Route): Promise<void> => {
        if (route.request().method() !== 'POST') return route.continue();
        stamps.push(Date.now());
        return route.fulfill(problem('ERR-RATE-LIMITED', 429));
      };
      await ctx.route(UPLOAD_URL, handler);
      try {
        await page.locator('#album-file').setInputFiles({ name: 'ocupado.png', mimeType: 'image/png', buffer: small });
        await page.getByRole('button', { name: 'Subir 1 foto', exact: true }).click();
        await expect(page.locator(LIST).getByText('En espera: servicio ocupado')).toBeVisible();
        expect(await axeSerious(page), 'axe durante la espera por 429').toEqual([]);
        await expect(page.getByRole('button', { name: 'Terminar' })).toBeVisible({ timeout: 40_000 });
        const gaps = stamps.slice(1).map((t, i) => (t - stamps[i]!) / 1000);
        console.log(`T2355 429 ${width}px: intentos=${stamps.length} esperas(s)=${gaps.map((g) => g.toFixed(2)).join(', ')}`);
        expect(stamps.length, '1 envio + 3 reintentos').toBe(4);
        const expected = [2, 4, 8];
        gaps.forEach((g, i) => {
          expect(g, `espera ${i + 1}`).toBeGreaterThanOrEqual(expected[i]! - 0.1);
          expect(g, `espera ${i + 1}`).toBeLessThanOrEqual(expected[i]! + 1.5);
        });
        const row = page.locator(`${LIST} > li`).first();
        await expect(row).toContainText('No se subió: el servicio está ocupado. Inténtalo de nuevo en un momento.');
        await expect(row.getByRole('button', { name: 'Reintentar ocupado.png' })).toBeVisible();
        await expect(page.getByRole('alert')).toHaveCount(0);
      } finally {
        await ctx.unroute(UPLOAD_URL, handler);
      }
    });

    test(`[U4][U12] 409 de cuota agotada: la tanda se detiene, las pendientes quedan «No se intentó» y no se envia nada mas; 409 de limite del album igual (${width}px)`, async () => {
      for (const variant of [
        { code: 'ERR-MEDIA-QUOTA-EXCEEDED', row: 'No se subió: se agotó el espacio de tus archivos. Elimina fotos o archivos para liberar espacio.', skipped: 'No se intentó: se agotó el espacio de tus archivos.' },
        { code: 'ERR-MEDIA-ALBUM-LIMIT', row: 'No se subió: el álbum llegó a su límite de fotos.', skipped: 'No se intentó: el álbum llegó a su límite de fotos.' },
      ]) {
        const pet = await freshAlbum(0);
        await gotoAlbum(pet);
        const puts: string[] = [];
        const handler = async (route: Route): Promise<void> => {
          if (route.request().method() !== 'POST') return route.continue();
          const name = decodeURIComponent(route.request().headers()['x-argos-filename'] ?? '');
          puts.push(name);
          if (name === 'c2.png') return route.fulfill(problem(variant.code, 409));
          await new Promise((r) => setTimeout(r, 300));
          return route.continue();
        };
        await ctx.route(UPLOAD_URL, handler);
        try {
          await page.locator('#album-file').setInputFiles([1, 2, 3, 4, 5].map((n) => ({ name: `c${n}.png`, mimeType: 'image/png', buffer: small })));
          await page.getByRole('button', { name: 'Subir 5 fotos', exact: true }).click();
          await expect(page.getByRole('button', { name: 'Terminar' })).toBeVisible({ timeout: 30_000 });
          const rows = page.locator(`${LIST} > li`);
          await expect(rows.filter({ hasText: variant.row })).toHaveCount(1);
          await expect(rows.filter({ hasText: 'c2.png' })).toContainText(variant.row);
          const skipped = await rows.filter({ hasText: variant.skipped }).count();
          const done = await rows.filter({ hasText: 'Subida' }).count();
          console.log(`T2355 409 ${variant.code} ${width}px: envios=${puts.join(',')} omitidas=${skipped} subidas=${done}`);
          expect(skipped, 'las pendientes pasan a «No se intentó»').toBeGreaterThanOrEqual(2);
          expect(puts.length, 'no se envia nada tras la parada').toBeLessThanOrEqual(3);
          expect(puts.includes('c5.png')).toBe(false);
          expect(done + skipped + 1, 'cada fila tiene exactamente un estado final').toBe(5);
          await expect(page.getByRole('alert')).toHaveCount(0);
          expect(await axeSerious(page), `axe tras ${variant.code} a ${width}px`).toEqual([]);
          const h = await hscroll(page);
          expect(h.sw).toBeLessThanOrEqual(h.cw);
        } finally {
          await ctx.unroute(UPLOAD_URL, handler);
        }
      }
    });
  });
}
