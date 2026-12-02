/**
 * Soporte de las pruebas locales del Bloque B (019, Keymaker): API real + Vite aislados (Google simulado de usuario, puertos base+100:
 * con E2E_API_PORT=3400 y E2E_WEB_PORT=5400 son 3500/5500), cuenta sembrada, mascota con foto de perfil, alergias criticas, ficha QR activa,
 * enlace de cuidador y enlace compartido reales. Nada sale a internet.
 */
process.env['PHONE_HMAC_KEY'] = 'bloque-b-019-clave-local-de-prueba-0123456789';
import { expect, type APIRequestContext, type Browser, type BrowserContext, type Page } from '@playwright/test';
import { seedActiveAccount, createPetViaApi } from '../../tests/e2e/visual/e2e-support.ts';
import { SIM_WEB_URL, startGoogleSim, type GoogleSim } from '../../tests/e2e/visual/google-sim-support.ts';
import { EMERGENCY_NOTICE_VERSION } from '../../src/presentation/web/emergency-texts.ts';

export { SIM_WEB_URL };
const CSRF = { 'X-Argos-Request': '1' };

export async function startHarness(): Promise<GoogleSim> {
  return startGoogleSim();
}

/** JPEG real (canvas del navegador) para la foto de perfil; devuelve bytes base64. */
export async function makeJpegBase64(page: Page): Promise<string> {
  return page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 600; c.height = 600;
    const g = c.getContext('2d')!;
    const grd = g.createLinearGradient(0, 0, 600, 600);
    grd.addColorStop(0, '#C5F35A'); grd.addColorStop(0.5, '#C4552D'); grd.addColorStop(1, '#1F3D36');
    g.fillStyle = grd; g.fillRect(0, 0, 600, 600);
    g.fillStyle = '#F4EFE8'; g.beginPath(); g.arc(300, 300, 160, 0, Math.PI * 2); g.fill();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]!;
  });
}

export interface Seeded {
  readonly ctx: BrowserContext;
  readonly page: Page;
  readonly petId: string;
  readonly petBareId: string;
  readonly emergencyUrl: string;
  readonly careUrl: string;
  readonly sharedUrl: string;
  readonly errs: string[];
}

export async function seedAndLogin(browser: Browser, sim: GoogleSim, username: string): Promise<Seeded> {
  await seedActiveAccount(sim.databasePath, username, 'Bea Bloque Be', 'Clave-Segura-2026!');
  const ctx = await browser.newContext({ baseURL: SIM_WEB_URL, viewport: { width: 1280, height: 900 }, locale: 'es-CO' });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(`${page.url()} :: ${m.text()}`); });
  page.on('pageerror', (e) => errs.push(`PAGEERROR ${e.message}`));
  await page.goto('/login');
  await page.getByLabel('Usuario').fill(username);
  await page.getByLabel('Contraseña').fill('Clave-Segura-2026!');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.waitForURL(/\/$/, { timeout: 15000 });
  const req: APIRequestContext = ctx.request;
  const call = async (method: string, path: string, data?: unknown, expected?: number, extra: Record<string, string> = {}): Promise<any> => {
    const r = await req.fetch(`/api${path}`, { method, headers: method === 'GET' ? {} : { ...CSRF, ...extra }, ...(data === undefined ? {} : { data }) });
    if (expected !== undefined) expect(r.status(), `${method} ${path}: ${await r.text()}`).toBe(expected);
    const t = await r.text();
    return t === '' ? null : JSON.parse(t);
  };
  const petId = await createPetViaApi(req, 'Luna', 'CANINE');
  // foto de perfil real
  const b64 = await makeJpegBase64(page);
  const put = await page.evaluate(async ({ id, data }) => {
    const bin = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const r = await fetch(`/api/pets/${id}/avatar`, { method: 'PUT', headers: { 'X-Argos-Request': '1', 'Content-Type': 'image/jpeg' }, body: new Blob([bin], { type: 'image/jpeg' }) });
    return r.status;
  }, { id: petId, data: b64 });
  if (put !== 200 && put !== 201) throw new Error(`avatar PUT ${put}`);
  await call('PUT', `/pets/${petId}/critical-allergies`, { criticalAllergies: ['Penicilina'] }, 200);
  await call('PUT', '/account/phone', { phone: '+573001234567' }, 200);
  const act = await call('POST', `/pets/${petId}/emergency-card/activate`, { consentAccepted: true, noticeVersion: EMERGENCY_NOTICE_VERSION, showMyPhone: true }, 201);
  const emergencyToken = String(act.url ?? '').split('/e/')[1] ?? '';
  const care = await call('POST', `/pets/${petId}/care-links`, { label: 'Maria fin de semana', ttlHours: 72 }, 201);
  const share = await call('POST', `/pets/${petId}/share-links`, { expiresInDays: 7, includeMicrochip: false, includeClinicalFiles: false, includeDeceasedAt: false }, 201, { 'Idempotency-Key': crypto.randomUUID() });
  const shareToken = String(share.url ?? '').split('/').filter(Boolean).pop() ?? '';
  return {
    ctx, page, petId, petBareId: petId, errs,
    emergencyUrl: `/e/${emergencyToken}`,
    careUrl: String(care.path),
    sharedUrl: `/shared/${shareToken}`,
  };
}

export async function shot(page: Page, dir: string, name: string, log: (s: string) => void): Promise<void> {
  for (const w of [1280, 320]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/${name}-${w}.png`, fullPage: true });
    const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    log(`  captura ${name}-${w}.png overflowX=${o}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}
