/**
 * BAJA-2 (F1, T3316): el barrido de retencion de sugerencias no traga el fallo en silencio; deja un rastro tecnico sin dato personal y sigue sin lanzar.
 *
 * @implements REQ-SUG22-012, INV-022-008
 */
import { describe, expect, it, vi } from 'vitest';
import type { UnitOfWorkPort } from '../../../src/application/ports/unit-of-work.port.ts';
import { purgeExpiredSuggestions } from '../../../src/application/use-cases/suggestion-retention.ts';

describe('purgeExpiredSuggestions: rastro tecnico (BAJA-2)', () => {
  it('no lanza, devuelve ceros y registra solo el nombre del error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const seen: string[] = [];
    const uow = { runInTransaction: async () => { throw new TypeError('correo ana@example.com y texto privado'); } } as unknown as UnitOfWorkPort;
    const out = await purgeExpiredSuggestions({ uow, clock: { nowIsoTimestamp: () => '2026-12-08T10:00:00.000Z' }, onFailure: (n) => seen.push(n) });
    expect(out).toEqual({ suggestions: 0, groups: 0 });
    expect(seen).toEqual(['TypeError']);
    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('TypeError');
    expect(logged).not.toMatch(/ana@|privado/);
    warn.mockRestore();
  });
});
