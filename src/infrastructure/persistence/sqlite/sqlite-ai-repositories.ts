/**
 * Repositorios SQLite del asistente de IA (022, T3268; migraciones 0056 `ai_usage` y 0057 `ai_consents`). Todo corre dentro del `BEGIN IMMEDIATE` de la unidad de trabajo; SQL parametrizado sin
 * interpolacion. El consumo es `INSERT ... ON CONFLICT DO NOTHING` seguido de `UPDATE ... WHERE count < max` (atomico). SOLO contadores y costo: nunca texto (INV-022-004).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009, INV-ARCH-005
 */
import type { AiConsentRepository, AiUsageRepository } from '../../../application/ports/ai-usage.port.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteAiUsageRepository(db: SqliteDatabase): AiUsageRepository {
  const select = db.prepare<[string, string, string, string], { count: number }>('SELECT count FROM ai_usage WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ?');
  const ensure = db.prepare('INSERT INTO ai_usage (scope, subject_key, day, kind, count, cost_micros) VALUES (?, ?, ?, ?, 0, 0) ON CONFLICT (scope, subject_key, day, kind) DO NOTHING');
  const bump = db.prepare('UPDATE ai_usage SET count = count + 1 WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ? AND count < ?');
  const release = db.prepare('UPDATE ai_usage SET count = count - 1 WHERE scope = ? AND subject_key = ? AND day = ? AND kind = ? AND count > 0');
  const cost = db.prepare("UPDATE ai_usage SET count = count + 1, cost_micros = cost_micros + ? WHERE scope = 'COST' AND subject_key = ? AND day = ? AND kind = 'CALL'");
  const month = db.prepare<[string, string], { total: number | null }>("SELECT SUM(cost_micros) AS total FROM ai_usage WHERE scope = 'COST' AND day >= ? AND day < ?");
  const removeOwner = db.prepare("DELETE FROM ai_usage WHERE scope = 'OWNER' AND subject_key = ?");
  const purge = db.prepare('DELETE FROM ai_usage WHERE day < ?');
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
    async deleteOwner(userId) {
      return removeOwner.run(userId).changes;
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
