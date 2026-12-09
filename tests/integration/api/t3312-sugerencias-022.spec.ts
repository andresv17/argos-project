/**
 * T3312 (022, Bloque F, #34): casos de uso y rutas `GET /api/suggestions/config`, `POST /api/suggestions` y `GET /api/suggestions/roadmap` contra el contrato `suggestions` 0.1.0, con SQLite real
 * y la API real por `inject`. Orden: sesion (401) -> 404 uniforme con la funcion apagada -> CSRF -> forma/validacion (sin consumir cupo) -> cupos (429 diferenciados). La zona publica solo
 * muestra `Planned`/`In Progress` con titulo publico curado y NUNCA texto crudo, ids ni demanda.
 *
 * @implements REQ-SUG22-001, REQ-SUG22-007, REQ-SUG22-008, REQ-SUG22-010, INV-022-003, INV-022-005
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { SuggestionGroupRow } from '../../../src/application/ports/suggestions.port.ts';
import { canonicalState, USERS } from '../../fixtures/application-harness.ts';
import { createApi, problemOf, type Api } from './api-harness.ts';

let api: Api;
afterEach(async () => api?.close());

const setParam = async (key: string, value: string): Promise<void> => {
  await api.deps.uow.runInTransaction(async (r) => {
    const current = await r.adminParameters.find(key);
    await r.adminParameters.compareAndSet(key, 'prueba', { value, updatedAt: api.clock.nowIsoTimestamp() }, current);
  });
};
const NOW = '2026-11-05T12:00:00.000Z';
const group = (id: string, over: Partial<SuggestionGroupRow>): SuggestionGroupRow => ({
  id, status: 'Planned', priority: null, category: 'Nueva funcionalidad', title: 'TEXTO CRUDO DEL AUTOR', publicTitle: null, mergedInto: null, embedding: null, classificationStatus: 'DONE', createdAt: NOW, updatedAt: NOW, ...over,
});

async function setup(options: { enabled?: boolean; operators?: boolean } = {}): Promise<{ andres: string }> {
  api = await createApi(canonicalState());
  if (options.enabled !== false) await setParam('suggestions.enabled', 'true');
  if (options.operators !== false) {
    await api.deps.uow.runInTransaction(async (r) => {
      await r.suggestionOperators.insert({ id: '11111111-1111-4111-8111-111111111111', name: 'Equipo Argos', message: 'Gracias, lo leemos todo.', photoObjectId: null, position: 1, active: true, createdAt: NOW });
    });
  }
  // E1 (D22-18): enviar exige el consentimiento unico de IA; estas pruebas de cupos lo parten de concedido (el 403 se prueba en t3439/t3442).
  await api.deps.uow.runInTransaction(async (r) => {
    for (const u of USERS) await r.aiConsents.grant(u.id, 'AI', 'ai-1', NOW);
  });
  return { andres: await api.login('andres') };
}
const post = (cookie: string | null, body: unknown, csrf = true) => api.call('POST', '/api/suggestions', { cookie, body, csrf, contract: false });

describe('T3312 interruptor y sesion [REQ-SUG22-010, INV-022-005]', () => {
  it('apagado (defecto): config, envio y zona publica responden el 404 uniforme (text/plain Not Found, el cuerpo del manejador de rutas inexistentes de /api)', async () => {
    const s = await setup({ enabled: false });
    for (const r of [await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false }), await post(s.andres, { text: 'hola' }), await api.call('GET', '/api/suggestions/roadmap', { contract: false })]) {
      expect([r.status, r.text, r.headers['content-type']]).toEqual([404, 'Not Found', 'text/plain; charset=utf-8']);
    }
  });
  it('es independiente de ai.owner.enabled: encender solo el asistente no enciende sugerencias', async () => {
    const s = await setup({ enabled: false });
    await setParam('ai.owner.enabled', 'true');
    expect((await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false })).status).toBe(404);
  });
  it('sin sesion: config y envio son 401 (antes del 404 de apagado); la zona publica es anonima', async () => {
    await setup({ enabled: false });
    expect((await api.call('GET', '/api/suggestions/config', { contract: false })).status).toBe(401);
    expect((await post(null, { text: 'x' })).status).toBe(401);
    await setParam('suggestions.enabled', 'true');
    expect((await api.call('GET', '/api/suggestions/roadmap', { contract: false })).status).toBe(200);
  });
});

describe('T3312 el borrado propio NO libera el cupo diario [REQ-SUG22-008, orden de Neo 2026-12-09]', () => {
  it('enviar 2 (tope 2), borrar 1 propia: el tercer envio sigue siendo 429 ERR-SUG-DAILY-LIMIT y config dice dailyRemaining 0', async () => {
    const s = await setup();
    const first = await post(s.andres, { text: 'uno' });
    expect(first.status).toBe(201);
    expect((await post(s.andres, { text: 'dos' })).status).toBe(201);
    const id = (first.json as { id: string }).id;
    expect((await api.call('DELETE', `/api/suggestions/mine/${id}`, { cookie: s.andres, csrf: true, contract: false })).status).toBe(204);
    const cfg = (await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false })).json as Record<string, unknown>;
    expect([cfg['dailyLimit'], cfg['dailyRemaining']]).toEqual([2, 0]);
    const third = await post(s.andres, { text: 'tres' });
    expect([third.status, problemOf(third).code]).toEqual([429, 'ERR-SUG-DAILY-LIMIT']);
  });
});

describe('T3312 config [REQ-SUG22-001, REQ-SUG22-002, REQ-SUG22-008]', () => {
  it('[REQ-SUG22-002] encendido: cabecera por defecto del codigo, limites 2/5, cupos restantes, siguiente reinicio 00:00 Bogota y version del aviso', async () => {
    const s = await setup();
    const r = await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false });
    expect(r.status).toBe(200);
    const body = r.json as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['dailyLimit', 'dailyRemaining', 'headerPhotoUrl', 'headerText', 'noticeVersion', 'pendingCap', 'pendingRemaining', 'resetsAt', 'textMaxChars']);
    expect(body).toMatchObject({ textMaxChars: 1000, dailyLimit: 2, dailyRemaining: 2, pendingCap: 5, pendingRemaining: 5, noticeVersion: 'ai-1', headerPhotoUrl: null, resetsAt: '2026-11-06T05:00:00.000Z' });
    expect((body['headerText'] as string).length).toBeGreaterThan(0);
    expect(r.headers['cache-control']).toBe('no-store');
  });
  it('el texto de cabecera parametrizado sustituye al del codigo; los limites siguen a los parametros', async () => {
    const s = await setup();
    await setParam('suggestions.header_text', 'Cuéntanos qué te falta');
    await setParam('suggestions.daily_limit', '3');
    await setParam('suggestions.pending_cap', '7');
    const body = (await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false })).json as Record<string, unknown>;
    expect(body).toMatchObject({ headerText: 'Cuéntanos qué te falta', dailyLimit: 3, pendingCap: 7, dailyRemaining: 3, pendingRemaining: 7 });
  });
});

describe('T3312 envio [REQ-SUG22-002, REQ-SUG22-003, REQ-SUG22-008]', () => {
  it('sin X-Argos-Request: 403 ERR-AUTH-CSRF-REJECTED', async () => {
    const s = await setup();
    const r = await post(s.andres, { text: 'hola' }, false);
    expect([r.status, problemOf(r).code]).toEqual([403, 'ERR-AUTH-CSRF-REJECTED']);
  });
  it.each([[''], ['   '], ['a'.repeat(1001)], ['x\u0000y'], ['x\u0007y']])('texto invalido %#: 422 ERR-SUG-INVALID y NO consume cupo', async (text) => {
    const s = await setup();
    const r = await post(s.andres, { text });
    expect([r.status, problemOf(r).code]).toEqual([422, 'ERR-SUG-INVALID']);
    const cfg = (await api.call('GET', '/api/suggestions/config', { cookie: s.andres, contract: false })).json as Record<string, unknown>;
    expect([cfg['dailyRemaining'], cfg['pendingRemaining']]).toEqual([2, 5]);
  });
  it.each([[{ text: 'a', extra: 1 }], [{}], [{ text: 5 }], [[]]])('forma incorrecta %#: 422 ERR-SCHEMA-VALIDATION-FAILED', async (body) => {
    const s = await setup();
    const r = await post(s.andres, body);
    expect([r.status, problemOf(r).code]).toEqual([422, 'ERR-SCHEMA-VALIDATION-FAILED']);
  });
  it('valido: 201 con id, personaje de presentacion (sin identidad), analysis NOT_ANALYZED y cupos restantes; el texto se guarda tal cual como texto', async () => {
    const s = await setup();
    const r = await post(s.andres, { text: '  <script>alert(1)</script> quiero recordatorios  ' });
    expect(r.status).toBe(201);
    const body = r.json as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['analysis', 'createdAt', 'dailyRemaining', 'id', 'operator', 'pendingRemaining']);
    expect(body).toMatchObject({ analysis: 'NOT_ANALYZED', dailyRemaining: 1, pendingRemaining: 4, createdAt: api.clock.nowIsoTimestamp() });
    expect(body['operator']).toEqual({ name: 'Equipo Argos', photoUrl: null, message: 'Gracias, lo leemos todo.' });
    expect(r.headers['cache-control']).toBe('no-store');
    const rows = api.db.prepare('SELECT body, group_id FROM suggestions').all() as { body: string; group_id: string }[];
    expect(rows.map((x) => x.body)).toEqual(['<script>alert(1)</script> quiero recordatorios']);
    expect(JSON.stringify(api.db.prepare('SELECT * FROM suggestions').all())).not.toContain('Equipo Argos');
  });
  it('tercer envio con tope diario 2: 429 ERR-SUG-DAILY-LIMIT con limit y resetsAt; con tope de pendientes 1: 429 ERR-SUG-PENDING-CAP sin resetsAt y con otro mensaje', async () => {
    const s = await setup();
    expect((await post(s.andres, { text: 'uno' })).status).toBe(201);
    expect((await post(s.andres, { text: 'dos' })).status).toBe(201);
    const daily = await post(s.andres, { text: 'tres' });
    expect([daily.status, problemOf(daily).code]).toEqual([429, 'ERR-SUG-DAILY-LIMIT']);
    expect(daily.json).toMatchObject({ limit: 2, resetsAt: '2026-11-06T05:00:00.000Z' });
    await setParam('suggestions.daily_limit', '20');
    await setParam('suggestions.pending_cap', '2');
    const pending = await post(s.andres, { text: 'cuatro' });
    expect([pending.status, problemOf(pending).code]).toEqual([429, 'ERR-SUG-PENDING-CAP']);
    expect(pending.json).toMatchObject({ limit: 2 });
    expect((pending.json as Record<string, unknown>)['resetsAt']).toBeUndefined();
    expect((pending.json as Record<string, unknown>)['detail']).not.toBe((daily.json as Record<string, unknown>)['detail']);
  });
  it('sin ningun personaje configurado se siembran los 4 del inbox (T3314) y el envio funciona; con personajes pero NINGUNO activo: 422 ERR-SUG-INVALID sin guardar nada', async () => {
    const s = await setup({ operators: false });
    const seeded = await post(s.andres, { text: 'hola' });
    expect(seeded.status).toBe(201);
    expect(['Mara', 'Munchies', 'Pancho', 'Mota']).toContain(((seeded.json as { operator: { name: string } }).operator).name);
    await api.deps.uow.runInTransaction(async (r) => {
      for (const o of await r.suggestionOperators.list()) await r.suggestionOperators.update({ ...o, active: false });
    });
    const r = await post(s.andres, { text: 'otra' });
    expect([r.status, problemOf(r).code]).toEqual([422, 'ERR-SUG-INVALID']);
  });
});

describe('T3312 zona publica [REQ-SUG22-007, INV-022-003]', () => {
  it('[INV-022-003] solo Planned / In Progress con titulo publico curado, sin fusionados; forma exacta, sin texto crudo ni ids, no-store y anonima', async () => {
    await setup();
    await api.deps.uow.runInTransaction(async (r) => {
      await r.suggestionGroups.insert(group('g1', { status: 'Planned', publicTitle: 'Recordatorios de vacunas', category: 'Nueva funcionalidad' }));
      await r.suggestionGroups.insert(group('g2', { status: 'In Progress', publicTitle: 'Modo oscuro', category: 'Mejora UX/UI', createdAt: '2026-11-04T12:00:00.000Z' }));
      await r.suggestionGroups.insert(group('g3', { status: 'Planned', publicTitle: null }));
      await r.suggestionGroups.insert(group('g4', { status: 'Done', publicTitle: 'Ya hecho' }));
      await r.suggestionGroups.insert(group('g5', { status: 'Pending Review', publicTitle: 'Pendiente' }));
      await r.suggestionGroups.insert(group('g6', { status: 'Declined', publicTitle: 'Rechazado' }));
      await r.suggestionGroups.insert(group('g7', { status: 'Planned', publicTitle: 'Fusionado', mergedInto: 'g1' }));
    });
    const r = await api.call('GET', '/api/suggestions/roadmap', { contract: false });
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('no-store');
    expect(r.json).toEqual({ items: [{ publicTitle: 'Modo oscuro', category: 'Mejora UX/UI', status: 'In Progress' }, { publicTitle: 'Recordatorios de vacunas', category: 'Nueva funcionalidad', status: 'Planned' }] });
    expect(r.text).not.toContain('TEXTO CRUDO');
    expect(r.text).not.toContain('g1');
  });
  it('sin grupos publicos: 200 con items vacio', async () => {
    await setup();
    const r = await api.call('GET', '/api/suggestions/roadmap', { contract: false });
    expect([r.status, r.json]).toEqual([200, { items: [] }]);
  });
});
