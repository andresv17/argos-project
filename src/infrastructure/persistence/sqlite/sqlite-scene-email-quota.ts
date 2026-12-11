/**
 * Repositorio SQLite de la cuota por correo (feature 017, T2421; migracion 0049; AD-17-30). Todo corre dentro del `BEGIN IMMEDIATE` de la unidad de trabajo. SQL parametrizado, sin interpolacion;
 * el incremento es `INSERT ... ON CONFLICT DO NOTHING` seguido de `UPDATE ... WHERE consumed < max` (atomico). El CHECK de la tabla rechaza una clave que no sea hex minusculas de 64 caracteres.
 *
 * @implements REQ-BUG17-014, EDGE-017-020, EDGE-017-021, INV-ARCH-005
 */
import type { SceneEmailQuotaRepository } from '../../../application/ports/scene-email-quota.port.ts';
import { SCENE_QUOTA_KEY_PATTERN } from '../../../domain/scene/scene-quota-key.ts';
import { invalidQuotaKeyError } from '../memory/in-memory-scene-email-quota.ts';
import type { SqliteDatabase } from './sqlite-database.ts';

export function sqliteSceneEmailQuotaRepository(db: SqliteDatabase): SceneEmailQuotaRepository {
  const select = db.prepare<[string, string], { consumed_generations: number }>('SELECT consumed_generations FROM scene_email_quota_usage WHERE email_key = ? AND window_key = ?');
  const ensure = db.prepare('INSERT INTO scene_email_quota_usage (email_key, window_key, consumed_generations, updated_at) VALUES (?, ?, 0, ?) ON CONFLICT (email_key, window_key) DO NOTHING');
  const bump = db.prepare('UPDATE scene_email_quota_usage SET consumed_generations = consumed_generations + 1, updated_at = ? WHERE email_key = ? AND window_key = ? AND consumed_generations < ?');
  const remove = db.prepare('DELETE FROM scene_email_quota_usage WHERE email_key = ?');
  const purge = db.prepare(
    "DELETE FROM scene_email_quota_usage WHERE (length(window_key) = 10 AND window_key < ?) OR (length(window_key) = 8 AND substr(window_key, 1, 1) <> 'M' AND window_key < ?) OR (length(window_key) = 7 AND window_key < ?) OR (length(window_key) = 8 AND substr(window_key, 1, 1) = 'M' AND window_key < ?) OR length(window_key) NOT IN (7, 8, 10)",
  );
  return {
    async used(emailKey, windowKey) {
      return select.get(emailKey, windowKey)?.consumed_generations ?? 0;
    },
    async consume({ emailKey, windowKey, max, now }) {
      if (!SCENE_QUOTA_KEY_PATTERN.test(emailKey)) throw invalidQuotaKeyError();
      ensure.run(emailKey, windowKey, now);
      return bump.run(now, emailKey, windowKey, max).changes === 1;
    },
    async deleteByKey(emailKey) {
      return remove.run(emailKey).changes;
    },
    async purgeExpired(current) {
      return purge.run(current.DAY, current.WEEK, current.MONTH, `M${current.MONTH}`).changes;
    },
  };
}
