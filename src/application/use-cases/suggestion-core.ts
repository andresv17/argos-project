/**
 * Nucleo transaccional del envio de una sugerencia (022, Bloque F, #34; T3311; REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, INV-022-006, INV-022-008, EDGE-022-006, EDGE-022-007).
 * Orden de la derivada (d) del contrato: cupo DIARIO (dia civil Bogota) antes que PENDIENTES (derivado por grupo efectivo). Todo en UNA transaccion con bloqueo por usuario: dos envios
 * simultaneos del mismo usuario nunca superan el tope. Guarda el texto en un grupo propio `Otro` / `UNCLASSIFIED` / `Pending Review` (la clasificacion con IA es F2 y no reintenta; INV-022-006).
 * El servidor elige el personaje de presentacion (aleatorio inyectado) y NO lo persiste (decision 10, INV-022-008).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, INV-022-006, INV-022-008, EDGE-022-006, EDGE-022-007
 */
import type { AiUsageKey } from '../ports/ai-usage.port.ts';
import { nextPeriodStartDay } from '../../domain/ai/ai-days.ts';
import { bogotaDayBounds, decideSuggestionQuota } from '../../domain/suggestions/suggestion-quota.ts';
import { countPendingForUser, type GroupNode } from '../../domain/suggestions/suggestion-groups.ts';
import { pickOperator } from '../../domain/suggestions/suggestion-operators.ts';
import { DomainError } from '../../generated/v44/index.ts';
// 023 (T3607, error-catalog 0.2.2): las plantillas diarias dicen «hora local»; v44 queda congelado, el texto sale del catalogo v45.
import { ERROR_CATALOG } from '../../generated/v45/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { UnitOfWorkPort } from '../ports/unit-of-work.port.ts';
import type { SuggestionGroupRow } from '../ports/suggestions.port.ts';

/** 429 `ERR-SUG-DAILY-LIMIT` o `ERR-SUG-PENDING-CAP` (con `limit`; el diario lleva ademas `resetsAt`). */
export class SuggestionQuotaError extends DomainError {
  constructor(
    readonly kind: 'DAILY' | 'PENDING',
    readonly limit: number,
    readonly resetsAt: string | null,
  ) {
    super(kind === 'DAILY' ? 'ERR-SUG-DAILY-LIMIT' : 'ERR-SUG-PENDING-CAP', (kind === 'DAILY' ? ERROR_CATALOG['ERR-SUG-DAILY-LIMIT'].detailTemplate : ERROR_CATALOG['ERR-SUG-PENDING-CAP'].detailTemplate).replace('{resetsAtLocal}', '00:00').replace('{limit}', String(limit)));
    this.name = 'SuggestionQuotaError';
  }
}

export interface SubmitSuggestionInput {
  readonly userId: string;
  /** Texto ya validado (`validateSuggestionText`). */
  readonly text: string;
  /** Instante ISO UTC del envio (ClockPort). */
  readonly now: string;
  /** Dia civil Bogota de `now` (ClockPort). */
  readonly day: string;
  readonly dailyLimit: number;
  readonly pendingCap: number;
  /** 023 (T3618, 1.15.2 (c5)(c6)): topes mensuales global y personal; ausentes = sin tope mensual (llamadores antiguos). */
  readonly globalMonthlyMax?: number;
  readonly userMonthlyLimit?: number;
  readonly newId: () => string;
  /** Aleatorio en [0, 1] inyectado para elegir el personaje. */
  readonly random: number;
}

export interface SubmitSuggestionResult {
  readonly suggestionId: string;
  readonly groupId: string;
  readonly createdAt: string;
  /** Personaje de presentacion elegido (NO se persiste junto a la sugerencia). */
  readonly operator: { readonly id: string; readonly name: string; readonly message: string; readonly photoObjectId: string | null };
  readonly dailyRemaining: number;
  readonly pendingRemaining: number;
}

const RESET_SUFFIX = 'T05:00:00.000Z';

/** Grupos alcanzables siguiendo `mergedInto` desde `ids` (cierre), para resolver el grupo efectivo. */
export async function loadGroupClosure(r: RepositorySet, ids: readonly string[]): Promise<Map<string, GroupNode>> {
  const nodes = new Map<string, GroupNode>();
  let pending = [...new Set(ids)];
  while (pending.length > 0) {
    const rows = await r.suggestionGroups.findMany(pending);
    const next = new Set<string>();
    for (const row of rows) {
      nodes.set(row.id, { id: row.id, status: row.status, mergedInto: row.mergedInto });
      if (row.mergedInto !== null && !nodes.has(row.mergedInto)) next.add(row.mergedInto);
    }
    pending = [...next];
  }
  return nodes;
}

