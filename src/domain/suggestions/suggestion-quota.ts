/**
 * Cupos de Sugerencias (022, Bloque F, #34): limites del dia civil `America/Bogota` (UTC-5 fijo, sin horario de verano) y decision del cupo con el orden de la derivada (d) del contrato:
 * DIARIO antes que PENDIENTES. Dominio puro y sin `Date` (INV-ARCH-001).
 *
 * @implements REQ-SUG22-008, REQ-SUG22-009, EDGE-022-006
 */
import { shiftIsoDate } from '../ai/ai-days.ts';

const BOGOTA_MIDNIGHT_UTC = 'T05:00:00.000Z';

/** Intervalo `[fromIso, toIso)` en UTC del dia civil Bogota `day` (`YYYY-MM-DD`); las marcas ISO canonicas comparan en orden lexicografico. */
export function bogotaDayBounds(day: string): { readonly fromIso: string; readonly toIso: string } {
  return { fromIso: `${day}${BOGOTA_MIDNIGHT_UTC}`, toIso: `${shiftIsoDate(day, 1)}${BOGOTA_MIDNIGHT_UTC}` };
}

export interface QuotaInput {
  readonly dailyUsed: number;
  readonly dailyLimit: number;
  readonly pendingUsed: number;
  readonly pendingCap: number;
}
export type QuotaDecision =
  | { readonly ok: true; readonly dailyRemaining: number; readonly pendingRemaining: number }
  | { readonly ok: false; readonly reason: 'DAILY' | 'PENDING' };

const positive = (n: number): boolean => Number.isInteger(n) && n > 0;

/** Decide si cabe UNA sugerencia mas. Limites no enteros positivos cierran en falso. `dailyRemaining`/`pendingRemaining` son lo que queda DESPUES de guardarla. */
export function decideSuggestionQuota(q: QuotaInput): QuotaDecision {
  if (!positive(q.dailyLimit) || q.dailyUsed >= q.dailyLimit) return { ok: false, reason: 'DAILY' };
  if (!positive(q.pendingCap) || q.pendingUsed >= q.pendingCap) return { ok: false, reason: 'PENDING' };
  return { ok: true, dailyRemaining: q.dailyLimit - q.dailyUsed - 1, pendingRemaining: q.pendingCap - q.pendingUsed - 1 };
}
