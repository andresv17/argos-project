/**
 * Repositorio en memoria de la cuota por correo (feature 017, T2421; AD-17-30): misma semantica que SQLite (`0049`) y PostgreSQL (`0045`): PK `(emailKey, windowKey)`, CHECK de la clave (64 hex
 * minusculas), incremento hasta el maximo, borrado por clave y purga de ventanas vencidas por formato. Opera sobre el borrador de la transaccion de `InMemoryUnitOfWork`. Sin claves foraneas.
 *
 * @implements REQ-BUG17-014, EDGE-017-020, EDGE-017-021, INV-ARCH-005
 */
import type { SceneEmailQuotaRepository } from '../../../application/ports/scene-email-quota.port.ts';
import { SCENE_QUOTA_KEY_PATTERN } from '../../../domain/scene/scene-quota-key.ts';

export interface SceneEmailQuotaRow {
  readonly emailKey: string;
  readonly windowKey: string;
  readonly consumedGenerations: number;
  readonly updatedAt: string;
}

export interface SceneEmailQuotaMemoryState {
  sceneEmailQuota?: SceneEmailQuotaRow[];
}

/** Error sin eco de la clave (criterio (e) del acta). */
export const invalidQuotaKeyError = (): Error => new Error('Clave de cuota inválida');

export function memorySceneEmailQuotaRepository(state: SceneEmailQuotaMemoryState): SceneEmailQuotaRepository {
  const rows = (): SceneEmailQuotaRow[] => (state.sceneEmailQuota ??= []);
  return {
    async used(emailKey, windowKey) {
      return rows().find((r) => r.emailKey === emailKey && r.windowKey === windowKey)?.consumedGenerations ?? 0;
    },
    async consume({ emailKey, windowKey, max, now }) {
      if (!SCENE_QUOTA_KEY_PATTERN.test(emailKey)) throw invalidQuotaKeyError();
      const existing = rows().find((r) => r.emailKey === emailKey && r.windowKey === windowKey);
      if (existing === undefined) {
        if (max < 1) return false;
        state.sceneEmailQuota = [...rows(), { emailKey, windowKey, consumedGenerations: 1, updatedAt: now }];
        return true;
      }
      if (existing.consumedGenerations >= max) return false;
      state.sceneEmailQuota = rows().map((r) => (r === existing ? { ...r, consumedGenerations: r.consumedGenerations + 1, updatedAt: now } : r));
      return true;
    },
    async deleteByKey(emailKey) {
      const before = rows().length;
      state.sceneEmailQuota = rows().filter((r) => r.emailKey !== emailKey);
      return before - state.sceneEmailQuota.length;
    },
    async purgeExpired(current) {
      const expired = (windowKey: string): boolean => {
        if (windowKey.length === 10) return windowKey < current.DAY;
        // 023 (T3618, admin-parameters 1.15.2 (c2)): `M`+YYYY-MM (cuota mensual personal) mide 8 como la semana ISO; se distingue por el prefijo.
        if (windowKey.length === 8) return windowKey.startsWith('M') ? windowKey < `M${current.MONTH}` : windowKey < current.WEEK;
        if (windowKey.length === 7) return windowKey < current.MONTH;
        return true;
      };
      const before = rows().length;
      state.sceneEmailQuota = rows().filter((r) => !expired(r.windowKey));
      return before - state.sceneEmailQuota.length;
    },
  };
}
