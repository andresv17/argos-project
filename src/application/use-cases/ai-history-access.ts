/**
 * Borrado inmediato del historial del asistente al PERDER EL ACCESO a la mascota (022, E1; D22-20, REQ-IAD22-024, INV-022-013; C4 de /rama): tras una mutacion que cambia el acceso (salida o expulsion del hogar, perdida de
 * titularidad o de Propietario Legal, desasignacion, eliminacion de la mascota, transferencia), se recomprueba la lectura clinica (`READ_ALERTS`) de cada par (usuario, mascota) con turnos y se borran, EN LA MISMA
 * TRANSACCION, las filas de los pares que ya no la tienen; los demas pares no se tocan. Cada borrado deja una fila de auditoria con solo el evento y refs HMAC (INV-022-016).
 *
 * @implements REQ-IAD22-024, REQ-IAD22-018, INV-022-013, INV-022-016, EDGE-022-016
 */
import type { RepositorySet } from '../ports/repositories.port.ts';
import { recordAiAudit, aiOpaqueRef } from './ai-audit.ts';
import { requirePetAction, type ApplicationDeps } from './use-case-support.ts';

export type AccessLossCause = 'HOUSEHOLD_EXIT' | 'HOUSEHOLD_REMOVAL' | 'UNASSIGNED' | 'OWNERSHIP_TRANSFER' | 'OWNERSHIP_LOSS' | 'PET_DELETED' | 'HOUSEHOLD_DELETED' | 'ROLE_CHANGE' | 'CAREGIVER_REVOKED';

const canReadClinically = async (r: RepositorySet, userId: string, petId: string): Promise<boolean> => {
  try {
    await requirePetAction(r, userId, petId, 'READ_ALERTS');
    return true;
  } catch {
    return false;
  }
};

/**
 * Recomprueba y borra. `userIds`: cuentas cuyo acceso pudo cambiar (todos sus pares); `petIds`: mascotas cuyo acceso cambio para quien tenga turnos sobre ellas. Devuelve los turnos borrados.
 * Con `force` (eliminacion de la mascota) se borra sin recomprobar. Corre dentro de la transaccion del llamador y no lanza por ausencia de turnos.
 */
export async function purgeAssistantHistoryOnAccessLoss(
  deps: ApplicationDeps,
  r: RepositorySet,
  scope: { readonly executorUserId: string; readonly cause: AccessLossCause; readonly userIds?: readonly string[]; readonly petIds?: readonly string[]; readonly force?: boolean },
): Promise<number> {
  const pairs = new Map<string, readonly [string, string]>();
  for (const userId of new Set(scope.userIds ?? [])) for (const petId of await r.aiAssistantTurns.listPetIdsOfUser(userId)) pairs.set(`${userId}|${petId}`, [userId, petId]);
  for (const petId of new Set(scope.petIds ?? [])) for (const userId of await r.aiAssistantTurns.listUserIdsOfPet(petId)) pairs.set(`${userId}|${petId}`, [userId, petId]);
  let total = 0;
  for (const [userId, petId] of pairs.values()) {
    if (scope.force !== true && (await canReadClinically(r, userId, petId))) continue;
    const removed = await r.aiAssistantTurns.deleteByUserPet(userId, petId);
    if (removed === 0) continue;
    total += removed;
    await recordAiAudit(deps, r, { executorUserId: scope.executorUserId, subjectUserId: userId, event: 'AI_ACCESS_LOST', detail: { cause: scope.cause, petRef: aiOpaqueRef(deps, petId), turns: removed } });
  }
  return total;
}

/**
 * Borrado del historial de UN par (usuario, mascota) sin recomprobar (orden de Neo, Nivel 2, 2026-12-09: la revocacion del acceso de cuidado de ESA mascota, `caregiverAccess`, borra el historial de esa mascota en la misma transaccion,
 * como la salida o la expulsion). No toca otras mascotas del usuario ni a otros usuarios. Deja la auditoria `AI_ACCESS_LOST` (solo evento y refs HMAC). Devuelve los turnos borrados.
 */
export async function purgeAssistantHistoryOfPair(
  deps: ApplicationDeps,
  r: RepositorySet,
  scope: { readonly executorUserId: string; readonly cause: AccessLossCause; readonly userId: string; readonly petId: string },
): Promise<number> {
  const removed = await r.aiAssistantTurns.deleteByUserPet(scope.userId, scope.petId);
  if (removed > 0) await recordAiAudit(deps, r, { executorUserId: scope.executorUserId, subjectUserId: scope.userId, event: 'AI_ACCESS_LOST', detail: { cause: scope.cause, petRef: aiOpaqueRef(deps, scope.petId), turns: removed } });
  return removed;
}
