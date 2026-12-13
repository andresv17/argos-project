import { afterEach, describe, expect, it } from 'vitest';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { ADMIN_EMAIL, ADMIN_EMAIL_2, adminKit, adminLogin } from '../../fixtures/admin-fixtures.ts';
import { parameterKit } from '../../fixtures/parameters-fixtures.ts';
import { createApi, type Api, type ApiResponse } from './api-harness.ts';

/**
 * T3533 (023, Bloque B, #163; admin-parameters 1.14.0 APPROVED, D23-09 A): la clave `ai.owner.monthly_quota` se lista (defecto 200, entero 0..100000) y se escribe con `If-Match`;
 * valores fuera de rango o no canonicos son 422 sin escribir (INV-CFG9-003: fila ilegible = defecto).
 *
 * @implements REQ-CUP23-001
 */
let api: Api | null = null;
afterEach(async () => {
  await api?.close();
  api = null;
});
interface View { key: string; value: string; default: string; source: string; writable: boolean; etag: string; constraints: Record<string, unknown> }

async function boot() {
  const kit = adminKit([ADMIN_EMAIL, ADMIN_EMAIL_2]);
  const params = parameterKit();
  const a = await createApi(undefined, { admin: kit.admin, platformParameters: params.port, ai: { assistant: new FakeAiAssistant({}), realDriver: false, noticeVersion: AI_NOTICE_VERSION, timeoutSeconds: 5 } });
  api = a;
  params.bind(a);
  a.clock.setClock('2026-12-10', '2026-12-10T12:00:00.000Z');
  const { cookie } = await adminLogin(a);
  return { a, cookie: cookie! };
}
type Boot = Awaited<ReturnType<typeof boot>>;
const items = async (b: Boot): Promise<View[]> => ((await b.a.call('GET', '/api/admin/parameters', { cookie: b.cookie, contract: false })).json as { items: View[] }).items;
const put = async (b: Boot, value: string): Promise<ApiResponse> => {
  const view = (await items(b)).find((i) => i.key === 'ai.owner.monthly_quota')!;
  return b.a.call('PUT', '/api/admin/parameters/ai.owner.monthly_quota', { cookie: b.cookie, csrf: true, contract: false, body: { value }, headers: { 'if-match': view.etag } });
};
const stored = (b: Boot): string | undefined => (b.a.db.prepare('SELECT value FROM platform_parameters WHERE key = ?').get('ai.owner.monthly_quota') as { value: string } | undefined)?.value;

describe('T3533 ai.owner.monthly_quota en /api/admin/parameters [REQ-CUP23-001]', () => {
  it('el listado la trae con defecto 200, entero 0..100000, escribible, dentro del catalogo', async () => {
    const b = await boot();
    const list = await items(b);
    const quota = list.find((i) => i.key === 'ai.owner.monthly_quota')!; // ya no es la ultima: 023 anade despues las claves de correo/invitaciones (T3630, T3772, T3810)
    expect(quota).toBeDefined();
    expect(quota).toMatchObject({ value: '200', default: '200', source: 'DEFAULT', writable: true, constraints: { min: 0, max: 100000 } });
  });

  it('escribe valores validos (incluido 0 y el maximo) y los lee de vuelta', async () => {
    const b = await boot();
    for (const v of ['150', '0', '100000']) {
      expect((await put(b, v)).status).toBe(200);
      expect(stored(b)).toBe(v);
      expect((await items(b)).find((i) => i.key === 'ai.owner.monthly_quota')).toMatchObject({ value: v, source: 'DATABASE' });
    }
  });

  it.each(['-1', '100001', '2.5', '05', ' 5', 'abc', ''])('rechaza %j con 422 sin escribir', async (bad) => {
    const b = await boot();
    expect((await put(b, bad)).status).toBe(422);
    expect(stored(b)).toBeUndefined();
  });
});
