import { describe, expect, it } from 'vitest';
import { activityWriteWindow, shouldWriteActivity } from '../../src/domain/admin/user-activity.ts';
import { emptyMemoryState, InMemoryUnitOfWork } from '../../src/infrastructure/persistence/memory/in-memory-unit-of-work.ts';

/**
 * T3933 (Feature 024, Bloque B, [GH:#179]; D24-16, REQ-USR24-007, EDGE-024-005): reglas puras de la escritura condicional de `users.last_active_at` y paridad del repositorio en memoria.
 */
describe('T3933 activityWriteWindow / shouldWriteActivity [D24-16]', () => {
  it('trunca a minuto, resta una hora y ubica el inicio del dia civil de Bogota (UTC-5)', () => {
    expect(activityWriteWindow('2026-11-05T12:07:41.500Z')).toEqual({ now: '2026-11-05T12:07:00.000Z', hourCutoff: '2026-11-05T11:07:00.000Z', bogotaDayStart: '2026-11-05T05:00:00.000Z' });
    expect(activityWriteWindow('2026-11-06T04:59:59.999Z').bogotaDayStart).toBe('2026-11-05T05:00:00.000Z'); // 23:59 del 5 en Bogota
    expect(activityWriteWindow('2026-11-06T05:00:00.000Z').bogotaDayStart).toBe('2026-11-06T05:00:00.000Z'); // 00:00 del 6 en Bogota
    expect(activityWriteWindow('2026-01-01T00:30:00.000Z').bogotaDayStart).toBe('2025-12-31T05:00:00.000Z'); // cruce de ano
  });

  it('escribe si no hay dato, si paso una hora o si cambio el dia civil de Bogota; no escribe dentro de la hora y el mismo dia', () => {
    const w = activityWriteWindow('2026-11-05T12:30:00.000Z');
    expect(shouldWriteActivity(null, w)).toBe(true);
    expect(shouldWriteActivity('2026-11-05T11:29:00.000Z', w)).toBe(true); // hace 61 min
    expect(shouldWriteActivity('2026-11-05T11:30:00.000Z', w)).toBe(false); // hace exactamente 60 min: aun no (estricto)
    expect(shouldWriteActivity('2026-11-05T12:00:00.000Z', w)).toBe(false);
    const night = activityWriteWindow('2026-11-06T05:10:00.000Z');
    expect(shouldWriteActivity('2026-11-06T04:50:00.000Z', night)).toBe(true); // 20 min antes pero otro dia civil
    expect(shouldWriteActivity('2026-11-06T05:00:00.000Z', night)).toBe(false);
  });

  it('el repositorio en memoria aplica la misma regla, devuelve el valor anterior y no escribe para cuentas inexistentes', async () => {
    const state = emptyMemoryState();
    state.users.push({ id: 'u-1', username: 'ana', createdAt: '2026-01-01T00:00:00.000Z' } as never);
    const uow = new InMemoryUnitOfWork(state);
    const touch = (iso: string) => uow.runInTransaction((r) => r.userActivity.touch('u-1', activityWriteWindow(iso)));
    expect(await touch('2026-11-05T12:00:00.000Z')).toEqual({ written: true, previous: null });
    expect(await touch('2026-11-05T12:40:00.000Z')).toEqual({ written: false, previous: '2026-11-05T12:00:00.000Z' });
    expect(await touch('2026-11-05T13:01:00.000Z')).toEqual({ written: true, previous: '2026-11-05T12:00:00.000Z' });
    expect(await uow.runInTransaction((r) => r.userActivity.touch('no-existe', activityWriteWindow('2026-11-05T13:01:00.000Z')))).toEqual({ written: false, previous: null });
    const map = await uow.runInTransaction((r) => r.userActivity.lastActiveOf(['u-1', 'no-existe']));
    expect([...map.entries()]).toEqual([['u-1', '2026-11-05T13:01:00.000Z'], ['no-existe', null]]);
  });
});
