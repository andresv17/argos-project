/**
 * Repositorios PostgreSQL de Sugerencias (022, Bloque F, T3311; migracion 0054), con paridad con SQLite (0058) y memoria. SQL parametrizado `$n` sin interpolacion. El bloqueo por usuario
 * (EDGE-022-006) es `SELECT id FROM users WHERE id = $1 FOR UPDATE`: serializa los envios concurrentes del mismo usuario hasta el commit. SIN identidad de operador en la BD (decision 10).
 * La paridad con PostgreSQL real se declara (sin Docker en este bloque): el SQL replica el de SQLite.
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, REQ-SUG22-012, INV-022-008, REQ-PG-002, INV-ARCH-005
 */
import type { SuggestionGroupRepository, SuggestionGroupRow, SuggestionOperatorRepository, SuggestionOperatorRow, SuggestionRepository, SuggestionRow } from '../../../application/ports/suggestions.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

const GROUP_COLUMNS = 'id, status, priority, category, title, public_title, public_description, merged_into, embedding, classification_status, created_at, updated_at';
type Row = Record<string, unknown>;
const toGroup = (r: Row): SuggestionGroupRow => ({
  id: r['id'] as string,
  status: r['status'] as SuggestionGroupRow['status'],
  priority: (r['priority'] as SuggestionGroupRow['priority']) ?? null,
  category: r['category'] as SuggestionGroupRow['category'],
  title: (r['title'] as string | null) ?? null,
  publicTitle: (r['public_title'] as string | null) ?? null,
  publicDescription: (r['public_description'] as string | null) ?? null,
  mergedInto: (r['merged_into'] as string | null) ?? null,
  embedding: r['embedding'] === null || r['embedding'] === undefined ? null : (JSON.parse(r['embedding'] as string) as number[]),
  classificationStatus: r['classification_status'] as SuggestionGroupRow['classificationStatus'],
  createdAt: r['created_at'] as string,
  updatedAt: r['updated_at'] as string,
});

const toSuggestion = (r: Row): SuggestionRow => ({ id: r['id'] as string, userId: r['user_id'] as string, groupId: r['group_id'] as string, body: r['body'] as string, createdAt: r['created_at'] as string });

