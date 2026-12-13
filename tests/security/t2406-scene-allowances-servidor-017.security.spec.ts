import { afterEach, describe, expect, it } from 'vitest';
import { bootGov, type Gov } from '../fixtures/admin-governance-015.ts';
import { MARIA } from '../fixtures/application-harness.ts';
import { spendOwnQuota } from '../fixtures/scene-email-quota-017.ts';

/**
 * T2406 servidor (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2416; `/keymaker`; cierra MEDIA-2 del acta de /oracle): `GET /api/scene/allowances` (`getSceneAllowances`) sobre la API real.
 * Solo contadores PROPIOS del usuario autenticado (INV-BUG17-007); `sceneId` ajeno responde IGUAL que uno inexistente (404, sin revelar existencia); sin `sceneId` los contadores por escena son `null`;
 * la respuesta cumple `SceneAllowances` (`additionalProperties false`) y NUNCA incluye costos ni USD; sin sesion = 401. Rojas por ruta ausente (404 de ruta en el 200 esperado).
 *
 * @implements REQ-BUG17-011, INV-BUG17-007
 * Cubre SC-017-018, SC-017-017
 */
let g: Gov | null = null;
afterEach(async () => {
  await g?.api.close();
  g = null;
});
const URL_ALLOWANCES = '/api/scene/allowances';
const MONEY = /USD|US\$|\$|cost|micro|presupuesto|precio/i;
const FOREIGN_SCENE = 'c2000000-0000-4000-8000-0000000000a1';
const MISSING_SCENE = 'c2000000-0000-4000-8000-0000000000b2';

const insertForeignScene = (h: Gov): void => {
  h.api.db
    .prepare('INSERT INTO home_scenes (id, household_id, owner_user_id, consumed_generations, quota_window, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(FOREIGN_SCENE, null, MARIA, 0, '2026-11', '2026-11-01T00:00:00.000Z', '2026-11-01T00:00:00.000Z');
};

describe('T2406 servidor getSceneAllowances (REQ-BUG17-011, INV-BUG17-007, SC-017-018)', () => {
  it('[SC-017-018] sin sesion = 401 ERR-AUTH-UNAUTHENTICATED', async () => {
    g = await bootGov();
    const r = await g.call(null, 'GET', URL_ALLOWANCES);
    expect({ status: r.status, code: (r.json as { code?: string }).code }).toEqual({ status: 401, code: 'ERR-AUTH-UNAUTHENTICATED' });
  });

  it('[SC-017-018][INV-BUG17-007] usuario nuevo sin consumo: 200 con remaining = max (5 por MONTH), cupo de la plataforma como conteo, sin sceneId los contadores por escena son null, Cache-Control private, no-store', async () => {
    g = await bootGov();
    const r = await g.call(g.andres, 'GET', URL_ALLOWANCES);
    expect(r.status).toBe(200);
    expect(r.headers['cache-control']).toBe('private, no-store');
    const body = r.json as { period: string; userQuota: { max: number; remaining: number }; platformQuota: { max: number } | null; antiAbuse: Record<string, unknown> };
    expect(Object.keys(body).sort()).toEqual(['antiAbuse', 'period', 'platformQuota', 'userQuota']);
    expect({ period: body.period, max: body.userQuota.max, remaining: body.userQuota.remaining }).toEqual({ period: 'MONTH', max: 5, remaining: 5 });
    expect(body.platformQuota?.max).toBe(66); // 023: la migracion 0066 baja el cupo global sembrado de 80 a 66
    expect(body.antiAbuse).toMatchObject({ failedForScene: null, closedWithoutCallForScene: null });
  });

  it('[INV-BUG17-007] la respuesta no incluye costos ni USD ni identificadores de otros usuarios', async () => {
    g = await bootGov();
    const r = await g.call(g.andres, 'GET', URL_ALLOWANCES);
    expect(r.status).toBe(200);
    const text = JSON.stringify(r.json);
    expect(text).not.toMatch(MONEY);
    expect(text).not.toContain(MARIA);
  });

  it('[INV-BUG17-007][REQ-BUG17-011] los contadores son del usuario autenticado: lo consumido por MARIA en su cuota no cambia el remaining de ANDRES', async () => {
    g = await bootGov();
    // 017 T2416 (AD-17-30): la cuota propia es la fila por correo (`scene_email_quota_usage`), ya no `scene_quota_carry`; MARIA consume sus 5 en la ventana MONTH vigente.
    await spendOwnQuota(g.api.deps, MARIA, '2026-11', '2026-11-05T12:00:00.000Z', 5);
    const andres = (await g.call(g.andres, 'GET', URL_ALLOWANCES)).json as { userQuota: { remaining: number } };
    const maria = (await g.call(g.maria, 'GET', URL_ALLOWANCES)).json as { userQuota: { remaining: number } };
    expect({ andres: andres.userQuota.remaining, maria: maria.userQuota.remaining }).toEqual({ andres: 5, maria: 0 });
  });

  it('[INV-BUG17-007] sceneId ajeno responde EXACTAMENTE igual que uno inexistente (404, mismo cuerpo salvo el instance), sin revelar existencia ni dueno', async () => {
    g = await bootGov();
    insertForeignScene(g);
    expect((await g.call(g.andres, 'GET', URL_ALLOWANCES)).status).toBe(200);
    const foreign = await g.call(g.andres, 'GET', `${URL_ALLOWANCES}?sceneId=${FOREIGN_SCENE}`);
    const missing = await g.call(g.andres, 'GET', `${URL_ALLOWANCES}?sceneId=${MISSING_SCENE}`);
    expect(missing.status).toBe(404);
    expect(foreign.status).toBe(404);
    const strip = (r: { json: unknown }): string => JSON.stringify(r.json).replaceAll(FOREIGN_SCENE, '<id>').replaceAll(MISSING_SCENE, '<id>');
    expect(strip(foreign)).toBe(strip(missing));
    expect(JSON.stringify(foreign.json)).not.toContain(MARIA);
  });
});
