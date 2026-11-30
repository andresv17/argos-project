/**
 * T2311 (017, [GH:#119]; REQ-BUG17-001, SC-017-001): cuando manda la cuota GLOBAL de la plataforma la linea de cuota dice «Quedan N generaciones hoy (límite compartido de la
 * plataforma)» sin el «de M» del hogar; cuando manda la del hogar sigue «Generaciones restantes este mes: R de M».
 * @implements REQ-BUG17-001, SC-017-001
 */
import { describe, expect, it } from 'vitest';
import { sceneQuotaLine } from '../../../src/presentation/web/scene-view.ts';
import { sceneView } from './escena-fixtures.ts';

const quota = (remaining: number, limitedByGlobal?: boolean) => ({ max: 10, remaining, ...(limitedByGlobal === undefined ? {} : { limitedByGlobal }), window: '2026-11', resetsAt: '2026-12-01T05:00:00.000Z' });

describe('T2311 [SC-017-001] texto de la cuota segun quien manda', () => {
  it('[REQ-BUG17-001] manda la global: «Quedan N generaciones hoy (límite compartido de la plataforma)» sin «de 10»', () => {
    const line = sceneQuotaLine(sceneView({ quota: quota(3, true) }));
    expect(line).toBe('Quedan 3 generaciones hoy (límite compartido de la plataforma)');
    expect(line).not.toMatch(/de 10/);
  });

  it('[REQ-BUG17-001] global con 0 y con 1 restante', () => {
    expect(sceneQuotaLine(sceneView({ quota: quota(0, true) }))).toBe('Quedan 0 generaciones hoy (límite compartido de la plataforma)');
    expect(sceneQuotaLine(sceneView({ quota: quota(1, true) }))).toBe('Queda 1 generación hoy (límite compartido de la plataforma)');
  });

  it('[REQ-BUG17-001] manda el hogar (bandera ausente o false): texto de siempre', () => {
    expect(sceneQuotaLine(sceneView({ quota: quota(7) }))).toBe('Generaciones restantes este mes: 7 de 10. Se renuevan el 1 de diciembre.');
    expect(sceneQuotaLine(sceneView({ quota: quota(7, false) }))).toBe('Generaciones restantes este mes: 7 de 10. Se renuevan el 1 de diciembre.');
  });
});
