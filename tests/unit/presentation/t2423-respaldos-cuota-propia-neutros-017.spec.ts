/**
 * T2423 (Feature 017, MEDIA-1 opcion (b) de /oracle A2, AD-17-33): los respaldos pinneados de la cuota PROPIA no dicen «este mes» (el periodo es DAY/WEEK/MONTH configurable): linea de cuota,
 * motivo del boton y `ERR-SCENE-QUOTA-EXCEEDED`. El cupo GLOBAL conserva «mensual» (es calendario mensual por construccion). `ERR-SCENE-QUOTA-EXCEEDED` ya no tiene texto propio en `PROBLEM_TEXT`:
 * lo cubre el respaldo neutro de `SCENE_BLOCK_FALLBACK`, de modo que el alert no anuncia un texto provisional distinto del compuesto con `getSceneAllowances`.
 *
 * @implements REQ-BUG17-010, REQ-BUG17-011
 * Cubre SC-017-013
 */
import { describe, expect, it } from 'vitest';
import { SCENE_BLOCK_FALLBACK } from '../../../src/presentation/web/scene-allowances-view.ts';
import { SCENE_GLOBAL_QUOTA_TEXT, sceneGenerateState, sceneProblemMessage, sceneQuotaLine } from '../../../src/presentation/web/scene-view.ts';
import { sceneView } from './escena-fixtures.ts';

const WINDOWS: readonly (readonly [string, string])[] = [['DAY', '2026-11-30'], ['WEEK', '2026-W49'], ['MONTH', '2026-11']];
const FIXED_MONTH = /este mes|de este mes|d[ií]a 1/i;

describe('T2423 respaldos de la cuota propia neutros por periodo (AD-17-33)', () => {
  it('[REQ-BUG17-011] la linea de cuota no dice «este mes» con ningun periodo (DAY/WEEK/MONTH) y conserva R de M y la fecha', () => {
    for (const [period, window] of WINDOWS) {
      const line = sceneQuotaLine(sceneView({ pending: 0, quota: { max: 10, remaining: 7, window, resetsAt: '2026-12-01T05:00:00.000Z' } }));
      expect([period, line]).toEqual([period, 'Generaciones restantes del período: 7 de 10. Se renuevan el 1 de diciembre.']);
      expect(line).not.toMatch(FIXED_MONTH);
    }
  });

  it('[REQ-BUG17-010] el motivo del boton con la cuota propia agotada no dice «este mes», con y sin fecha de reinicio', () => {
    for (const [period, window] of WINDOWS) {
      const view = sceneView({ pending: 0, quota: { max: 10, remaining: 0, window, resetsAt: '2026-12-01T05:00:00.000Z' }, actions: { canUpdate: false, canRegenerate: false, canUploadHouseholdPhoto: false, blockedReason: 'QUOTA_EXHAUSTED', retryAfterSeconds: null } });
      const withDate = sceneGenerateState(view).reason ?? '';
      const withoutDate = sceneGenerateState({ ...view, quota: { ...view.quota, resetsAt: 'x' } }).reason ?? '';
      expect([period, withDate]).toEqual([period, 'Se agotaron las generaciones del período. Se reinician el 1 dic 2026; la imagen actual se conserva.']);
      expect(withoutDate).toBe('Se agotaron las generaciones del período; la imagen actual se conserva.');
      expect(`${withDate} ${withoutDate}`).not.toMatch(FIXED_MONTH);
    }
  });

  it('[REQ-BUG17-010] ERR-SCENE-QUOTA-EXCEEDED usa el respaldo neutro de SCENE_BLOCK_FALLBACK (sin texto propio que luego se reemplace, sin «409» ni «este mes»)', () => {
    const text = sceneProblemMessage('ERR-SCENE-QUOTA-EXCEEDED');
    expect(text).toBe(SCENE_BLOCK_FALLBACK['ERR-SCENE-QUOTA-EXCEEDED']);
    expect(text).not.toMatch(FIXED_MONTH);
    expect(text).not.toMatch(/409/);
  });

  it('[REQ-BUG17-006] el cupo GLOBAL conserva «mensual» (calendario mensual por construccion)', () => {
    expect(SCENE_GLOBAL_QUOTA_TEXT).toContain('mensual');
    expect(sceneProblemMessage('ERR-SCENE-GLOBAL-QUOTA-EXHAUSTED')).toBe(SCENE_GLOBAL_QUOTA_TEXT);
  });
});
