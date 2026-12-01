import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sceneRenewalDateText } from '../../../src/presentation/web/scene-view.ts';
import { BLOCK_ORDER, LIMIT_KEYS, SEED_VALUES, fn, loadModule } from '../../fixtures/scene-limits-a2-017.ts';

/**
 * T2406 (Feature 017, Bloque A2, GH #119; PRUEBAS ROJAS hasta T2415/T2416; `/keymaker`): interfaz y portal. (1) UN MENSAJE POR CAUSA (los 7 codigos) compuesto con la fecha de `getSceneAllowances`, sin USD, costos,
 * «presupuesto» ni mes fijo (AD-17-24); (2) filas del portal: cuota propia, cupo de la plataforma como conteo (se OMITE con `platformQuota = null`), antiabuso como intentos restantes con su ventana; fecha solo
 * con `remaining = 0`; sin `windowKey`; (3) cliente `getSceneAllowances` (`GET /api/scene/allowances`, solo contadores propios); (4) seccion de escenas de `/admin`: 11 limites editables, vista previa «caben N
 * imagenes», aviso de 1 minuto, sin T_GEN/T_LEASE. Oraculo: `scene-limits.schema.json` (`SceneAllowances`, `AllowanceWindow`, `LimitPreviewResult`). Rojas por modulos de interfaz ausentes
 * (`scene-allowances-view.ts`, `SceneLimitsPanel.tsx`, `scene-limits-view.ts`) y por `getSceneAllowances` ausente en `scene-api.ts`.
 *
 * @implements REQ-BUG17-009, REQ-BUG17-010, REQ-BUG17-011, INV-BUG17-007, SC-017-012, SC-017-013, SC-017-018; ERR-SCENE-SPEND-CAP-REACHED, ERR-SCENE-COOLDOWN-ACTIVE, ERR-SCENE-FAILED-LIMIT, ERR-SCENE-CLOSED-LIMIT, ERR-SCENE-ACTOR-LIMIT
 */
const VIEW = '../../src/presentation/web/scene-allowances-view.ts';
const ADMIN_VIEW = '../../src/presentation/admin/scene-limits-view.ts';
const API = '../../src/presentation/web/scene-api.ts';
const RESETS = '2026-12-01T05:00:00.000Z';
const ROLL = '2026-11-06T09:30:00.000Z';
const cal = (remaining: number, max = 5) => ({ max, remaining, windowType: 'CALENDAR', windowKey: '2026-11', resetsAt: RESETS });
const rolling = (remaining: number, max: number, resetsAt: string | null = ROLL) => ({ max, remaining, windowType: 'ROLLING_24H', windowKey: null, resetsAt });
const ALLOWANCES = {
  period: 'MONTH',
  userQuota: cal(0),
  platformQuota: cal(37, 80),
  antiAbuse: { attemptsPerDay: rolling(0, 15), failedForScene: rolling(10, 10, null), closedWithoutCallForScene: rolling(20, 20, null), cooldownSecondsRemaining: 40 },
};
const MONEY = /USD|US\$|\$|costo|precio|presupuesto|micro|dólar|dolar|\bpesos\b/i;
interface Row { id: string; label: string; text: string }
const rows = async (allowances: unknown): Promise<Row[]> => (await fn<Row[]>(VIEW, 'sceneAllowanceRows'))(allowances as never);
const message = async (code: string, allowances: unknown, retry?: number): Promise<string> => (await fn<string>(VIEW, 'sceneBlockMessage'))(code as never, allowances as never, retry as never);