export function postgresSuggestionGroupRepository(client: PoolClientLike): SuggestionGroupRepository {
  return {
    async insert(g) {
      await client.query(`INSERT INTO suggestion_groups (${GROUP_COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`, [g.id, g.status, g.priority, g.category, g.title, g.publicTitle, g.publicDescription, g.mergedInto, g.embedding === null ? null : JSON.stringify(g.embedding), g.classificationStatus, g.createdAt, g.updatedAt]);
    },
    async find(id) {
      const { rows } = await client.query(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE id = $1`, [id]);
      return rows[0] === undefined ? null : toGroup(rows[0]);
    },
    async findMany(ids) {
      if (ids.length === 0) return [];
      const { rows } = await client.query(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE id = ANY($1::text[])`, [[...new Set(ids)]]);
      return rows.map(toGroup);
    },
    async findMergedInto(ids) {
      if (ids.length === 0) return [];
      const { rows } = await client.query(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE merged_into = ANY($1::text[])`, [[...new Set(ids)]]);
      return rows.map(toGroup);
    },
    async listByStatuses(statuses) {
      if (statuses.length === 0) return [];
      const { rows } = await client.query(`SELECT ${GROUP_COLUMNS} FROM suggestion_groups WHERE status = ANY($1::text[]) ORDER BY created_at, id`, [[...new Set(statuses)]]);
      return rows.map(toGroup);
    },
    async delete(id) {
      await client.query('DELETE FROM suggestion_groups WHERE id = $1', [id]);
    },
    async update(g) {
      await client.query('UPDATE suggestion_groups SET status = $1, priority = $2, category = $3, title = $4, public_title = $5, public_description = $6, merged_into = $7, embedding = $8, classification_status = $9, updated_at = $10 WHERE id = $11', [g.status, g.priority, g.category, g.title, g.publicTitle, g.publicDescription, g.mergedInto, g.embedding === null ? null : JSON.stringify(g.embedding), g.classificationStatus, g.updatedAt, g.id]);
    },
  };
}

export function postgresSuggestionRepository(client: PoolClientLike): SuggestionRepository {
  return {
    async lockUser(userId) {
      await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    },
    async insert(s) {
      await client.query('INSERT INTO suggestions (id, user_id, group_id, body, created_at) VALUES ($1, $2, $3, $4, $5)', [s.id, s.userId, s.groupId, s.body, s.createdAt]);
    },
    async countCreatedBetween(userId, fromIso, toIso) {
      const { rows } = await client.query('SELECT COUNT(*) AS n FROM suggestions WHERE user_id = $1 AND created_at >= $2 AND created_at < $3', [userId, fromIso, toIso]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async groupIdsOfUser(userId) {
      const { rows } = await client.query('SELECT group_id FROM suggestions WHERE user_id = $1 ORDER BY created_at, id', [userId]);
      return rows.map((r) => r['group_id'] as string);
    },
    async listByUser(userId) {
      const { rows } = await client.query('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE user_id = $1 ORDER BY created_at DESC, id', [userId]);
      return rows.map(toSuggestion);
    },
    async deleteCreatedBefore(cutoffIso) {
      const { rows } = await client.query('DELETE FROM suggestions WHERE created_at < $1 RETURNING group_id', [cutoffIso]);
      return rows.map((r) => r['group_id'] as string);
    },
    async deleteInGroups(groupIds) {
      if (groupIds.length === 0) return [];
      const { rows } = await client.query('DELETE FROM suggestions WHERE group_id = ANY($1::text[]) RETURNING group_id', [[...new Set(groupIds)]]);
      return rows.map((r) => r['group_id'] as string);
    },
    async deleteAll() {
      const { rows } = await client.query('DELETE FROM suggestions RETURNING group_id');
      return rows.map((r) => r['group_id'] as string);
    },
    async deleteById(id) {
      await client.query('DELETE FROM suggestions WHERE id = $1', [id]);
    },
    async countInGroup(groupId) {
      const { rows } = await client.query('SELECT COUNT(*) AS n FROM suggestions WHERE group_id = $1', [groupId]);
      return Number(rows[0]?.['n'] ?? 0);
    },
    async find(id) {
      const { rows } = await client.query('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE id = $1', [id]);
      return rows[0] === undefined ? null : toSuggestion(rows[0]);
    },
    async listByGroups(groupIds) {
      if (groupIds.length === 0) return [];
      const { rows } = await client.query('SELECT id, user_id, group_id, body, created_at FROM suggestions WHERE group_id = ANY($1::text[]) ORDER BY created_at, id', [[...new Set(groupIds)]]);
      return rows.map(toSuggestion);
    },
    async moveToGroup(id, groupId) {
      await client.query('UPDATE suggestions SET group_id = $1 WHERE id = $2', [groupId, id]);
    },
  };
}

const toOperator = (r: Row): SuggestionOperatorRow => ({ id: r['id'] as string, name: r['name'] as string, message: r['message'] as string, photoObjectId: (r['photo_object_id'] as string | null) ?? null, position: Number(r['position']), active: Number(r['active']) === 1, createdAt: r['created_at'] as string });

export function postgresSuggestionOperatorRepository(client: PoolClientLike): SuggestionOperatorRepository {
  return {
    async find(id) {
      const { rows } = await client.query('SELECT id, name, message, photo_object_id, position, active, created_at FROM suggestion_operators WHERE id = $1', [id]);
      return rows[0] === undefined ? null : toOperator(rows[0]);
    },
    async update(o) {
      await client.query('UPDATE suggestion_operators SET name = $1, message = $2, photo_object_id = $3, position = $4, active = $5 WHERE id = $6', [o.name, o.message, o.photoObjectId, o.position, o.active ? 1 : 0, o.id]);
    },
    async delete(id) {
      await client.query('DELETE FROM suggestion_operators WHERE id = $1', [id]);
    },
    async insert(o) {
      await client.query('INSERT INTO suggestion_operators (id, name, message, photo_object_id, position, active, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [o.id, o.name, o.message, o.photoObjectId, o.position, o.active ? 1 : 0, o.createdAt]);
    },
    async list() {
      const { rows } = await client.query('SELECT id, name, message, photo_object_id, position, active, created_at FROM suggestion_operators ORDER BY position, created_at, id');
      return rows.map((r): SuggestionOperatorRow => ({ id: r['id'] as string, name: r['name'] as string, message: r['message'] as string, photoObjectId: (r['photo_object_id'] as string | null) ?? null, position: Number(r['position']), active: Number(r['active']) === 1, createdAt: r['created_at'] as string }));
    },
  };
}
