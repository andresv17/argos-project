/**
 * Registro best-effort de contadores de uso (024, Bloque M, T4134/T4135, #181; REQ-EST24-002, REQ-EST24-003, EDGE-024-017, INV-024-003): efecto secundario que NUNCA falla ni bloquea la operacion principal.
 * Solo numeros por dia civil de Bogota y metrica; jamas un identificador de persona. En PostgreSQL el incremento va en SAVEPOINT (el adaptador), asi un error no aborta la transaccion principal.
 *
 * @implements REQ-EST24-002, REQ-EST24-003, EDGE-024-017, INV-024-003, EDGE-024-036
 */
import type { UsageMetric } from '../ports/usage-counter.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { activeUserIncrements, bogotaDay } from '../../domain/admin/usage-stats.ts';

export async function recordUsage(repositories: Pick<RepositorySet, 'usageCounters'>, nowIso: string, metric: UsageMetric, by = 1): Promise<void> {
  try {
    await repositories.usageCounters.increment(bogotaDay(nowIso), metric, by);
  } catch {
    // Sin datos personales en el log; la operacion principal sigue.
  }
}

/** Usuarios activos (T4135): solo cuando ESTA llamada gano la escritura condicional de `last_active_at`; una persona cuenta una vez por dia y por mes civil de Bogota. */
export async function recordActiveUser(repositories: Pick<RepositorySet, 'usageCounters'>, nowIso: string, previous: string | null): Promise<void> {
  const { daily, monthly } = activeUserIncrements(previous, nowIso);
  if (daily) await recordUsage(repositories, nowIso, 'ACTIVE_USERS_DAILY');
  if (monthly) await recordUsage(repositories, nowIso, 'ACTIVE_USERS_MONTHLY');
}
