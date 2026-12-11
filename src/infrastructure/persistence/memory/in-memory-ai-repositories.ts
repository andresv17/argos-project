/**
 * Repositorios en memoria del asistente de IA (022, T3268): misma semantica que SQLite (`0056`/`0057`) y PostgreSQL (`0052`/`0053`). Operan sobre el borrador de la transaccion de
 * `InMemoryUnitOfWork`. `ai_consents` cae con la cuenta (como `ON DELETE CASCADE`: lo hace `users.delete`); `ai_usage` OWNER solo se borra con `deleteOwner` (sin FK).
 *
 * @implements REQ-IAD22-004, REQ-IAD22-007, REQ-IAD22-010, REQ-IAD22-011, REQ-IAD22-012, INV-022-004, INV-022-009
 */
import type { AssistantTurnRepository, AssistantTurnRow } from '../../../application/ports/ai-assistant-turns.port.ts';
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
  /** 023 (T3619): contador de vida por enlace del veterinario (equivale a `share_link_ai_usage`). */
  vetLinkTotals?: Array<{ readonly linkId: string; readonly count: number }>;
  aiConsents?: AiConsentRow[];
  aiAssistantTurns?: AssistantTurnRow[];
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
    async usedInMonth(userId, month) {
      return rows().filter((r) => r.scope === 'OWNER' && r.kind === 'CALL' && r.subjectKey === userId && r.day.startsWith(`${month}-`)).reduce((sum, r) => sum + r.count, 0);
    },
    async deleteOwner(userId) {
      const before = rows().length;
      state.aiUsage = rows().filter((r) => !(r.scope === 'OWNER' && (r.subjectKey === userId || r.subjectKey === `sug:${userId}` || r.subjectKey === `win:${userId}` || r.subjectKey === `sm:${userId}`)));
      return before - state.aiUsage.length;
    },
    async resetOwner(subjectKey, fromDay) {
      const before = rows().length;
      state.aiUsage = rows().filter((r) => !(r.scope === 'OWNER' && r.subjectKey === subjectKey && r.day >= fromDay));
      return before - state.aiUsage.length;
    },
    async setCount(k, count) {
      const value = Math.max(Math.floor(count), 0);
      const found = rows().find((r) => same(r, k));
      state.aiUsage = found === undefined ? [...rows(), { ...k, count: value, costMicros: 0 }] : rows().map((r) => (r === found ? { ...r, count: value } : r));
    },
    async consumeLinkTotal(linkId, max) {
      const totals = (state.vetLinkTotals ??= []);
      const used = totals.find((t) => t.linkId === linkId)?.count ?? 0;
      if (used >= max) return false;
      state.vetLinkTotals = [...totals.filter((t) => t.linkId !== linkId), { linkId, count: used + 1 }];
      return true;
    },
    async releaseLinkTotal(linkId) {
      const totals = (state.vetLinkTotals ??= []);
      const used = totals.find((t) => t.linkId === linkId)?.count ?? 0;
      if (used > 0) state.vetLinkTotals = [...totals.filter((t) => t.linkId !== linkId), { linkId, count: used - 1 }];
    },
    async usedLinkTotal(linkId) {
      return (state.vetLinkTotals ??= []).find((t) => t.linkId === linkId)?.count ?? 0;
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

/** Historial del asistente (E1, T3435): misma semantica que SQLite (`0060`) y PostgreSQL (`0056`). El borrado con la cuenta y la mascota lo hacen `users.delete` y `pets.delete` (como `ON DELETE CASCADE`). */
export function memoryAiAssistantTurnRepository(state: AiMemoryState): AssistantTurnRepository {
  const rows = (): AssistantTurnRow[] => (state.aiAssistantTurns ??= []);
  const remove = (keep: (r: AssistantTurnRow) => boolean): number => {
    const before = rows().length;
    state.aiAssistantTurns = rows().filter(keep);
    return before - state.aiAssistantTurns.length;
  };
  const byPair = (userId: string, petId: string): AssistantTurnRow[] => rows().filter((r) => r.userId === userId && r.petId === petId).sort((a, b) => (a.createdAt === b.createdAt ? 0 : a.createdAt < b.createdAt ? -1 : 1));
  return {
    async insert(row) {
      state.aiAssistantTurns = [...rows(), { ...row }];
    },
    async listRecent(userId, petId, sinceIso, limit) {
      const valid = byPair(userId, petId).filter((r) => r.createdAt >= sinceIso);
      return valid.slice(Math.max(valid.length - limit, 0)).map((r) => ({ ...r }));
    },
    async trimPair(userId, petId, sinceIso, keep) {
      const valid = byPair(userId, petId).filter((r) => r.createdAt >= sinceIso);
      const kept = new Set(valid.slice(Math.max(valid.length - keep, 0)).map((r) => r.id));
      return remove((r) => !(r.userId === userId && r.petId === petId) || kept.has(r.id));
    },
    async deleteByUserPet(userId, petId) {
      return remove((r) => !(r.userId === userId && r.petId === petId));
    },
    async deleteByUser(userId) {
      return remove((r) => r.userId !== userId);
    },
    async deleteByPet(petId) {
      return remove((r) => r.petId !== petId);
    },
    async purgeBefore(sinceIso) {
      return remove((r) => r.createdAt >= sinceIso);
    },
    async listPetIdsOfUser(userId) {
      return [...new Set(rows().filter((r) => r.userId === userId).map((r) => r.petId))];
    },
    async listUserIdsOfPet(petId) {
      return [...new Set(rows().filter((r) => r.petId === petId).map((r) => r.userId))];
    },
  };
}