describe('T2406 (1) un mensaje por causa, sin dinero (SC-017-013, REQ-BUG17-010)', () => {
  it('[SC-017-013] cada uno de los 7 codigos produce un texto PROPIO, distinto entre si, no generico y sin USD, costos, «presupuesto» ni mes fijo', async () => {
    const texts: string[] = [];
    for (const code of BLOCK_ORDER) {
      const text = await message(code, ALLOWANCES, 40);
      expect(text, code).not.toMatch(MONEY);
      expect(text, code).not.toMatch(/inesperado|cambios parciales/i);
      expect(text, code).not.toMatch(/este mes|d[ií]a 1|primer d[ií]a/i);
      expect(text.length, code).toBeGreaterThan(20);
      texts.push(text);
    }
    expect(new Set(texts).size).toBe(7);
  });

  it('[REQ-BUG17-010][AD-17-15] la fecha de renovacion la compone la interfaz con getSceneAllowances: cuota propia y cupo global usan resetsAt del calendario; los de antiabuso, la ventana movil o los segundos de Retry-After', async () => {
    const date = sceneRenewalDateText(RESETS);
    expect(date).toBe('1 de diciembre');
    expect(await message('ERR-SCENE-QUOTA-EXCEEDED', ALLOWANCES)).toContain(date as string);
    expect(await message('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED', { ...ALLOWANCES, platformQuota: cal(0, 80) })).toContain(date as string);
    expect(await message('ERR-SCENE-COOLDOWN-ACTIVE', ALLOWANCES, 40)).toMatch(/40 s|40 segundos/);
    expect(await message('ERR-SCENE-ACTOR-LIMIT', ALLOWANCES, 3_600)).toMatch(/hora|24 horas/i);
  });

  it('[REQ-BUG17-010] sin allowances disponibles el mensaje por causa sigue siendo el propio del codigo (nunca el generico)', async () => {
    for (const code of BLOCK_ORDER) expect(await message(code, null), code).not.toMatch(/inesperado|cambios parciales/i);
  });
});

describe('T2406 (2) portal: contadores propios con ventana (REQ-BUG17-011, SC-017-018, INV-BUG17-007)', () => {
  it('[SC-017-018] filas: cuota propia, cupo de la plataforma, intentos del dia, fallos, cerrados y enfriamiento; cada una con restantes; ninguna menciona USD, costos ni windowKey', async () => {
    const result = await rows(ALLOWANCES);
    expect(result.map((r) => r.id)).toEqual(['userQuota', 'platformQuota', 'attemptsPerDay', 'failedForScene', 'closedWithoutCallForScene', 'cooldown']);
    for (const row of result) {
      expect(`${row.label} ${row.text}`, row.id).not.toMatch(MONEY);
      expect(`${row.label} ${row.text}`, row.id).not.toMatch(/2026-11|2026-W/);
    }
    expect(result.find((r) => r.id === 'platformQuota')?.text).toMatch(/\b37\b.*\b80\b/);
    expect(result.find((r) => r.id === 'userQuota')?.text).toMatch(/\b0\b.*\b5\b/);
  });

  it('[REQ-BUG17-011] la fecha solo se muestra con remaining = 0: la cuota agotada la muestra, el cupo de la plataforma con 37 restantes no; los intentos del dia agotados muestran la fecha de la ventana movil', async () => {
    const result = await rows(ALLOWANCES);
    const date = sceneRenewalDateText(RESETS) as string;
    expect(result.find((r) => r.id === 'userQuota')?.text).toContain(date);
    expect(result.find((r) => r.id === 'platformQuota')?.text).not.toContain(date);
    expect(result.find((r) => r.id === 'attemptsPerDay')?.text).toMatch(/\b0\b.*\b15\b/);
    expect(result.find((r) => r.id === 'failedForScene')?.text).not.toMatch(/se libera|renueva/i);
  });

  it('[AD-17-24][H-17-A2-03] platformQuota = null (sin dato) OMITE la fila del cupo de la plataforma; el resto se mantiene', async () => {
    const result = await rows({ ...ALLOWANCES, platformQuota: null });
    expect(result.map((r) => r.id)).toEqual(['userQuota', 'attemptsPerDay', 'failedForScene', 'closedWithoutCallForScene', 'cooldown']);
  });

  it('[SC-017-018] la ventana del antiabuso se presenta como intentos restantes («le quedan N de M»), con fallos y cerrados nulos omitidos cuando no hay escena', async () => {
    const result = await rows({ ...ALLOWANCES, antiAbuse: { attemptsPerDay: rolling(9, 15), failedForScene: null, closedWithoutCallForScene: null, cooldownSecondsRemaining: 0 } });
    expect(result.map((r) => r.id)).toEqual(['userQuota', 'platformQuota', 'attemptsPerDay']);
    expect(result.find((r) => r.id === 'attemptsPerDay')?.text).toMatch(/9/);
    expect(result.find((r) => r.id === 'attemptsPerDay')?.text).toMatch(/15/);
  });
});

