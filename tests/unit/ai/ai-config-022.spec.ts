/**
 * T3269/T3275 (022): seleccion del driver del asistente por entorno. `ARGOS_AI_DRIVER` vale `fake` por defecto; `real` NO arranca mientras `AI_REAL_DRIVER_ACTIVATED` sea `false` (activacion solo con el
 * acta de Neo, T3275). La composicion con `fake` nunca toca la red ni exige proyecto; la `real` (solo con la activacion forzada de la prueba) exige proyecto y lee modelo y tarifa de las filas.
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-11, INV-022-005
 */
import { describe, expect, it, vi } from 'vitest';
import { AI_REAL_DRIVER_ACTIVATED, loadAiConfig, loadLocalAiAccessToken } from '../../../src/infrastructure/config/ai-config.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { FakeEmbedding } from '../../../src/infrastructure/adapters/fake-embedding.adapter.ts';
import { VertexAiAssistant } from '../../../src/infrastructure/adapters/vertex-ai-assistant.adapter.ts';
import { VertexEmbedding } from '../../../src/infrastructure/adapters/vertex-embedding.adapter.ts';
import { composeAiServices } from '../../../src/infrastructure/http/ai-composition.ts';
import { interpretAiParameters } from '../../../src/domain/ai/ai-parameters.ts';
import { ADMIN_PARAMETER_CATALOG } from '../../../src/domain/platform/admin-parameter-catalog.ts';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';

const rows = (r: Record<string, string>) => ({ findValue: async (key: string): Promise<string | null> => r[key] ?? null });

describe('T3269 configuracion del driver de IA [REQ-IAD22-008, D22-11]', () => {
  it('la activacion del driver real esta en true (orden de Neo 2026-12-08), pero el defecto sigue siendo fake', () => {
    expect(AI_REAL_DRIVER_ACTIVATED).toBe(true);
    expect(loadAiConfig({}).driver).toBe('fake');
  });
  it('NODE_ENV=production sin ARGOS_AI_DRIVER explicito NO usa el driver real (ni con ARGOS_AI_PROJECT_ID ni con token local)', () => {
    for (const env of [{ NODE_ENV: 'production' }, { NODE_ENV: 'production', ARGOS_AI_PROJECT_ID: 'argos-proj-123' }, { NODE_ENV: 'production', ARGOS_AI_PROJECT_ID: 'argos-proj-123', ARGOS_AI_LOCAL_ACCESS_TOKEN: 'ya29.token-de-prueba-solo-local' }]) {
      const fake = composeAiServices(loadAiConfig(env), rows({}), () => 0, loadLocalAiAccessToken(env));
      expect(fake.assistant, JSON.stringify(Object.keys(env))).toBeInstanceOf(FakeAiAssistant);
      expect(fake.realDriver).toBe(false);
    }
    expect(loadAiConfig({ NODE_ENV: 'production', ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'argos-proj-123' }).driver).toBe('real');
  });
  it('los interruptores del asistente nacen en false (catalogo y lectura sin filas)', () => {
    expect(ADMIN_PARAMETER_CATALOG['ai.owner.enabled']?.defaultValue).toBe('false');
    expect(ADMIN_PARAMETER_CATALOG['ai.vet.enabled']?.defaultValue).toBe('false');
    const params = interpretAiParameters(() => null);
    expect([params.enabled, params.vetEnabled]).toEqual([false, false]);
  });
  it('sin variables: driver fake, plazo 20 s', () => {
    expect(loadAiConfig({})).toEqual({ driver: 'fake', projectId: null, timeoutSeconds: 20 });
  });
  it('real con la activacion en false (forzada): no arranca', () => {
    expect(() => loadAiConfig({ ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'argos-proj-123' }, false)).toThrow(/ARGOS_AI_DRIVER=real no arranca/);
  });
  it.each([
    [{ ARGOS_AI_DRIVER: 'real' }],
    [{ ARGOS_AI_DRIVER: 'otro' }],
    [{ ARGOS_AI_DRIVER: 'fake', ARGOS_AI_TIMEOUT_SECONDS: '0' }],
    [{ ARGOS_AI_DRIVER: 'fake', ARGOS_AI_TIMEOUT_SECONDS: '999' }],
  ])('configuracion rechazada sin eco de los valores: %j', (env) => {
    expect(() => loadAiConfig(env)).toThrow(/ARGOS_AI_/);
    try { loadAiConfig(env); } catch (e) { expect(String(e)).not.toContain('argos-proj-123'); }
  });
  it('real con la activacion habilitada: exige proyecto de forma valida', () => {
    expect(loadAiConfig({ ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'argos-proj-123', ARGOS_AI_TIMEOUT_SECONDS: '30' }, true)).toEqual({ driver: 'real', projectId: 'argos-proj-123', timeoutSeconds: 30 });
    expect(() => loadAiConfig({ ARGOS_AI_DRIVER: 'real' }, true)).toThrow(/ARGOS_AI_PROJECT_ID/);
    expect(() => loadAiConfig({ ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'x/../y' }, true)).toThrow(/ARGOS_AI_PROJECT_ID/);
  });
  it('composicion fake: puerto fake, realDriver=false y version de aviso vigente; la real: adaptador Vertex y realDriver=true', () => {
    const fake = composeAiServices({ driver: 'fake', projectId: null, timeoutSeconds: 20 }, rows({}));
    expect(fake.assistant).toBeInstanceOf(FakeAiAssistant);
    expect([fake.realDriver, fake.noticeVersion, fake.timeoutSeconds]).toEqual([false, AI_NOTICE_VERSION, 20]);
    const real = composeAiServices({ driver: 'real', projectId: 'argos-proj-123', timeoutSeconds: 30 }, rows({ 'ai.model': 'gemini-test-1' }));
    expect(real.assistant).toBeInstanceOf(VertexAiAssistant);
    expect(real.realDriver).toBe(true);
  });
  it('[#34] composicion real: embeddings REALES (Vertex :predict) sin marca local; el fake trae los simulados', () => {
    const real = composeAiServices({ driver: 'real', projectId: 'argos-proj-123', timeoutSeconds: 30 }, rows({ 'ai.model': 'gemini-test-1' }));
    expect(real.embedding).toBeInstanceOf(VertexEmbedding);
    expect(real.embeddingLocal).toBe(false);
    const fake = composeAiServices({ driver: 'fake', projectId: null, timeoutSeconds: 20 }, rows({}));
    expect(fake.embedding).toBeInstanceOf(FakeEmbedding);
    expect(fake.embeddingLocal).toBeUndefined();
  });
});

