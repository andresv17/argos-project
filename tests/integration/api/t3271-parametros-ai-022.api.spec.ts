import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { parameterKit } from '../../fixtures/parameters-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3271 (022, Bloque E, #27): `PUT /api/admin/parameters/ai.*` (enmienda admin 1.8.0, aprobada por Neo). Las 9 claves se listan y se escriben con `If-Match`; `ai.monthly_usd_cap` es USD entero;
 * activar `ai.owner.enabled` con el driver REAL sin `ai.model` o sin `ai.monthly_usd_cap` fijados es 422 sin escribir (decision 4); con el driver `fake` se permite. Efecto inmediato en el portal.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005, INV-CFG9-003
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
const NOW = '2026-12-07T12:00:00.000Z';
interface View { key: string; value: string; default: string; source: string; writable: boolean; etag: string; constraints: Record<string, unknown> }

async function boot(realDriver: boolean) {
  const kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
  const params = parameterKit();
  const a = await createApi(undefined, { admin: kit.admin, platformParameters: params.port, ai: { assistant: new FakeAiAssistant({}), realDriver, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  api = a;
  params.bind(a);
  a.clock.setClock(NOW.slice(0, 10), NOW);
  const { cookie } = await adminLogin(a);
  return { a, cookie: cookie! };
}
type Boot = Awaited<ReturnType<typeof boot>>;
const items = async (b: Boot): Promise<View[]> => ((await b.a.call('GET', '/api/admin/parameters', { cookie: b.cookie, contract: false })).json as { items: View[] }).items;
const put = async (b: Boot, key: string, value: string): Promise<ApiResponse> => {
  const view = (await items(b)).find((i) => i.key === key)!;
  return b.a.call('PUT', `/api/admin/parameters/${encodeURIComponent(key)}`, { cookie: b.cookie, csrf: true, contract: false, body: { value }, headers: { 'if-match': view.etag } });
};
const stored = (b: Boot, key: string): string | undefined => (b.a.db.prepare('SELECT value FROM platform_parameters WHERE key = ?').get(key) as { value: string } | undefined)?.value;

describe('T3271 /api/admin/parameters: claves ai.*', () => {
  it('[REQ-CFG9-001] el listado incluye las 9 claves ai.* (mas el cupo mensual de 023) con defectos del codigo: interruptor apagado, modelo, tope y tarifas con el defecto de Neo', async () => {
    const b = await boot(false);
    const list = await items(b);
    const ai = list.filter((i) => i.key.startsWith('ai.') && !i.key.startsWith('ai.vet.') && !i.key.endsWith('.system_prompt') && !i.key.startsWith('ai.owner.history_') && i.key !== 'ai.owner.monthly_quota' && i.key !== 'ai.global_monthly_quota_max' && i.key !== 'ai.owner.period_quota_max');
    expect(ai).toHaveLength(10); // 023 (T3615): +ai.global_quota_period; ai.global_daily_cap se retira
    const by = (k: string) => ai.find((i) => i.key === k)!;
    expect(by('ai.owner.enabled')).toMatchObject({ value: 'false', default: 'false', source: 'DEFAULT', writable: true });
    expect(by('ai.owner.daily_quota')).toMatchObject({ value: '20' });
    expect(by('ai.global_quota_max')).toMatchObject({ value: '150' });
    expect(by('ai.global_quota_period')).toMatchObject({ value: 'DAY', default: 'DAY' });
    expect(by('ai.model')).toMatchObject({ value: 'gemini-3.1-flash-lite', source: 'DEFAULT' });
    expect(by('ai.embedding_model')).toMatchObject({ value: 'text-multilingual-embedding-002', source: 'DEFAULT' });
    expect(by('ai.monthly_usd_cap')).toMatchObject({ value: '5', source: 'DEFAULT', constraints: { min: 1, max: 100000 } });
    expect(by('ai.cost_input_micro_usd_per_mtok')).toMatchObject({ value: '250000', writable: true });
    expect(by('ai.cost_output_micro_usd_per_mtok')).toMatchObject({ value: '1500000', writable: true });
  });

  it('[REQ-IAD22-004] escribe cupos y tarifas validos; valores fuera de rango o no canonicos son 422 sin escribir', async () => {
    const b = await boot(false);
    expect((await put(b, 'ai.owner.daily_quota', '30')).status).toBe(200);
    expect(stored(b, 'ai.owner.daily_quota')).toBe('30');
    expect((await put(b, 'ai.cost_output_micro_usd_per_mtok', '400000')).status).toBe(200);
    for (const [key, bad] of [['ai.owner.daily_quota', '0'], ['ai.owner.daily_quota', '1001'], ['ai.monthly_usd_cap', '2.5'], ['ai.monthly_usd_cap', '0'], ['ai.model', 'gemini-..x'], ['ai.usd_alert_threshold', '101']] as const) {
      const r = await put(b, key, bad);
      expect([key, bad, r.status]).toEqual([key, bad, 422]);
    }
    expect(stored(b, 'ai.monthly_usd_cap')).toBeUndefined();
  });

  it('[INV-022-005] con el driver FAKE se puede encender el interruptor sin modelo ni tope (200)', async () => {
    const b = await boot(false);
    expect((await put(b, 'ai.owner.enabled', 'true')).status).toBe(200);
    expect(stored(b, 'ai.owner.enabled')).toBe('true');
  });

  it('[decision 4] con driver REAL y los defectos de Neo (modelo, tope 5 USD, tarifas > 0) el encendido es 200; con tarifa en 0 (escrita) es 422 sin escribir', async () => {
    const b = await boot(true);
    // Fila ausente = defecto fijado por Neo (2026-12-09): el defecto cuenta como valor fijado.
    expect((await put(b, 'ai.cost_input_micro_usd_per_mtok', '0')).status).toBe(200);
    // M-2 (oracle E servidor): con una tarifa en 0 el costo estimado seria 0 y el tope USD nunca cortaria: 422 sin escribir.
    const blocked = await put(b, 'ai.owner.enabled', 'true');
    expect(blocked.status).toBe(422);
    expect(stored(b, 'ai.owner.enabled')).toBeUndefined();
    expect(JSON.stringify(blocked.json)).toContain('tarifas');
    expect((await put(b, 'ai.cost_input_micro_usd_per_mtok', '100000')).status).toBe(200);
    expect((await put(b, 'ai.owner.enabled', 'true')).status).toBe(200);
    expect(stored(b, 'ai.owner.enabled')).toBe('true');
    // Apagar siempre se permite.
    expect((await put(b, 'ai.owner.enabled', 'false')).status).toBe(200);
  });

  it('[M-2] cada tarifa en 0 por separado bloquea el encendido con driver REAL; con driver fake no se exige ninguna tarifa', async () => {
    const real = await boot(true);
    await put(real, 'ai.cost_output_micro_usd_per_mtok', '0');
    expect((await put(real, 'ai.owner.enabled', 'true')).status).toBe(422);
    expect(stored(real, 'ai.owner.enabled')).toBeUndefined();
    await real.a.close();
    const fake = await boot(false);
    await put(fake, 'ai.cost_output_micro_usd_per_mtok', '0');
    expect((await put(fake, 'ai.owner.enabled', 'true')).status).toBe(200);
    expect(stored(fake, 'ai.owner.enabled')).toBe('true');
  });

  it('[M-2/MEDIA-1] con driver REAL y enabled=true, bajar tarifa a 0 o dejar modelo/tope vacio o 0 es 422 sin escribir; con fake sigue permitido y apagar siempre se permite', async () => {
    const real = await boot(true);
    await put(real, 'ai.model', 'gemini-3.1-flash-lite');
    await put(real, 'ai.monthly_usd_cap', '25');
    await put(real, 'ai.cost_input_micro_usd_per_mtok', '100000');
    await put(real, 'ai.cost_output_micro_usd_per_mtok', '400000');
    expect((await put(real, 'ai.owner.enabled', 'true')).status).toBe(200);
    for (const key of ['ai.cost_input_micro_usd_per_mtok', 'ai.cost_output_micro_usd_per_mtok']) {
      expect([key, (await put(real, key, '0')).status]).toEqual([key, 422]);
    }
    expect(stored(real, 'ai.cost_input_micro_usd_per_mtok')).toBe('100000');
    expect(stored(real, 'ai.cost_output_micro_usd_per_mtok')).toBe('400000');
    for (const [key, bad] of [['ai.model', ''], ['ai.monthly_usd_cap', ''], ['ai.monthly_usd_cap', '0']] as const) {
      expect([key, bad, (await put(real, key, bad)).status]).toEqual([key, bad, 422]);
    }
    expect(stored(real, 'ai.model')).toBe('gemini-3.1-flash-lite');
    expect(stored(real, 'ai.monthly_usd_cap')).toBe('25');
    // Subir una tarifa sigue permitido; apagar siempre se permite y, apagado, se puede bajar a 0.
    expect((await put(real, 'ai.cost_input_micro_usd_per_mtok', '200000')).status).toBe(200);
    expect((await put(real, 'ai.owner.enabled', 'false')).status).toBe(200);
    expect((await put(real, 'ai.cost_input_micro_usd_per_mtok', '0')).status).toBe(200);
    await real.a.close();
    const fake = await boot(false);
    expect((await put(fake, 'ai.owner.enabled', 'true')).status).toBe(200);
    expect((await put(fake, 'ai.cost_input_micro_usd_per_mtok', '0')).status).toBe(200);
    expect((await put(fake, 'ai.cost_output_micro_usd_per_mtok', '0')).status).toBe(200);
  });

  it('[REQ-IAD22-005] efecto inmediato: tras encender, GET /api/assistant/status del portal responde enabled=true', async () => {
    const b = await boot(false);
    await put(b, 'ai.owner.enabled', 'true');
    const user = await b.a.login('andres');
    const status = await b.a.call('GET', '/api/assistant/status', { cookie: user, contract: false });
    expect((status.json as { enabled: boolean }).enabled).toBe(true);
  });
});
