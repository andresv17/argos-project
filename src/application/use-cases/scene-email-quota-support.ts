/**
 * Apoyo de la cuota propia por CORREO (feature 017, T2421; AD-17-30, REQ-BUG17-014; dictamen `/rama` 2026-12-01): calculo de la clave seudonima de una cuenta, ventanas vigentes para la purga y
 * la purga de `scene_email_quota_usage` del mantenimiento. El correo se lee de la cuenta, se normaliza y se descarta en memoria: nunca se persiste ni se registra, y ningun mensaje de error lo
 * contiene. Sin el puerto de claves (secreto dedicado ausente) la generacion falla cerrada con un error interno sin eco.
 *
 * @implements SC-017-022, REQ-BUG17-008, REQ-BUG17-014, INV-BUG17-007, EDGE-017-020, EDGE-017-021
 */

import { userQuotaWindow } from '../../domain/scene/scene-limits.ts';
import { sceneQuotaKeyInput } from '../../domain/scene/scene-quota-key.ts';
import type { SceneQuotaCurrentWindows } from '../ports/scene-email-quota.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Clave `mail:` o `user:` de la cuenta (HMAC con el secreto dedicado). Falla cerrado si el puerto no esta conectado. */
export async function sceneQuotaKeyOf(deps: Pick<ApplicationDeps, 'sceneQuotaKey'>, r: RepositorySet, userId: string): Promise<string> {
  const port = deps.sceneQuotaKey;
  if (port === undefined) throw new Error('La clave de la cuota por correo no está configurada');
  const account = await r.users.findById(userId);
  return port.derive(sceneQuotaKeyInput({ userId, email: account?.email ?? null }));
}

/** Ventana vigente de cada periodo (`DAY`, `WEEK`, `MONTH`) con la fecha local del reloj inyectado. */
export function currentSceneQuotaWindows(today: string): SceneQuotaCurrentWindows {
  return { DAY: userQuotaWindow('DAY', today, 0).windowKey, WEEK: userQuotaWindow('WEEK', today, 0).windowKey, MONTH: userQuotaWindow('MONTH', today, 0).windowKey };
}

/**
 * Purga diaria de la cuota por correo (opcion A del dictamen `/rama`): borra las filas de ventanas VENCIDAS de cualquier periodo; la lectura ya ignora las pasadas, asi que es higiene y plazo
 * maximo de retencion, no correccion. Una transaccion; devuelve solo el conteo (nunca claves). Nunca lanza: la siguiente pasada lo reintenta.
 */
export async function purgeSceneEmailQuota(deps: Pick<ApplicationDeps, 'uow' | 'clock'>): Promise<number> {
  try {
    const current = currentSceneQuotaWindows(deps.clock.todayIsoDate());
    return await deps.uow.runInTransaction((r) => r.sceneEmailQuota.purgeExpired(current));
  } catch {
    return 0;
  }
}
