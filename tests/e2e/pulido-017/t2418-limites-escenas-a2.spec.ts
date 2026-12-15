import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { ADMIN_EMAIL, ADMIN_SIM_WEB_URL, startAdminGoogleSim, type AdminGoogleSim } from '../admin/admin-google-sim-support.ts';
import { apiCall, createPetViaApi, registerViaApi } from '../visual/e2e-support.ts';

/**
 * T2418 (Feature 017, Bloque A2, GH #119; `/keymaker`): E2E dirigido con la API REAL (servidor de produccion de `createProductionApp`, base SQLite nueva, `/admin` y portal reales; puertos aislados del
 * harness de 009: API 3300 y web 5373 con los valores por defecto). Lo unico simulado es Google del administrador y el generador de imagen. Recorridos: (1) usuario NUEVO genera con su cuota propia
 * (5 de 5 -> 4 de 5) y el portal muestra «Tu disponibilidad»; (2) cada bloqueo que el servidor devuelve y el simulado permite provocar (techo USD, cuota propia, actor, enfriamiento) se muestra con SU mensaje, con fecha o
 * ventana, sin «409», USD ni texto generico; (3) `/admin` edita un limite («Generaciones por persona») y rechaza uno que viola la regla (cupo global 250) con «caben 111 imagenes» sin escribir.
 * NO cubre (limite del generador simulado): el cupo global agotado (solo el driver real descuenta el contador de la plataforma) y los bloqueos de fallos y de cerrados sin llamada (exigen intentos fallidos); los cubren los unitarios t2404, t2416 y t2406.
 *
 * @implements REQ-BUG17-007, REQ-BUG17-009, REQ-BUG17-010, REQ-BUG17-011
 * Cubre SC-017-012, SC-017-013, SC-017-015, SC-017-016, SC-017-018
 */
const ADMIN_SUB = 'google-sub-admin-t2418';
const PASSWORD = 'Clave-Segura-2026!';
const CSRF = { 'X-Argos-Request': '1' } as const;
const SEEDED = { quota: 5, global: 80, cap: 5_000_000, cooldown: 60, attempts: 15 } as const;

test.use({ baseURL: ADMIN_SIM_WEB_URL });
test.describe.configure({ mode: 'serial', timeout: 300_000 });

let sim: AdminGoogleSim;
let adminContext: BrowserContext;
let adminPage: Page;
let userContext: BrowserContext;
let userRequest: APIRequestContext;
let userPage: Page;

test.beforeAll(async ({ browser }) => {
  test.setTimeout(180_000);
  sim = await startAdminGoogleSim();
  userContext = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL });
  userRequest = userContext.request;
  await registerViaApi(userRequest, `t2418.${randomUUID().slice(0, 6)}`, 'Persona E2E', PASSWORD, sim.databasePath);
  await createPetViaApi(userRequest, 'Luna', 'CANINE');
  userPage = await userContext.newPage();
  adminContext = await browser.newContext({ baseURL: ADMIN_SIM_WEB_URL });
  adminPage = await adminContext.newPage();
  sim.next = { kind: 'login', sub: ADMIN_SUB, email: ADMIN_EMAIL };
  await adminPage.goto('/admin');
  await adminPage.getByRole('link', { name: 'Entrar con Google' }).click();
  await expect(adminPage.getByRole('heading', { level: 1, name: 'Administración' })).toBeVisible({ timeout: 15_000 });
});
test.afterAll(async () => {
  await userContext?.close();
  await adminContext?.close();
  await sim?.stop();
});

interface LimitItem { key: string; value: number | string }
async function limitsList(): Promise<{ etag: string; items: LimitItem[] }> {
  const response = await adminContext.request.get('/api/admin/scene-limits');
  expect(response.status()).toBe(200);
  return { etag: response.headers()['etag']!, items: ((await response.json()) as { items: LimitItem[] }).items };
}
const limitValue = async (key: string): Promise<number | string> => (await limitsList()).items.find((i) => i.key === key)!.value;
async function putLimit(key: string, value: number | string): Promise<{ status: number; code: string | null }> {
  const { etag } = await limitsList();
  const response = await adminContext.request.put(`/api/admin/scene-limits/${encodeURIComponent(key)}`, { headers: { ...CSRF, 'If-Match': etag, 'Content-Type': 'application/json' }, data: { value } });
  const text = await response.text();
  return { status: response.status(), code: text === '' ? null : ((JSON.parse(text) as { code?: string }).code ?? null) };
}

interface Allowances { userQuota: { max: number; remaining: number; resetsAt: string | null }; platformQuota: { max: number; remaining: number } | null }
const allowances = async (): Promise<Allowances> => (await apiCall<Allowances>(userRequest, 'GET', '/scene/allowances')).body;

