/**
 * Repositorios SQLite del asistente de IA (022, T3268; migraciones 0056 `ai_usage` y 0057 `ai_consents`). Todo corre dentro del `BEGIN IMMEDIATE` de la unidad de trabajo; SQL parametrizado sin
 * interpolacion. El consumo es `INSERT ... ON CONFLICT DO NOTHING` seguido de `UPDATE ... WHERE count < max` (atomico). SOLO contadores y costo: nunca texto (INV-022-004).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009, INV-ARCH-005
 */
import type { AssistantTurnRepository, AssistantTurnRow } from '../../../application/ports/ai-assistant-turns.port.ts';
import type { AiConsentRepository, AiUsageRepository } from '../../../application/ports/ai-usage.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteAiUsageRepository(db: SqliteDatabase): AiUsageRepository {
  const select = db.prepare<[string, string, string, string], { count: number }>('SELECT count FROM ai_usage WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ?');
  const ensure = db.prepare('INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES (?, ?, ?, ?, 0, 0) ON CONFLICT (scope, subject_key, day, kind) DO NOTHING');
  const bump = db.prepare('UPDATE ai_usage SET count = count + 1 WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ? AND count < ?');
  const release = db.prepare('UPDATE ai_usage SET count = count - 1 WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ? AND count > 0');
  const cost = db.prepare("UPDATE ai_usage SET count = count + 1, cost_micros = cost_micros + ? WHERE scope = 'COST' AND subject_key = ? AND day = ? AND kind = 'CALL'");
  const month = db.prepare<[string, string], { total: number | null }>("SELECT SUM(cost_micros) AS total FROM ai_usage WHERE scope = 'COST' AND day >= ? AND day < ?");
  const monthOwner = db.prepare<[string, string, string], { total: number | null }>("SELECT SUM(count) AS total FROM ai_usage WHERE scope = 'OWNER' AND kind = 'CALL' AND subject_key = ? AND day >= ? AND day < ?");
  const removeOwner = db.prepare("DELETE FROM ai_usage WHERE scope = 'OWNER' AND subject_key IN (?, 'sug:' || ?, 'win:' || ?, 'sm:' || ?)");
  const resetOwner = db.prepare("DELETE FROM ai_usage WHERE scope = 'OWNER' AND subject_key = ? AND day >= ?");
  const setCount = db.prepare('UPDATE ai_usage SET count = ? WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ?');
  const purge = db.prepare('DELETE FROM ai_usage WHERE day < ?');
  const linkEnsure = db.prepare('INSERT INTO share_link_ai_usage (link_id, count) VALUES (?, 0) ON CONFLICT (link_id) DO NOTHING');
  const linkBump = db.prepare('UPDATE share_link_ai_usage SET count = count + 1 WHERE link_id = ? AND count < ?');
  const linkRelease = db.prepare('UPDATE share_link_ai_usage SET count = count - 1 WHERE link_id = ? AND count > 0');
  const linkSelect = db.prepare<[string], { count: number }>('SELECT count FROM share_link_ai_usage WHERE link_id = ?');
  return {
    async used(k) {
      return select.get(k.scope, k.subjectKey, k.day, k.kind)?.count ?? 0;
    },
    async consume(k, max) {
      ensure.run(k.scope, k.subjectKey, k.day, k.kind);
      return bump.run(k.scope, k.subjectKey, k.day, k.kind, max).changes === 1;
    },
    async release(k) {
      release.run(k.scope, k.subjectKey, k.day, k.kind);
    },
    async addCost(fn, day, micros) {
      ensure.run('COST', fn, day, 'CALL');
      cost.run(Math.max(Math.floor(micros), 0), fn, day);
    },
    async costOfMonth(m) {
      return month.get(`${m}-01`, `${m}-32`)?.total ?? 0;
    },
    async usedInMonth(userId, m) {
      return monthOwner.get(userId, `${m}-01`, `${m}-32`)?.total ?? 0;
    },
    async deleteOwner(userId) {
      return removeOwner.run(userId, userId, userId, userId).changes;
    },
    async resetOwner(subjectKey, fromDay) {
      return resetOwner.run(subjectKey, fromDay).changes;
    },
    async setCount(k, count) {
      ensure.run(k.scope, k.subjectKey, k.day, k.kind);
      setCount.run(Math.max(Math.floor(count), 0), k.scope, k.subjectKey, k.day, k.kind);
    },
    async consumeLinkTotal(linkId, max) {
      linkEnsure.run(linkId);
      return linkBump.run(linkId, max).changes === 1;
    },
    async releaseLinkTotal(linkId) {
      linkRelease.run(linkId);
    },
    async usedLinkTotal(linkId) {
      return linkSelect.get(linkId)?.count ?? 0;
    },
    async purgeBefore(day) {
      return purge.run(day).changes;
    },
  };
}

