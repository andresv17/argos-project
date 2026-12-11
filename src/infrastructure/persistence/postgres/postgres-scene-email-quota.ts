/**
 * Repositorio PostgreSQL de la cuota por correo (feature 017, T2421; migracion 0045; AD-17-30), con paridad con SQLite (0049) y memoria. SQL parametrizado `$n` sin interpolacion; el incremento es
 * `INSERT ... ON CONFLICT DO NOTHING` y `UPDATE ... WHERE consumed < max` (bloqueo de fila, atomico bajo concurrencia). El CHECK de la tabla rechaza una clave que no sea hex minusculas de 64.
 *
 * @implements REQ-BUG17-014, EDGE-017-020, EDGE-017-021, REQ-PG-002, INV-ARCH-005
 */
import type { SceneEmailQuotaRepository } from '../../../application/ports/scene-email-quota.port.ts';
import { SCENE_QUOTA_KEY_PATTERN } from '../../../domain/scene/scene-quota-key.ts';
import { invalidQuotaKeyError } from '../memory/in-memory-scene-email-quota.ts';
import type { PoolClientLike } from './postgres-database.ts';

export function postgresSceneEmailQuotaRepository(client: PoolClientLike): SceneEmailQuotaRepository {
  return {
    async used(emailKey, windowKey) {
      const { rows } = await client.query('SELECT consumed_generations FROM scene_email_quota_usage WHERE email_key = $1 AND window_key = $2', [emailKey, windowKey]);
      return rows[0] === undefined ? 0 : Number(rows[0]['consumed_generations']);
    },
    async consume({ emailKey, windowKey, max, now }) {
      if (!SCENE_QUOTA_KEY_PATTERN.test(emailKey)) throw invalidQuotaKeyError();
      await client.query('INSERT INTO scene_email_quota_usage (email_key, window_key, consumed_generations, updated_at) VALUES ($1, $2, 0, $3) ON CONFLICT (email_key, window_key) DO NOTHING', [emailKey, windowKey, now]);
      const result = await client.query(
        'UPDATE scene_email_quota_usage SET consumed_generations = consumed_generations + 1, updated_at = $1 WHERE email_key = $2 AND window_key = $3 AND consumed_generations < $4',
        [now, emailKey, windowKey, max],
      );
      return (result.rowCount ?? 0) === 1;
    },
    async deleteByKey(emailKey) {
      const result = await client.query('DELETE FROM scene_email_quota_usage WHERE email_key = $1', [emailKey]);
      return result.rowCount ?? 0;
    },
    async purgeExpired(current) {
      const result = await client.query(
        "DELETE FROM scene_email_quota_usage WHERE (char_length(window_key) = 10 AND window_key < $1) OR (char_length(window_key) = 8 AND substr(window_key, 1, 1) <> 'M' AND window_key < $2) OR (char_length(window_key) = 7 AND window_key < $3) OR (char_length(window_key) = 8 AND substr(window_key, 1, 1) = 'M' AND window_key < $4) OR char_length(window_key) NOT IN (7, 8, 10)",
        [current.DAY, current.WEEK, current.MONTH, `M${current.MONTH}`],
      );
      return result.rowCount ?? 0;
    },
  };
}
