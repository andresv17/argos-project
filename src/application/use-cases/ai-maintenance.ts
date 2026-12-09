/**
 * Mantenimiento del asistente de IA (022, T3268; REQ-IAD22-007, D22-14): retencion de 35 dias de `ai_usage` (contadores y costo; nunca hubo texto). Una transaccion; devuelve solo el conteo
 * y nunca lanza (la siguiente pasada lo reintenta).
 *
 * @implements REQ-IAD22-007, INV-022-009
 */
import { shiftIsoDate } from '../../domain/ai/ai-days.ts';
import { AI_USAGE_RETENTION_DAYS } from '../../domain/ai/ai-limits.ts';
import { historyCutoffIso, readAiParameters } from './ai-assistant-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/**
 * Barrido diario del historial del asistente (022 E1, REQ-IAD22-017, plazo <= 24 h): borra los turnos con mas de D dias (D = `ai.owner.history_retention_days` vigente). Complementa la lectura, que NUNCA sirve vencidos, y el
 * recorte al insertar. Una transaccion; devuelve solo el conteo y nunca lanza (la siguiente pasada lo reintenta). No registra texto.
 */
export async function purgeAiAssistantTurns(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    return await deps.uow.runInTransaction(async (r) => r.aiAssistantTurns.purgeBefore(historyCutoffIso(deps.clock.nowIsoTimestamp(), (await readAiParameters(r)).historyRetentionDays)));
  } catch {
    return 0;
  }
}

export async function purgeAiUsage(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const cutoff = shiftIsoDate(deps.clock.todayIsoDate(), -AI_USAGE_RETENTION_DAYS);
    return await deps.uow.runInTransaction((r) => r.aiUsage.purgeBefore(cutoff));
  } catch {
    return 0;
  }
}
