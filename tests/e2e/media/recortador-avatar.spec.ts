/**
 * T585/T586 [US5] presentación del avatar en el navegador (REQ-AVA-003, D-19 A, SC-ALM-019..020): `avatarUrl` solo como enlace de texto sin `<img>` bajo la política `img-src 'self' data:` de producción.
 * 021 Bloque N (T3103): el recortador de 512×512 (SC-ALM-018, REQ-AVA-002) fue sustituido por el encuadrador sin recorte; sus casos de navegador viven ahora en `foto-sin-recorte-021.spec.ts`.
 * Se ejecuta en cada proyecto de Playwright (Chromium siempre; WebKit si está instalado, PE-04).
 *
 * @implements REQ-AVA-003
 */
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';

/** Política de imágenes de producción (`CONTENT_SECURITY_POLICY` de `security-headers.ts`: `img-src 'self' data:`), aplicada al documento. */
const IMG_SRC_PRODUCTION = "img-src 'self' data:";

/** Registra en la página los PUT de avatar (tipo y bytes) y las violaciones de CSP. */
async function instrument(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as { __puts: { type: string; base64: string }[]; __violations: string[] };
    w.__puts = [];
    w.__violations = [];
    document.addEventListener('securitypolicyviolation', (event) => w.__violations.push(`${event.violatedDirective} ${event.blockedURI}`));
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
      if (init?.method === 'PUT' && /\/api\/pets\/[^/]+\/avatar$/.test(url) && init.body instanceof Blob) {
        const bytes = new Uint8Array(await init.body.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        w.__puts.push({ type: init.body.type, base64: btoa(binary) });
      }
      return original(input, init);
    };
  });
  // La política de producción se aplica al documento de la SPA: toda imagen que no sea de la misma origen o `data:` se bloquea y se registra.
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': IMG_SRC_PRODUCTION } });
  });
}
const violations = (page: Page) => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);

test.describe.configure({ mode: 'serial' });

test.describe('recortador de avatar (T585/T586)', () => {
  let context: BrowserContext;

  test.beforeAll(async ({ browser }, info) => {
    context = await browser.newContext();
    await registerViaApi(context.request, `avatar.${info.project.name}`, 'Dueña Avatar', 'AvatarClave2026!');
    await createPetViaApi(context.request, 'Argos', 'CANINE');
    await createPetViaApi(context.request, 'Nyx', 'FELINE');
  });
  test.afterAll(async () => {
    await context.close();
  });

  /** Página nueva sobre la sesión compartida, con la política de imágenes de producción y el registro de PUT. */
  async function newPage(): Promise<Page> {
    const page = await context.newPage();
    await instrument(page);
    return page;
  }

  test('[SC-ALM-019][SC-ALM-020] avatarUrl no se renderiza como imagen bajo img-src de producción: enlace «Ver enlace externo» y ayuda del campo, sin pedir nada al tercero', async () => {
    const page = await newPage();
    const remote = 'https://img.example.invalid/perro.png';
    const created = await apiCall<{ id: string }>(context.request, 'POST', '/pets', { name: 'Remota', species: 'CANINE', breed: 'Mestiza', birthDate: '2020-05-01', sex: 'MALE', avatarUrl: remote });
    expect(created.status).toBe(201);
    const requested: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('img.example.invalid')) requested.push(request.url());
    });
    await page.goto('/');
    await page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').filter({ hasText: 'Remota' }).first().click();
    const link = page.getByRole('link', { name: 'Ver enlace externo' });
    await expect(link).toHaveAttribute('href', remote);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', /noopener/);
    await expect(link).toHaveAttribute('rel', /noreferrer/);
    await expect(page.locator('img[src*="img.example"]')).toHaveCount(0);
    // Ficha y lista: sin avatar cargado, la inicial.
    await expect(page.getByRole('listbox', { name: 'Mascotas' }).getByRole('option').filter({ hasText: 'Remota' }).getByText('R', { exact: true })).toBeVisible();
    // Formulario de edición: ayuda del campo y enlace.
    await page.getByRole('button', { name: 'Editar', exact: true }).first().click();
    await expect(page.getByLabel('URL del avatar (opcional)')).toHaveValue(remote);
    await expect(page.getByText('no se muestra como imagen en Tipi', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver enlace externo' }).first()).toBeVisible();
    expect(requested).toEqual([]);
    expect(await violations(page)).toEqual([]);
    // Control: la política sí está activa, una imagen remota insertada a mano se bloquea y se registra (sin esto, «cero violaciones» no probaría nada).
    await page.evaluate(() => {
      const img = document.createElement('img');
      img.src = 'https://img.example.invalid/control.png';
      document.body.append(img);
    });
    await expect.poll(async () => (await violations(page)).length).toBe(1);
  });
});
