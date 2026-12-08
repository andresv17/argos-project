/**
 * Repositorios en memoria del asistente de IA (022, T3268): misma semantica que SQLite (`0056`/`0057`) y PostgreSQL (`0052`/`0053`). Operan sobre el borrador de la transaccion de
 * `InMemoryUnitOfWork`. `ai_consents` cae con la cuenta (como `ON DELETE CASCADE`: lo hace `users.delete`); `ai_usage` OWNER solo se borra con `deleteOwner` (sin FK).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009
 */
import type { AiConsentRepository, AiUsageKey, AiUsageRepository } from '../../../application/ports/ai-usage.port.ts';

export interface AiUsageRow {
  readonly scope: string;
  readonly subjectKey: string;
  readonly day: string;
  readonly kind: string;
  readonly count: number;
  readonly costMicros: number;
}
export interface AiConsentRow {
  readonly userId: string;
  readonly purpose: string;
  readonly noticeVersion: string;
  readonly grantedAt: string;
}
export interface AiMemoryState {
  aiUsage?: AiUsageRow[];
  aiConsents?: AiConsentRow[];
}

const same = (r: AiUsageRow, k: AiUsageKey): boolean => r.scope === k.scope && r.subjectKey === k.subjectKey && r.day === k.day && r.kind === k.kind;

export function memoryAiUsageRepository(state: AiMemoryState): AiUsageRepository {
  const rows = (): AiUsageRow[] => (state.aiUsage ??= []);
  const bump = (k: AiUsageKey, by: number, cost: number): void => {
    const found = rows().find((r) => same(r, k));
    state.aiUsage = found === undefined ? [...rows(), { ...k, count: Math.max(by, 0), costMicros: cost }] : rows().map((r) => (r === found ? { ...r, count: Math.max(r.count + by, 0), costMicros: r.costMicros + cost } : r));
  };
  return {
    async used(key) {
      return rows().find((r) => same(r, key))?.count ?? 0;
    },
    async consume(key, max) {
      const used = rows().find((r) => same(r, key))?.count ?? 0;
      if (used >= max) return false;
      bump(key, 1, 0);
      return true;
    },
    async release(key) {
      if (rows().some((r) => same(r, key) && r.count > 0)) bump(key, -1, 0);
    },
    async addCost(fn, day, micros) {
      bump({ scope: 'COST', subjectKey: fn, day, kind: 'CALL' }, 1, Math.max(Math.floor(micros), 0));
    },
    async costOfMonth(month) {
      return rows().filter((r) => r.scope === 'COST' && r.day.startsWith(`${month}-`)).reduce((sum, r) => sum + r.costMicros, 0);
    },
    async deleteOwner(userId) {
      const before = rows().length;
      state.aiUsage = rows().filter((r) => !(r.scope === 'OWNER' && r.subjectKey === userId));
      return before - state.aiUsage.length;
    },
    async purgeBefore(day) {
      const before = rows().length;
      state.aiUsage = rows().filter((r) => r.day >= day);
      return before - state.aiUsage.length;
    },
  };
}

export function memoryAiConsentRepository(state: AiMemoryState): AiConsentRepository {
  const rows = (): AiConsentRow[] => (state.aiConsents ??= []);
  return {
    async find(userId, purpose, noticeVersion) {
      const f = rows().find((r) => r.userId === userId && r.purpose === purpose && r.noticeVersion === noticeVersion);
      return f === undefined ? null : { grantedAt: f.grantedAt };
    },
    async grant(userId, purpose, noticeVersion, grantedAt) {
      if (rows().some((r) => r.userId === userId && r.purpose === purpose && r.noticeVersion === noticeVersion)) return;
      state.aiConsents = [...rows(), { userId, purpose, noticeVersion, grantedAt }];
    },
    async withdraw(userId, purpose) {
      state.aiConsents = rows().filter((r) => !(r.userId === userId && r.purpose === purpose));
    },
  };
}
