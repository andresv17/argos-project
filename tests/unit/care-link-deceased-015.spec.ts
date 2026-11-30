import { describe, expect, it } from 'vitest';
import { revokeAllLinksOnPetDeceased } from '../../src/domain/care/care-link-deceased.ts';

/**
 * T2052 (Feature 015, Bloque E, GH #90; PRUEBAS ROJAS hasta T2054; `/keymaker`): fallecimiento revoca todos los enlaces en la misma transacción (`MAG-E-08`, hook de 007).
 * Fallan hoy porque `src/domain/care/care-link-deceased.ts` no existe. Firma SUPUESTA: `revokeAllLinksOnPetDeceased(ports, { petId, now })` con un puerto transaccional inyectado
 * (`transaction(fn)`: confirma si `fn` resuelve y deshace todo si lanza). Fake en memoria con rollback por instantánea; sin contratos 0.4.0.
 *
 * @implements REQ-ENL15-005, MAG-E-08, INV-ENL15-007
 */
interface LinkRow { id: string; petId: string; revokedAt: string | null; revokedByUserId: string | null; revokeReason: string | null; expiresAt: string }
const NOW = '2026-11-29T15:00:00.000Z';
const mk = (id: string, petId: string, extra: Partial<LinkRow> = {}): LinkRow => ({ id, petId, revokedAt: null, revokedByUserId: null, revokeReason: null, expiresAt: '2026-12-05T00:00:00.000Z', ...extra });

function makeWorld(links: LinkRow[], opts: { failRevoke?: boolean } = {}) {
  const state = { links: links.map((l) => ({ ...l })), deceased: new Set<string>() };
  const ports = {
    async transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const snapshot = { links: state.links.map((l) => ({ ...l })), deceased: new Set(state.deceased) };
      try {
        return await fn({});
      } catch (error) {
        state.links = snapshot.links;
        state.deceased = snapshot.deceased;
        throw error;
      }
    },
    async markDeceased(_tx: unknown, petId: string): Promise<void> {
      state.deceased.add(petId);
    },
    async revokeActiveLinks(_tx: unknown, input: { petId: string; reason: string; now: string }): Promise<number> {
      if (opts.failRevoke) throw new Error('fallo simulado de revocación');
      let n = 0;
      for (const l of state.links) {
        if (l.petId === input.petId && l.revokedAt === null && l.expiresAt > input.now) {
          l.revokedAt = input.now;
          l.revokedByUserId = null;
          l.revokeReason = input.reason;
          n += 1;
        }
      }
      return n;
    },
  };
  return { state, ports };
}

describe('MAG-E-08: fallecimiento revoca todos los enlaces de la mascota', () => {
  it('[EDGE-015-021] revoca los activos con PET_DECEASED y revoked_by_user_id NULL, y marca el fallecimiento', async () => {
    const w = makeWorld([mk('a', 'p1'), mk('b', 'p1'), mk('c', 'p2')]);
    await revokeAllLinksOnPetDeceased(w.ports, { petId: 'p1', now: NOW });
    expect(w.state.deceased.has('p1')).toBe(true);
    for (const id of ['a', 'b']) {
      expect(w.state.links.find((l) => l.id === id)).toMatchObject({ revokedAt: NOW, revokedByUserId: null, revokeReason: 'PET_DECEASED' });
    }
  });
  it('no toca enlaces de otras mascotas ni los ya revocados o vencidos', async () => {
    const w = makeWorld([mk('a', 'p1'), mk('old', 'p1', { revokedAt: '2026-11-01T00:00:00.000Z', revokeReason: 'OWNER', revokedByUserId: 'u1' }), mk('exp', 'p1', { expiresAt: '2026-11-20T00:00:00.000Z' }), mk('c', 'p2')]);
    await revokeAllLinksOnPetDeceased(w.ports, { petId: 'p1', now: NOW });
    expect(w.state.links.find((l) => l.id === 'old')).toMatchObject({ revokeReason: 'OWNER', revokedByUserId: 'u1' });
    expect(w.state.links.find((l) => l.id === 'exp')?.revokedAt).toBeNull();
    expect(w.state.links.find((l) => l.id === 'c')?.revokedAt).toBeNull();
  });
  it('atomicidad: si falla la revocación, el fallecimiento no se confirma y ningún enlace queda revocado', async () => {
    const w = makeWorld([mk('a', 'p1'), mk('b', 'p1')], { failRevoke: true });
    await expect(revokeAllLinksOnPetDeceased(w.ports, { petId: 'p1', now: NOW })).rejects.toThrow('fallo simulado de revocación');
    expect(w.state.deceased.has('p1')).toBe(false);
    expect(w.state.links.every((l) => l.revokedAt === null && l.revokeReason === null)).toBe(true);
  });
  it('sin enlaces activos igualmente confirma el fallecimiento', async () => {
    const w = makeWorld([]);
    await revokeAllLinksOnPetDeceased(w.ports, { petId: 'p1', now: NOW });
    expect(w.state.deceased.has('p1')).toBe(true);
  });
});
