/**
 * Repositorios SQLite de Sugerencias (022, Bloque F, T3311; migracion 0058). Todo corre dentro del `BEGIN IMMEDIATE` de la unidad de trabajo (las escrituras de dos transacciones se serializan: el
 * bloqueo por usuario esta implicito); SQL parametrizado sin interpolacion. SIN identidad de operador en la BD (decision 10).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008, INV-ARCH-005
 */
import type { SuggestionGroupRepository, SuggestionGroupRow, SuggestionOperatorRepository, SuggestionOperatorRow, SuggestionRepository, SuggestionRow } from '../../../application/ports/suggestions.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

interface GroupDbRow {
  id: string;
  status: SuggestionGroupRow['status'];
  priority: SuggestionGroupRow['priority'];
  category: SuggestionGroupRow['category'];
  title: string | null;
  public_title: string | null;
  public_description: string | null;
  merged_into: string | null;
  embedding: string | null;
  classification_status: SuggestionGroupRow['classificationStatus'];
  created_at: string;
  updated_at: string;
}
const toGroup = (r: GroupDbRow): SuggestionGroupRow => ({
  id: r.id,
  status: r.status,
  priority: r.priority,
  category: r.category,
  title: r.title,
  publicTitle: r.public_title,
  publicDescription: r.public_description,
  mergedInto: r.merged_into,
  embedding: r.embedding === null ? null : (JSON.parse(r.embedding) as number[]),
  classificationStatus: r.classification_status,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const GROUP_COLUMNS = 'id, status, priority, category, title, public_title, public_description, merged_into, embedding, classification_status, created_at, updated_at';

interface SuggestionDbRow {
  id: string;
  user_id: string;
  group_id: string;
  body: string;
  created_at: string;
}
const toSuggestion = (r: SuggestionDbRow): SuggestionRow => ({ id: r.id, userId: r.user_id, groupId: r.group_id, body: r.body, createdAt: r.created_at });

export function sqliteSuggestionGroupRepository(db: SqliteDatabase): SuggestionGroupRepository {
  const insert = db.prepare(`INSERT INTO suggestion_groups (${GROUP_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const update = db.prepare('UPDATE suggestion_groups SET status = ?, priority = ?, category = ?, title = ?, public_title = ?, public_description = ?, merged_into = ?, embedding = ?, classification_status = ?, updated_at = ? WHERE id = ?');
  const select = db.prepare<[string], GroupDbRow>(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE id = ?`);
  const bySource = db.prepare<[string], GroupDbRow>(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE merged_into = ?`);
  const byStatus = db.prepare<[string], GroupDbRow>(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE status = ? ORDER BY created_at, id`);
  const remove = db.prepare('DELETE FROM suggestion_groups WHERE id = ?');
  const embeddingOf = (e: SuggestionGroupRow['embedding']): string | null => (e === null ? null : JSON.stringify(e));
  return {
    async insert(g) {
      insert.run(g.id, g.status, g.priority, g.category, g.title, g.publicTitle, g.publicDescription, g.mergedInto, embeddingOf(g.embedding), g.classificationStatus, g.createdAt, g.updatedAt);
    },
    async find(id) {
      const row = select.get(id);
      return row === undefined ? null : toGroup(row);
    },
    async findMany(ids) {
      const found: SuggestionGroupRow[] = [];
      for (const id of new Set(ids)) {
        const row = select.get(id);
        if (row !== undefined) found.push(toGroup(row));
      }
      return found;
    },
    async findMergedInto(ids) {
      const found: SuggestionGroupRow[] = [];
      for (const id of new Set(ids)) for (const row of bySource.all(id)) found.push(toGroup(row));
      return found;
    },
    async listByStatuses(statuses) {
      const found: SuggestionGroupRow[] = [];
      for (const status of new Set(statuses)) for (const row of byStatus.all(status)) found.push(toGroup(row));
      return found;
    },
    async delete(id) {
      remove.run(id);
    },
    async update(g) {
      update.run(g.status, g.priority, g.category, g.title, g.publicTitle, g.publicDescription, g.mergedInto, embeddingOf(g.embedding), g.classificationStatus, g.updatedAt, g.id);
    },
  };
}

export function sqliteSuggestionRepository(db: SqliteDatabase): SuggestionRepository {
  const insert = db.prepare('INSERT INTO suggestions (id, user_id, group_id, body, created_at) VALUES (?, ?, ?, ?, ?)');
  const count = db.prepare<[string, string, string], { n: number }>('SELECT COUNT(*) AS n FROM suggestions WHERE user_id = ? AND created_at >= ? AND created_at < ?');
  const groups = db.prepare<[string], { group_id: string }>('SELECT group_id FROM suggestions WHERE user_id = ? ORDER BY created_at, id');
  const expired = db.prepare<[string], { group_id: string }>('SELECT group_id FROM suggestions WHERE created_at < ?');
  const removeExpired = db.prepare('DELETE FROM suggestions WHERE created_at < ?');
  const idsInGroup = db.prepare<[string], { group_id: string }>('SELECT group_id FROM suggestions WHERE group_id = ?');
  const removeInGroup = db.prepare('DELETE FROM suggestions WHERE group_id = ?');
  const allGroupIds = db.prepare<[], { group_id: string }>('SELECT group_id FROM suggestions');
  const removeAll = db.prepare('DELETE FROM suggestions');
  const inGroup = db.prepare<[string], { n: number }>('SELECT COUNT(*) AS n FROM suggestions WHERE group_id = ?');
  const byId = db.prepare<[string], SuggestionDbRow>('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE id = ?');
  const byGroup = db.prepare<[string], SuggestionDbRow>('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE group_id = ? ORDER BY created_at, id');
  const byUser = db.prepare<[string], SuggestionDbRow>('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE user_id = ? ORDER BY created_at DESC, id');
  const move = db.prepare('UPDATE suggestions SET group_id = ? WHERE id = ?');
  return {
    async lockUser() {
      /* BEGIN IMMEDIATE de la unidad de trabajo ya serializa las escrituras */
    },
    async insert(s) {
      insert.run(s.id, s.userId, s.groupId, s.body, s.createdAt);
    },
    async countCreatedBetween(userId, fromIso, toIso) {
      return count.get(userId, fromIso, toIso)?.n ?? 0;
    },
    async groupIdsOfUser(userId) {
      return groups.all(userId).map((r) => r.group_id);
    },
    async listByUser(userId) {
      return byUser.all(userId).map(toSuggestion);
    },
    async deleteCreatedBefore(cutoffIso) {
      const gone = expired.all(cutoffIso).map((r) => r.group_id);
      removeExpired.run(cutoffIso);
      return gone;
    },
    async deleteInGroups(groupIds) {
      const gone: string[] = [];
      for (const id of new Set(groupIds)) {
        gone.push(...idsInGroup.all(id).map((r) => r.group_id));
        removeInGroup.run(id);
      }
      return gone;
    },
    async deleteAll() {
      const gone = allGroupIds.all().map((r) => r.group_id);
      removeAll.run();
      return gone;
    },
    async countInGroup(groupId) {
      return inGroup.get(groupId)?.n ?? 0;
    },
    async deleteById(id) {
      db.prepare('DELETE FROM suggestions WHERE id = ?').run(id);
    },
    async find(id) {
      const row = byId.get(id);
      return row === undefined ? null : toSuggestion(row);
    },
    async listByGroups(groupIds) {
      const found: SuggestionRow[] = [];
      for (const id of new Set(groupIds)) for (const row of byGroup.all(id)) found.push(toSuggestion(row));
      return found;
    },
    async moveToGroup(id, groupId) {
      move.run(groupId, id);
    },
  };
}

export function sqliteSuggestionOperatorRepository(db: SqliteDatabase): SuggestionOperatorRepository {
  const insert = db.prepare('INSERT INTO suggestion_operators (id, name, message, photo_object_id, position, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const list = db.prepare<[], { id: string; name: string; message: string; photo_object_id: string | null; position: number; active: number; created_at: string }>(
    'SELECT id, name, message, photo_object_id, position, active, created_at FROM suggestion_operators ORDER BY position, created_at, id',
  );
  const byId = db.prepare<[string], { id: string; name: string; message: string; photo_object_id: string | null; position: number; active: number; created_at: string }>(
    'SELECT id, name, message, photo_object_id, position, active, created_at FROM suggestion_operators WHERE id = ?',
  );
  const update = db.prepare('UPDATE suggestion_operators SET name = ?, message = ?, photo_object_id = ?, position = ?, active = ? WHERE id = ?');
  const remove = db.prepare('DELETE FROM suggestion_operators WHERE id = ?');
  const toRow = (r: { id: string; name: string; message: string; photo_object_id: string | null; position: number; active: number; created_at: string }): SuggestionOperatorRow => ({ id: r.id, name: r.name, message: r.message, photoObjectId: r.photo_object_id, position: r.position, active: r.active === 1, createdAt: r.created_at });
  return {
    async insert(o) {
      insert.run(o.id, o.name, o.message, o.photoObjectId, o.position, o.active ? 1 : 0, o.createdAt);
    },
    async find(id) {
      const row = byId.get(id);
      return row === undefined ? null : toRow(row);
    },
    async update(o) {
      update.run(o.name, o.message, o.photoObjectId, o.position, o.active ? 1 : 0, o.id);
    },
    async delete(id) {
      remove.run(id);
    },
    async list() {
      return list.all().map((r): SuggestionOperatorRow => ({ id: r.id, name: r.name, message: r.message, photoObjectId: r.photo_object_id, position: r.position, active: r.active === 1, createdAt: r.created_at }));
    },
  };
}
