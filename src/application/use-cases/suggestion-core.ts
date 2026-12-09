/**
 * Nucleo transaccional del envio de una sugerencia (022, Bloque F, #34; T3311; REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, INV-022-006, INV-022-008, EDGE-022-006, EDGE-022-007).
 * Orden de la derivada (d) del contrato: cupo DIARIO (dia civil Bogota) antes que PENDIENTES (derivado por grupo efectivo). Todo en UNA transaccion con bloqueo por usuario: dos envios
 * simultaneos del mismo usuario nunca superan el tope. Guarda el texto en un grupo propio `Otro` / `UNCLASSIFIED` / `Pending Review` (la clasificacion con IA es F2 y no reintenta; INV-022-006).
 * El servidor elige el personaje de presentacion (aleatorio inyectado) y NO lo persiste (decision 10, INV-022-008).
 *
 * @implements REQ-SUG22-003, REQ-SUG22-008, REQ-SUG22-009, INV-022-006, INV-022-008, EDGE-022-006, EDGE-022-007
 */
import { bogotaDayBounds, decideSuggestionQuota } from '../../domain/suggestions/suggestion-quota.ts';
import { countPendingForUser, type GroupNode } from '../../domain/suggestions/suggestion-groups.ts';
import { pickOperator } from '../../domain/suggestions/suggestion-operators.ts';
import { DomainError, ERROR_CATALOG } from '../../generated/v44/index.ts';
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

export async function submitSuggestionCore(uow: UnitOfWorkPort, input: SubmitSuggestionInput): Promise<SubmitSuggestionResult> {
  return uow.runInTransaction(async (r) => {
    await r.suggestions.lockUser(input.userId);
    const operator = pickOperator(await r.suggestionOperators.list(), input.random);
    if (operator === null) throw new DomainError('ERR-SUG-INVALID', 'No hay un personaje de presentación activo.');
    const { fromIso, toIso } = bogotaDayBounds(input.day);
    const dailyUsed = await r.suggestions.countCreatedBetween(input.userId, fromIso, toIso);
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
