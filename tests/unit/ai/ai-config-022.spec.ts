/**
 * T3269/T3275 (022): seleccion del driver del asistente por entorno. `ARGOS_AI_DRIVER` vale `fake` por defecto; `real` NO arranca mientras `AI_REAL_DRIVER_ACTIVATED` sea `false` (activacion solo con el
 * acta de Neo, T3275). La composicion con `fake` nunca toca la red ni exige proyecto; la `real` (solo con la activacion forzada de la prueba) exige proyecto y lee modelo y tarifa de las filas.
 *
 * @implements REQ-IAD22-008, NFR-022-006, D22-11, INV-022-005
 */
import { describe, expect, it } from 'vitest';
import { AI_REAL_DRIVER_ACTIVATED, loadAiConfig } from '../../../src/infrastructure/config/ai-config.ts';
import { FakeAiAssistant } from '../../../src/infrastructure/adapters/fake-ai-assistant.adapter.ts';
import { VertexAiAssistant } from '../../../src/infrastructure/adapters/vertex-ai-assistant.adapter.ts';
import { composeAiServices } from '../../../src/infrastructure/http/ai-composition.ts';
import { AI_NOTICE_VERSION } from '../../../src/domain/ai/ai-notice.ts';

const rows = (r: Record<string, string>) => ({ findValue: async (key: string): Promise<string | null> => r[key] ?? null });

describe('T3269 configuracion del driver de IA [REQ-IAD22-008, D22-11]', () => {
  it('la activacion del driver real esta en false (T3275 bloqueada: acta de Neo y revision juridica pendientes)', () => {
    expect(AI_REAL_DRIVER_ACTIVATED).toBe(false);
  });
  it('sin variables: driver fake, plazo 20 s', () => {
    expect(loadAiConfig({})).toEqual({ driver: 'fake', projectId: null, timeoutSeconds: 20 });
  });
  it.each([
    [{ ARGOS_AI_DRIVER: 'real', ARGOS_AI_PROJECT_ID: 'argos-proj-123' }],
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
});
