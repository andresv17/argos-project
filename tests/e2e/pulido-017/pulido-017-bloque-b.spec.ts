/**
 * T2324 [GH:#121] (Feature 017, Bloque B): e2e dirigido de quickstart §B contra la API y la SPA reales (puertos aislados con `E2E_API_PORT` / `E2E_WEB_PORT`, cuentas sembradas).
 * Cubre: (1) recargar (F5) en cada pestaña de la ficha, de manadas y de `/admin` conserva pestaña y subsección; (2) `?tab=zzz`, `?sub=zzz` y pestaña sin permiso (READER en `?tab=compartir`) caen al defecto sin error y la URL se normaliza;
 * (3) Atrás/Adelante; (4) limitación D-1 (`?pet` de un solo uso: tras F5 vuelve la primera mascota; sin aserción que la contradiga); (5) BAJA-3 de oracle: en edición la URL conserva `?tab=compartir` mientras la interfaz muestra Registro.
 *
 * @implements REQ-TAB17-001, REQ-TAB17-002, REQ-TAB17-003, EDGE-017-001, SC-017-004
 */
import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const q = (page: Page): string => {
  const u = new URL(page.url());
  return `${u.pathname}${u.search}${u.hash}`;
};

test.describe('017 Bloque B: recorrido quickstart §B (estado de pestanas en la URL)', () => {
  test.describe.configure({ mode: 'serial' });
  const tag = randomUUID().slice(0, 6);
  const names = { ana: `ana.b17.${tag}`, beto: `beto.b17.${tag}` } as const;
  let ana: BrowserContext;
  let beto: BrowserContext;
  let anaPage: Page;
  let betoPage: Page;
  let firstPetId = '';
  let secondPetId = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: 'America/Bogota' });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    firstPetId = await createPetViaApi(ana.request, 'Luna', 'CANINE');
    secondPetId = await createPetViaApi(ana.request, 'Mishi', 'FELINE');
    await apiPost(ana.request, '/households', { name: 'Tipi B17' });
    const hid = await householdIdByName(ana.request, 'Tipi B17');
    expect((await apiCall(ana.request, 'POST', `/households/${hid}/invitations`, { username: names.beto, roleOnJoin: 'READER' })).status).toBe(202);
    expect((await apiCall(beto.request, 'POST', `/invitations/${hid}/accept`)).status).toBeLessThan(300);
    expect((await apiCall(ana.request, 'PUT', `/pets/${firstPetId}/assignments/${hid}`)).status).toBe(200);
    anaPage = await ana.newPage();
    betoPage = await beto.newPage();
  });

  test.afterAll(async () => {
    await ana.close();
    await beto.close();
  });

  test('[REQ-TAB17-001] ficha: cada subseccion de Registro y cada pestana sobreviven a F5; el valor por defecto no deja parametros', async () => {
    await anaPage.goto('/');
    await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toBeVisible();
    expect(q(anaPage)).toBe('/');
    for (const [label, sub] of [['Vacunas', 'vacunas'], ['Medidas', 'medidas'], ['Desparasitación', 'desparasitacion'], ['Consultas', 'consultas'], ['Salud', 'parametros']] as const) {
      await anaPage.getByRole('tab', { name: label, exact: true }).click();
      await expect.poll(() => q(anaPage)).toBe(`/?sub=${sub}`);
      await anaPage.reload();
      await expect(anaPage.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
      expect(q(anaPage)).toBe(`/?sub=${sub}`);
    }
    await anaPage.getByRole('tab', { name: 'Peso', exact: true }).click();
    await expect.poll(() => q(anaPage)).toBe('/');
    const sections: Array<[string, string]> = [['Compartir', 'compartir'], ['Propietarios', 'propietarios'], ['Modo cuidador', 'cuidador'], ['Álbum', 'album']];
    const visited: string[] = [];
    for (const [label, tab] of sections) {
      const t = anaPage.getByRole('tab', { name: label, exact: true });
      if ((await t.count()) === 0) continue;
      visited.push(tab);
      await t.click();
      await expect.poll(() => q(anaPage), label).toBe(`/?tab=${tab}`);
      await anaPage.reload();
      await expect(anaPage.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
      expect(q(anaPage), label).toBe(`/?tab=${tab}`);
    }
    console.log('FICHA pestanas recorridas con F5:', visited.join(','));
    expect(visited, 'la propietaria ve al menos Compartir y Propietarios').toEqual(expect.arrayContaining(['compartir', 'propietarios']));
    await anaPage.getByRole('tab', { name: 'Registro', exact: true }).click();
    await expect.poll(() => q(anaPage)).toBe('/');
  });

  test('[REQ-TAB17-002][EDGE-017-001] ficha: valores invalidos caen al defecto sin error y la URL se normaliza; Atras/Adelante', async () => {
    const errors: string[] = [];
    anaPage.on('pageerror', (e) => errors.push(e.message));
    for (const bad of ['/?tab=zzz', '/?sub=zzz', '/?tab=%3Cscript%3E', '/?tab=javascript:alert(1)', '/?tab=registro&sub=peso', '/?tab=ALBUM']) {
      await anaPage.goto(bad);
      await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(anaPage.getByRole('tab', { name: 'Peso', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(anaPage.getByRole('alert')).toHaveCount(0);
      await expect.poll(() => q(anaPage), bad).toBe('/');
    }
    // Atras/Adelante: tab = push.
    await anaPage.goto('/');
    await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toBeVisible();
    const album = anaPage.getByRole('tab', { name: 'Álbum', exact: true });
    if ((await album.count()) > 0) {
      await album.click();
      await expect.poll(() => q(anaPage)).toBe('/?tab=album');
      await anaPage.goBack();
      await expect.poll(() => q(anaPage)).toBe('/');
      await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toHaveAttribute('aria-selected', 'true');
      await anaPage.goForward();
      await expect.poll(() => q(anaPage)).toBe('/?tab=album');
      await expect(anaPage.getByRole('tab', { name: 'Álbum', exact: true })).toHaveAttribute('aria-selected', 'true');
    }
    expect(errors).toEqual([]);
  });

  test('[REQ-TAB17-003][D-1] ficha: pestana sin permiso (READER en ?tab=compartir/cuidador) cae al defecto; ?pet es de un solo uso (limitacion D-1 documentada)', async () => {
    for (const bad of ['compartir', 'propietarios', 'cuidador']) {
      await betoPage.goto(`/?tab=${bad}`);
      await expect(betoPage.getByRole('tab', { name: 'Registro', exact: true })).toBeVisible();
      await expect(betoPage.getByRole('tab', { name: 'Registro', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(betoPage.getByRole('alert')).toHaveCount(0);
      await expect.poll(() => q(betoPage), bad).toBe('/');
    }
    // D-1 (limitacion documentada): `?pet=<id>` se consume una vez y se borra de la URL; tras F5 la mascota activa NO se conserva (vuelve la primera). Sin aserciones sobre cual es.
    await anaPage.goto(`/?pet=${secondPetId}&tab=album`);
    await expect.poll(() => new URL(anaPage.url()).searchParams.has('pet')).toBe(false);
    await anaPage.reload();
    await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toBeVisible();
    expect(new URL(anaPage.url()).searchParams.has('pet')).toBe(false);
  });

  test('[REQ-TAB17-001] Manadas: cada pestana sobrevive a F5; defecto Miembros sin parametro; valor invalido y Atras/Adelante', async () => {
    await anaPage.goto('/households');
    await expect(anaPage.getByRole('heading', { name: 'Manadas' })).toBeVisible();
    const tabs: Array<[string, string]> = [['Resumen', 'resumen'], ['Mascotas', 'mascotas'], ['Compartir', 'compartir'], ['Modo cuidador', 'cuidador'], ['Álbum', 'album'], ['Escena', 'escena']];
    for (const [label, tab] of tabs) {
      await anaPage.getByRole('tab', { name: label, exact: true }).click();
      await expect.poll(() => q(anaPage), label).toBe(`/households?tab=${tab}`);
      await anaPage.reload();
      await expect(anaPage.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
      expect(q(anaPage), label).toBe(`/households?tab=${tab}`);
    }
    await anaPage.getByRole('tab', { name: 'Miembros', exact: true }).click();
    await expect.poll(() => q(anaPage)).toBe('/households');
    await anaPage.goBack();
    await expect.poll(() => q(anaPage)).toBe('/households?tab=escena');
    await expect(anaPage.getByRole('tab', { name: 'Escena', exact: true })).toHaveAttribute('aria-selected', 'true');
    await anaPage.goForward();
    await expect.poll(() => q(anaPage)).toBe('/households');
    for (const bad of ['/households?tab=zzz', '/households?tab=%00', '/households?tab=MASCOTAS']) {
      await anaPage.goto(bad);
      await expect(anaPage.getByRole('tab', { name: 'Miembros', exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect.poll(() => q(anaPage), bad).toBe('/households');
    }
  });

  test('[REQ-TAB17-001][BAJA-3] edicion: la URL conserva ?tab=compartir mientras la interfaz muestra Registro (comportamiento documentado)', async () => {
    await anaPage.goto('/?tab=compartir');
    const share = anaPage.getByRole('tab', { name: 'Compartir con veterinario', exact: true });
    await expect(share).toHaveAttribute('aria-selected', 'true');
    const edit = anaPage.getByRole('button', { name: /^Editar/ }).first();
    await edit.click();
    await expect(anaPage.getByRole('tab', { name: 'Compartir con veterinario', exact: true })).toHaveCount(0);
    await expect(anaPage.getByRole('tab', { name: 'Registro', exact: true })).toHaveAttribute('aria-selected', 'true');
    expect(q(anaPage)).toBe('/?tab=compartir');
  });
});

const SESSION = { authenticated: true, adminId: 'adm-opaque-7f3a', expiresAt: '2030-01-01T00:30:00Z', idleExpiresAt: '2030-01-01T00:10:00Z' };
async function fakeAdmin(page: Page, role: 'SUPER_ADMIN' | 'SUPPORT'): Promise<void> {
  const json = (body: unknown) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route('**/api/admin/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/admin/session') return route.fulfill(json(SESSION));
    if (path === '/api/admin/me') return route.fulfill(json({ adminId: '00000000-0000-4000-8000-000000000001', role, isRoot: role === 'SUPER_ADMIN' }));
    if (path === '/api/admin/pending-count') return route.fulfill(json({ pending: 0, warning: false }));
    if (path === '/api/admin/about') return route.fulfill(json({ bodyMarkdown: 'Texto', photoUrl: null, photoAlt: '', updatedAt: null, version: 1, etag: '"1"' }));
    return route.fulfill(json({ items: [], nextCursor: null }));
  });
}
const adminNav = (page: Page) => page.getByRole('navigation', { name: 'Secciones de administración' });
const adminUrl = (page: Page): string => { const u = new URL(page.url()); return `${u.pathname}${u.search}${u.hash}`; };

test.describe('017 Bloque B: /admin con ?tab= (D-2), sesion y API simuladas en el navegador (mismo metodo que T1847)', () => {
  test('[REQ-TAB17-001][D-2] SUPER_ADMIN: cada seccion sobrevive a F5; hash legado leido una vez; Atras/Adelante; valor invalido cae a Solicitudes', async ({ page }) => {
    await fakeAdmin(page, 'SUPER_ADMIN');
    await page.goto('/admin');
    await expect(adminNav(page)).toBeVisible();
    expect(adminUrl(page)).toBe('/admin');
    for (const [label, tab] of [['Parámetros', 'parametros'], ['Visitas y QR', 'promocion'], ['Perfiles y roles', 'perfiles'], ['Sugerencias', 'sugerencias'], ['Términos y privacidad', 'legal'], ['Acerca de', 'acerca-de']] as const) {
      await adminNav(page).getByRole('link', { name: label }).click();
      await expect.poll(() => adminUrl(page), label).toBe(`/admin?tab=${tab}`);
      await page.reload();
      await expect(adminNav(page).getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
      expect(adminUrl(page), label).toBe(`/admin?tab=${tab}`);
    }
    await page.goBack();
    await expect.poll(() => adminUrl(page)).toBe('/admin?tab=legal');
    await expect(adminNav(page).getByRole('link', { name: 'Términos y privacidad' })).toHaveAttribute('aria-current', 'page');
    await page.goForward();
    await expect.poll(() => adminUrl(page)).toBe('/admin?tab=acerca-de');
    // Hash legado (D-2): se lee una vez y se reescribe a ?tab= sin hash.
    await page.goto('/admin#perfiles');
    await expect(adminNav(page).getByRole('link', { name: 'Perfiles y roles' })).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => adminUrl(page)).toBe('/admin?tab=perfiles');
    // Valores invalidos: Solicitudes sin error, URL sin parametro.
    for (const bad of ['/admin?tab=zzz', '/admin?tab=%3Cscript%3E', '/admin?tab=SOLICITUDES']) {
      await page.goto(bad);
      await expect(adminNav(page).getByRole('link', { name: 'Solicitudes' })).toHaveAttribute('aria-current', 'page');
      await expect.poll(() => adminUrl(page), bad).toBe('/admin');
    }
  });

  test('[REQ-TAB17-003] SUPPORT: ?tab= no autorizado cae a Solicitudes y F5 conserva una seccion autorizada', async ({ page }) => {
    await fakeAdmin(page, 'SUPPORT');
    await page.goto('/admin?tab=perfiles');
    await expect(adminNav(page).getByRole('link', { name: 'Solicitudes' })).toHaveAttribute('aria-current', 'page');
    await expect.poll(() => adminUrl(page)).toBe('/admin');
    await adminNav(page).getByRole('link', { name: 'Sugerencias' }).click();
    await expect.poll(() => adminUrl(page)).toBe('/admin?tab=sugerencias');
    await page.reload();
    await expect(adminNav(page).getByRole('link', { name: 'Sugerencias' })).toHaveAttribute('aria-current', 'page');
    expect(adminUrl(page)).toBe('/admin?tab=sugerencias');
  });
});
