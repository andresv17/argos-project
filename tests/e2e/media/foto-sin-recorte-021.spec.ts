/**
 * T3103 (021, Bloque N, [GH:#148]) verificacion en navegador real de la foto de perfil SIN recorte (Chromium; puertos aislados `E2E_API_PORT`/`E2E_WEB_PORT`): subir una foto apaisada y una vertical a la
 * mascota y a la cuenta con su punto de encuadre, reencuadrar con `PATCH` sin volver a subir, pulsar el avatar y ver la imagen COMPLETA, y una foto antigua 512x512 centrada. Reemplaza los tres primeros
 * casos del recortador de 512x512 de T585/T586 (`recortador-avatar.spec.ts`, que conserva solo lo de `avatarUrl`). Bajo `img-src 'self' data:` de produccion: cero violaciones de CSP.
 *
 * @implements REQ-PRF21-006, REQ-PRF21-007, REQ-PRF21-008, REQ-PRF21-009, INV-021-007, SC-021-015
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';
import { decodeInPage, isBlue, isRed, makeImage } from './media-support.ts';

const IMG_SRC_PRODUCTION = "img-src 'self' data:";
const CSRF = { 'X-Argos-Request': '1' } as const;

interface Sent {
  readonly method: string;
  readonly url: string;
  readonly type: string;
  readonly base64: string;
}

/** Registra los PUT y PATCH de avatar (metodo, URL con query, tipo y bytes) y las violaciones de CSP. */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __sent: Sent[]; __violations: string[] };
    w.__sent = [];
    w.__violations = [];
    document.addEventListener('securitypolicyviolation', (event) => w.__violations.push(`${event.violatedDirective} ${event.blockedURI}`));
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if ((init?.method === 'PUT' || init?.method === 'PATCH') && /\/api\/(pets\/[^/]+|account)\/avatar(\/focus)?(\?|$)/.test(url) && init.body instanceof Blob) {
        const bytes = new Uint8Array(await init.body.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        w.__sent.push({ method: init.method, url, type: init.body.type, base64: btoa(binary) });
      }
      return original(input, init);
    };
  });
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': IMG_SRC_PRODUCTION } });
  });
}
const sent = (page: Page): Promise<Sent[]> => page.evaluate(() => (window as unknown as { __sent: Sent[] }).__sent);
const violations = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);

async function selectPet(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').filter({ hasText: name }).first().click();
}
async function openEditor(page: Page, name: string): Promise<void> {
  await selectPet(page, name);
  await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
  await expect(page.locator('#avatar-file')).toBeVisible();
}
/** RGB del pixel (x, y) del `canvas` de la vista previa circular. */
const previewPixel = (page: Page, x: number, y: number): Promise<number[]> =>
  page.evaluate(([px, py]) => {
    const canvas = document.querySelector('[aria-label^="Vista previa circular"] canvas') as HTMLCanvasElement;
    return Array.from(canvas.getContext('2d')!.getImageData(px!, py!, 1, 1).data.slice(0, 3));
  }, [x, y]);

test.describe.configure({ mode: 'serial' });

