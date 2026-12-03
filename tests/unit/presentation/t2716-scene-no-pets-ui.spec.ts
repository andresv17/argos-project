/**
 * T2716 (020, Bloque A): «Para qué sirve la escena» incluye la sugerencia literal de cargar fotos y, sin mascotas (`blockedReason = NO_PETS`), el boton de generar queda deshabilitado con motivo visible.
 *
 * @implements REQ-UXM20-005, REQ-UXM20-006
 */
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SceneBlockView, type SceneBlockViewProps } from '../../../src/presentation/web/components/SceneBlock.tsx';
import { SCENE_NO_PETS_TEXT, SCENE_PETS_SUGGESTION, sceneGenerateState, sceneProblemMessage } from '../../../src/presentation/web/scene-view.ts';
import { HOUSEHOLD_ID, sceneView, sceneViewSinImagen } from './escena-fixtures.ts';

const noop = (): void => undefined;
const noPets = (): ReturnType<typeof sceneViewSinImagen> =>
  sceneViewSinImagen({ pets: { shown: 0, total: 0, maxPets: 8 }, pending: 0, actions: { canUpdate: false, canRegenerate: false, canUploadHouseholdPhoto: true, blockedReason: 'NO_PETS', retryAfterSeconds: null } });
const props = (view: ReturnType<typeof sceneView>): SceneBlockViewProps => ({ idPrefix: 'escena-h1', scope: { kind: 'HOUSEHOLD', householdId: HOUSEHOLD_ID }, view, status: 'READY', error: null, busy: false, onRegenerate: noop });

describe('T2716 sugerencia de fotos y bloqueo sin mascotas [REQ-UXM20-005]', () => {
  it('[REQ-UXM20-005] el texto literal de la sugerencia', () => {
    expect(SCENE_PETS_SUGGESTION).toBe('Te sugerimos cargar las fotos de tus mascotas antes de generarla.');
  });
  it('[REQ-UXM20-005] «Para qué sirve la escena» la muestra, una sola vez, con y sin mascotas', () => {
    for (const view of [sceneView(), noPets()]) {
      const html = renderToStaticMarkup(h(SceneBlockView, props(view)));
      const purpose = html.slice(html.indexOf('Para qué sirve la escena'), html.indexOf('id="escena-h1-title"'));
      expect(purpose).toContain(SCENE_PETS_SUGGESTION);
      expect(html.split(SCENE_PETS_SUGGESTION).length - 1).toBe(1);
    }
  });
  it('[REQ-UXM20-005] sin mascotas: generar deshabilitado con motivo claro (no el generico «no se puede crear ahora»)', () => {
    const state = sceneGenerateState(noPets());
    expect(state).toMatchObject({ disabled: true, reason: SCENE_NO_PETS_TEXT });
    expect(state.reason).not.toBe('La imagen no se puede crear ahora.');
    const html = renderToStaticMarkup(h(SceneBlockView, props(noPets())));
    expect(html).toContain(SCENE_NO_PETS_TEXT);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Crear imagen/);
  });
  it('[REQ-UXM20-006] NO_PETS manda sobre CONSENT_REQUIRED en la UI y el 409 ERR-SCENE-NO-PETS tiene su texto', () => {
    const both = sceneViewSinImagen({ consent: { required: true, noticeVersion: '3', providerId: 'p', householdPhotoGranted: false, petPhotosGranted: false }, actions: { canUpdate: false, canRegenerate: false, canUploadHouseholdPhoto: true, blockedReason: 'NO_PETS', retryAfterSeconds: null } });
    expect(sceneGenerateState(both).reason).toBe(SCENE_NO_PETS_TEXT);
    expect(sceneProblemMessage('ERR-SCENE-NO-PETS')).toBe(SCENE_NO_PETS_TEXT);
  });
});
