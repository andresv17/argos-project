/**
 * T2236 [GH:#95] (Feature 016, Bloque C): e2e dirigido de la emisión de Acción requerida y Modo cuidador contra la API real, con dos cuentas (`ana`, autora, y `beto`) en contextos separados y un
 * tercer contexto anónimo para el enlace temporal. Recorrido: `ana` invita a `beto` a una Manada y a la co-propiedad; `beto` acepta la co-propiedad; `ana` abre una solicitud conjunta (eliminar la
 * mascota); `ana` crea un enlace temporal y el cuidador anónimo marca una rutina. `beto` lee su bandeja por `GET /api/notifications` y `GET /api/notifications/summary`.
 * Comprueba: autor excluido (SC-016-008), un aviso de Acción requerida por evento con destino a Solicitudes (SC-016-009), aviso del cuidador temporal con la etiqueta «Cuidador temporal» sin token,
 * hash ni id del enlace ni nombre de medicación (SC-016-010) y resolución automática solo del pendiente de su origen al resolver la solicitud (SC-016-014).
 * Puertos aislados con `E2E_API_PORT` y `E2E_WEB_PORT`.
 *
 * @implements REQ-EMI16-001, REQ-EMI16-002, REQ-EMI16-003, REQ-EMI16-007, SC-016-008, SC-016-009, SC-016-010, SC-016-014
 */
import { expect, test, type APIRequestContext, type BrowserContext } from '@playwright/test';
import { apiCall, apiPost, createPetViaApi, householdIdByName, registerViaApi } from '../visual/e2e-support.ts';