test.describe('foto de perfil sin recorte (T3103)', () => {
  let context: BrowserContext;
  let argosId = '';
  let nyxId = '';

  test.beforeAll(async ({ browser }, info) => {
    context = await browser.newContext({ viewport: { width: 1024, height: 900 } });
    await registerViaApi(context.request, `sinrecorte.${info.project.name}`, 'Dueña SinRecorte', 'SinRecorte2026!');
    argosId = await createPetViaApi(context.request, 'Argos', 'CANINE');
    nyxId = await createPetViaApi(context.request, 'Nyx', 'FELINE');
  });
  test.afterAll(async () => {
    await context.close();
  });
  async function newPage(): Promise<Page> {
    const page = await context.newPage();
    await instrument(page);
    return page;
  }
  const dashboard = async (id: string) => (await apiCall<{ profile: { avatarVersion: number | null; avatarFocus: { x: number; y: number } | null } }>(context.request, 'GET', `/pets/${id}/dashboard`)).body.profile;

  test('[REQ-PRF21-007][REQ-PRF21-008] mascota apaisada 400x200: el encuadrador muestra la foto completa, el teclado mueve el punto de encuadre y se sube la imagen COMPLETA (no un cuadrado de 512) con ?focusX=100&focusY=50', async () => {
    const page = await newPage();
    await openEditor(page, 'Argos');
    await page.locator('#avatar-file').setInputFiles({ name: 'ancha.png', mimeType: 'image/png', buffer: (await makeImage(page, 'image/png', 400, 200))! });
    const preview = page.getByRole('group', { name: /Vista previa circular/ });
    await expect(preview).toBeVisible();
    await expect(page.getByTestId('avatar-framing-full')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Acercar' })).toHaveCount(0); // sin zoom
    // Centrado: izquierda del circulo roja y derecha azul.
    expect(isRed(await previewPixel(page, 20, 128))).toBe(true);
    expect(isBlue(await previewPixel(page, 236, 128))).toBe(true);
    await preview.focus();
    for (let i = 0; i < 10; i += 1) await page.keyboard.press('ArrowRight'); // 50 % + 10 x 5 % = 100 %
    await expect.poll(async () => isBlue(await previewPixel(page, 20, 128))).toBe(true);
    await page.getByRole('button', { name: 'Usar esta foto' }).click();
    await expect.poll(async () => (await sent(page)).length).toBe(1);
    const put = (await sent(page))[0]!;
    expect([put.method, put.url]).toEqual(['PUT', '/api/pets/' + argosId + '/avatar?focusX=100&focusY=50']);
    const decoded = (await decodeInPage(page, Buffer.from(put.base64, 'base64'), put.type))!;
    expect([decoded.width, decoded.height]).toEqual([400, 200]); // la foto completa, sin reducir (<= 2048) ni recortar
    expect(isRed(decoded.left) && isBlue(decoded.right)).toBe(true);
    expect(await dashboard(argosId)).toMatchObject({ avatarVersion: 1, avatarFocus: { x: 100, y: 50 } });
    expect(await violations(page)).toEqual([]);
  });

  test('[REQ-PRF21-009] la ficha muestra el area elegida (object-position 100% 50%) y al pulsar el avatar se ve la imagen COMPLETA 400x200 en el visor', async () => {
    const page = await newPage();
    await selectPet(page, 'Argos');
    const avatar = page.locator(`[data-pet-id="${argosId}"] button[aria-label="Ampliar foto de perfil de Argos"] img`);
    await expect(avatar).toBeVisible();
    expect(await avatar.evaluate((el) => getComputedStyle(el).objectPosition)).toBe('100% 50%');
    expect(await avatar.evaluate((el) => getComputedStyle(el).objectFit)).toBe('cover');
    await page.getByRole('button', { name: 'Ampliar foto de perfil de Argos' }).click();
    const full = page.getByRole('dialog').locator('img').first();
    await expect(full).toBeVisible();
    await expect.poll(() => full.evaluate((el) => [(el as HTMLImageElement).naturalWidth, (el as HTMLImageElement).naturalHeight])).toEqual([400, 200]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(await violations(page)).toEqual([]);
  });

  test('[REQ-PRF21-007] reencuadrar sin volver a subir: «Cambiar encuadre» carga la foto actual y «Guardar encuadre» envia solo un PATCH {x, y}; la version no cambia', async () => {
    const page = await newPage();
    await openEditor(page, 'Argos');
    await page.getByRole('button', { name: 'Cambiar encuadre' }).click();
    const preview = page.getByRole('group', { name: /Vista previa circular/ });
    await expect(preview).toBeVisible();
    expect(isBlue(await previewPixel(page, 20, 128))).toBe(true); // parte del foco guardado (100 %)
    await preview.focus();
    for (let i = 0; i < 20; i += 1) await page.keyboard.press('ArrowLeft');
    await expect.poll(async () => isRed(await previewPixel(page, 20, 128))).toBe(true);
    await page.getByRole('button', { name: 'Guardar encuadre' }).click();
    await expect.poll(async () => (await sent(page)).length).toBe(1);
    const patch = (await sent(page))[0]!;
    expect([patch.method, patch.url, patch.type, Buffer.from(patch.base64, 'base64').toString('utf8')]).toEqual(['PATCH', `/api/pets/${argosId}/avatar/focus`, 'application/json', '{"x":0,"y":50}']);
    expect(await dashboard(argosId)).toMatchObject({ avatarVersion: 1, avatarFocus: { x: 0, y: 50 } });
    expect(await violations(page)).toEqual([]);
  });

  test('[REQ-PRF21-007] la foto de la cuenta vertical 200x400: se sube completa con su foco, el avatar usa object-position y el visor la muestra entera', async () => {
    const page = await newPage();
    await page.goto('/cuenta');
    await page.locator('#avatar-file').setInputFiles({ name: 'alta.png', mimeType: 'image/png', buffer: (await makeImage(page, 'image/png', 200, 400))! });
    const preview = page.getByRole('group', { name: /Vista previa circular/ });
    await expect(preview).toBeVisible();
    await preview.focus();
    for (let i = 0; i < 4; i += 1) await page.keyboard.press('ArrowDown'); // 50 % + 20 % = 70 %
    await page.getByRole('button', { name: 'Usar esta foto' }).click();
    await expect.poll(async () => (await sent(page)).length).toBe(1);
    const put = (await sent(page))[0]!;
    expect([put.method, put.url]).toEqual(['PUT', '/api/account/avatar?focusX=50&focusY=70']);
    const decoded = (await decodeInPage(page, Buffer.from(put.base64, 'base64'), put.type))!;
    expect([decoded.width, decoded.height]).toEqual([200, 400]);
    const meta = await apiCall<{ avatarVersion: number | null; avatarFocus: { x: number; y: number } | null }>(context.request, 'GET', '/account/avatar/meta');
    expect(meta.body).toEqual({ avatarVersion: 1, avatarFocus: { x: 50, y: 70 } });
    await page.goto('/cuenta');
    const avatar = page.locator('button[aria-label="Ampliar tu foto de perfil"] img');
    await expect(avatar).toBeVisible();
    expect(await avatar.evaluate((el) => getComputedStyle(el).objectPosition)).toBe('50% 70%');
    await page.getByRole('button', { name: 'Ampliar tu foto de perfil' }).click();
    const full = page.getByRole('dialog').locator('img').first();
    await expect.poll(() => full.evaluate((el) => [(el as HTMLImageElement).naturalWidth, (el as HTMLImageElement).naturalHeight])).toEqual([200, 400]);
    expect(await violations(page)).toEqual([]);
  });

  test('[INV-021-007] una foto antigua 512x512 sin foco sigue centrada (object-position 50% 50%) y la API responde avatarFocus null', async () => {
    const page = await newPage();
    await page.goto('/');
    const legacy = (await makeImage(page, 'image/png', 512, 512))!;
    expect((await context.request.put(`/api/pets/${nyxId}/avatar`, { headers: { ...CSRF, 'Content-Type': 'image/png' }, data: legacy })).status()).toBe(200);
    expect(await dashboard(nyxId)).toMatchObject({ avatarVersion: 1, avatarFocus: null });
    await selectPet(page, 'Nyx');
    const avatar = page.locator(`[data-pet-id="${nyxId}"] button[aria-label="Ampliar foto de perfil de Nyx"] img`);
    await expect(avatar).toBeVisible();
    expect(await avatar.evaluate((el) => getComputedStyle(el).objectPosition)).toBe('50% 50%');
  });
});