/** Contador de envios del dia (`ai_usage` OWNER, clave `sug:<userId>`): cuenta lo ENVIADO y NO baja al borrar una sugerencia propia (orden de Neo 2026-12-09). Sin texto (INV-022-004). */
export const suggestionDailyKey = (userId: string, day: string): AiUsageKey => ({ scope: 'OWNER', subjectKey: `sug:${userId}`, day, kind: 'CALL' });
/** Contador GLOBAL de envios del mes civil (`ai_usage` GLOBAL, `m:sug`, dia 1 del mes; 023 T3618, 1.15.2 (c5)). Solo un entero. */
export const suggestionGlobalMonthlyKey = (day: string): AiUsageKey => ({ scope: 'GLOBAL', subjectKey: 'm:sug', day: `${day.slice(0, 7)}-01`, kind: 'CALL' });
/** Contador PERSONAL de envios del mes civil (`ai_usage` OWNER, `sm:<usuario>`, dia 1 del mes; 023 T3618, 1.15.2 (c6)). Lo cubre el reinicio por usuario y de SUPER_ADMIN. */
export const suggestionUserMonthlyKey = (userId: string, day: string): AiUsageKey => ({ scope: 'OWNER', subjectKey: `sm:${userId}`, day: `${day.slice(0, 7)}-01`, kind: 'CALL' });
const SUGGESTION_DAILY_COUNTER_MAX = 1_000_000;

/**
 * Envios del dia: el mayor entre el contador y las filas vivas (las filas cubren lo enviado antes de existir el contador). 023 (T3577): el reinicio por usuario de `/admin` deja una LINEA BASE (el conteo de filas
 * vivas del dia en ese instante, fila `REFUSAL` de `sug:<usuario>`, no usada de otro modo): las filas ya enviadas no cuentan de nuevo y solo suman los envios posteriores.
 */
export async function suggestionDailyUsed(r: RepositorySet, userId: string, day: string, fromIso: string, toIso: string): Promise<number> {
  const counted = await r.aiUsage.used(suggestionDailyKey(userId, day));
  const baseline = await r.aiUsage.used({ ...suggestionDailyKey(userId, day), kind: 'REFUSAL' });
  return Math.max(counted, Math.max((await r.suggestions.countCreatedBetween(userId, fromIso, toIso)) - baseline, 0));
}

export async function submitSuggestionCore(uow: UnitOfWorkPort, input: SubmitSuggestionInput): Promise<SubmitSuggestionResult> {
  return uow.runInTransaction(async (r) => {
    await r.suggestions.lockUser(input.userId);
    const operator = pickOperator(await r.suggestionOperators.list(), input.random);
    if (operator === null) throw new DomainError('ERR-SUG-INVALID', 'No hay un personaje de presentación activo.');
    // 023 (T3618, 1.15.2 (d)): orden global mensual -> personal mensual -> diario -> pendientes. Un bloqueo posterior lanza dentro de la transaccion y revierte los contadores mensuales ya sumados
    // (la unidad se devuelve si el envio no se guarda).
    const monthResetsAt = `${nextPeriodStartDay('MONTH', input.day)}${RESET_SUFFIX}`;
    if (input.globalMonthlyMax !== undefined && !(await r.aiUsage.consume(suggestionGlobalMonthlyKey(input.day), input.globalMonthlyMax))) throw new SuggestionQuotaError('DAILY', input.globalMonthlyMax, monthResetsAt);
    if (input.userMonthlyLimit !== undefined && !(await r.aiUsage.consume(suggestionUserMonthlyKey(input.userId, input.day), input.userMonthlyLimit))) throw new SuggestionQuotaError('DAILY', input.userMonthlyLimit, monthResetsAt);
    const { fromIso, toIso } = bogotaDayBounds(input.day);
    const dailyUsed = await suggestionDailyUsed(r, input.userId, input.day, fromIso, toIso);
    const groupIds = await r.suggestions.groupIdsOfUser(input.userId);
    const pendingUsed = countPendingForUser(groupIds, await loadGroupClosure(r, groupIds));
    const decision = decideSuggestionQuota({ dailyUsed, dailyLimit: input.dailyLimit, pendingUsed, pendingCap: input.pendingCap });
    if (!decision.ok) {
      if (decision.reason === 'DAILY') throw new SuggestionQuotaError('DAILY', input.dailyLimit, `${toIso.slice(0, 10)}${RESET_SUFFIX}`);
      throw new SuggestionQuotaError('PENDING', input.pendingCap, null);
    }
    const group: SuggestionGroupRow = {
      id: input.newId(),
      status: 'Pending Review',
      priority: null,
      category: 'Otro',
      title: input.text.slice(0, 200),
      publicTitle: null,
      publicDescription: null,
      mergedInto: null,
      embedding: null,
      classificationStatus: 'UNCLASSIFIED',
      createdAt: input.now,
      updatedAt: input.now,
    };
    await r.suggestionGroups.insert(group);
    await r.aiUsage.consume(suggestionDailyKey(input.userId, input.day), SUGGESTION_DAILY_COUNTER_MAX);
    const suggestionId = input.newId();
    await r.suggestions.insert({ id: suggestionId, userId: input.userId, groupId: group.id, body: input.text, createdAt: input.now });
    return {
      suggestionId,
      groupId: group.id,
      createdAt: input.now,
      operator: { id: operator.id, name: operator.name, message: operator.message, photoObjectId: operator.photoObjectId },
      dailyRemaining: decision.dailyRemaining,
      pendingRemaining: decision.pendingRemaining,
    };
  });
}