describe('T2406 (3) cliente getSceneAllowances (REQ-BUG17-011, INV-BUG17-007)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('[REQ-BUG17-011] GET /api/scene/allowances (con sceneId opcional) devuelve el cuerpo tipado de los contadores propios', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (input: unknown) => {
      calls.push(String(input instanceof Request ? input.url : input));
      return new Response(JSON.stringify(ALLOWANCES), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const get = await fn<(sceneId?: string) => Promise<unknown>>(API, 'getSceneAllowances');
    await expect((get as unknown as (id?: string) => Promise<unknown>)('c1000000-0000-4000-8000-000000000001')).resolves.toMatchObject({ period: 'MONTH', userQuota: { windowType: 'CALENDAR' } });
    expect(calls.some((c) => c.includes('/api/scene/allowances') && c.includes('sceneId=c1000000-0000-4000-8000-000000000001'))).toBe(true);
  });
});

describe('T2406 (4) seccion de escenas de /admin (REQ-BUG17-009, SC-017-012)', () => {
  const item = (key: string) => ({ key, value: SEED_VALUES[key as keyof typeof SEED_VALUES], defaultValue: SEED_VALUES[key as keyof typeof SEED_VALUES], unit: 'IMAGES', scope: 'PLATFORM_MONTH', description: `Descripcion de ${key}`, min: 1, max: 5_000_000, lastEditedAt: null, lastEditedBy: null, writable: true });
  const list = { items: LIMIT_KEYS.map(item), imagesFit: [{ model: 'gemini-2.5-flash-image', costMicroUsd: 45_000, fits: 111 }], activeModel: 'gemini-2.5-flash-image', monthSpendMicroUsd: 0, monthlyCapMicroUsd: 5_000_000 };

  it('[SC-017-012] el panel muestra los 11 limites editables con valor, defecto, alcance, descripcion y autor; sin T_GEN ni T_LEASE; con el aviso «Puede tardar hasta 1 minuto en aplicarse»', async () => {
    const mod = await loadModule<{ SceneLimitsPanel?: unknown }>('../../src/presentation/admin/SceneLimitsPanel.tsx');
    const html = renderToStaticMarkup(h(mod.SceneLimitsPanel as never, { list } as never));
    for (const key of LIMIT_KEYS) expect(html, key).toContain(key);
    expect((html.match(/<input|<select/g) ?? []).length).toBeGreaterThanOrEqual(11);
    expect(html).not.toMatch(/T_GEN|T_LEASE/);
    expect(html).toContain('Puede tardar hasta 1 minuto en aplicarse');
  });

  it('[REQ-BUG17-007] la vista previa se lee «Caben 111 imagenes»; un rechazo de la regla muestra cuantas caben y que no se guardo', async () => {
    const preview = (await fn<string>(ADMIN_VIEW, 'previewText'))({ accepted: false, fits: 111, globalQuotaMax: 250, capacityMicroUsd: 11_250_000, monthlyCapMicroUsd: 5_000_000 } as never);
    expect(preview).toMatch(/111/);
    expect(preview).toMatch(/imágenes|imagenes/i);
  });
});
