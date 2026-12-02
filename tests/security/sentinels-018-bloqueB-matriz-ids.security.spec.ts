/**
 * Sentinels 018 Bloque B, segunda pasada (T2545, Agente /sentinels): matriz de IDs ajenos sobre Tipis (ficha de mascota)
 * y hogares. Para cada operación del OpenAPI con `{petId}` o `{householdId}` y sesión, el atacante (`andres`, sin relación
 * con la mascota ni el hogar de `lucia.r`) sustituye UN identificador por el ajeno y deja el otro propio, en tres posiciones:
 *   - PATH:  /api/pets/{ajena}..., /api/households/{ajeno}...
 *   - BODY:  campos `petId`, `householdId`, `petIds`, `householdIds` con el ID ajeno (POST/PUT/PATCH).
 *   - QUERY: `?petId=` o `?householdId=` con el ID ajeno.
 * La respuesta al ID ajeno debe ser idéntica (estado y código de problema) a la del ID inexistente en la misma posición.
 * Ningún 403 (Constitución V.4: 404 uniforme) y ningún 2xx con un ID ajeno (salvo que el inexistente también sea 2xx).
 * Controles positivos: la mascota y el hogar propios responden 200 por su ruta canónica (no es una ruta inexistente), y la
 * matriz debe comparar pares 404 reales, no solo validaciones (evita aprobar en vacío).
 * Un fallo es un HALLAZGO con evidencia: esta suite no corrige src/.
 *
 * @implements REQ-SEC18-001, REQ-SEC18-003, SC-003, INV-ACC2-001, INV-ACC2-002
 */
import { afterEach, describe, expect, it } from 'vitest';
import { NEW_PET } from '../integration/api/api-fixtures.ts';
import { ControlledStorage, DEFAULT_LIMITS } from '../fixtures/media-harness.ts';
import { SECURED_OPERATIONS, createApi, isServed, problemOf, type Api, type SecuredOperation } from './exploits/security-harness.ts';

const ATTACKER = 'andres';
const VICTIM = 'lucia.r';
const NONEXISTENT_PET = '99999999-9999-4999-8999-999999999977';
const NONEXISTENT_HOUSEHOLD = '99999999-9999-4999-8999-999999999966';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Con medios cableados: sin `media` las rutas de subida no existen y los 404 serían vacuos. */
const withMedia = () => createApi(undefined, { media: { storage: new ControlledStorage(() => new Date('2026-11-05T12:00:00.000Z')), limits: DEFAULT_LIMITS } });

let api: Api | undefined;
afterEach(async () => {
  await api?.close();
  api = undefined;
});

const idOf = (json: unknown) => (json as { id: string }).id;
const householdIdOf = (json: unknown) => (json as { household: { id: string } }).household.id;

type Position = 'path' | 'body' | 'query';
type Target = 'pet' | 'household';

interface Probe {
  readonly label: string;
  readonly url: string;
  readonly body: Record<string, unknown> | undefined;
}

/**
 * Sonda para una operación con un único identificador variable (`value`, del tipo `target`) en la posición indicada.
 * El otro identificador (`other`) es propio del atacante. Los placeholders ajenos a mascota y hogar usan valores canónicos.
 */
function buildProbe(op: SecuredOperation, target: Target, value: string, other: { pet: string; household: string }, position: Position): Probe {
  const writes = op.method !== 'GET' && op.method !== 'DELETE';
  const petId = target === 'pet' ? value : other.pet;
  const householdId = target === 'household' ? value : other.household;
  let route = op.path.replace('{petId}', petId).replace('{householdId}', householdId);
  route = route
    .replace('{userId}', 'maria.v')
    .replace('{collection}', 'weights')
    .replace('{recordId}', '99999999-9999-4999-8999-999999999999')
    .replace('{invitationId}', '99999999-9999-4999-8999-999999999998');
  const url = `/api${route.replace(/^\/api/, '')}`;
  const label = `${op.method} ${op.path} [${target}] [${position}]`;
  if (position === 'query') {
    const sep = url.includes('?') ? '&' : '?';
    return { label, url: `${url}${sep}${target === 'pet' ? 'petId' : 'householdId'}=${value}`, body: writes ? {} : undefined };
  }
  if (position === 'body') {
    return { label, url, body: writes ? { petId, householdId, petIds: [petId], householdIds: [householdId] } : undefined };
  }
  return { label, url, body: writes ? {} : undefined };
}

