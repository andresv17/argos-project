/**
 * Auditoria de las mutaciones admin de sugerencias (022, `suggestions` 0.2.0, D5): UNA fila en `admin_audit_entries` por mutacion, en la MISMA transaccion, con el administrador como actor, el id del
 * recurso como `objectRef` y los campos cambiados por NOMBRE en `metadata`. Sin PII (INV-022-003): jamas texto de sugerencia, titulo, mensaje ni nombre de personaje, autor, correo ni userId.
 * Las lecturas y los rechazos no auditan. Sin migracion: `admin_audit_entries.action` solo exige 1..64 caracteres.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import type { RepositorySet } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Acciones cerradas de `x-sdd-audit` (suggestions 0.2.0). */
export const SUGGESTION_AUDIT_ACTIONS = {
  groupUpdated: 'SUGGESTION_GROUP_UPDATED',
  groupMerged: 'SUGGESTION_GROUP_MERGED',
  moved: 'SUGGESTION_MOVED',
  operatorCreated: 'SUGGESTION_OPERATOR_CREATED',
  operatorUpdated: 'SUGGESTION_OPERATOR_UPDATED',
  operatorDeleted: 'SUGGESTION_OPERATOR_DELETED',
  operatorPhotoSet: 'SUGGESTION_OPERATOR_PHOTO_SET',
  headerPhotoSet: 'SUGGESTIONS_HEADER_PHOTO_SET',
  cleanup: 'SUGGESTION_CLEANUP',
} as const;

export type SuggestionAuditAction = (typeof SUGGESTION_AUDIT_ACTIONS)[keyof typeof SUGGESTION_AUDIT_ACTIONS];

/** Objeto auditado de la foto de cabecera (no hay identificador de recurso). */
export const SUGGESTIONS_HEADER_AUDIT_OBJECT = 'header';

/** Inserta la fila de auditoria dentro de la transaccion en curso; `fields` son NOMBRES de campos (nunca valores). */
export async function auditSuggestionMutation(r: RepositorySet, deps: ApplicationDeps, adminId: string, action: SuggestionAuditAction, objectRef: string, fields?: readonly string[], now?: string): Promise<void> {
  await r.adminAudit.insert({
    id: deps.ids.nextId(),
    adminId,
    action,
    objectRef,
    occurredAt: now ?? deps.clock.nowIsoTimestamp(),
    ...(fields === undefined ? {} : { metadata: JSON.stringify({ fields }) }),
  });
}