describe('respaldo de desarrollo ARGOS_AI_LOCAL_ACCESS_TOKEN [orden de Neo 2026-12-08]', () => {
  const TOKEN = 'ya29.token-de-prueba-solo-local';
  it('solo si NODE_ENV no es production; en produccion se ignora aunque este definido', () => {
    expect(loadLocalAiAccessToken({ ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBe(TOKEN);
    expect(loadLocalAiAccessToken({ NODE_ENV: 'development', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBe(TOKEN);
    expect(loadLocalAiAccessToken({ NODE_ENV: 'test', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBe(TOKEN);
    expect(loadLocalAiAccessToken({ NODE_ENV: 'production', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBeNull();
    expect(loadLocalAiAccessToken({})).toBeNull();
  });
  it('valor invalido (corto, con espacios, vacio, no imprimible) se descarta sin eco', () => {
    for (const bad of ['', 'corto', 'con espacios dentro del token', 'tab\tdentro-del-token', 'x'.repeat(4097), 'ñandú-token-no-ascii']) expect(loadLocalAiAccessToken({ ARGOS_AI_LOCAL_ACCESS_TOKEN: bad }), JSON.stringify(bad)).toBeNull();
  });
  it('nunca entra en AiConfig, en la composicion serializada ni en mensajes de error', () => {
    const env = { ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'argos-proj-123', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN };
    expect(JSON.stringify(loadAiConfig(env, true))).not.toContain(TOKEN);
    expect(() => loadAiConfig({ ...env, ARGOS_AI_DRIVER: 'otro' }, true)).toThrow(/ARGOS_AI_DRIVER/);
    try { loadAiConfig({ ...env, ARGOS_AI_DRIVER: 'otro' }, true); } catch (e) { expect(String(e)).not.toContain(TOKEN); }
    const real = composeAiServices({ driver: 'real', projectId: 'argos-proj-123', timeoutSeconds: 30 }, rows({ 'ai.model': 'gemini-test-1' }), () => 0, TOKEN);
    expect(real.assistant).toBeInstanceOf(VertexAiAssistant);
    expect(JSON.stringify(real)).not.toContain(TOKEN);
  });
  it('[orden de Neo 2026-12-09] la composicion real llama a global (host sin prefijo) con el token local y el token no sale en logs, resultado ni errores, ni con fallo del proveedor', async () => {
    const seen: Array<{ url: string; auth: string }> = [];
    const spies = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'info')].map((s) => s.mockImplementation(() => undefined));
    for (const status of [200, 404]) {
      vi.stubGlobal('fetch', (async (url: string, init?: RequestInit) => {
        seen.push({ url: String(url), auth: String((init?.headers as Record<string, string>)['authorization']) });
        return status === 200 ? new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'hola' }] } }] }), { status }) : new Response(`<html>404 ${TOKEN}</html>`, { status });
      }) as typeof fetch);
      const real = composeAiServices({ driver: 'real', projectId: 'argos-av-2026', timeoutSeconds: 5 }, rows({ 'ai.model': 'gemini-3.1-flash-lite' }), () => 0, TOKEN);
      const r = await real.assistant.complete({ system: 's', user: 'u', maxOutputTokens: 16, signal: new AbortController().signal });
      expect(JSON.stringify(r)).not.toContain(TOKEN);
    }
    expect(seen[0]!.url).toBe('https://aiplatform.googleapis.com/v1/projects/argos-av-2026/locations/global/publishers/google/models/gemini-3.1-flash-lite:generateContent');
    expect(seen.every((x) => x.auth === `Bearer ${TOKEN}`)).toBe(true);
    for (const spy of spies) expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
});