export function sqliteAiConsentRepository(db: SqliteDatabase): AiConsentRepository {
  const select = db.prepare<[string, string, string], { granted_at: string }>('SELECT granted_at FROM ai_consents WHERE user_id = ? AND purpose = ? AND notice_version = ?');
  const insert = db.prepare('INSERT INTO ai_consents (user_id, purpose, notice_version, granted_at) VALUES (?, ?, ?, ?) ON CONFLICT (user_id, purpose, notice_version) DO NOTHING');
  const remove = db.prepare('DELETE FROM ai_consents WHERE user_id = ? AND purpose = ?');
  return {
    async find(userId, purpose, noticeVersion) {
      const row = select.get(userId, purpose, noticeVersion);
      return row === undefined ? null : { grantedAt: row.granted_at };
    },
    async grant(userId, purpose, noticeVersion, grantedAt) {
      insert.run(userId, purpose, noticeVersion, grantedAt);
    },
    async withdraw(userId, purpose) {
      remove.run(userId, purpose);
    },
  };
}

interface TurnDbRow {
  id: string;
  user_id: string;
  pet_id: string;
  question: string;
  answer: string;
  refused: number;
  created_at: string;
}
const toTurn = (r: TurnDbRow): AssistantTurnRow => ({ id: r.id, userId: r.user_id, petId: r.pet_id, question: r.question, answer: r.answer, refused: r.refused === 1, createdAt: r.created_at });

/** Historial del asistente (E1, T3435; migracion 0060). SQL parametrizado; el texto solo vive en esta tabla. */
export function sqliteAiAssistantTurnRepository(db: SqliteDatabase): AssistantTurnRepository {
  const insert = db.prepare('INSERT INTO ai_assistant_turns (id, user_id, pet_id, question, answer, refused, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const recent = db.prepare<[string, string, string, number], TurnDbRow>(
    'SELECT * FROM (SELECT * FROM ai_assistant_turns WHERE user_id = ? AND pet_id = ? AND created_at >= ? ORDER BY created_at DESC, id DESC LIMIT ?) ORDER BY created_at ASC, id ASC',
  );
  const trim = db.prepare(
    'DELETE FROM ai_assistant_turns WHERE user_id = ? AND pet_id = ? AND (created_at < ? OR id NOT IN (SELECT id FROM ai_assistant_turns WHERE user_id = ? AND pet_id = ? AND created_at >= ? ORDER BY created_at DESC, id DESC LIMIT ?))',
  );
  const byPair = db.prepare('DELETE FROM ai_assistant_turns WHERE user_id = ? AND pet_id = ?');
  const byUser = db.prepare('DELETE FROM ai_assistant_turns WHERE user_id = ?');
  const byPet = db.prepare('DELETE FROM ai_assistant_turns WHERE pet_id = ?');
  const purge = db.prepare('DELETE FROM ai_assistant_turns WHERE created_at < ?');
  const pets = db.prepare<[string], { pet_id: string }>('SELECT DISTINCT pet_id FROM ai_assistant_turns WHERE user_id = ?');
  const users = db.prepare<[string], { user_id: string }>('SELECT DISTINCT user_id FROM ai_assistant_turns WHERE pet_id = ?');
  return {
    async insert(row) {
      insert.run(row.id, row.userId, row.petId, row.question, row.answer, row.refused ? 1 : 0, row.createdAt);
    },
    async listRecent(userId, petId, sinceIso, limit) {
      return recent.all(userId, petId, sinceIso, limit).map(toTurn);
    },
    async trimPair(userId, petId, sinceIso, keep) {
      return trim.run(userId, petId, sinceIso, userId, petId, sinceIso, keep).changes;
    },
    async deleteByUserPet(userId, petId) {
      return byPair.run(userId, petId).changes;
    },
    async deleteByUser(userId) {
      return byUser.run(userId).changes;
    },
    async deleteByPet(petId) {
      return byPet.run(petId).changes;
    },
    async purgeBefore(sinceIso) {
      return purge.run(sinceIso).changes;
    },
    async listPetIdsOfUser(userId) {
      return pets.all(userId).map((r) => r.pet_id);
    },
    async listUserIdsOfPet(petId) {
      return users.all(petId).map((r) => r.user_id);
    },
  };
}