const PASSWORD = 'ClaveE2E2026!';
const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];
const TZ = 'America/Bogota';
const bogotaToday = (): string => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const dayShift = (days: number): string => {
  const d = new Date(`${bogotaToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

interface NotificationItem {
  id: string;
  category: string;
  type: string;
  target: { kind: string; ref: string | null };
  params: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}
interface Page_ {
  items: NotificationItem[];
  nextCursor: string | null;
}
interface Summary {
  unread: number;
  pendingAction: number;
  attention: number;
}

async function inbox(request: APIRequestContext, section?: 'pending' | 'recent'): Promise<NotificationItem[]> {
  const res = await apiCall<Page_>(request, 'GET', `/notifications?limit=30${section === undefined ? '' : `&section=${section}`}`);
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  return res.body.items;
}
async function summary(request: APIRequestContext): Promise<Summary> {
  const res = await apiCall<Summary>(request, 'GET', '/notifications/summary');
  expect(res.status).toBe(200);
  return res.body;
}

test.describe('notificaciones 016 Bloque C: emisión de Acción requerida y Modo cuidador (T2236)', () => {
  test.describe.configure({ mode: 'serial' });
  const tag = 'c';
  const names = { ana: `ana.n016${tag}`, beto: `beto.n016${tag}` } as const;
  const TIPI = 'Tipi Notificado';
  const PET = 'NubeNot';
  let ana: BrowserContext;
  let beto: BrowserContext;
  let anon: BrowserContext;
  let petId = '';
  let householdId = '';
  let requestId = '';
  let token = '';
  let linkId = '';
  let routineId = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(120_000);
    ana = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    beto = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    anon = await browser.newContext({ locale: 'es-CO', timezoneId: TZ });
    await registerViaApi(ana.request, names.ana, 'Ana', PASSWORD);
    await registerViaApi(beto.request, names.beto, 'Beto', PASSWORD);
    petId = await createPetViaApi(ana.request, PET, 'CANINE');
  });

  test.afterAll(async () => {
    await Promise.all([ana, beto, anon].map((context) => context.close()));
  });

  test('[SC-016-008][SC-016-009] ana invita a beto (Tipi y co-propiedad): beto recibe un aviso por evento con destino a Solicitudes; ana, autora, ninguno', async () => {
    await apiPost(ana.request, '/households', { name: TIPI });
    householdId = await householdIdByName(ana.request, TIPI);
    expect((await apiCall(ana.request, 'POST', `/households/${householdId}/invitations`, { username: names.beto, roleOnJoin: 'READER' })).status).toBe(202);
    expect((await apiCall(ana.request, 'POST', `/pets/${petId}/co-owners`, { username: names.beto })).status).toBe(202);

    await expect.poll(async () => (await inbox(beto.request)).map((n) => n.type).sort(), { timeout: 15_000 }).toEqual(['CO_OWNER_INVITE_RECEIVED', 'HOUSEHOLD_INVITE_RECEIVED']);
    const items = await inbox(beto.request);
    for (const item of items) {
      expect(item.category, item.type).toBe('ACTION_REQUIRED');
      expect(item.readAt).toBeNull();
      expect(item.target.kind, `destino de ${item.type}`).toBe('SOLICITUDES');
    }
    expect(await inbox(ana.request), 'la autora no recibe sus propios eventos (SC-016-008)').toEqual([]);
    expect(await summary(ana.request)).toMatchObject({ unread: 0, pendingAction: 0, attention: 0 });
    const s = await summary(beto.request);
    expect(s.pendingAction).toBe(2);
    expect(s.attention).toBeGreaterThanOrEqual(2);
    // Sin identidad extra ni datos sensibles en la bandeja (INV-NOT16-001).
    expect(JSON.stringify(items.map((n) => n.params))).not.toMatch(/\d{7,}/);
  });

  test('[SC-016-014] beto acepta la co-propiedad: solo ese pendiente se resuelve; el de Tipi sigue abierto', async () => {
    const invitations = await apiCall<Array<{ coOwnerId: string }>>(beto.request, 'GET', '/co-owner-invitations');
    expect(invitations.body).toHaveLength(1);
    expect((await apiCall(beto.request, 'POST', `/co-owner-invitations/${invitations.body[0]!.coOwnerId}/accept`)).status).toBe(200);
    await expect.poll(async () => (await inbox(beto.request, 'pending')).map((n) => n.type), { timeout: 15_000 }).toEqual(['HOUSEHOLD_INVITE_RECEIVED']);
    const s = await summary(beto.request);
    expect(s.pendingAction).toBe(1);
  });

  test('[SC-016-008][SC-016-009] ana abre la solicitud conjunta: beto recibe OWNER_REQUEST_PENDING y ana ninguno nuevo', async () => {
    const created = await apiCall<{ id: string }>(ana.request, 'POST', `/pets/${petId}/owner-requests`, { action: 'DELETE_PET' });
    expect(created.status).toBe(201);
    requestId = created.body.id;
    await expect.poll(async () => (await inbox(beto.request, 'pending')).map((n) => n.type).sort(), { timeout: 15_000 }).toEqual(['HOUSEHOLD_INVITE_RECEIVED', 'OWNER_REQUEST_PENDING']);
    const pending = (await inbox(beto.request, 'pending')).find((n) => n.type === 'OWNER_REQUEST_PENDING')!;
    expect(pending.category).toBe('ACTION_REQUIRED');
    expect(pending.target.kind).toBe('SOLICITUDES');
    expect(pending.params['petName']).toBe(PET);
    expect((await inbox(ana.request)).filter((n) => n.type === 'OWNER_REQUEST_PENDING'), 'autora excluida').toEqual([]);
  });

  test('[SC-016-010] toma por enlace temporal: los titulares reciben «Cuidador temporal» sin token, hash, id del enlace ni medicamento', async () => {
    const today = bogotaToday();
    const routine = await apiCall<{ id: string }>(ana.request, 'POST', `/pets/${petId}/care/routines`, {
      kind: 'MEAL',
      title: 'Desayuno',
      instructions: 'Ración pequeña',
      timesOfDay: ['00:05'],
      daysOfWeek: ALL_DAYS,
      startDate: dayShift(-1),
      endDate: dayShift(40),
    });
    expect(routine.status).toBe(201);
    routineId = routine.body.id;
    const link = await apiCall<{ link: { id: string }; token: string }>(ana.request, 'POST', `/pets/${petId}/care-links`, { label: 'María', ttlHours: 72 });
    expect(link.status).toBe(201);
    token = link.body.token;
    linkId = link.body.link.id;

    const logged = await apiCall<{ entryId: string }>(anon.request, 'POST', '/care-links/log', { token, routineId, date: today, time: '00:05' });
    expect([200, 201], JSON.stringify(logged.body)).toContain(logged.status);

    await expect.poll(async () => (await inbox(beto.request)).some((n) => n.type === 'CARE_ROUTINE_DONE'), { timeout: 15_000 }).toBe(true);
    for (const request of [beto.request, ana.request]) {
      const done = (await inbox(request)).find((n) => n.type === 'CARE_ROUTINE_DONE')!; // titulares: beto y ana (actor = enlace)
      expect(done.category).toBe('CAREGIVER');
      expect(done.params['actorLabel']).toBe('Cuidador temporal');
      expect(done.params['petName']).toBe(PET);
    }
    const all = JSON.stringify(await inbox(beto.request));
    expect(all).not.toContain(token);
    expect(all).not.toContain(linkId);
    expect(all).not.toMatch(/María/);
    expect(all).not.toMatch(/\b(?:mg|dosis|medicaci)/i);

    // Deshacer la toma genera el aviso de reversión con la misma etiqueta.
    const entryId = logged.body.entryId;
    const reverted = await anon.request.fetch('/api/care-links/log/revert', { method: 'POST', headers: { 'X-Argos-Request': '1' }, data: { token, entryId } });
    expect([200, 204], await reverted.text()).toContain(reverted.status());
    await expect.poll(async () => (await inbox(beto.request)).find((n) => n.type === 'CARE_DOSE_REVERTED')?.params['actorLabel'], { timeout: 15_000 }).toBe('Cuidador temporal');
    expect(JSON.stringify(await inbox(beto.request))).not.toContain(token);
  });

  test('[SC-016-014] beto rechaza la solicitud conjunta: se resuelve solo su pendiente (el de Tipi sigue) y baja el contador hasta 0', async () => {
    const before = await summary(beto.request);
    expect(before.pendingAction).toBe(2);
    expect((await apiCall(beto.request, 'POST', `/owner-requests/${requestId}/reject`)).status).toBe(200);
    await expect.poll(async () => (await inbox(beto.request, 'pending')).map((n) => n.type), { timeout: 15_000 }).toEqual(['HOUSEHOLD_INVITE_RECEIVED']);
    expect((await summary(beto.request)).pendingAction).toBe(1);
    // La fila resuelta no desaparece: pasa a Actividad reciente (el historial se conserva).
    expect((await inbox(beto.request, 'recent')).map((n) => n.type)).toContain('OWNER_REQUEST_PENDING');
    // La invitación de Tipi se resuelve al declinarla y el contador llega a 0.
    expect((await apiCall(beto.request, 'POST', `/invitations/${householdId}/decline`)).status).toBe(204);
    await expect.poll(async () => (await summary(beto.request)).pendingAction, { timeout: 15_000 }).toBe(0);
    expect(await inbox(beto.request, 'pending')).toEqual([]);
  });
});
