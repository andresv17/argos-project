/**
 * Repositorios PostgreSQL del asistente de IA (022, T3268; migraciones 0052 `ai_usage` y 0053 `ai_consents`), con paridad con SQLite (0056/0057) y memoria. SQL parametrizado `$n` sin interpolacion;
 * el consumo es `INSERT ... ON CONFLICT DO NOTHING` y `UPDATE ... WHERE count < max` (bloqueo de fila, atomico bajo concurrencia). SOLO contadores y costo: nunca texto (INV-022-004).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009, REQ-PG-002, INV-ARCH-005
 */
import type { AssistantTurnRepository, AssistantTurnRow } from '../../../application/ports/ai-assistant-turns.port.ts';
import type { AiConsentRepository, AiUsageRepository } from '../../../application/ports/ai-usage.port.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresAiUsageRepository(client: PoolClientLike): AiUsageRepository {
  const ensure = (scope: string, subject: string, day: string, kind: string): Promise<unknown> =>
    client.query('INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES ($1, $2, $3, $4, 0, 0) ON CONFLICT (scope, subject_key, day, kind) DO NOTHING', [scope, subject, day, kind]);
  return {
    async used(k) {
      const { rows } = await client.query('SELECT count FROM ai_usage WHERE scope = $1 AND subject_key = $2 AND day = $3 AND kind = $4', [k.scope, k.subjectKey, k.day, k.kind]);
      return rows[0] === undefined ? 0 : Number(rows[0]['count']);
    },
    async consume(k, max) {
      await ensure(k.scope, k.subjectKey, k.day, k.kind);
      const result = await client.query('UPDATE ai_usage SET count = count + 1 WHERE scope = $1 AND subject_key = $2 AND day = $3 AND kind = $4 AND count < $5', [k.scope, k.subjectKey, k.day, k.kind, max]);
      return (result.rowCount ?? 0) === 1;
    },
    async release(k) {
      await client.query('UPDATE ai_usage SET count = count - 1 WHERE scope = $1 AND subject_key = $2 AND day = $3 AND kind = $4 AND count > 0', [k.scope, k.subjectKey, k.day, k.kind]);
    },
    async addCost(fn, day, micros) {
      await ensure('COST', fn, day, 'CALL');
      await client.query("UPDATE ai_usage SET count = count + 1, cost_micros = cost_micros + $1 WHERE scope = 'COST' AND subject_key = $2 AND day = $3 AND kind = 'CALL'", [Math.max(Math.floor(micros), 0), fn, day]);
    },
    async costOfMonth(m) {
      const { rows } = await client.query("SELECT COALESCE(SUM(cost_micros), 0) AS total FROM ai_usage WHERE scope = 'COST' AND day >= $1 AND day < $2", [`${m}-01`, `${m}-32`]);
      return Number(rows[0]?.['total'] ?? 0);
    },
    async usedInMonth(userId, m) {
      const { rows } = await client.query("SELECT COALESCE(SUM(count), 0) AS total FROM ai_usage WHERE scope = 'OWNER' AND kind = 'CALL' AND subject_key = $1 AND day >= $2 AND day < $3", [userId, `${m}-01`, `${m}-32`]);
      return Number(rows[0]?.['total'] ?? 0);
    },
    async deleteOwner(userId) {
      const result = await client.query("DELETE FROM ai_usage WHERE scope = 'OWNER' AND subject_key IN ($1, 'sug:' || $1, 'win:' || $1, 'sm:' || $1)", [userId]);
      return result.rowCount ?? 0;
    },
    async resetOwner(subjectKey, fromDay) {
      const result = await client.query("DELETE FROM ai_usage WHERE scope = 'OWNER' AND subject_key = $1 AND day >= $2", [subjectKey, fromDay]);
      return result.rowCount ?? 0;
    },
    async setCount(k, count) {
      await ensure(k.scope, k.subjectKey, k.day, k.kind);
      await client.query('UPDATE ai_usage SET count = $1 WHERE scope = $2 AND subject_key = $3 AND day = $4 AND kind = $5', [Math.max(Math.floor(count), 0), k.scope, k.subjectKey, k.day, k.kind]);
    },
    async consumeLinkTotal(linkId, max) {
      await client.query('INSERT INTO share_link_ai_usage (link_id, count) VALUES ($1, 0) ON CONFLICT (link_id) DO NOTHING', [linkId]);
      const result = await client.query('UPDATE share_link_ai_usage SET count = count + 1 WHERE link_id = $1 AND count < $2', [linkId, max]);
      return (result.rowCount ?? 0) === 1;
    },
    async releaseLinkTotal(linkId) {
      await client.query('UPDATE share_link_ai_usage SET count = count - 1 WHERE link_id = $1 AND count > 0', [linkId]);
    },
    async usedLinkTotal(linkId) {
      const { rows } = await client.query('SELECT count FROM share_link_ai_usage WHERE link_id = $1', [linkId]);
      return rows[0] === undefined ? 0 : Number(rows[0]['count']);
    },
    async purgeBefore(day) {
      const result = await client.query('DELETE FROM ai_usage WHERE day < $1', [day]);
      return result.rowCount ?? 0;
    },
  };
}

