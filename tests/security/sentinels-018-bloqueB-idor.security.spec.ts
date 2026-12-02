/**
 * Sentinels 018 Bloque B (T2537, Agente /sentinels): IDOR sobre IDs en URL y en query, con 404 uniforme (nunca 403).
 * Vector I del swarm: la respuesta a una mascota ajena debe ser idéntica (estado y código) a la de una mascota inexistente,
 * para que el atacante no pueda enumerar identificadores. Se recorren TODAS las operaciones del OpenAPI que llevan `{petId}`,
 * con la sesión de un usuario que no tiene relación con la mascota ajena.
 * Un fallo es un HALLAZGO con evidencia: esta suite no corrige src/.
 *
 * @implements REQ-SEC18-001, REQ-SEC18-003, SC-003, INV-ACC2-001, INV-ACC2-002
 */
import { afterEach, describe, expect, it } from 'vitest';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { SECURED_OPERATIONS, concreteUrl, createApi, problemOf, type Api } from './exploits/security-harness.ts';

/** Con medios cableados: sin `media` la API no registra /api/pets/{id}/media y los 404 serían rutas inexistentes (vacuos). */
const withMedia = () => createApi(undefined, { media: { storage: new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z')), limits: DEFAULT_LIMITS } });

const ANDRES = 'andres';
const LUCIA = 'lucia.r';
const NONEXISTENT_PET = '99999999-9999-4999-8999-999999999977';

let api: Api;
afterEach(async () => api?.close());

const idOf = (json: unknown) => (json as { id: string }).id;

/** Sustituye el id de mascota de la URL concreta por el indicado (la plantilla ya viene resuelta con ARGOS_ID). */
function withPet(path: string, petId: string): string {
  return concreteUrl(path).replace(/\/api\/pets\/[0-9a-f-]{36}/, `/api/pets/${petId}`);
}

describe('Sentinel I (018 B2): IDOR con 404 uniforme sobre IDs de mascota en URL y query', () => {
  it('mascota ajena responde igual que mascota inexistente en todas las operaciones /api/pets/{petId}', async () => {
    api = await withMedia();
    const andres = await api.login(ANDRES);
    const lucia = await api.login(LUCIA);
    const foreignPetId = idOf((await api.call('POST', '/api/pets', { cookie: lucia, body: { ...NEW_PET, name: 'Ajena 018' } })).json);
    expect(foreignPetId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    // Control positivo: la misma ruta con mascota propia debe responder 200, para descartar que el 404 sea una ruta inexistente.
    const ownPet = idOf((await api.call('POST', '/api/pets', { cookie: andres, body: { ...NEW_PET, name: 'Control propia' } })).json);
    const control = await api.call('GET', `/api/pets/${ownPet}/media`, { cookie: andres, contract: false });
    console.info('[sentinels-018 T2537 control] GET media propia ->', control.status, control.text.slice(0, 200));
    expect(control.status, 'control positivo: mascota propia debe ser accesible').toBe(200);

    const petOps = SECURED_OPERATIONS.filter((op) => op.path.includes('{petId}') && op.requiresSession);
    expect(petOps.length).toBeGreaterThan(5);

    const mismatches: string[] = [];
    const forbidden: string[] = [];
    const statusCount: Record<number, number> = {};
    for (const op of petOps) {
      const body = op.method === 'GET' || op.method === 'DELETE' ? undefined : {};
      const foreign = await api.call(op.method, withPet(op.path, foreignPetId), { cookie: andres, body, csrf: op.requiresCsrf || op.method !== 'GET' });
      const missing = await api.call(op.method, withPet(op.path, NONEXISTENT_PET), { cookie: andres, body, csrf: op.requiresCsrf || op.method !== 'GET' });
      statusCount[foreign.status] = (statusCount[foreign.status] ?? 0) + 1;
      const label = `${op.method} ${op.path}`;
      if (foreign.status === 403 || missing.status === 403) forbidden.push(`${label} -> ${foreign.status}/${missing.status}`);
      const sameStatus = foreign.status === missing.status;
      const sameCode = problemOf(foreign)?.code === problemOf(missing)?.code;
      if (!sameStatus || !sameCode) mismatches.push(`${label}: ajena=${foreign.status}/${problemOf(foreign)?.code ?? '-'} inexistente=${missing.status}/${problemOf(missing)?.code ?? '-'}`);
    }
    // Evidencia: distribución de estados. Sin ella, el test podría pasar en vacío (todo 400 de validación).
    console.info('[sentinels-018 T2537] estados ajena:', JSON.stringify(statusCount), 'operaciones:', petOps.length);
    expect(forbidden, 'ninguna operación de mascota ajena debe devolver 403 (Constitución V.4)').toEqual([]);
    expect(mismatches, 'mascota ajena e inexistente deben ser indistinguibles').toEqual([]);
  });

  it('query con petId ajeno no filtra ni revela la mascota ajena', async () => {
    api = await withMedia();
    const andres = await api.login(ANDRES);
    const lucia = await api.login(LUCIA);
    const foreignPetId = idOf((await api.call('POST', '/api/pets', { cookie: lucia, body: { ...NEW_PET, name: 'Ajena query' } })).json);
    const ownPet = idOf((await api.call('POST', '/api/pets', { cookie: andres, body: { ...NEW_PET, name: 'Propia' } })).json);
    const attacks = [`/api/pets/${ownPet}/media?petId=${foreignPetId}`, `/api/pets/${ownPet}/media?kind=PHOTO&petId=${foreignPetId}`, `/api/pets?petId=${foreignPetId}`, `/api/pets/${ownPet}?petId=${foreignPetId}&id=${foreignPetId}`];
    const leaks: string[] = [];
    for (const url of attacks) {
      const res = await api.call('GET', url, { cookie: andres, contract: false });
      console.info('[sentinels-018 T2537 query]', url.replace(foreignPetId, 'FOREIGN'), res.status, res.headers['content-type'], res.text.slice(0, 160));
      // Reflexión: el 404 por defecto de Fastify repite la URL (con el id ajeno) como JSON; no es dato de la mascota (INFO).
      if (res.status === 200 && (res.text.includes(foreignPetId) || res.text.includes('Ajena query'))) leaks.push(`${url} -> 200 con datos ajenos`);
      if (res.text.includes(foreignPetId) && res.status !== 404) leaks.push(`${url} -> ${res.status} refleja id ajeno`);
      if (res.status === 403) leaks.push(`${url} -> 403 (enumera)`);
    }
    expect(leaks).toEqual([]);
  });
});
