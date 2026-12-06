import { execFileSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { runNotificationSweep } from '../../../src/application/use-cases/notification-sweep.ts';
import type { NotificationRecord } from '../../../src/application/ports/notification.port.ts';
import { alertTone, householdAlertsText } from '../../../src/presentation/web/view-model.ts';
import { CARLOS, LUCIA, MARIA, ANDRES } from '../../fixtures/application-harness.ts';
import { makeCoOwners } from '../../fixtures/co-ownership-012.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';
import { NEW_PET } from './api-fixtures.ts';

/**
 * T2312 (Feature 017, Bloque A, GH #119; PRUEBAS ROJAS hasta T2313; `/keymaker`): seguridad de las alertas sanitarias (`REQ-BUG17-002`, `INV-BUG17-001`, `INV-BUG17-002`, `AD-17-01`, `EDGE-017-005`, `SC-017-002`).
 * API real (Fastify `inject`) sobre SQLite en memoria con cuentas canonicas de pruebas (sin PII ni claves reales). Escenario: la mascota de `andres` (Tipi origen) se asigna a un Tipi DESTINO donde
 * `lucia.r` es `READER`, `carlos_88` `CAREGIVER` y `maria.v` co-propietaria; la mascota tiene 4 alertas activas (2 vencidas, 2 proximas: vacunas y desparasitaciones).
 *
 * Contrato bajo prueba (AD-17-01, Caso A): sin `READ_ALERTS` (solo `READER`) el servidor responde `alertsSummary` NEUTRO (ceros), `globalAlertStatus: null` y `alert: null` por registro;
 * el esquema no cambia. `OWNER`/co-propietario/`ADMIN`/`CAREGIVER` conservan exactamente lo actual (sin sobre-filtrado). Rol efectivo evaluado en cada peticion.
 * Matriz tipo x rol: {vacuna vencida, vacuna proxima, desparasitacion vencida, desparasitacion proxima} x {OWNER, co-propietario, ADMIN, CAREGIVER, READER}.
 *
 * @implements REQ-BUG17-002, INV-BUG17-001, INV-BUG17-002, AD-17-01, EDGE-017-005, SC-017-002
 */
let api: Api;
afterEach(async () => api?.close());

const TODAY = '2026-11-05';
const NOW = '2026-11-05T12:00:00.000Z';
const NC = { contract: false } as const;
const NEUTRAL = { overdueCount: 0, dueSoonCount: 0, upToDateCount: 0, totalActiveAlerts: 0 };
type Role = 'READER' | 'CAREGIVER' | 'ADMIN';
type Entry = { record: { id: string }; alert: { status: string } | null };
type Card = { profile: { id: string }; myRole: string; alertsSummary: typeof NEUTRAL; globalAlertStatus: string | null };
type Dashboard = { myRole: string; alertsSummary: typeof NEUTRAL; vaccinations: Entry[]; dewormings: Entry[]; supersededVaccinations: Entry[]; supersededDewormings: Entry[] };

/** Matriz de tipos de alerta: [modulo, cuerpo, estado esperado para quien SI lee alertas]. */
const ALERT_TYPES = [
  ['vaccinations', { vaccineName: 'Rabia', appliedAt: '2026-10-01', nextBoosterAt: '2026-11-01' }, 'OVERDUE'],
  ['vaccinations', { vaccineName: 'Parvovirus', appliedAt: '2026-10-20', nextBoosterAt: '2026-11-10' }, 'DUE_SOON'],
  ['dewormings', { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-10-01', nextSuggestedDoseAt: '2026-11-02' }, 'OVERDUE'],
  ['dewormings', { productBrand: 'Milbemax', dewormingType: 'EXTERNAL', appliedAt: '2026-10-20', nextSuggestedDoseAt: '2026-11-08' }, 'DUE_SOON'],
] as const;

interface World {
  readonly pet: string;
  readonly dest: string;
  readonly cookies: Record<'andres' | 'maria' | 'carlos' | 'lucia', string>;
}

/** Mundo: pet de andres (+ alertas si `alerts`), co-propietaria maria.v, Tipi destino con lucia.r (`reader`) y carlos_88 (CAREGIVER), mascota asignada al destino. */
async function world(opts: { alerts: boolean; reader?: Role }): Promise<World> {
  api = await createApi();
  api.clock.setClock(TODAY, NOW);
  const login = (u: string): Promise<string> => api.login(u);
  const andres = await login('andres');
  const pet = ((await api.call('POST', '/api/pets', { cookie: andres, body: { ...NEW_PET, name: 'Pelusa' } })).json as { id: string }).id;
  if (opts.alerts) {
    for (const [module, body] of ALERT_TYPES) {
      const r = await api.call('POST', `/api/pets/${pet}/records/${module}`, { cookie: andres, body, ...NC });
      if (r.status !== 201) throw new Error(`alta ${module} fallo: ${r.status} ${r.text}`);
    }
  }
  await makeCoOwners({ deps: api.deps, run: (work) => api.deps.uow.runInTransaction(work), setNow: (iso) => api.clock.setClock(iso.slice(0, 10), iso) }, [MARIA], pet, ANDRES);
  api.clock.setClock(TODAY, NOW);
  const created = await api.call('POST', '/api/households', { cookie: andres, body: { name: 'Tipi destino' }, ...NC });
  const dest = (created.json as { household: { id: string } }).household.id;
  for (const [username, role] of [['lucia.r', opts.reader ?? 'READER'], ['carlos_88', 'CAREGIVER']] as const) {
    await api.call('POST', `/api/households/${dest}/invitations`, { cookie: andres, body: { username, roleOnJoin: role }, ...NC });
    await api.call('POST', `/api/invitations/${dest}/accept`, { cookie: await login(username), ...NC });
  }
  const assigned = await api.call('PUT', `/api/pets/${pet}/assignments/${dest}`, { cookie: andres, ...NC });
  if (assigned.status !== 200 && assigned.status !== 201 && assigned.status !== 204) throw new Error(`asignacion fallo: ${assigned.status} ${assigned.text}`);
  return { pet, dest, cookies: { andres: await login('andres'), maria: await login('maria.v'), carlos: await login('carlos_88'), lucia: await login('lucia.r') } };
}

const get = (cookie: string, url: string): Promise<ApiResponse> => api.call('GET', url, { cookie, ...NC });
const dashboardOf = async (cookie: string, w: World): Promise<Dashboard> => (await get(cookie, `/api/pets/${w.pet}/dashboard`)).json as Dashboard;
const petsListOf = async (cookie: string, filter = ''): Promise<Card[]> => (await get(cookie, `/api/pets${filter}`)).json as Card[];
const tipiPetsOf = async (cookie: string, w: World, filter = ''): Promise<Card[]> => ((await get(cookie, `/api/households/${w.dest}/pets${filter}`)).json as { pets: Card[] }).pets;
const alertStates = (d: Dashboard): string[] => [...d.vaccinations, ...d.dewormings, ...d.supersededVaccinations, ...d.supersededDewormings].map((e) => e.alert?.status ?? 'null').sort();
/** Ids generados por el arnes (secuencia determinista) normalizados: los dos mundos difieren solo en cuantos registros se dieron de alta. */
const norm = (json: unknown): string => JSON.stringify(json).replace(/00000000-0000-4000-8000-\d{12}/g, 'ID');
const mineOf = (cards: Card[], w: World): Card | undefined => cards.find((c) => c.profile.id === w.pet);
const FULL = { overdueCount: 2, dueSoonCount: 2, totalActiveAlerts: 4 };

describe('T2312 (1) READER del Tipi destino: 0 alertas en TODOS los endpoints (INV-BUG17-001, REQ-BUG17-002)', () => {
  it('[REQ-BUG17-002] [CONTROL] sin sobre-filtrado: el escenario produce 4 alertas (2 vencidas, 2 proximas) para el propietario en ficha, /api/pets y Tipi', async () => {
    const w = await world({ alerts: true });
    const dash = await dashboardOf(w.cookies.andres, w);
    expect([dash.alertsSummary.overdueCount, dash.alertsSummary.dueSoonCount, dash.alertsSummary.totalActiveAlerts]).toEqual([2, 2, 4]);
    expect(alertStates(dash)).toEqual(['DUE_SOON', 'DUE_SOON', 'OVERDUE', 'OVERDUE']);
    expect(mineOf(await petsListOf(w.cookies.andres), w)?.alertsSummary).toMatchObject(FULL);
    expect(mineOf(await tipiPetsOf(w.cookies.andres, w), w)?.alertsSummary).toMatchObject(FULL);
  });

  it('[INV-BUG17-001] ficha GET /api/pets/:id/dashboard: el READER la ve (200) pero con alertsSummary neutro y `alert: null` en cada registro (incluidos superseded*)', async () => {
    const w = await world({ alerts: true });
    const r = await get(w.cookies.lucia, `/api/pets/${w.pet}/dashboard`);
    const dash = r.json as Dashboard;
    expect([r.status, dash.myRole]).toEqual([200, 'READER']);
    expect(dash.alertsSummary).toEqual(NEUTRAL);
    expect(alertStates(dash).filter((s) => s !== 'null')).toEqual([]);
  });

  it('[INV-BUG17-001] Tipis GET /api/households/:id/pets: la tarjeta de la mascota llega con resumen neutro y globalAlertStatus null para el READER (la fuga reportada por Neo)', async () => {
    const w = await world({ alerts: true });
    const card = mineOf(await tipiPetsOf(w.cookies.lucia, w), w);
    expect(card?.myRole).toBe('READER');
    expect([card?.alertsSummary, card?.globalAlertStatus]).toEqual([NEUTRAL, null]);
  });

  it('[INV-BUG17-001] GET /api/pets: la tarjeta del READER llega con resumen neutro y globalAlertStatus null', async () => {
    const w = await world({ alerts: true });
    const card = mineOf(await petsListOf(w.cookies.lucia), w);
    expect(card?.myRole).toBe('READER');
    expect([card?.alertsSummary, card?.globalAlertStatus]).toEqual([NEUTRAL, null]);
  });

  it('[INV-BUG17-001] Centro de notificaciones: tras el barrido (avisos VACCINE/DEWORMING_DUE_SOON) el READER y el CAREGIVER reciben 0; los titulares conservan sus avisos (control)', async () => {
    const w = await world({ alerts: true });
    await runNotificationSweep(api.deps);
    const dueTypes = (r: ApiResponse): string[] => (r.json as { items: Array<{ type: string }> }).items.map((i) => i.type).filter((t) => t === 'VACCINE_DUE_SOON' || t === 'DEWORMING_DUE_SOON');
    expect(dueTypes(await get(w.cookies.lucia, '/api/notifications'))).toEqual([]);
    expect(dueTypes(await get(w.cookies.carlos, '/api/notifications'))).toEqual([]);
    expect(dueTypes(await get(w.cookies.andres, '/api/notifications')).length).toBeGreaterThan(0);
    expect(dueTypes(await get(w.cookies.maria, '/api/notifications')).length).toBeGreaterThan(0);
  });

  it('[CONTROL][INV-BUG17-001][EDGE-017-005] Centro de notificaciones: un aviso de vencimiento ya emitido a quien hoy es READER de la mascota (rol degradado) NO se lista', async () => {
    const w = await world({ alerts: true });
    const row: NotificationRecord = {
      id: 'd0000000-0000-4000-8000-000000002312', recipientUserId: LUCIA, category: 'HEALTH_QR', type: 'VACCINE_DUE_SOON', targetKind: 'PET_RECORDS', targetRef: w.pet, petId: w.pet,
      householdId: null, sourceId: null, params: { petName: 'Pelusa', occurredAt: '2026-11-10T05:00:00.000Z' }, dedupeKey: 'VACCINE_DUE_SOON:stale-reader:2026-11-10:15',
      createdAt: '2026-11-05T11:00:00.000Z', readAt: null, resolvedAt: null, actorUserId: null,
    };
    await api.deps.uow.runInTransaction((r) => r.notifications.insert(row, 500));
    const list = await get(w.cookies.lucia, '/api/notifications');
    expect((list.json as { items: Array<{ type: string }> }).items.filter((i) => i.type === 'VACCINE_DUE_SOON' || i.type === 'DEWORMING_DUE_SOON')).toEqual([]);
  });
});

describe('T2312 (2) sin sobre-filtrado: OWNER, co-propietario, ADMIN y CAREGIVER conservan sus alertas (INV-SEC17-A4)', () => {
  it('[CONTROL] OWNER (andres), co-propietaria (maria.v) y CAREGIVER (carlos_88) ven resumen completo y 4 alertas con estado en la ficha, /api/pets y Tipi', async () => {
    const w = await world({ alerts: true });
    for (const who of ['andres', 'maria', 'carlos'] as const) {
      const cookie = w.cookies[who];
      const dash = await dashboardOf(cookie, w);
      expect(dash.alertsSummary, `${who} ficha`).toMatchObject(FULL);
      expect(alertStates(dash), `${who} estados`).toEqual(['DUE_SOON', 'DUE_SOON', 'OVERDUE', 'OVERDUE']);
      expect(mineOf(await petsListOf(cookie), w)?.alertsSummary, `${who} /api/pets`).toMatchObject(FULL);
      if (who !== 'maria') expect(mineOf(await tipiPetsOf(cookie, w), w)?.alertsSummary, `${who} Tipi`).toMatchObject(FULL);
      expect(mineOf(await petsListOf(cookie, '?filter=WITH_ALERTS'), w)?.alertsSummary, `${who} WITH_ALERTS`).toMatchObject(FULL);
    }
  });

  it('[CONTROL] ADMIN del Tipi destino conserva las 4 alertas (matriz READ_ALERTS = OWNER, ADMIN, CAREGIVER)', async () => {
    const w = await world({ alerts: true, reader: 'ADMIN' });
    const dash = await dashboardOf(w.cookies.lucia, w);
    expect([dash.myRole, dash.alertsSummary.totalActiveAlerts]).toEqual(['ADMIN', 4]);
    expect(mineOf(await tipiPetsOf(w.cookies.lucia, w), w)?.alertsSummary).toMatchObject(FULL);
  });
});

describe('T2312 (3) cambio de rol a mitad de sesion se refleja en el siguiente GET, sin cache de rol (EDGE-017-005, INV-SEC17-A5)', () => {
  const setRole = (w: World, userId: string, role: Role): Promise<ApiResponse> => api.call('PATCH', `/api/households/${w.dest}/members/${userId}`, { cookie: w.cookies.andres, body: { role }, ...NC });

  it('[EDGE-017-005] READER promovido a CAREGIVER ve las alertas en el siguiente GET con la MISMA cookie; degradado de nuevo a READER las pierde', async () => {
    const w = await world({ alerts: true });
    expect((await dashboardOf(w.cookies.lucia, w)).alertsSummary).toEqual(NEUTRAL); // READER: neutro (rojo hasta T2313)
    expect((await setRole(w, LUCIA, 'CAREGIVER')).status).toBe(200);
    expect((await dashboardOf(w.cookies.lucia, w)).alertsSummary).toMatchObject(FULL);
    expect(mineOf(await tipiPetsOf(w.cookies.lucia, w), w)?.alertsSummary).toMatchObject(FULL);
    expect((await setRole(w, LUCIA, 'READER')).status).toBe(200);
    expect((await dashboardOf(w.cookies.lucia, w)).alertsSummary).toEqual(NEUTRAL);
    expect(mineOf(await tipiPetsOf(w.cookies.lucia, w), w)?.alertsSummary).toEqual(NEUTRAL);
    expect(mineOf(await petsListOf(w.cookies.lucia), w)?.alertsSummary).toEqual(NEUTRAL);
  });

  it('[EDGE-017-005] CAREGIVER degradado a READER a mitad de sesion deja de recibir alertas en el siguiente GET (ficha, Tipi y /api/pets)', async () => {
    const w = await world({ alerts: true });
    expect((await dashboardOf(w.cookies.carlos, w)).alertsSummary).toMatchObject(FULL);
    expect((await setRole(w, CARLOS, 'READER')).status).toBe(200);
    expect((await dashboardOf(w.cookies.carlos, w)).alertsSummary).toEqual(NEUTRAL);
    expect(mineOf(await tipiPetsOf(w.cookies.carlos, w), w)?.alertsSummary).toEqual(NEUTRAL);
    expect(mineOf(await petsListOf(w.cookies.carlos), w)?.alertsSummary).toEqual(NEUTRAL);
  });
});

describe('T2312 (5) sin oraculo (INV-BUG17-002): la respuesta del READER no varia segun existan alertas', () => {
  it('[INV-BUG17-002] filter=WITH_ALERTS en /api/pets y /api/households/:id/pets: misma respuesta (estado y cuerpo) con y sin alertas; lista vacia para el READER', async () => {
    const withAlerts = await world({ alerts: true });
    const a = [await get(withAlerts.cookies.lucia, '/api/pets?filter=WITH_ALERTS'), await get(withAlerts.cookies.lucia, `/api/households/${withAlerts.dest}/pets?filter=WITH_ALERTS`)];
    const seenA = a.map((r) => [r.status, norm(r.json)]);
    await api.close();
    const without = await world({ alerts: false });
    const b = [await get(without.cookies.lucia, '/api/pets?filter=WITH_ALERTS'), await get(without.cookies.lucia, `/api/households/${without.dest}/pets?filter=WITH_ALERTS`)];
    const seenB = b.map((r) => [r.status, norm(r.json)]);
    // Mismo cuerpo salvo los UUID del mundo (ids deterministas: identicos entre mundos).
    expect(seenA).toEqual(seenB);
    expect((a[0]!.json as Card[]).length).toBe(0);
    expect((a[1]!.json as { pets: Card[] }).pets.length).toBe(0);
  });

  it('[INV-BUG17-002] listados sin filtro (/api/pets y Tipi): resumen, orden y conteo del READER identicos con y sin alertas', async () => {
    const withAlerts = await world({ alerts: true });
    const pick = async (w: World): Promise<unknown> => [(await petsListOf(w.cookies.lucia)).map((c) => [c.profile.id, c.alertsSummary, c.globalAlertStatus]), (await tipiPetsOf(w.cookies.lucia, w)).map((c) => [c.profile.id, c.alertsSummary, c.globalAlertStatus])];
    const seenA = await pick(withAlerts);
    await api.close();
    const seenB = await pick(await world({ alerts: false }));
    expect(seenA).toEqual(seenB);
  });

  it('[INV-BUG17-002] ficha del READER: alertsSummary neutro y `alert: null` en TODO registro, y la unica diferencia con el mundo sin alertas son los registros mismos', async () => {
    const w = await world({ alerts: true });
    const dash = await dashboardOf(w.cookies.lucia, w);
    expect(dash.alertsSummary).toEqual(NEUTRAL);
    expect(dash.vaccinations.length + dash.dewormings.length).toBe(4);
    for (const e of [...dash.vaccinations, ...dash.dewormings]) expect(e.alert, e.record.id).toBeNull();
  });
});

describe('T2312 (4) la UI refleja lo que entrega el servidor y no pinta alertas sin dato', () => {
  it('[CONTROL] con resumen neutro (READER) la UI no marca alerta: tono NEUTRAL y texto de Tipi «Ninguna mascota requiere atencion»', () => {
    expect(alertTone(NEUTRAL)).toBe('NEUTRAL');
    expect(householdAlertsText([{ profile: { lifeStatus: 'ALIVE' } as never, alertsSummary: NEUTRAL, myRole: 'OWNER' }])).toBe('Ninguna mascota requiere atención');
  });

  it('[CONTROL] la SPA no decide por rol que alertas pintar (el filtrado es del servidor): ninguna rama de presentation/web mezcla `READER` con alertas', () => {
    const out = execFileSync('bash', ['-c', "grep -rlE \"(alertsSummary|alertBadge|globalAlertStatus)\" src/presentation/web | xargs grep -lE \"role *=== *'READER'|myRole *=== *'READER'\" || true"], { encoding: 'utf8' });
    expect(out.trim()).toBe('');
  });
});

describe('T2312 (6) barrido estatico (INV-BUG17-001, REQ-BUG17-002): un unico helper evalua alertas para respuesta HTTP', () => {
  const sh = (script: string): string => execFileSync('bash', ['-c', script], { encoding: 'utf8' }).trim();

  it('[INV-SEC17-A2] fuera del evaluador y del barrido de emision (solo a titulares) hay EXACTAMENTE un modulo (AD-17-04: allowlist record-use-cases.ts) que llama a evaluateVaccinationAlerts/evaluateDewormingAlerts', () => {
    const callers = sh("grep -rlE 'evaluate(Vaccination|Deworming)Alerts' src --include='*.ts' | grep -v '^src/generated/' | grep -v 'src/domain/alerts/sanitary-alert-evaluator.ts' | grep -v 'use-cases/notification-sweep.ts' | grep -v 'use-cases/record-use-cases.ts' | sort || true");
    expect(callers.split('\n').filter((l) => l !== ''), `modulos llamadores: ${callers}`).toHaveLength(1);
  });

  it('[AD-17-01] la acción READ_ALERTS existe como AlertRbacAction en rbac.ts con READER fuera (OWNER, ADMIN, CAREGIVER)', () => {
    const rbac = sh("cat src/domain/access/rbac.ts");
    expect(rbac).toMatch(/AlertRbacAction/);
    expect(rbac).toMatch(/READ_ALERTS\s*:\s*\[\s*'OWNER'\s*,\s*'ADMIN'\s*,\s*'CAREGIVER'\s*\]/);
  });
});

describe('T2313 MEDIA-1 (oracle): historial reemplazado clasificado igual para READER que para OWNER, sin alertas (AD-17-01, INV-BUG17-001)', () => {
  const idsOf = (d: Dashboard) => ({
    vacc: d.vaccinations.map((e) => e.record.id), vaccOld: d.supersededVaccinations.map((e) => e.record.id),
    deworm: d.dewormings.map((e) => e.record.id), dewormOld: d.supersededDewormings.map((e) => e.record.id),
  });

  it('[MEDIA-1] con un reemplazo de vacuna y de desparasitacion, el READER ve la reemplazada en superseded* (nunca como vigente), igual que el OWNER, y sin alertas', async () => {
    const w = await world({ alerts: false });
    const mk = async (module: string, body: object): Promise<string> => {
      const r = await api.call('POST', `/api/pets/${w.pet}/records/${module}`, { cookie: w.cookies.andres, body, ...NC });
      if (r.status !== 201) throw new Error(`alta ${module} fallo: ${r.status} ${r.text}`);
      const j = r.json as { id?: string; record?: { id: string } };
      return (j.record?.id ?? j.id)!;
    };
    const v1 = await mk('vaccinations', { vaccineName: 'Rabia', appliedAt: '2026-09-01', nextBoosterAt: '2026-10-01' });
    const v2 = await mk('vaccinations', { vaccineName: 'Rabia', appliedAt: '2026-10-15', nextBoosterAt: '2026-11-10' });
    const d1 = await mk('dewormings', { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-09-01', nextSuggestedDoseAt: '2026-10-01' });
    const d2 = await mk('dewormings', { productBrand: 'Drontal', dewormingType: 'INTERNAL', appliedAt: '2026-10-15', nextSuggestedDoseAt: '2026-11-10' });
    const owner = await dashboardOf(w.cookies.andres, w);
    expect(idsOf(owner)).toEqual({ vacc: [v2], vaccOld: [v1], deworm: [d2], dewormOld: [d1] }); // control: clasificacion de referencia
    const reader = await dashboardOf(w.cookies.lucia, w);
    expect(reader.myRole).toBe('READER');
    expect(idsOf(reader)).toEqual(idsOf(owner));
    expect(reader.alertsSummary).toEqual(NEUTRAL);
    expect(alertStates(reader).filter((s) => s !== 'null')).toEqual([]);
  });
});