export function postgresAiConsentRepository(client: PoolClientLike): AiConsentRepository {
  return {
    async find(userId, purpose, noticeVersion) {
      const { rows } = await client.query('SELECT granted_at FROM ai_consents WHERE user_id = $1 AND purpose = $2 AND notice_version = $3', [userId, purpose, noticeVersion]);
      return rows[0] === undefined ? null : { grantedAt: String(rows[0]['granted_at']) };
    },
    async grant(userId, purpose, noticeVersion, grantedAt) {
      await client.query('INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, purpose, notice_version) DO NOTHING', [userId, purpose, noticeVersion, grantedAt]);
    },
    async withdraw(userId, purpose) {
      await client.query('DELETE FROM ai_consents WHERE user_id = $1 AND purpose = $2', [userId, purpose]);
    },
  };
}

const toTurn = (r: Record<string, unknown>): AssistantTurnRow => ({ id: String(r['id']), userId: String(r['user_id']), petId: String(r['pet_id']), question: String(r['question']), answer: String(r['answer']), refused: Number(r['refused']) === 1, createdAt: String(r['created_at']) });

/** Historial del asistente (E1, T3435; migracion 0056). SQL parametrizado `$n`; el texto solo vive en esta tabla. NO VERIFICADO EN VIVO contra PostgreSQL (solo con `TEST_DATABASE_URL`). */
export function postgresAiAssistantTurnRepository(client: PoolClientLike): AssistantTurnRepository {
  return {
    async insert(row) {
      await client.query('INSERT INTO ai_assistant_turns (id, user_id, pet_id, question, answer, refused, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)', [row.id, row.userId, row.petId, row.question, row.answer, row.refused ? 1 : 0, row.createdAt]);
    },
    async listRecent(userId, petId, sinceIso, limit) {
      const { rows } = await client.query(
        'SELECT * FROM (SELECT * FROM ai_assistant_turns WHERE user_id = $1 AND pet_id = $2 AND created_at >= $3 ORDER BY created_at DESC, id DESC LIMIT $4) t ORDER BY created_at ASC, id ASC',
        [userId, petId, sinceIso, limit],
      );
      return rows.map(toTurn);
    },
    async trimPair(userId, petId, sinceIso, keep) {
      const result = await client.query(
        'DELETE FROM ai_assistant_turns WHERE user_id = $1 AND pet_id = $2 AND (created_at < $3 OR id NOT IN (SELECT id FROM ai_assistant_turns WHERE user_id = $1 AND pet_id = $2 AND created_at >= $3 ORDER BY created_at DESC, id DESC LIMIT $4))',
        [userId, petId, sinceIso, keep],
      );
      return result.rowCount ?? 0;
    },
    async deleteByUserPet(userId, petId) {
      return (await client.query('DELETE FROM ai_assistant_turns WHERE user_id = $1 AND pet_id = $2', [userId, petId])).rowCount ?? 0;
    },
    async deleteByUser(userId) {
      return (await client.query('DELETE FROM ai_assistant_turns WHERE user_id = $1', [userId])).rowCount ?? 0;
    },
    async deleteByPet(petId) {
      return (await client.query('DELETE FROM ai_assistant_turns WHERE pet_id = $1', [petId])).rowCount ?? 0;
    },
    async purgeBefore(sinceIso) {
      return (await client.query('DELETE FROM ai_assistant_turns WHERE created_at < $1', [sinceIso])).rowCount ?? 0;
    },
    async listPetIdsOfUser(userId) {
      return (await client.query('SELECT DISTINCT pet_id FROM ai_assistant_turns WHERE user_id = $1', [userId])).rows.map((r) => String(r['pet_id']));
    },
    async listUserIdsOfPet(petId) {
      return (await client.query('SELECT DISTINCT user_id FROM ai_assistant_turns WHERE pet_id = $1', [petId])).rows.map((r) => String(r['user_id']));
    },
  };
}
