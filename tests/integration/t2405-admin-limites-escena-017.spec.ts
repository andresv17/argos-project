import { existsSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { addAdmin, bootGov, type Gov } from '../fixtures/admin-governance-015.ts';
import { ANDRES } from '../fixtures/application-harness.ts';
import { LIMIT_KEYS, LIMIT_SCOPE, SEED_VALUES } from '../fixtures/scene-limits-a2-017.ts';

/**
 * T2405 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2412/T2413; `/keymaker`): `/admin` y persistencia sobre la API real con SQLite. `GET /api/admin/scene-limits` (`listSceneLimits`: 11 filas con valor, defecto,
 * alcance, descripcion y ultimo editor de `admin_audit_entries`), `PUT /api/admin/scene-limits/{key}` (`updateSceneLimit`: `If-Match`, 412 concurrencia, 422 fuera de catalogo/rango/tipo, 422
 * `ERR-ADMIN-SCENE-COST-CAP-EXCEEDED` por la regla de guardado SIN escribir ni auditar), `POST /api/admin/scene-limits/preview` (`previewSceneLimit` de solo lectura); T_GEN/T_LEASE fuera; auditoria sin valores;
 * cache <= 60 s; columna aditiva `provider_cost_micro_usd` (SQLite 0048). Oraculo: `scene-limits.schema.json` y `scene-limits.openapi.yaml`. Rojas por rutas ausentes (404) y columna/migracion ausente.
 * La paridad PostgreSQL (`0044`) la fija la suite de paridad de migraciones de T2413 (PostgreSQL con `TEST_DATABASE_URL`, omitida sin servidor).
 *
 * @implements REQ-BUG17-005, REQ-BUG17-006, REQ-BUG17-007, REQ-BUG17-009, REQ-BUG17-012, INV-BUG17-006, EDGE-017-009, EDGE-017-010
 * Cubre SC-017-012, SC-017-015, SC-017-020
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});
const LIST = '/api/admin/scene-limits';
const ONE = (key: string): string => `${LIST}/${encodeURIComponent(key)}`;
const PREVIEW = `${LIST}/preview`;
interface Item { key: string; value: number | string; defaultValue: number | string; scope: string; description: string; lastEditedBy: string | null; lastEditedAt: string | null; writable: boolean }
const list = async (h: Gov): Promise<{ status: number; items: Item[]; etag: string | undefined; body: Record<string, unknown> }> => {
  const r = await h.call(h.root, 'GET', LIST);
  const body = (r.json ?? {}) as Record<string, unknown>;
  return { status: r.status, items: (body['items'] ?? []) as Item[], etag: r.headers['etag'] as string | undefined, body };
};
const put = (h: Gov, key: string, value: unknown, etag: string | undefined) => h.call(h.root, 'PUT', ONE(key), { value }, { headers: etag === undefined ? {} : { 'if-match': etag } });
const auditCount = (h: Gov): number => (h.api.db.prepare('SELECT COUNT(*) AS n FROM admin_audit_entries').get() as { n: number }).n;
/** 023: la semilla de codigo de los costos pasa a 39 000 y 67 000; las pruebas de la regla razonan con 45 000 y 75 000 y los fijan por fila, como lo haria /admin. */
const CODE_SEED = { ...SEED_VALUES, 'scene.global_quota_max': 74, 'scene.cost_micro_usd.gemini-2.5-flash-image': 39_000, 'scene.cost_micro_usd.gemini-3.1-flash-image': 67_000 } as const;
const pinOldCosts = (h: Gov): void => {
  const at = h.api.clock.nowIsoTimestamp();
  h.api.db.prepare("INSERT OR REPLACE INTO platform_parameters (key, value, description, updated_at) VALUES ('scene.cost_micro_usd.gemini-2.5-flash-image', '45000', 'prueba T2405', ?)").run(at);
  h.api.db.prepare("INSERT OR REPLACE INTO platform_parameters (key, value, description, updated_at) VALUES ('scene.cost_micro_usd.gemini-3.1-flash-image', '75000', 'prueba T2405', ?)").run(at);
};
const stored = (h: Gov, key: string): string | null => (h.api.db.prepare('SELECT value FROM platform_parameters WHERE key = ?').get(key) as { value: string } | undefined)?.value ?? null;

describe('T2405 listSceneLimits (REQ-BUG17-009, SC-017-012)', () => {
  it('[SC-017-012] lista las 14 claves con valor vigente (semilla), defecto, alcance, descripcion y editor null (valor sembrado); T_GEN/T_LEASE ausentes', async () => {
    g = await bootGov();
    const result = await list(g);
    expect(result.status).toBe(200);
    expect(result.items.map((i) => i.key).sort()).toEqual([...LIMIT_KEYS].sort());
    for (const item of result.items) {
      // El valor vigente es la fila sembrada por la migracion 0049/0045 ('80'); el defecto de codigo es 74 desde admin-parameters 1.15.2. La migracion de datos D-2 (pendiente de /rama) llevara la fila a 74.
      expect(item.value, item.key).toEqual(item.key === 'scene.global_quota_max' ? 80 : CODE_SEED[item.key as keyof typeof CODE_SEED]);
      expect(item.defaultValue, item.key).toEqual(CODE_SEED[item.key as keyof typeof CODE_SEED]);
      expect(item.scope, item.key).toBe(LIMIT_SCOPE[item.key as keyof typeof LIMIT_SCOPE]);
      expect(item.description.length, item.key).toBeGreaterThan(0);
      expect([item.lastEditedBy, item.lastEditedAt, item.writable], item.key).toEqual([null, null, true]);
    }
    expect(JSON.stringify(result.body)).not.toMatch(/T_GEN|T_LEASE|gen_timeout|lease/i);
    expect(result.body).toMatchObject({ monthlyCapMicroUsd: 5_000_000, monthSpendMicroUsd: 0, activeModel: 'gemini-2.5-flash-image' });
  });

  it('[REQ-BUG17-009] tras una edicion valida el item muestra el nuevo valor, el defecto intacto y el ultimo editor con su fecha (de admin_audit_entries)', async () => {
    g = await bootGov();
    const before = await list(g);
    const saved = await put(g, 'scene.limit.max_pets', 6, before.etag);
    expect(saved.status).toBe(200);
    const after = (await list(g)).items.find((i) => i.key === 'scene.limit.max_pets')!;
    expect(after).toMatchObject({ value: 6, defaultValue: 8 });
    expect(after.lastEditedBy).toMatch(/^.{1,80}$/);
    expect(after.lastEditedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });
});

describe('T2405 updateSceneLimit (REQ-BUG17-007, REQ-BUG17-012, EDGE-017-009, SC-017-015)', () => {
  it('[INV-BUG17-006] clave fuera del catalogo (incluidas T_GEN y T_LEASE), tipo o rango invalido = 422 ERR-SCHEMA-VALIDATION-FAILED sin escribir ni auditar', async () => {
    g = await bootGov();
    const { etag } = await list(g);
    const audits = auditCount(g);
    for (const key of ['scene.limit.t_gen', 'scene.limit.t_lease', 'scene.unknown']) {
      const r = await put(g, key, 90, etag);
      expect({ key, status: r.status, code: (r.json as { code?: string }).code }).toEqual({ key, status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    }
    for (const [key, value] of [['scene.user_quota.max', 51], ['scene.user_quota.max', 0], ['scene.user_quota.period', 'YEAR'], ['scene.limit.max_pets', 'ocho'], ['scene.cost_micro_usd.gemini-2.5-flash-image', 1_000_001]] as const) {
      expect((await put(g, key, value, etag)).status, `${key}=${String(value)}`).toBe(422);
    }
    expect(auditCount(g)).toBe(audits);
  });

  it('[EDGE-017-009] If-Match desfasado = 412 ERR-ADMIN-PARAMETER-PRECONDITION-FAILED; sin If-Match = 422 ERR-SCHEMA-VALIDATION-FAILED (regla de 009) y no se escribe', async () => {
    g = await bootGov();
    const { etag } = await list(g);
    expect((await put(g, 'scene.limit.max_pets', 7, etag)).status).toBe(200);
    const stale = await put(g, 'scene.limit.max_pets', 5, etag);
    expect({ status: stale.status, code: (stale.json as { code?: string }).code }).toEqual({ status: 412, code: 'ERR-ADMIN-PARAMETER-PRECONDITION-FAILED' });
    const noMatch = await put(g, 'scene.limit.max_pets', 4, undefined);
    expect({ status: noMatch.status, code: (noMatch.json as { code?: string }).code }).toEqual({ status: 422, code: 'ERR-SCHEMA-VALIDATION-FAILED' });
    expect((await list(g)).items.find((i) => i.key === 'scene.limit.max_pets')?.value).toBe(7);
  });

  it('[SC-017-015][REQ-BUG17-007] la regla de guardado rechaza el cupo 250 (250 x 45 000 > 5 000 000) con 422 ERR-ADMIN-SCENE-COST-CAP-EXCEEDED, sin escribir ni auditar y diciendo cuantas imagenes caben (111)', async () => {
    g = await bootGov();
    pinOldCosts(g);
    const { etag } = await list(g);
    const audits = auditCount(g);
    const r = await put(g, 'scene.global_quota_max', 250, etag);
    expect(r.status).toBe(422);
    expect((r.json as { code?: string }).code).toBe('ERR-ADMIN-SCENE-COST-CAP-EXCEEDED');
    expect(JSON.stringify(r.json)).toContain('111');
    expect(auditCount(g)).toBe(audits);
    expect((await list(g)).items.find((i) => i.key === 'scene.global_quota_max')?.value).toBe(80);
  });

  it('[SC-017-015] bajar el techo a 3 599 999 (< 80 x 45 000) o subir el costo del modelo activo a 62 501 se rechaza; 3 600 000 y 62 500 se aceptan (frontera exacta)', async () => {
    g = await bootGov();
    pinOldCosts(g);
    let { etag } = await list(g);
    expect((await put(g, 'scene.monthly_cap_micro_usd', 3_599_999, etag)).status).toBe(422);
    expect((await put(g, 'scene.cost_micro_usd.gemini-2.5-flash-image', 62_501, etag)).status).toBe(422);
    expect((await put(g, 'scene.monthly_cap_micro_usd', 3_600_000, etag)).status).toBe(200);
    etag = (await list(g)).etag;
    expect((await put(g, 'scene.cost_micro_usd.gemini-2.5-flash-image', 45_000, etag)).status).toBe(200);
  });

  it('[AD-17-39] sin tope de politica (T2447): 5 000 001 y 100 000 000 se aceptan con 200; el dominio ya no exporta el techo absoluto de codigo', async () => {
    g = await bootGov();
    let { etag } = await list(g);
    expect((await put(g, 'scene.monthly_cap_micro_usd', 5_000_001, etag)).status).toBe(200);
    etag = (await list(g)).etag;
    expect((await put(g, 'scene.monthly_cap_micro_usd', 100_000_000, etag)).status).toBe(200);
    expect((await list(g)).body).toMatchObject({ monthlyCapMicroUsd: 100_000_000 });
    const mod = (await import('../../src/domain/scene/scene-limits.ts')) as Record<string, unknown>;
    expect(mod['SCENE_MONTHLY_CAP_ABSOLUTE_MICRO_USD']).toBeUndefined();
  });

  it('[EDGE-017-010] con gasto acumulado de 4 000 000 bajar el techo a 3 600 000 (< gasto, pero 80 x 45 000 <= techo) se ACEPTA con 200 y la lista muestra gasto y techo nuevos; el techo menor al cupo x costo sigue siendo 422', async () => {
    g = await bootGov();
    pinOldCosts(g);
    const scene = 'c2000000-0000-4000-8000-0000000000c3';
    const now = g.api.clock.nowIsoTimestamp();
    g.api.db.prepare('INSERT INTO home_scenes (id, household_id, owner_user_id, consumed_generations, quota_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(scene, null, ANDRES, 1, '2026-11', now, now);
    g.api.db
      .prepare(
        "INSERT INTO scene_attempts (id, scene_id, actor_user_id, action, mode, fingerprint, inputs_snapshot, result_object_id, phase, provider_call_started_at, quota_window, quota_max, outcome, started_at, finished_at, provider_cost_micro_usd) VALUES (?, ?, ?, 'UPDATE', 'FROM_SCRATCH', ?, '{}', ?, 'DONE', ?, '2026-11', 5, 'SUCCEEDED', ?, ?, 4000000)",
      )
      .run('c3000000-0000-4000-8000-0000000000d4', scene, ANDRES, 'f'.repeat(64), 'c4000000-0000-4000-8000-0000000000e5', now, now, now);
    const { etag } = await list(g);
    expect((await list(g)).body).toMatchObject({ monthSpendMicroUsd: 4_000_000 });
    expect((await put(g, 'scene.monthly_cap_micro_usd', 3_599_999, etag)).status).toBe(422);
    expect((await put(g, 'scene.monthly_cap_micro_usd', 3_600_000, etag)).status).toBe(200);
    expect((await list(g)).body).toMatchObject({ monthlyCapMicroUsd: 3_600_000, monthSpendMicroUsd: 4_000_000 });
  });

  it('[REQ-BUG17-012] la auditoria de una edicion registra clave, accion, fecha y autor SIN el valor ni prompts', async () => {
    g = await bootGov();
    const { etag } = await list(g);
    await put(g, 'scene.limit.cooldown_seconds', 33, etag);
    const rows = g.api.db.prepare('SELECT * FROM admin_audit_entries ORDER BY rowid DESC LIMIT 1').all() as Array<Record<string, unknown>>;
    expect(JSON.stringify(rows)).toContain('scene.limit.cooldown_seconds');
    expect(JSON.stringify(rows)).not.toMatch(/\b33\b/);
  });

  // Roja 4 de /oracle T2412 RESUELTA por Neo (Nivel 2, Logos 2026-11-30) = (a): la regla cupo x costo <= techo rige SOLO por /api/admin/scene-limits (A2);
  // 009 queda intacto (t1258/t1296) y /api/admin/parameters no recibe ninguna regla nueva. La prueba que exigia la regla por la via de 009 se retira.
  it('[B-2][REQ-BUG17-009] un administrador SUPPORT recibe 403 en el PUT de scene-limits y no se escribe ni audita; sin cabecera X-Argos-Request (csrf) tambien 403', async () => {
    g = await bootGov();
    const support = await addAdmin(g, 'SUPPORT', 'sup');
    const { etag } = await list(g);
    const audits = auditCount(g);
    const denied = await g.call(support, 'PUT', ONE('scene.limit.max_pets'), { value: 5 }, { headers: { 'if-match': etag ?? '' } });
    expect(denied.status).toBe(403);
    const noCsrf = await g.call(g.root, 'PUT', ONE('scene.limit.max_pets'), { value: 5 }, { csrf: false, headers: { 'if-match': etag ?? '' } });
    expect(noCsrf.status).toBe(403);
    expect(auditCount(g)).toBe(audits);
    expect((await list(g)).items.find((i) => i.key === 'scene.limit.max_pets')?.value).toBe(8);
  });
});

describe('T2405 previewSceneLimit solo lectura (REQ-BUG17-007)', () => {
  it('[REQ-BUG17-007] la vista previa responde accepted/fits/capacidad sin escribir ni auditar: cupo 250 => accepted=false, fits=111, capacidad 11 250 000', async () => {
    g = await bootGov();
    pinOldCosts(g);
    const audits = auditCount(g);
    const r = await g.call(g.root, 'POST', PREVIEW, { key: 'scene.global_quota_max', value: 250 });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ accepted: false, fits: 111, globalQuotaMax: 250, capacityMicroUsd: 11_250_000, monthlyCapMicroUsd: 5_000_000 });
    expect(auditCount(g)).toBe(audits);
    expect(stored(g, 'scene.global_quota_max')).not.toBe('250');
  });
});

describe('T2405 cache <= 60 s y valores invalidos (REQ-BUG17-012, SC-017-019)', () => {
  it('[REQ-BUG17-012] el valor leido por solicitud cambia dentro de 60 s: tras escribir en BD y avanzar 61 s el puerto devuelve el nuevo; una fila invalida cae al defecto de codigo', async () => {
    g = await bootGov();
    const port = (g.api.deps as unknown as { platformParameters?: { getInt?: (k: string) => Promise<number> } }).platformParameters;
    const read = async (): Promise<number> => (port?.getInt as (k: string) => Promise<number>)('scene.limit.max_pets');
    expect(await read()).toBe(8);
    // T2413 corrige defecto de test: `platform_parameters.description` es NOT NULL, el INSERT original no la aportaba.
    g.api.db.prepare("INSERT OR REPLACE INTO platform_parameters (key, value, description, updated_at) VALUES ('scene.limit.max_pets', '3', 'prueba T2405', ?)").run(g.api.clock.nowIsoTimestamp());
    const next = new Date(Date.parse(g.api.clock.nowIsoTimestamp()) + 61_000).toISOString();
    g.api.clock.setClock(next.slice(0, 10), next);
    expect(await read()).toBe(3);
    g.api.db.prepare("UPDATE platform_parameters SET value = 'basura' WHERE key = 'scene.limit.max_pets'").run();
    const later = new Date(Date.parse(next) + 61_000).toISOString();
    g.api.clock.setClock(later.slice(0, 10), later);
    expect(await read()).toBe(8);
  });
});

describe('T2405 columna aditiva provider_cost_micro_usd (SC-017-020, EDGE-017-011)', () => {
  it('[SC-017-020] scene_attempts gana provider_cost_micro_usd INTEGER NULL (sin NOT NULL, sin default, sin backfill) y la migracion 0048 existe', async () => {
    g = await bootGov();
    const cols = g.api.db.prepare("PRAGMA table_info('scene_attempts')").all() as Array<{ name: string; type: string; notnull: number; dflt_value: string | null }>;
    expect(cols.find((c) => c.name === 'provider_cost_micro_usd')).toMatchObject({ type: 'INTEGER', notnull: 0, dflt_value: null });
    const dir = new URL('../../src/infrastructure/persistence/sqlite/migrations/', import.meta.url);
    expect(existsSync(new URL('0048_scene_attempt_cost.sql', dir))).toBe(true);
  });
});

describe('T2405 techo unico sin absoluto operativo (AD-17-39/40, EDGE-017-023; reemplaza AD-17-27)', () => {
  it('[AD-17-40] la clave retirada ya no esta en el catalogo: PUT = 422 sin escribir ni auditar; el techo publica la cota tecnica de entero seguro', async () => {
    g = await bootGov();
    const { etag, items } = await list(g);
    const audits = auditCount(g);
    expect((await put(g, 'scene.monthly_cap_absolute_micro_usd', 3_600_000, etag)).status).toBe(422);
    expect(auditCount(g)).toBe(audits);
    expect(stored(g, 'scene.monthly_cap_absolute_micro_usd')).toBeNull();
    expect(items.find((i) => i.key === 'scene.monthly_cap_absolute_micro_usd')).toBeUndefined();
    expect(items.find((i) => i.key === 'scene.monthly_cap_micro_usd')).toMatchObject({ max: Number.MAX_SAFE_INTEGER });
  });

  it('[EDGE-017-023] fila absoluta en BD (3 000 000, o basura) INERTE: el techo mostrado y el de la vista previa es el de su propia fila (4 000 000)', async () => {
    g = await bootGov();
    const now = g.api.clock.nowIsoTimestamp();
    const up = g.api.db.prepare("INSERT OR REPLACE INTO platform_parameters (key, value, description, updated_at) VALUES (?, ?, 'prueba T2447', ?)");
    up.run('scene.monthly_cap_micro_usd', '4000000', now);
    up.run('scene.monthly_cap_absolute_micro_usd', '3000000', now);
    expect((await list(g)).body).toMatchObject({ monthlyCapMicroUsd: 4_000_000 });
    const preview = await g.call(g.root, 'POST', PREVIEW, { key: 'scene.global_quota_max', value: 60 });
    expect(preview.json).toMatchObject({ monthlyCapMicroUsd: 4_000_000, accepted: true });
    up.run('scene.monthly_cap_absolute_micro_usd', 'basura', now);
    expect((await list(g)).body).toMatchObject({ monthlyCapMicroUsd: 4_000_000 });
  });

  it('[EDGE-017-023] con la fila absoluta = 3 600 000 en BD se puede subir el techo a 4 000 000 (no hay invariante techo <= absoluto) y la fila queda intacta', async () => {
    g = await bootGov();
    const now = g.api.clock.nowIsoTimestamp();
    g.api.db.prepare("INSERT OR REPLACE INTO platform_parameters (key, value, description, updated_at) VALUES ('scene.monthly_cap_absolute_micro_usd', '3600000', 'prueba T2447', ?)").run(now);
    const { etag } = await list(g);
    expect((await put(g, 'scene.monthly_cap_micro_usd', 4_000_000, etag)).status).toBe(200);
    expect(stored(g, 'scene.monthly_cap_absolute_micro_usd')).toBe('3600000');
  });
});
