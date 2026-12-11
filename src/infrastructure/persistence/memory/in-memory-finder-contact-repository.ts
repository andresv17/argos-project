/**
 * Repositorio en memoria de `pet_finder_contacts` (023, Bloque G, T3653): mismas reglas observables que SQLite y PostgreSQL (CHECK de longitudes, FK a la mascota).
 *
 * @implements REQ-QRC23-001, REQ-QRC23-003, REQ-QRC23-004
 */
import type { FinderContactRecord, FinderContactRepositoryPort } from '../../../application/ports/finder-contact.port.ts';

export interface FinderContactMemoryState {
  finderContacts?: FinderContactRecord[] | undefined;
  /** Mascotas existentes: la fila exige la FK. */
  pets?: ReadonlyArray<{ readonly id: string }> | undefined;
}

const constraint = (message: string): Error => Object.assign(new Error(message), { code: 'SQLITE_CONSTRAINT' });
const inRange = (value: string, min: number, max: number): boolean => [...value].length >= min && [...value].length <= max;

export function memoryFinderContactRepository(state: FinderContactMemoryState): FinderContactRepositoryPort {
  const rows = (): FinderContactRecord[] => (state.finderContacts ??= []);
  return {
    async insert(record) {
      if (rows().some((r) => r.id === record.id)) throw constraint('UNIQUE constraint failed: pet_finder_contacts.id');
      if (state.pets !== undefined && !state.pets.some((p) => p.id === record.petId)) throw constraint('FOREIGN KEY constraint failed: pet_finder_contacts');
      if (!inRange(record.displayName, 1, 60) || !inRange(record.contact, 3, 80) || (record.note !== null && !inRange(record.note, 1, 300)) || (record.limitKey !== null && record.limitKey.length !== 64)) {
        throw constraint('CHECK constraint failed: pet_finder_contacts');
      }
      state.finderContacts = [...rows(), { ...record }];
    },
    async listCreatedAtByLimitKeySince(limitKey, sinceInclusive) {
      return rows()
        .filter((r) => r.limitKey === limitKey && r.createdAt >= sinceInclusive)
        .map((r) => r.createdAt)
        .sort();
    },
    async listByPet(petId, now) {
      return rows()
        .filter((r) => r.petId === petId && r.expiresAt > now)
        .sort((a, b) => (a.createdAt === b.createdAt ? (a.id < b.id ? 1 : -1) : a.createdAt < b.createdAt ? 1 : -1))
        .map((r) => ({ ...r }));
    },
    async purgeExpired(now, limit) {
      const doomed = new Set(
        rows()
          .filter((r) => r.expiresAt <= now)
          .sort((a, b) => (a.expiresAt < b.expiresAt ? -1 : 1))
          .slice(0, limit)
          .map((r) => r.id),
      );
      state.finderContacts = rows().filter((r) => !doomed.has(r.id));
      return doomed.size;
    },
    async clearLimitKeysBefore(cutoffExclusive) {
      let cleared = 0;
      state.finderContacts = rows().map((r) => {
        if (r.limitKey === null || r.createdAt >= cutoffExclusive) return r;
        cleared += 1;
        return { ...r, limitKey: null };
      });
      return cleared;
    },
  };
}
