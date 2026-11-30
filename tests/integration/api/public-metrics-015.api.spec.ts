import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Writable } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import { cloudLoggerOptions } from '../../../src/infrastructure/http/cloud-logging.ts';
import { createApi, problemOf, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T2091 (Feature 015, Bloque G, GH #111; PRUEBAS ROJAS hasta T2092..T2094; `/keymaker`): superficie pública sin sesión y sin datos personales sobre la API real y SQLite (reloj fijo, `America/Bogota`):
 *  (1) `GET /api/version` = `package.json#version`; (2) `GET /api/public/stats` (umbral por defecto 50, redondeo a la baja de paso 10, umbral sobre el bruto por métrica, caché sin dato bruto, solo agregados,
 *  clave de catálogo `public.stats_threshold`); (3) `POST /api/public/visits` (cuerpo `{ src }` cerrado, 204 idéntico válido/inválido, `OTRAS` sin guardar el valor, 422, sin cookie, limitador de 600 POST por IP
 *  y día con 429 + `Retry-After` sin sumar, clave HMAC efímera no derivada de `ARGOS_AUDIT_HMAC_SECRET`, lista blanca `public.promo_sources`); (4) el `day` de `promo_visits` es el día civil de Bogotá (NFR-015-004);
 *  (5) ningún registro ni respuesta con IP, agente, `Referer` ni `src` crudo (INV-PUB15-001).
 *
 * @implements REQ-PUB15-001, REQ-PUB15-002, REQ-PUB15-003, INV-PUB15-001, INV-PUB15-002, NFR-015-004
 * Cubre SC-015-046, SC-015-047, SC-015-048, SC-015-049, SC-015-050, SC-015-051, SC-015-052; EDGE-015-037..041
 */
let api: Api;
afterEach(async () => api.close());

const NC = { contract: false } as const;
const NOW = '2026-11-26T15:00:00.000Z'; // 10:00 en Bogotá
const DAY = '2026-11-26';
const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
const THRESHOLD_KEY = 'public.stats_threshold';
const SOURCES_KEY = 'public.promo_sources';

async function boot(logger?: Parameters<typeof createApi>[1] extends infer O ? (O extends { logger?: infer L } ? L : never) : never): Promise<void> {
  api = await createApi(undefined, logger === undefined ? {} : { logger });
  api.clock.setClock(NOW.slice(0, 10), NOW);
}
const setParam = (key: string, value: string): void => {
  api.db.prepare('INSERT INTO platform_parameters (key, value, description, updated_at, updated_by_user_id) VALUES (?, ?, ?, ?, NULL) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value, 'prueba', NOW);
};
const rawOwners = (): number => (api.db.prepare("SELECT count(*) AS c FROM users WHERE account_status = 'ACTIVE'").get() as { c: number }).c;
const rawPets = (): number => (api.db.prepare("SELECT count(*) AS c FROM pets WHERE owner_user_id IN (SELECT id FROM users WHERE account_status = 'ACTIVE')").get() as { c: number }).c;
let seq = 0;
const uuid = (): string => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`;
function addUsers(count: number, status: 'ACTIVE' | 'PENDING' = 'ACTIVE'): string[] {
  const ids: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const id = uuid();
    ids.push(id);
    api.db.prepare('INSERT INTO users (id, username, password_hash, data, account_status) VALUES (?, ?, ?, ?, ?)').run(id, `u-${id.slice(-6)}`, 'x', '{}', status);
  }
  return ids;
}
const addPets = (owner: string, count: number): void => {
  for (let i = 0; i < count; i += 1) api.db.prepare('INSERT INTO pets (id, owner_user_id, data) VALUES (?, ?, ?)').run(uuid(), owner, '{}');
};
const getStats = (): Promise<ApiResponse> => api.call('GET', '/api/public/stats', { cookie: null, ...NC });
const visit = (body: unknown, ip?: string, extra: Record<string, string> = {}): Promise<ApiResponse> => api.call('POST', '/api/public/visits', { body, cookie: null, headers: extra, ...(ip === undefined ? {} : { ip }), ...NC });
const visitRows = (): Array<{ src: string; day: string; count: number }> => {
  try {
    return api.db.prepare('SELECT src, day, count FROM promo_visits ORDER BY src, day').all() as Array<{ src: string; day: string; count: number }>;
  } catch {
    return [];
  }
};

describe('T2091 GET /api/version (REQ-PUB15-001)', () => {
  it('[SC-015-046] [REQ-PUB15-001] responde 200 { version } igual a package.json, sin sesión, sin cookie y con el cuerpo cerrado', async () => {
    await boot();
    const r = await api.call('GET', '/api/version', { cookie: null, ...NC });
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ version: pkg.version });
    expect(r.setCookie).toBeNull();
    expect(r.text).not.toMatch(/node|commit|sha|build|hostname/i);
  });
});

describe('T2091 GET /api/public/stats (REQ-PUB15-002, INV-PUB15-002)', () => {
  it('[SC-015-047] bajo el umbral por defecto (50) responde { owners: null, pets: null } con Cache-Control public, max-age=300', async () => {
    await boot();
    const r = await getStats();
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ owners: null, pets: null });
    expect(r.headers['cache-control']).toBe('public, max-age=300');
    expect(r.setCookie).toBeNull();
  });

  it('[REQ-PUB15-002] con el umbral por defecto 50 y 61 dueños, owners redondea a la baja (60) y solo hay dos claves', async () => {
    await boot();
    const [first] = addUsers(61 - rawOwners());
    addPets(first!, 55 - rawPets());
    const r = await getStats();
    expect(Object.keys(r.json as object).sort()).toEqual(['owners', 'pets']);
    expect(r.json).toEqual({ owners: 60, pets: 50 });
    expect(r.text).not.toMatch(/\b61\b|\b55\b/);
  });

  it('[SC-015-047][VR-1] umbral 12 sobre el BRUTO por métrica: dueños 21 -> 20; mascotas 14 -> 10 (el redondeo nunca lo anula aunque 10 < 12); pendientes y mascotas de pendientes no cuentan', async () => {
    await boot();
    setParam(THRESHOLD_KEY, '12');
    const owners = addUsers(21 - rawOwners());
    addPets(owners[0]!, 14 - rawPets());
    const pending = addUsers(3, 'PENDING');
    addPets(pending[0]!, 9);
    expect(rawOwners()).toBe(21);
    expect(rawPets()).toBe(14);
    expect((await getStats()).json).toEqual({ owners: 20, pets: 10 });
  });

  it('[VR-1] el umbral se decide por métrica: dueños sobre el umbral y mascotas bajo el umbral dan { owners: 20, pets: null }', async () => {
    await boot();
    setParam(THRESHOLD_KEY, '15');
    const owners = addUsers(21 - rawOwners());
    addPets(owners[0]!, 14 - rawPets());
    expect((await getStats()).json).toEqual({ owners: 20, pets: null });
  });

  it('[EDGE-015-039] [SC-015-047] la caché guarda la respuesta ya filtrada: un alta posterior no cambia el valor dentro del plazo ni expone el bruto; vence tras PUBLIC_STATS_CACHE_SECONDS', async () => {
    await boot();
    setParam(THRESHOLD_KEY, '12');
    const owners = addUsers(21 - rawOwners());
    addPets(owners[0]!, 14 - rawPets());
    expect((await getStats()).json).toEqual({ owners: 20, pets: 10 });
    addUsers(10);
    api.clock.setClock('2026-11-26', '2026-11-26T15:00:30.000Z');
    expect((await getStats()).json).toEqual({ owners: 20, pets: 10 });
    api.clock.setClock('2026-11-26', '2026-11-26T16:00:01.000Z');
    expect((await getStats()).json).toEqual({ owners: 30, pets: 10 });
  });

  it('[D-G1] cambiar public.stats_threshold invalida la caché: rige en <= 60 s sin esperar PUBLIC_STATS_CACHE_SECONDS', async () => {
    await boot();
    const owners = addUsers(21 - rawOwners());
    addPets(owners[0]!, 14 - rawPets());
    expect((await getStats()).json).toEqual({ owners: null, pets: null });
    setParam(THRESHOLD_KEY, '12');
    api.clock.setClock('2026-11-26', '2026-11-26T15:01:01.000Z');
    expect((await getStats()).json).toEqual({ owners: 20, pets: 10 });
  });

  it('[INV-CFG9-003] una fila ilegible o fuera de rango del umbral rige como el defecto 50', async () => {
    await boot();
    const owners = addUsers(21 - rawOwners());
    addPets(owners[0]!, 14 - rawPets());
    for (const bad of ['5', '010', '10001', 'abc', '']) {
      setParam(THRESHOLD_KEY, bad);
      api.clock.setClock('2026-11-26', new Date(Date.parse(api.clock.nowIsoTimestamp()) + 61_000).toISOString());
      expect((await getStats()).json, bad).toEqual({ owners: null, pets: null });
    }
  });
});

describe('T2091 POST /api/public/visits (REQ-PUB15-003, INV-PUB15-001)', () => {
  it('[EDGE-015-037] [SC-015-049] una fuente de la lista blanca y una inválida dan 204 idéntico (cuerpo, cabeceras, sin cookie); la inválida suma a OTRAS y su valor nunca se guarda', async () => {
    await boot();
    const ok = await visit({ src: 'instagram' });
    const bad = await visit({ src: 'campana-rara-xyz' });
    expect([ok.status, bad.status]).toEqual([204, 204]);
    expect([ok.text, bad.text]).toEqual(['', '']);
    expect(ok.setCookie).toBeNull();
    expect(bad.setCookie).toBeNull();
    const strip = (r: ApiResponse) => Object.fromEntries(Object.entries(r.headers).filter(([k]) => !['date', 'x-request-id'].includes(k)));
    expect(strip(ok)).toEqual(strip(bad));
    expect(visitRows()).toEqual([
      { src: 'OTRAS', day: DAY, count: 1 },
      { src: 'instagram', day: DAY, count: 1 },
    ]);
    expect(JSON.stringify(api.dump())).not.toContain('campana-rara-xyz');
    expect(JSON.stringify(visitRows())).not.toContain('campana-rara-xyz');
  });

  it('[SC-015-049] la lista blanca vigente es la clave public.promo_sources (editada, rige; la retirada pasa a OTRAS)', async () => {
    await boot();
    setParam(SOURCES_KEY, 'tiktok,instagram');
    api.clock.setClock(NOW.slice(0, 10), '2026-11-26T15:01:30.000Z');
    expect([(await visit({ src: 'tiktok' })).status, (await visit({ src: 'facebook' })).status]).toEqual([204, 204]);
    expect(visitRows()).toEqual([
      { src: 'OTRAS', day: DAY, count: 1 },
      { src: 'tiktok', day: DAY, count: 1 },
    ]);
  });

  it('[EDGE-015-041] [NFR-015-004] el día del contador es el día civil de America/Bogota con el reloj del servidor (03:30Z del 26 = 22:30 del 25)', async () => {
    await boot();
    api.clock.setClock('2026-11-25', '2026-11-26T03:30:00.000Z');
    expect((await visit({ src: 'folleto' })).status).toBe(204);
    api.clock.setClock('2026-11-26', '2026-11-26T05:00:00.000Z');
    expect((await visit({ src: 'folleto' })).status).toBe(204);
    expect(visitRows()).toEqual([
      { src: 'folleto', day: '2026-11-25', count: 1 },
      { src: 'folleto', day: '2026-11-26', count: 1 },
    ]);
  });

  it.each([
    ['clave extra', { src: 'instagram', extra: 1 }],
    ['clave extra con IP', { src: 'instagram', ip: '1.2.3.4' }],
    ['sin src', {}],
    ['src no texto', { src: 7 }],
    ['src vacío', { src: '' }],
    ['src de más de 64 caracteres', { src: 'a'.repeat(65) }],
  ])('[SC-015-049] cuerpo inválido (%s): 422 sin sumar nada', async (_name, body) => {
    await boot();
    const r = await visit(body);
    expect(r.status).toBe(422);
    expect(problemOf(r).code).toBe('ERR-SCHEMA-VALIDATION-FAILED');
    expect(visitRows()).toEqual([]);
  });

  it('[INV-AUTH-007] sin X-Argos-Request: 403 y no suma', async () => {
    await boot();
    const r = await api.call('POST', '/api/public/visits', { body: { src: 'instagram' }, cookie: null, csrf: false, ...NC });
    expect(r.status).toBe(403);
    expect(visitRows()).toEqual([]);
  });

  it('[EDGE-015-038] [SC-015-052] límite de 600 POST por IP y día: el 601 es 429 ERR-RATE-LIMITED con Retry-After, no suma, no escribe ni IP ni hash; otra IP sigue; a las 24 h se libera', async () => {
    await boot();
    for (let i = 0; i < 600; i += 1) expect((await visit({ src: 'whatsapp' }, '198.51.100.20')).status).toBe(204);
    const limited = await visit({ src: 'whatsapp' }, '198.51.100.20');
    expect(limited.status).toBe(429);
    expect(problemOf(limited).code).toBe('ERR-RATE-LIMITED');
    const retry = Number(limited.headers['retry-after']);
    expect(retry).toBeGreaterThan(0);
    expect(retry).toBeLessThanOrEqual(86_400);
    expect(limited.text).not.toContain('198.51.100.20');
    expect(visitRows()).toEqual([{ src: 'whatsapp', day: DAY, count: 600 }]);
    expect((await visit({ src: 'whatsapp' }, '198.51.100.21')).status).toBe(204);
    api.clock.setClock(NOW.slice(0, 10), new Date(Date.parse(NOW) + 86_400_000 + 1000).toISOString());
    expect((await visit({ src: 'whatsapp' }, '198.51.100.20')).status).toBe(204);
  });

  it('[SC-015-052] el limitador usa una clave HMAC efímera propia: ni deriva de ARGOS_AUDIT_HMAC_SECRET (auditHmacSecret/ipHmacSecret) ni guarda nada en disco', () => {
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true, recursive: true }).filter((e) => e.isFile() && e.name.endsWith('.ts')).map((e) => join(e.parentPath, e.name));
    const sources = files(fileURLToPath(new URL('../../../src/infrastructure', import.meta.url))).filter((f) => readFileSync(f, 'utf8').includes('/api/public/visits') && !f.includes('/generated/'));
    expect(sources.length, 'una ruta POST /api/public/visits registrada en src/infrastructure').toBeGreaterThan(0);
    for (const file of sources) {
      const text = readFileSync(file, 'utf8');
      expect(text, file).not.toMatch(/ARGOS_AUDIT_HMAC_SECRET|auditHmacSecret|ipHmacSecret/);
    }
    const limiterFiles = files(fileURLToPath(new URL('../../../src/infrastructure/http', import.meta.url))).filter((f) => /promo/i.test(f));
    expect(limiterFiles.length, 'limitador propio de visitas promocionales').toBeGreaterThan(0);
    expect(limiterFiles.map((f) => readFileSync(f, 'utf8')).join('\n')).toMatch(/randomBytes\(|SecureTokenPort|secureTokens?\b/); // la entropía sale de un adaptador inyectado (regla Semgrep INV-ARCH-001/002) o de randomBytes en el módulo del limitador
  });
});

describe('T2091 sin datos personales en registros ni respuestas (INV-PUB15-001, SC-015-052)', () => {
  it('[SC-015-050] ningún registro ni respuesta contiene la IP, el User-Agent, el Referer ni el src crudo (válido o inválido)', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString('utf8'));
        done();
      },
    });
    await boot({ ...cloudLoggerOptions({ databaseUrl: undefined }), stream });
    const headers = { 'user-agent': 'UA-SECRETO-015/1.0', referer: 'https://ref.example/secreto-015', 'x-forwarded-for': '203.0.113.99' };
    const responses = [await visit({ src: 'instagram' }, '203.0.113.9', headers), await visit({ src: 'campana-rara-xyz' }, '203.0.113.9', headers), await visit({ src: 'x', otra: 'clave-secreta-015' }, '203.0.113.9', headers)];
    expect(responses.map((r) => r.status)).toEqual([204, 204, 422]);
    const dump = `${lines.join('\n')}\n${responses.map((r) => `${r.text}${JSON.stringify(r.headers)}`).join('\n')}`;
    for (const secret of ['203.0.113.9', '203.0.113.99', 'UA-SECRETO-015', 'ref.example', 'secreto-015', 'campana-rara-xyz', 'clave-secreta-015']) expect(dump, secret).not.toContain(secret);
    const tables = JSON.stringify(visitRows());
    for (const secret of ['203.0.113', 'UA-SECRETO', 'ref.example', 'campana-rara-xyz']) expect(tables, secret).not.toContain(secret);
  });

  it('[INV-PUB15-001] promo_visits solo tiene las columnas (src, day, count)', async () => {
    await boot();
    const columns = (api.db.prepare("SELECT name FROM pragma_table_info('promo_visits') ORDER BY cid").all() as Array<{ name: string }>).map((c) => c.name);
    expect(columns).toEqual(['src', 'day', 'count']);
  });
});
