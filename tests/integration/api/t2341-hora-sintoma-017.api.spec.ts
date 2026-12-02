import { afterEach, describe, expect, it } from 'vitest';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';
import { ARGOS_ID } from './api-fixtures.ts';

/**
 * T2341 (Feature 017, Bloque D, GH #126; PRUEBAS ROJAS hasta T2344; `/keymaker`): hora del sintoma `occurredTime` por HTTP (REQ-PAR17-004, EDGE-017-004, AD-17-35, R7).
 * API real (Fastify `inject`) sobre SQLite en memoria con las cuentas canonicas. Las llamadas llevan `contract: false`: el arnes de conformidad solo conoce el OpenAPI de 001..004 y su
 * `CustomParameterRecord` cerrado, no el delta de 017 (`symptom-time.schema.json`: `CreateCustomParameterInputV17`/`UpdateCustomParameterInputV17`/`CustomParameterRecordV17`); mismo criterio que t2312/t2331.
 * Contrato: POST con hora valida = 201 (no 422); PATCH omitiendo la hora la conserva; PATCH con `null` la borra; categoria no SYMPTOM con hora = 422 ERR-SCHEMA-VALIDATION-FAILED sin eco del valor
 * (ni en la respuesta ni en los logs). Anti-falso-verde: hoy la hora ya se rechaza como propiedad desconocida (mismo 422), por eso cada rechazo exige primero el 201 de la hora valida.
 *
 * @implements REQ-PAR17-004, EDGE-017-004, AD-17-35, AD-17-06, INV-SIN-001
 */
let api: Api | undefined;
afterEach(async () => api?.close());

