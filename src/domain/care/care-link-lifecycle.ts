/**
 * Ciclo de vida del enlace temporal (Feature 015, Bloque E): revocación (idempotente), revocación por salida del creador, por borrado de su cuenta (antes de vaciar `created_by`)
 * y purga por lotes con anonimización de autoría. Puertos transaccionales inyectados (`transaction(fn)`: confirma si resuelve, deshace si lanza).
 *
 * @implements REQ-ENL15-004, REQ-ENL15-005, REQ-ENL15-009, INV-ENL15-007, EDGE-015-019, EDGE-015-022, EDGE-015-023
 */
import { DomainError } from '../../generated/v39/index.ts';
import { CARE_LINK_PURGED_LABEL } from './care-actor.ts';
import { deriveCareLinkState } from './care-link.ts';

export const CARE_LINK_REVOKE_REASONS = ['OWNER', 'CREATOR_LEFT', 'ACCOUNT_DELETED', 'PET_DECEASED'] as const;
export type CareLinkRevokeReason = (typeof CARE_LINK_REVOKE_REASONS)[number];

export interface RevocableLink {
  readonly id: string;
  readonly petId: string;
  readonly createdByUserId: string | null;
  readonly expiresAt: string;
  readonly revokedAt: string | null;
  readonly revokedByUserId: string | null;
  readonly revokeReason: string | null;
}

export interface Transactional {
  transaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T>;
}

/** Revoca con motivo del catálogo cerrado; si ya estaba revocado no cambia nada. */
export function revokeCareLink<L extends RevocableLink>(link: L, input: { now: string; byUserId: string | null; reason: string }): { changed: boolean; link: L } {
  if (!(CARE_LINK_REVOKE_REASONS as readonly string[]).includes(input.reason)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', undefined, 'reason');
  if (link.revokedAt !== null) return { changed: false, link };
  return { changed: true, link: { ...link, revokedAt: input.now, revokedByUserId: input.byUserId, revokeReason: input.reason } };
}

/** El creador que sale o es removido pierde sus enlaces ACTIVE de esa mascota, salvo que siga siendo titular activo. */
export function planCreatorExitRevocation(input: {
  links: readonly RevocableLink[];
  petId: string;
  creatorUserId: string;
  creatorStillActiveOwner: boolean;
  now: string;
}): { reason: 'CREATOR_LEFT'; revokeIds: string[] } {
  if (input.creatorStillActiveOwner) return { reason: 'CREATOR_LEFT', revokeIds: [] };
  const revokeIds = input.links
    .filter((l) => l.petId === input.petId && l.createdByUserId === input.creatorUserId && deriveCareLinkState(l, input.now) === 'ACTIVE')
    .map((l) => l.id);
  return { reason: 'CREATOR_LEFT', revokeIds };
}

export interface AccountDeletedPorts extends Transactional {
  revokeActiveLinksOfCreator(tx: unknown, input: { userId: string; reason: string; now: string }): Promise<number>;
  clearCreator(tx: unknown, userId: string): Promise<void>;
}

/** Borrado de cuenta: revoca (`ACCOUNT_DELETED`) ANTES de vaciar `created_by_user_id`, todo en una transacción. */
export async function revokeLinksOnAccountDeleted(ports: AccountDeletedPorts, input: { userId: string; now: string }): Promise<{ revoked: number }> {
  return ports.transaction(async (tx) => {
    const revoked = await ports.revokeActiveLinksOfCreator(tx, { userId: input.userId, reason: 'ACCOUNT_DELETED', now: input.now });
    await ports.clearCreator(tx, input.userId);
    return { revoked };
  });
}

export interface PurgePorts extends Transactional {
  listDueLinkIds(tx: unknown, input: { now: string; purgeDays: number; limit: number }): Promise<string[]>;
  anonymizeEntriesOfLinks(tx: unknown, linkIds: string[], label: string): Promise<void>;
  deleteLinks(tx: unknown, linkIds: string[]): Promise<number>;
}

/** Purga por lotes (idempotente): cada lote anonimiza la autoría y borra los enlaces en la misma transacción. */
export async function purgeDueCareLinks(ports: PurgePorts, input: { now: string; purgeDays: number; batchSize: number }): Promise<{ purged: number }> {
  let purged = 0;
  for (;;) {
    const batch = await ports.transaction(async (tx) => {
      const ids = await ports.listDueLinkIds(tx, { now: input.now, purgeDays: input.purgeDays, limit: input.batchSize });
      if (ids.length === 0) return 0;
      await ports.anonymizeEntriesOfLinks(tx, ids, CARE_LINK_PURGED_LABEL);
      return ports.deleteLinks(tx, ids);
    });
    if (batch === 0) return { purged };
    purged += batch;
  }
}
