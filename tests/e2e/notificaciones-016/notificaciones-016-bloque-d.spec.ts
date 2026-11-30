/**
 * T2245 [GH:#95] (Feature 016, Bloque D): e2e dirigido de la emisión de Actividad y Salud/QR contra la API real, con dos cuentas (`ana`, titular autora, y `beto`, cotitular) en contextos separados y un
 * contexto anónimo para el escaneo público. Recorrido: `ana` registra una vacuna, sube una foto al álbum y activa la ficha QR; el visitante anónimo escanea el QR varias veces y un token inválido.
 * `beto` lee su bandeja por `GET /api/notifications`. Comprueba: RECORD_CREATED y ALBUM_PHOTO_ADDED con destino a la mascota y autora excluida (SC-016-011), un solo QR_SCANNED por bucket fijo con solo
 * `petName` y fecha/hora (sin IP, agente, token ni hash) y el token inválido sin escritura (SC-016-012).
 * Pendiente (sin driver en el e2e): SCENE_CHANGED (worker de escena), VACCINE_DUE_SOON (mantenimiento con reloj adelantado) y QR_AUTO_DEACTIVATED; los cubren las suites de integración de T2241.
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`.
 *
 * @implements REQ-EMI16-004, REQ-EMI16-009, SC-016-011, SC-016-012
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { EMERGENCY_NOTICE_VERSION } from '../../../src/domain/platform/feature-012-limits.ts';
import { apiCall, createPetViaApi, isoDateFromToday, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const TZ = 'America/Bogota';
const PNG_HEAD = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(56)]);
const CSRF = { 'X-Argos-Request': '1', 'Content-Type': 'application/octet-stream' } as const;

interface NotificationItem {
  id: string;
  category: string;
  type: string;
  target: { kind: string; ref: string | null };
  params: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

async function inbox(request: APIRequestContext): Promise<NotificationItem[]> {
  const res = await apiCall<{ items: NotificationItem[] }>(request, 'GET', '/notifications?limit=30');
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.items;
}

test.describe('notificaciones 016 Bloque D: Actividad y Salud/QR (T2245)', () => {
  test.describe.configure({ mode: 'serial' });
  const names = { ana: 'ana.n016d', beto: 'beto.n016d' } as const;
  const PET = 'NubeAviso';
  let ana: BrowserContext;
  let beto: BrowserContext;
  let anon: BrowserContext;
  let petId = '';
  let token = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    anon = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    petId = await createPetViaApi(ana.request, PET, 'CANINE');
    expect((await apiCall(ana.request, 'POST', `/pets/${petId}/co-owners`, { username: names.beto })).status).toBe(202);
    const invitations = await apiCall<Array<{ coOwnerId: string }>>(beto.request, 'GET', '/co-owner-invitations');
    expect((await apiCall(beto.request, 'POST', `/co-owner-invitations/${invitations.body[0]!.coOwnerId}/accept`)).status).toBe(200);
  });

  test.afterAll(async () => {
    await Promise.all([ana, beto, anon].map((context) => context.close()));
  });

  test('[SC-016-011] un registro clínico y una foto de ana avisan a beto (destino: registros y álbum de la mascota); ana, autora, no recibe nada de Actividad', async () => {
    const created = await apiCall(ana.request, 'POST', `/pets/${petId}/records/vaccinations`, { vaccineName: 'Rabia', appliedAt: isoDateFromToday(-1), nextBoosterAt: isoDateFromToday(300) });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const photo = await ana.request.post(`/api/pets/${petId}/media?kind=PHOTO`, { headers: { ...CSRF, 'X-Argos-Filename': encodeURIComponent('paseo.png') }, data: PNG_HEAD });
    expect(photo.status(), await photo.text()).toBe(201);

    await expect.poll(async () => (await inbox(beto.request)).map((n) => n.type).sort(), { timeout: 15_000 }).toEqual(expect.arrayContaining(['ALBUM_PHOTO_ADDED', 'RECORD_CREATED']));
    const items = await inbox(beto.request);
    for (const [type, kind] of [['RECORD_CREATED', 'PET_RECORDS'], ['ALBUM_PHOTO_ADDED', 'PET_ALBUM']] as const) {
      const matches = items.filter((n) => n.type === type);
      expect(matches, `un solo ${type} por evento`).toHaveLength(1);
      expect(matches[0]!.category).toBe('ACTIVITY');
      expect(matches[0]!.target.kind).toBe(kind);
      expect(matches[0]!.target.ref).toBe(petId);
      expect(matches[0]!.params['petName']).toBe(PET);
      expect(matches[0]!.params['actorLabel']).toBe(names.ana);
      expect(matches[0]!.readAt).toBeNull();
    }
    const own = (await inbox(ana.request)).filter((n) => n.type === 'RECORD_CREATED' || n.type === 'ALBUM_PHOTO_ADDED');
    expect(own, 'la autora no recibe sus propios eventos').toEqual([]);
    expect(JSON.stringify(items)).not.toContain('Rabia'); // contenido mínimo: sin datos clínicos
  });

  test('[SC-016-012] ficha QR: cinco escaneos válidos = un solo QR_SCANNED (bucket fijo); un token inválido no escribe nada; el aviso no lleva IP, agente ni token', async () => {
    expect((await apiCall(ana.request, 'PUT', `/pets/${petId}/critical-allergies`, { criticalAllergies: ['Penicilina'] })).status).toBe(200);
    const issued = await apiCall<{ token: string }>(ana.request, 'POST', `/pets/${petId}/emergency-card/activate`, { consentAccepted: true, noticeVersion: EMERGENCY_NOTICE_VERSION });
    expect(issued.status, JSON.stringify(issued.body)).toBe(201);
    token = issued.body.token;

    const beforeInvalid = (await inbox(beto.request)).length;
    expect((await anon.request.get(`/api/emergency/${'x'.repeat(43)}`)).status()).toBe(404);
    for (let i = 0; i < 5; i += 1) expect((await anon.request.get(`/api/emergency/${token}`)).status()).toBe(200);

    await expect.poll(async () => (await inbox(beto.request)).filter((n) => n.type === 'QR_SCANNED').length, { timeout: 15_000 }).toBeGreaterThanOrEqual(1);
    await new Promise((resolve) => setTimeout(resolve, 1500)); // margen para tareas diferidas rezagadas
    const items = await inbox(beto.request);
    const scans = items.filter((n) => n.type === 'QR_SCANNED');
    // El bucket de 60 min es fijo: si el reloj cruza el borde durante la prueba puede haber 2; nunca 5.
    expect(scans.length, 'coalescencia por bucket fijo').toBeLessThanOrEqual(2);
    expect(items.length - beforeInvalid, 'el token inválido no escribió nada: solo avisos QR_SCANNED nuevos').toBe(scans.length);
    for (const scan of scans) {
      expect(scan.category).toBe('HEALTH_QR');
      expect(Object.keys(scan.params).sort()).toEqual(['occurredAt', 'petName']);
      expect(scan.params['petName']).toBe(PET);
    }
    const raw = JSON.stringify(items);
    expect(raw).not.toContain(token);
    expect(raw).not.toMatch(/127\.0\.0\.1|Mozilla|Playwright|HeadlessChrome/i);
    const ownerScans = (await inbox(ana.request)).filter((n) => n.type === 'QR_SCANNED');
    expect(ownerScans.length, 'los titulares (incluida ana) reciben el aviso: el escáner es anónimo, no hay autor').toBe(scans.length);
  });
});
