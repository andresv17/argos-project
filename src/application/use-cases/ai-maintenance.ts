/**
 * Mantenimiento del asistente de IA (022, T3268; REQ-IAD22-007, D22-14): retencion de 35 dias de `ai_usage` (contadores y costo; nunca hubo texto). Una transaccion; devuelve solo el conteo
 * y nunca lanza (la siguiente pasada lo reintenta).
 *
 * @implements REQ-IAD22-007, INV-022-009
 */
import { shiftIsoDate } from '../../domain/ai/ai-days.ts';
import { AI_USAGE_RETENTION_DAYS } from '../../domain/ai/ai-limits.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export async function purgeAiUsage(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const cutoff = shiftIsoDate(deps.clock.todayIsoDate(), -AI_USAGE_RETENTION_DAYS);
    return await deps.uow.runInTransaction((r) => r.aiUsage.purgeBefore(cutoff));
  } catch {
    return 0;
  }
}
