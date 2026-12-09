/**
 * Repositorios en memoria de Sugerencias (022, Bloque F, T3311): misma semantica que SQLite (`0058`) y PostgreSQL (`0054`). Operan sobre el borrador de la transaccion de `InMemoryUnitOfWork`
 * (las transacciones se serializan en cola: `lockUser` es no-op). `suggestions` cae con la cuenta (`ON DELETE CASCADE`, lo hace `users.delete`); `merged_into` de un grupo borrado pasa a `null`.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008
 */
import type { SuggestionGroupRepository, SuggestionGroupRow, SuggestionOperatorRepository, SuggestionOperatorRow, SuggestionRepository, SuggestionRow } from '../../../application/ports/suggestions.port.ts';

export interface SuggestionMemoryState {
  suggestionGroups?: SuggestionGroupRow[];
  suggestions?: SuggestionRow[];
  suggestionOperators?: SuggestionOperatorRow[];
}

export function memorySuggestionGroupRepository(state: SuggestionMemoryState): SuggestionGroupRepository {
  const rows = (): SuggestionGroupRow[] => (state.suggestionGroups ??= []);
  return {
    async insert(row) {
      if (rows().some((r) => r.id === row.id)) throw new Error(`suggestion_groups: id duplicado ${row.id}`);
      state.suggestionGroups = [...rows(), row];
    },
    async find(id) {
      return rows().find((r) => r.id === id) ?? null;
    },
    async findMany(ids) {
      const wanted = new Set(ids);
      return rows().filter((r) => wanted.has(r.id));
    },
    async update(row) {
      state.suggestionGroups = rows().map((r) => (r.id === row.id ? row : r));
    },
    async findMergedInto(ids) {
      const wanted = new Set(ids);
      return rows().filter((r) => r.mergedInto !== null && wanted.has(r.mergedInto));
    },
    async listByStatuses(statuses) {
      return rows().filter((r) => statuses.includes(r.status));
    },
    async delete(id) {
      state.suggestionGroups = rows()
        .filter((r) => r.id !== id)
        .map((r) => (r.mergedInto === id ? { ...r, mergedInto: null } : r)); // ON DELETE SET NULL
    },
  };
}

export function memorySuggestionRepository(state: SuggestionMemoryState): SuggestionRepository {
  const rows = (): SuggestionRow[] => (state.suggestions ??= []);
  return {
    async lockUser() {
      /* las transacciones en memoria se serializan en cola */
    },
    async insert(row) {
      state.suggestions = [...rows(), row];
    },
    async countCreatedBetween(userId, fromIso, toIso) {
      return rows().filter((r) => r.userId === userId && r.createdAt >= fromIso && r.createdAt < toIso).length;
    },
    async groupIdsOfUser(userId) {
      return rows()
        .filter((r) => r.userId === userId)
        .map((r) => r.groupId);
    },
    async listByUser(userId) {
      return rows()
        .filter((r) => r.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id));
    },
    async deleteCreatedBefore(cutoffIso) {
      const gone = rows().filter((r) => r.createdAt < cutoffIso);
      state.suggestions = rows().filter((r) => r.createdAt >= cutoffIso);
      return gone.map((r) => r.groupId);
    },
    async deleteInGroups(groupIds) {
      const wanted = new Set(groupIds);
      const gone = rows().filter((r) => wanted.has(r.groupId));
      state.suggestions = rows().filter((r) => !wanted.has(r.groupId));
      return gone.map((r) => r.groupId);
    },
    async deleteAll() {
      const gone = rows();
      state.suggestions = [];
      return gone.map((r) => r.groupId);
    },
    async deleteById(id) {
      state.suggestions = rows().filter((r) => r.id !== id);
    },
    async countInGroup(groupId) {
      return rows().filter((r) => r.groupId === groupId).length;
    },
    async find(id) {
      return rows().find((r) => r.id === id) ?? null;
    },
    async listByGroups(groupIds) {
      const wanted = new Set(groupIds);
      return rows().filter((r) => wanted.has(r.groupId));
    },
    async moveToGroup(id, groupId) {
      state.suggestions = rows().map((r) => (r.id === id ? { ...r, groupId } : r));
    },
  };
}

export function memorySuggestionOperatorRepository(state: SuggestionMemoryState): SuggestionOperatorRepository {
  const rows = (): SuggestionOperatorRow[] => (state.suggestionOperators ??= []);
  return {
    async insert(row) {
      state.suggestionOperators = [...rows(), row];
    },
    async find(id) {
      return rows().find((r) => r.id === id) ?? null;
    },
    async update(row) {
      state.suggestionOperators = rows().map((r) => (r.id === row.id ? row : r));
    },
    async delete(id) {
      state.suggestionOperators = rows().filter((r) => r.id !== id);
    },
    async list() {
      return [...rows()].sort((a, b) => a.position - b.position || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    },
  };
}
