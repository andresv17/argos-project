import { describe, expect, it } from 'vitest';
import { loadAppConfigActivated } from '../../fixtures/scene-config-fixtures.ts';
import { InProcessSceneDispatcher } from '../../../src/infrastructure/adapters/in-process-scene-dispatcher.adapter.ts';
import { selectSceneDispatcher } from '../../../src/infrastructure/http/scene-composition.ts';
import { loadLocalAiAccessToken } from '../../../src/infrastructure/config/ai-config.ts';

/** 022/006 (orden de Neo 2026-12-09): respaldo de token local de Vertex universal (Asistente y Escenas); solo desarrollo, nunca produccion. */
const TOKEN = 'ya29.token-falso-de-desarrollo-1234567890';
const LOCAL_REAL = { NODE_ENV: 'test', ARGOS_SCENE_DRIVER: 'real', ARGOS_SCENE_PROJECT_ID: 'argos-av-2026', ARGOS_SCENE_MODEL: 'gemini-2.5-flash-image', ARGOS_SCENE_LOCATION: 'us-central1' };

describe('despacho local de Escenas con driver real (sin Cloud Tasks ni Cloud Run)', () => {
  it('local con real y sin cuenta/URL de Cloud Tasks: con localInProcessDispatch despacha en proceso; sin la opcion sigue fallando cerrado', () => {
    const config = loadAppConfigActivated(LOCAL_REAL);
    expect(config.scene.driver).toBe('real');
    expect(selectSceneDispatcher(config.scene, { run: async () => 'NOOP', localInProcessDispatch: true }) instanceof InProcessSceneDispatcher).toBe(true);
    expect(() => selectSceneDispatcher(config.scene, { run: async () => 'NOOP' })).toThrow('Cloud Tasks incompleta');
  });
  it('el token local no se entrega en produccion', () => {
    expect(loadLocalAiAccessToken({ NODE_ENV: 'production', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBeNull();
    expect(loadLocalAiAccessToken({ NODE_ENV: 'development', ARGOS_AI_LOCAL_ACCESS_TOKEN: TOKEN })).toBe(TOKEN);
  });
});
