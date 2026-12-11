/**
 * Aviso opcional a los administradores con las solicitudes de cuenta pendientes (feature 023, Bloque F, R2, T3745; REQ-INV23-016; plantilla `ADMIN_PENDING_REQUESTS` de `email-transactional` 0.1.0).
 * - Destinatarios: `ARGOS_ADMIN_EMAILS` (la raiz), entregados por la composicion en `EmailServices.adminNoticeRecipients`; sin destinatarios o sin correo conectado no pasa nada.
 * - Apagado por defecto: solo sale con `email.admin_notice.enabled = true` (`admin-parameters` 1.16.0, DRAFT hasta T3771; mientras la clave no exista en el catalogo de `/admin` rige el defecto del contrato = apagado).
 * - Tope de frecuencia: como minimo `email.admin_notice.min_interval_minutes` (60 por defecto, 5..1440) entre dos avisos, por instancia y en memoria (regla S-3: con dos instancias el tope efectivo es x2). El cupo se reclama
 *   ANTES de enviar y no se devuelve si el envio falla (nunca sale mas de un aviso por intervalo).
 * - Solo conteo y enlace a `/admin`; ningun dato de los solicitantes (INV-023-011). Se dispara despues de la respuesta de un alta nueva `PENDING` (registro con contrasena o con Google); un fallo nunca altera la respuesta.
 *
 * @implements REQ-INV23-016, INV-023-011
 */
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { deliverTransactional, type PendingTransactional } from './transactional-email.ts';
import type { ApplicationDeps, EmailServices } from './use-case-support.ts';

export const ADMIN_NOTICE_INTERVAL_MINUTES_DEFAULT = 60;
/** Misma ventana de 30 dias de la lista y del contador de `/admin` (REQ-APR9-007). */
const PENDING_WINDOW_MS = 30 * 86_400_000;

const lastNoticeAt = new WeakMap<EmailServices, number>();

export interface AdminNoticeParameters {
  readonly enabled: boolean;
  readonly minIntervalMinutes: number;
}

export async function readAdminNoticeParameters(deps: ApplicationDeps): Promise<AdminNoticeParameters> {
  return deps.uow.runInTransaction(async (r) => {
    const raw = async (key: string): Promise<string | undefined> => (await r.adminParameters.find(key))?.value;
    const interval = await raw('email.admin_notice.min_interval_minutes');
    return {
      enabled: (await raw('email.admin_notice.enabled')) === 'true',
      minIntervalMinutes: interval !== undefined && /^[1-9][0-9]{0,4}$/.test(interval) && Number(interval) >= 5 && Number(interval) <= 1440 ? Number(interval) : ADMIN_NOTICE_INTERVAL_MINUTES_DEFAULT,
    };
  });
}

/** Programa el aviso tras la respuesta de un alta nueva `PENDING`. Nunca lanza. */
export function scheduleAdminPendingNotice(deps: ApplicationDeps): void {
  const email = deps.email;
  if (email === undefined || (email.adminNoticeRecipients ?? []).length === 0) return;
  const task = async (): Promise<void> => {
    try {
      const params = await readAdminNoticeParameters(deps);
      if (!params.enabled) return;
      const nowMs = Date.parse(deps.clock.nowIsoTimestamp());
      const last = lastNoticeAt.get(email);
      if (last !== undefined && nowMs - last < params.minIntervalMinutes * 60_000) return;
      lastNoticeAt.set(email, nowMs); // se reclama el cupo antes de cualquier espera (sin carreras entre altas simultaneas)
      const createdAfter = addMillis(deps.clock.nowIsoTimestamp(), -PENDING_WINDOW_MS);
      const pendingCount = await deps.uow.runInTransaction((r) => r.registrations.countPending(createdAfter));
      if (pendingCount < 1) return;
      const items: PendingTransactional[] = (email.adminNoticeRecipients ?? []).map((to) => ({ to, type: 'ADMIN_PENDING_REQUESTS', fields: { pendingCount } }));
      deliverTransactional(deps, items);
    } catch (error) {
      deps.structuredLog?.warn('admin_pending_notice_failed', { reason: error instanceof Error ? error.name : 'UNKNOWN' });
    }
  };
  if (deps.emitAfterResponse !== undefined) deps.emitAfterResponse(task);
  else void Promise.resolve().then(task);
}