const consent = async (): Promise<void> => {
  const notice = await apiCall<{ noticeVersion: string; providerId: string; scopes: string[] }>(userRequest, 'GET', '/scene-consent/notice');
  const r = await userRequest.post('/api/scene-consent', { headers: CSRF, data: { noticeVersion: notice.body.noticeVersion, providerId: notice.body.providerId, scopes: notice.body.scopes } });
  expect(r.status(), await r.text()).toBe(204);
};
async function generateAndSettle(): Promise<void> {
  const response = await userRequest.post('/api/me/scene/generate', { headers: { ...CSRF, 'Idempotency-Key': randomUUID() }, data: { action: 'REGENERATE' } });
  expect(response.status(), await response.text()).toBe(202);
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const scene = (await apiCall<{ status: string; imageTag: string | null }>(userRequest, 'GET', '/me/scene')).body;
    if (scene.status !== 'generating' && scene.imageTag !== null) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('La escena no terminó de generarse');
}

/** Abre el portal con la escena cargada y el boton de generar habilitado (la lectura se hace ANTES de endurecer el limite). */
async function openTipi(): Promise<ReturnType<Page['getByRole']>> {
  await userPage.goto('/households');
  const block = userPage.getByRole('region', { name: 'Mi Manada' });
  await expect(block.getByRole('button', { name: /Regenerar imagen|Crear imagen|Reintentar/ })).toBeEnabled({ timeout: 20_000 });
  return block;
}
/** Bloque I (H-17-I5): cada prueba abre el bloque del acordeon antes de interactuar; el boton se nombra por su titulo (el resumen va dentro del nombre). */
async function openBlock(section: ReturnType<Page['getByTestId']>, title: string): Promise<void> {
  const button = section.getByRole('button', { name: new RegExp(`^${title}`) });
  if ((await button.getAttribute('aria-expanded')) !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
}
const NO_DEV_TEXT = /409|429|USD|\$|presupuesto|costo|inesperado|cambios parciales/i;

/** Endurece un limite con la pagina ya cargada y pulsa el boton: el servidor rechaza y la interfaz dice SU causa con fecha o ventana. */
async function blockedMessage(prepare: () => Promise<void>): Promise<string> {
  const block = await openTipi();
  await prepare();
  await block.getByRole('button', { name: /Regenerar imagen|Crear imagen|Reintentar/ }).click();
  const alert = block.getByRole('alert');
  await expect(alert).toBeVisible({ timeout: 20_000 });
  const text = (await alert.innerText()).replace(/\s+/g, ' ').trim();
  expect(text).not.toMatch(NO_DEV_TEXT);
  return text;
}

test('[SC-017-016][SC-017-018] usuario NUEVO genera con su cuota propia (5 de 5 a 4 de 5) y el portal muestra restantes y renovacion', async () => {
  await consent();
  expect((await putLimit('scene.limit.cooldown_seconds', 0)).status).toBe(200); // sin esperas entre las generaciones de la prueba
  const before = await allowances();
  expect(before.userQuota).toMatchObject({ max: SEEDED.quota, remaining: SEEDED.quota });
  expect(before.platformQuota).toMatchObject({ max: SEEDED.global, remaining: SEEDED.global });
  await generateAndSettle();
  expect((await allowances()).userQuota.remaining).toBe(SEEDED.quota - 1);

  const block = await openTipi();
  const panel = block.getByTestId('scene-allowances');
  await expect(panel.getByRole('heading', { name: 'Tu disponibilidad' })).toBeVisible();
  await expect(panel.getByText(new RegExp(`Te quedan ${SEEDED.quota - 1} de ${SEEDED.quota} generaciones este mes\\. Se renueva el \\d+ de \\w+`))).toBeVisible();
  // Bloque I (SC-017-027): sin fila de la plataforma ni cupo global; el servidor puede seguir enviando platformQuota, la interfaz no lo pinta.
  await expect(panel.getByText(/Imágenes de la plataforma|Generaciones tuyas|Tus generaciones/)).toHaveCount(0);
  await expect(panel.getByText(new RegExp(`de ${SEEDED.global}\\b`))).toHaveCount(0);
  await expect(panel.getByText(/USD|costo|presupuesto/i)).toHaveCount(0);
});

test('[SC-017-013] cada bloqueo muestra su propio mensaje con fecha o ventana (techo, cuota propia, actor, enfriamiento), sin 409, USD ni texto generico', async () => {
  const seen = new Map<string, string>();

  // Enfriamiento (429): la pagina se cargo con 0 s y el servidor ya exige 600 s desde el ultimo intento correcto.
  seen.set('cooldown', await blockedMessage(async () => void expect((await putLimit('scene.limit.cooldown_seconds', 600)).status).toBe(200)));
  expect(seen.get('cooldown')).toMatch(/Acabas de pedir una imagen de esta escena\. Podrás pedir otra en \d+ (segundos|minutos)/);
  expect((await putLimit('scene.limit.cooldown_seconds', 0)).status).toBe(200);

  // Intentos del usuario (429): 1 intento iniciado en 24 h y el tope en 1.
  seen.set('actor', await blockedMessage(async () => void expect((await putLimit('scene.limit.attempts_per_user_day', 1)).status).toBe(200)));
  expect(seen.get('actor')).toMatch(/Iniciaste 1 intento en las últimas 24 horas\. Podrás intentarlo de nuevo (hoy|mañana|el \d+ de \w+) a las /);
  expect((await putLimit('scene.limit.attempts_per_user_day', SEEDED.attempts)).status).toBe(200);

  // Cuota propia agotada: el maximo baja a 1 (ya hay 1 generacion en la ventana).
  seen.set('quota', await blockedMessage(async () => void expect((await putLimit('scene.user_quota.max', 1)).status).toBe(200)));
  expect(seen.get('quota')).toMatch(/Agotaste tus generaciones\. Usaste tu única generación del período\. Se renuevan el \d+ de \w+/);
  expect((await putLimit('scene.user_quota.max', SEEDED.quota)).status).toBe(200);

  // Techo mensual alcanzado: con cupo 1 el techo baja a un costo (la regla de guardado lo acepta) y el gasto del intento ya hecho lo alcanza.
  seen.set(
    'spend',
    await blockedMessage(async () => {
      expect((await putLimit('scene.global_quota_max', 1)).status).toBe(200);
      expect((await putLimit('scene.monthly_cap_micro_usd', 45_000)).status).toBe(200);
    }),
  );
  expect(seen.get('spend')).toMatch(/La plataforma llegó a su límite por ahora\. Por ahora ya no se pueden generar más imágenes\. Podrás generar de nuevo a partir del \d+ de \w+/);
  expect((await putLimit('scene.monthly_cap_micro_usd', SEEDED.cap)).status).toBe(200);
  expect((await putLimit('scene.global_quota_max', SEEDED.global)).status).toBe(200);

  expect(new Set(seen.values()).size).toBe(4); // un texto propio por causa
});

test('[SC-017-012][SC-017-015] /admin lista los 11 limites, edita «Generaciones por persona» y rechaza el cupo global 250 con «caben 111 imagenes» sin escribir', async () => {
  await adminPage.goto('/admin#parametros');
  const section = adminPage.getByTestId('scene-limits');
  await expect(section.getByRole('heading', { level: 3, name: 'Límites de escenas' })).toBeVisible({ timeout: 20_000 });
  await expect(section.locator('[data-limit-key]')).toHaveCount(11);
  await expect(section.getByText(/T_GEN|T_LEASE/)).toHaveCount(0);
  await openBlock(section, 'Por persona');

  // Edicion valida: guarda, anuncia y el servidor lo conserva.
  const quotaCard = section.locator('[data-limit-key="scene.user_quota.max"]');
  await quotaCard.getByLabel('Generaciones por persona (generaciones)').fill('7');
  await quotaCard.getByRole('button', { name: 'Guardar' }).click();
  await expect(quotaCard.getByRole('status').filter({ hasText: 'Guardado: Generaciones por persona. Puede tardar hasta 1 minuto en aplicarse.' })).toBeVisible();
  expect(await limitValue('scene.user_quota.max')).toBe(7);
  await putLimit('scene.user_quota.max', SEEDED.quota); // restaurar por la API cambia el ETag de la lista: se recarga la pantalla para no editar con un ETag viejo (412 legitimo)
  await adminPage.reload();
  await expect(section.locator('[data-limit-key]')).toHaveCount(11, { timeout: 20_000 });

  // Regla de guardado: 250 x 0,045 USD supera el techo de 5 USD; la vista previa lo dice y el guardado se rechaza sin escribir.
  await openBlock(section, 'Plataforma');
  const globalCard = section.locator('[data-limit-key="scene.global_quota_max"]');
  const field = globalCard.getByLabel('Imágenes por mes en toda la plataforma (imágenes)');
  await field.fill('250');
  await field.blur();
  await expect(globalCard.getByRole('status')).toContainText('Caben 111 imágenes');
  await globalCard.getByRole('button', { name: 'Guardar' }).click();
  const alert = globalCard.getByRole('alert');
  await expect(alert).toContainText('No se guardó Imágenes por mes en toda la plataforma.');
  await expect(alert).toContainText('caben 111 imágenes');
  await expect(alert).toBeFocused();
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  expect(await limitValue('scene.global_quota_max')).toBe(SEEDED.global);
});