describe('Sentinel I (018 B2, segunda pasada T2545): matriz de IDs ajenos en Tipis y hogares', () => {
  it('ID ajeno en path, body y query responde igual que ID inexistente, sin 403 ni 2xx', async () => {
    api = await withMedia();
    const attacker = await api.login(ATTACKER);
    const victim = await api.login(VICTIM);
    const foreignPet = idOf((await api.call('POST', '/api/pets', { cookie: victim, body: { ...NEW_PET, name: 'Ajena 018 T2545' } })).json);
    const foreignHousehold = householdIdOf((await api.call('POST', '/api/households', { cookie: victim, body: { name: 'Hogar ajeno T2545' } })).json);
    const ownPet = idOf((await api.call('POST', '/api/pets', { cookie: attacker, body: { ...NEW_PET, name: 'Propia T2545' } })).json);
    const ownHousehold = householdIdOf((await api.call('POST', '/api/households', { cookie: attacker, body: { name: 'Hogar propio T2545' } })).json);
    expect(foreignPet).toMatch(UUID);
    expect(foreignHousehold).toMatch(UUID);

    // Controles positivos: la mascota y el hogar propios son accesibles por su ruta canónica.
    const controlPet = await api.call('GET', `/api/pets/${ownPet}/media`, { cookie: attacker, contract: false });
    const controlHousehold = await api.call('GET', `/api/households/${ownHousehold}`, { cookie: attacker, contract: false });
    console.info('[sentinels-018 T2545 control] media propia', controlPet.status, '| hogar propio', controlHousehold.status);
    expect(controlPet.status, 'control: mascota propia accesible').toBe(200);
    expect(controlHousehold.status, 'control: hogar propio accesible').toBe(200);

    const ops = SECURED_OPERATIONS.filter((op) => op.requiresSession && (op.path.includes('{petId}') || op.path.includes('{householdId}')) && isServed(api!, op));
    expect(ops.length, 'matriz con operaciones servidas suficientes').toBeGreaterThan(20);

    const mismatches: string[] = [];
    const forbidden: string[] = [];
    const leaks: string[] = [];
    const distribution: Record<string, number> = {};
    let pairsNotFound = 0;
    let probes = 0;
    const contractual: string[] = [];

    // Para cada operación: sustituye la mascota ajena (el hogar es propio) y después el hogar ajeno (la mascota es propia).
    const variants: Array<{ target: Target; foreign: string; missing: string }> = [
      { target: 'pet', foreign: foreignPet, missing: NONEXISTENT_PET },
      { target: 'household', foreign: foreignHousehold, missing: NONEXISTENT_HOUSEHOLD },
    ];
    for (const op of ops) {
      const hasCsrf = op.requiresCsrf || op.method !== 'GET';
      for (const variant of variants) {
        if (variant.target === 'pet' && !op.path.includes('{petId}')) continue;
        if (variant.target === 'household' && !op.path.includes('{householdId}')) continue;
        for (const position of ['path', 'body', 'query'] as const) {
          const other = { pet: ownPet, household: ownHousehold };
          const f = buildProbe(op, variant.target, variant.foreign, other, position);
          const m = buildProbe(op, variant.target, variant.missing, other, position);
          const foreign = await api.call(op.method, f.url, { cookie: attacker, body: f.body, csrf: hasCsrf, contract: false });
          const missing = await api.call(op.method, m.url, { cookie: attacker, body: m.body, csrf: hasCsrf, contract: false });
          probes += 1;
          distribution[String(foreign.status)] = (distribution[String(foreign.status)] ?? 0) + 1;
          if (foreign.status === 404 && missing.status === 404) pairsNotFound += 1;
          // H-018-T2545-01 (REQ-HOUSE2-003/REQ-OWN12-007): asignar a un hogar donde el actor no es miembro ACTIVE es 403 ERR-ACC-FORBIDDEN por contrato (no 404). Se asierta el estado y el codigo exactos de ambas sondas.
          if (op.method === 'PUT' && op.path === '/api/pets/{petId}/assignments/{householdId}' && variant.target === 'household') {
            contractual.push(`${f.label} -> ${foreign.status} ${problemOf(foreign)?.code ?? '-'} / ${missing.status} ${problemOf(missing)?.code ?? '-'}`);
          } else if (foreign.status === 403 || missing.status === 403) forbidden.push(`${f.label} -> ${foreign.status}/${missing.status} ${problemOf(foreign)?.code ?? '-'}`);
          const sameStatus = foreign.status === missing.status;
          const sameCode = problemOf(foreign)?.code === problemOf(missing)?.code;
          if (!sameStatus || !sameCode) mismatches.push(`${f.label}: ajena=${foreign.status}/${problemOf(foreign)?.code ?? '-'} inexistente=${missing.status}/${problemOf(missing)?.code ?? '-'}`);
          const foreignOk = foreign.status >= 200 && foreign.status < 300;
          const missingOk = missing.status >= 200 && missing.status < 300;
          if (foreignOk && !missingOk) leaks.push(`${f.label} -> ${foreign.status} (inexistente ${missing.status})`);
        }
      }
    }
    console.info('[sentinels-018 T2545] sondas:', probes, '| distribución estados ajena:', JSON.stringify(distribution), '| pares 404 comparados:', pairsNotFound);
    console.info('[sentinels-018 T2545] 403 ante ID ajeno:', JSON.stringify(forbidden));
    console.info('[sentinels-018 T2545] 2xx ante ID ajeno:', JSON.stringify(leaks));
    console.info('[sentinels-018 T2545] discrepancias ajena/inexistente:', JSON.stringify(mismatches));
    expect(pairsNotFound, 'la matriz debe comparar pares 404 reales, no solo validaciones').toBeGreaterThan(10);
    expect(contractual.map((entry) => entry.replace(/^.*\] \[(path|body|query)\] /, '$1: ')), 'asignacion a hogar ajeno/inexistente: 403 ERR-ACC-FORBIDDEN contractual en path, body y query').toEqual([
      'path: -> 403 ERR-ACC-FORBIDDEN / 403 ERR-ACC-FORBIDDEN',
      'body: -> 403 ERR-ACC-FORBIDDEN / 403 ERR-ACC-FORBIDDEN',
      'query: -> 403 ERR-ACC-FORBIDDEN / 403 ERR-ACC-FORBIDDEN',
    ]);
    expect(forbidden, 'ningún ID ajeno debe devolver 403 (Constitución V.4)').toEqual([]);
    expect(leaks, 'ningún ID ajeno debe devolver 2xx').toEqual([]);
    expect(mismatches, 'ID ajeno e inexistente deben ser indistinguibles').toEqual([]);
  });
});