const NC = { contract: false } as const;
const SCHEMA = { status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' };
const SYMPTOM = { recordedAt: '2026-11-04', category: 'SYMPTOM', title: 'Vómito', description: 'Dos veces.', symptomType: 'VOMIT', severity: 'MODERATE' };
const ALLERGY = { recordedAt: '2026-11-04', category: 'ALLERGY', title: 'Polen', description: 'Estornudos.' };
const URL_OF = `/api/pets/${ARGOS_ID}/records/custom-parameters`;

type Rec = { id: string; revision: number; occurredTime?: string | null; notes?: string | null; title: string };
const recOf = (r: ApiResponse): Rec => r.json as Rec;

async function world(logger?: unknown) {
  api = await createApi(undefined, logger === undefined ? {} : { logger: logger as never });
  return { cookie: await api.login('andres') };
}
const post = (cookie: string, body: unknown): Promise<ApiResponse> => api!.call('POST', URL_OF, { cookie, body, ...NC });
const patch = (cookie: string, id: string, revision: number, body: unknown): Promise<ApiResponse> =>
  api!.call('PATCH', `${URL_OF}/${id}`, { cookie, body: { collection: 'custom-parameters', ...(body as object) }, headers: { 'if-match': `"${revision}"` }, ...NC });
const dashboard = async (cookie: string): Promise<Rec[]> => ((await api!.call('GET', `/api/pets/${ARGOS_ID}/dashboard`, { cookie, ...NC })).json as { customParameters: Rec[] }).customParameters;

describe('T2341 POST con occurredTime (CreateCustomParameterInputV17)', () => {
  it('[REQ-PAR17-004] POST de un sintoma con hora valida = 201 (no 422) y la respuesta trae la hora; ausente y null tambien se crean', async () => {
    const { cookie } = await world();
    const withTime = await post(cookie, { ...SYMPTOM, occurredTime: '09:30' });
    expect([withTime.status, recOf(withTime).occurredTime, recOf(withTime).revision]).toEqual([201, '09:30', 0]);
    const nullTime = await post(cookie, { ...SYMPTOM, title: 'Nulo', occurredTime: null });
    expect([nullTime.status, recOf(nullTime).occurredTime]).toEqual([201, null]);
    const absent = await post(cookie, { ...SYMPTOM, title: 'Ausente' });
    expect(absent.status).toBe(201);
    expect(absent.json).toHaveProperty('occurredTime', null); // el registro de SALIDA siempre lleva la clave (CustomParameterRecordV17: obligatoria-nullable)
  });

  it('[REQ-PAR17-004] «23:59» y «00:00» son horas validas (limites de HH:mm de 24 h)', async () => {
    const { cookie } = await world();
    expect(recOf(await post(cookie, { ...SYMPTOM, occurredTime: '23:59' })).occurredTime).toBe('23:59');
    expect(recOf(await post(cookie, { ...SYMPTOM, title: 'Medianoche', occurredTime: '00:00' })).occurredTime).toBe('00:00');
  });

  it('[REQ-PAR17-004][EDGE-017-004] los otros modulos y las otras categorias exponen occurredTime = null y no cambian: la hora es solo del sintoma', async () => {
    const { cookie } = await world();
    const allergy = await post(cookie, ALLERGY);
    expect([allergy.status, allergy.json]).toMatchObject([201, { category: 'ALLERGY', occurredTime: null }]);
  });

  it.each(['24:00', '23:60', '9:5', '09:30:00', '12:5a'])('[REQ-PAR17-004][R7] POST con la hora invalida %j = 422 ERR-SCHEMA-VALIDATION-FAILED, sin eco del valor en la respuesta y sin crear nada', async (time) => {
    const { cookie } = await world();
    expect((await post(cookie, { ...SYMPTOM, occurredTime: '09:30' })).status, 'precondicion: la hora valida da 201').toBe(201);
    const before = api!.dump();
    const bad = await post(cookie, { ...SYMPTOM, title: 'Mala hora', occurredTime: time });
    expect(problemOf(bad)).toEqual(SCHEMA);
    expect(bad.text).not.toContain(time);
    expect(api!.dump()).toBe(before);
  });

  it('[REQ-PAR17-004][R7] POST con hora y categoria distinta de Sintoma = 422 sin eco del valor y sin crear nada (null y ausente si se aceptan)', async () => {
    const { cookie } = await world();
    expect((await post(cookie, { ...SYMPTOM, occurredTime: '09:30' })).status, 'precondicion').toBe(201);
    const before = api!.dump();
    for (const category of ['DIET_CHANGE', 'ALLERGY', 'SURGERY', 'BEHAVIOR', 'OTHER']) {
      const bad = await post(cookie, { ...ALLERGY, category, occurredTime: '09:30' });
      expect(problemOf(bad), category).toEqual(SCHEMA);
      expect(bad.text, category).not.toContain('09:30');
    }
    expect(api!.dump()).toBe(before);
    expect((await post(cookie, { ...ALLERGY, occurredTime: null })).status).toBe(201);
  });

  it('[REQ-PAR17-004][R7] la hora invalida no se refleja en los logs de la API (solo el campo y la regla)', async () => {
    const lines: string[] = [];
    const { cookie } = await world({ level: 'trace', stream: { write: (m: string) => void lines.push(m) } });
    expect((await post(cookie, { ...SYMPTOM, occurredTime: '09:30' })).status, 'precondicion').toBe(201);
    const bad = await post(cookie, { ...SYMPTOM, title: 'Log', occurredTime: '24:00' });
    expect(problemOf(bad)).toEqual(SCHEMA);
    expect(lines.join('')).not.toContain('24:00');
  });

  it('[REQ-PAR17-004] quien no puede leer la mascota recibe 404 ERR-PET-NOT-FOUND antes de cualquier validacion de la hora (la autorizacion precede al esquema) — entrada legitima en verde', async () => {
    api = await createApi();
    const stranger = await api.login('lucia.r'); // sin relacion con Argos
    const denied = await api.call('POST', URL_OF, { cookie: stranger, body: { ...SYMPTOM, occurredTime: '09:30' }, ...NC });
    expect(problemOf(denied)).toEqual({ status: 404, code: 'ERR-PET-NOT-FOUND' });
  });
});

describe('T2341 PATCH con occurredTime (UpdateCustomParameterInputV17): omitir conserva, null borra', () => {
  async function seeded(time: string | null = '09:30') {
    const { cookie } = await world();
    const created = await post(cookie, { ...SYMPTOM, ...(time === null ? {} : { occurredTime: time }) });
    expect(created.status, 'precondicion: alta con hora').toBe(201);
    return { cookie, id: recOf(created).id };
  }

  it('[REQ-PAR17-004] PATCH que omite la hora la CONSERVA (200, revision +1, notas nuevas)', async () => {
    const { cookie, id } = await seeded();
    const r = await patch(cookie, id, 0, { notes: 'Mejoró por la tarde.' });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ occurredTime: '09:30', notes: 'Mejoró por la tarde.', revision: 1 });
    expect((await dashboard(cookie)).find((c) => c.id === id)?.occurredTime).toBe('09:30');
  });

  it('[REQ-PAR17-004] PATCH con null la BORRA (200, revision +1, occurredTime null en la respuesta y en la ficha)', async () => {
    const { cookie, id } = await seeded();
    const r = await patch(cookie, id, 0, { occurredTime: null });
    expect(r.status).toBe(200);
    expect(r.json).toHaveProperty('occurredTime', null);
    expect(recOf(r).revision).toBe(1);
    expect((await dashboard(cookie)).find((c) => c.id === id)).toHaveProperty('occurredTime', null);
  });

  it('[REQ-PAR17-004] PATCH con otra hora la REEMPLAZA; PATCH con la misma hora no cambia nada (misma revision, sin auditoria nueva)', async () => {
    const { cookie, id } = await seeded();
    expect(recOf(await patch(cookie, id, 0, { occurredTime: '21:05' })).occurredTime).toBe('21:05');
    const rows = (): number => (api!.db.prepare("SELECT count(*) AS n FROM audit_log WHERE entity_id = ? AND mutation_type = 'UPDATE'").get(id) as { n: number }).n;
    const before = rows();
    const same = await patch(cookie, id, 1, { occurredTime: '21:05' });
    expect([same.status, recOf(same).revision, rows()]).toEqual([200, 1, before]);
  });

  it('[REQ-PAR17-004][EDGE-017-004] un registro sin hora se edita sin inventarla; poner una hora en una edicion posterior la agrega', async () => {
    const { cookie, id } = await seeded(null);
    const untouched = await patch(cookie, id, 0, { notes: 'Nota.' });
    expect(untouched.status).toBe(200);
    expect(untouched.json).toHaveProperty('occurredTime', null);
    expect(recOf(await patch(cookie, id, 1, { occurredTime: '08:05' })).occurredTime).toBe('08:05');
  });

  it.each(['24:00', '23:60', '9:5'])('[REQ-PAR17-004][R7] PATCH con la hora invalida %j = 422 ERR-SCHEMA-VALIDATION-FAILED sin eco, sin cambios', async (time) => {
    const { cookie, id } = await seeded();
    expect(recOf(await patch(cookie, id, 0, { occurredTime: '10:00' })).occurredTime, 'precondicion: PATCH con hora valida').toBe('10:00');
    const before = api!.dump();
    const bad = await patch(cookie, id, 1, { occurredTime: time });
    expect(problemOf(bad)).toEqual(SCHEMA);
    expect(bad.text).not.toContain(time);
    expect(api!.dump()).toBe(before);
  });

  it('[REQ-PAR17-004][R7] PATCH con hora sobre un registro NO Sintoma (categoria persistida, categoria omitida) = 422 sin eco; con null es valido', async () => {
    const { cookie, id } = await seeded();
    expect(recOf(await patch(cookie, id, 0, { occurredTime: '10:00' })).occurredTime, 'precondicion').toBe('10:00');
    const allergy = recOf(await post(cookie, ALLERGY)).id;
    const before = api!.dump();
    const bad = await patch(cookie, allergy, 0, { occurredTime: '09:30' });
    expect(problemOf(bad)).toEqual(SCHEMA);
    expect(bad.text).not.toContain('09:30');
    expect(api!.dump()).toBe(before);
    expect((await patch(cookie, allergy, 0, { occurredTime: null })).status).toBe(200);
  });

  it('[REQ-PAR17-004] el PATCH conserva el control de concurrencia: If-Match viejo = 409 ERR-REC-CONFLICT aunque la hora sea valida', async () => {
    const { cookie, id } = await seeded();
    expect((await patch(cookie, id, 0, { occurredTime: '10:00' })).status).toBe(200);
    const stale = await patch(cookie, id, 0, { occurredTime: '11:00' });
    expect(problemOf(stale)).toEqual({ status: 409, code: 'ERR-REC-CONFLICT' });
  });
});

describe('T2341 ficha y listado con hora (lectura tolerante y orden)', () => {
  it('[REQ-PAR17-004][EDGE-017-004] los parametros guardados antes de 017 salen con occurredTime = null y la ficha ordena el mismo dia por hora desc., sin hora al final', async () => {
    const { cookie } = await world();
    const morning = recOf(await post(cookie, { ...SYMPTOM, title: 'Mañana', occurredTime: '09:30' })).id;
    const none = recOf(await post(cookie, { ...SYMPTOM, title: 'Sin hora' })).id;
    const night = recOf(await post(cookie, { ...SYMPTOM, title: 'Noche', occurredTime: '23:59' })).id;
    const rows = await dashboard(cookie);
    for (const row of rows) expect(row, row.id).toHaveProperty('occurredTime');
    expect(rows.filter((r) => [morning, none, night].includes(r.id)).map((r) => r.id)).toEqual([night, morning, none]);
    const previous = rows.filter((r) => ![morning, none, night].includes(r.id));
    expect(previous.length).toBeGreaterThan(0);
    for (const row of previous) expect(row.occurredTime, row.id).toBeNull();
  });
});
