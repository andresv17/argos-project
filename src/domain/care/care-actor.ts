/** @implements SC-015-024, SC-015-030 */
/**
 * Actor polimórfico del registro de cuidado (Feature 015, Bloque E): `USER` (cuenta) o `LINK` (enlace temporal). Autoría con el `CHECK` de tres casos, anonimización por purga o por borrado de cuenta
 * y reversión del enlace solo de lo propio. Funciones puras (`now` por parámetro).
 *
 * @implements REQ-ENL15-003, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-004, INV-ENL15-009, EDGE-015-027, EDGE-015-049
 */
import { DomainError } from '../../generated/v39/index.ts';
import { CARE_LOG_UNDO_MINUTES } from '../platform/feature-012-limits.ts';
import { MINUTE_MS } from './care-time.ts';

/** Marcador de autoría tras purgar el enlace (D1). */
export const CARE_LINK_PURGED_LABEL = 'Cuidador temporal';
/** Marcador de autoría tras borrar la cuenta autora (A-1). */
export const CARE_AUTHOR_DELETED_LABEL = 'Usuario eliminado';

export interface UserActor { readonly kind: 'USER'; readonly userId: string }
export interface LinkActor { readonly kind: 'LINK'; readonly linkId: string; readonly label: string }
export type CareActor = UserActor | LinkActor;

export const userActor = (userId: string): UserActor => ({ kind: 'USER', userId });
export const linkActor = (linkId: string, label: string): LinkActor => ({ kind: 'LINK', linkId, label });

export interface Authorship {
  readonly performedByUserId: string | null;
  readonly performedByLinkId: string | null;
  readonly performedByLabel: string | null;
}

export function actorAuthorship(actor: CareActor): Authorship {
  return actor.kind === 'USER'
    ? { performedByUserId: actor.userId, performedByLinkId: null, performedByLabel: null }
    : { performedByUserId: null, performedByLinkId: actor.linkId, performedByLabel: actor.label };
}

/** `CHECK` de autoría (A-1): usuario | enlace con etiqueta | anonimizada (etiqueta de purga o de cuenta eliminada). Nunca ambos autores; nunca «todo NULL». */
export function isValidAuthorship(row: Authorship): boolean {
  const { performedByUserId: user, performedByLinkId: link, performedByLabel: label } = row;
  if (user !== null) return link === null && label === null;
  if (link !== null) return label !== null;
  return label === CARE_LINK_PURGED_LABEL || label === CARE_AUTHOR_DELETED_LABEL;
}

/** Purga del enlace (D1): enlace NULL y etiqueta genérica; el nombre del tercero no sobrevive. */
export function anonymizeAuthorshipOnLinkPurge(row: Authorship): Authorship {
  return { performedByUserId: row.performedByUserId, performedByLinkId: null, performedByLabel: CARE_LINK_PURGED_LABEL };
}

/** Borrado de la cuenta autora (A-1): solo la fila de usuario (los tres NULL tras `SET NULL`) recibe «Usuario eliminado»; una fila de enlace conserva su etiqueta. */
export function anonymizeAuthorshipOnAccountDeleted(row: Authorship): Authorship {
  if (row.performedByUserId === null && row.performedByLinkId === null && row.performedByLabel === null) {
    return { performedByUserId: null, performedByLinkId: null, performedByLabel: CARE_AUTHOR_DELETED_LABEL };
  }
  return row;
}

export interface RevertableEntry {
  readonly performedByLinkId: string | null;
  readonly performedAt: string;
  readonly revertedAt: string | null;
}

/**
 * Deshacer por enlace: solo lo propio (cualquier otra autoría, 404 uniforme que no revela existencia); repetir sobre una toma propia ya revertida es idempotente;
 * fuera de la ventana de `CARE_LOG_UNDO_MINUTES`, `ERR-CAR12-OUT-OF-WINDOW`.
 */
export function assertActorCanRevert(input: { actor: LinkActor; entry: RevertableEntry; now: string }): { action: 'REVERT' | 'ALREADY_REVERTED' } {
  const { actor, entry } = input;
  if (entry.performedByLinkId === null || entry.performedByLinkId !== actor.linkId) throw new DomainError('ERR-ENL15-LINK-NOT-FOUND');
  if (entry.revertedAt !== null) return { action: 'ALREADY_REVERTED' };
  if (Date.parse(input.now) - Date.parse(entry.performedAt) > CARE_LOG_UNDO_MINUTES * MINUTE_MS) throw new DomainError('ERR-CAR12-OUT-OF-WINDOW');
  return { action: 'REVERT' };
}
