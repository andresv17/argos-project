/**
 * Auditoria de los borrados de IA (022, Bloque I; decision de Neo sobre T3454 punto 1; INV-022-016): una fila de `audit_log` por evento, en la MISMA transaccion que el borrado. SOLO el evento y un ID o seudonimo HMAC
 * (la cuenta y la mascota viajan como HMAC con la clave de auditoria): NUNCA texto de preguntas, respuestas ni sugerencias. Se usa `entity_type = 'USER'` (el enum de `audit_log` es cerrado y no se amplia en esta entrega)
 * con el evento y los datos opacos dentro del hash del estado, igual que el precedente de la escena (`scene-audit.ts`).
 *
 * @implements INV-022-016, INV-022-012, REQ-IAD22-018, REQ-IAD22-023, REQ-IAD22-024, REQ-SUG22-018
 */
import type { RepositorySet } from '../ports/repositories.port.ts';
import { recordAudit } from './audit-support.ts';
import type { ApplicationDeps } from './use-case-support.ts';

export type AiAuditEvent = 'AI_CONSENT_WITHDRAWN' | 'AI_HISTORY_DELETED' | 'AI_SUGGESTION_DELETED' | 'AI_ACCESS_LOST';

export interface AiAuditInput {
  /** Quien ejecuta la accion (el propio usuario o quien quita el acceso). */
  readonly executorUserId: string;
  /** Cuenta afectada (se guarda como HMAC). */
  readonly subjectUserId: string;
  readonly event: AiAuditEvent;
  /** Datos opacos SIN texto: conteos, causa, y refs HMAC o ids. */
  readonly detail: Readonly<Record<string, string | number | boolean>>;
}

export const aiOpaqueRef = (deps: ApplicationDeps, value: string): string => deps.auditPseudonym.hmacUserId(value, deps.auditHmacSecret);

export async function recordAiAudit(deps: ApplicationDeps, r: RepositorySet, input: AiAuditInput): Promise<void> {
  const ref = aiOpaqueRef(deps, input.subjectUserId);
  await recordAudit(deps, r, {
    executorUserId: input.executorUserId,
    mutationType: 'UPDATE',
    entityType: 'USER',
    entityId: ref,
    previous: { entity: 'USER', ref },
    next: { event: input.event, subjectRef: ref, ...input.detail },
  });
}
