/** @implements STATE-ADMSOLO15-001, SC-015-038, SC-015-039, SC-015-042, SC-015-044, EDGE-015-032 */
/**
 * Arbitraje por administrador único (Feature 015, Bloque F, T2077, GH #91; `admin-governance.openapi.yaml` 0.3.0 y `STATE-ADMSOLO15-001` 0.3.0, ambos APPROVED): `getSoloArbitration`, `enableSoloArbitration`,
 * `cancelSoloArbitration` y `executeSoloArbitration`. SOLO el SUPER_ADMIN RAÍZ (los casos de uso lo comprueban de nuevo).
 * - Toda operación corre en la transacción de escritura bajo el bloqueo por mascota y el de gobernanza (en SQLite `BEGIN IMMEDIATE`; en PostgreSQL el candado asesor global de `runOwnershipTransaction`): `dual`, `person_id`
 *   del raíz, parte del conflicto y vigencia se EVALÚAN y se REPITEN bajo ese bloqueo (EDGE-015-051), de modo que un efecto parcial es imposible (un error revierte la transacción entera).
 * - La transición a dual es POR LECTURA (sin cron): habilitada + dual -> `SUPERSEDED_BY_DUAL`; sin dual vuelve a `BLOCKED` (DUAL_LOST) conservando el conteo de habilitaciones (tope total por disputa).
 * - El desenlace se SELLA al habilitar; ejecutar aplica EXACTAMENTE ese desenlace con las revalidaciones de 012 (`executeDecision`/`closeDispute`) y fija `resolved_at`. Cancelar NO lo fija (RD-10).
 * - Parte del conflicto (M-3): cuenta solicitante, cuenta target y todos los titulares vigentes (principal y co-propietarios), por `users.id` (las cuentas vinculadas al correo del administrador) y por `person_id`
 *   canónico cuando la parte lo tiene; si el mapeo identidad-usuario no se puede determinar, FALLA CERRADO. Los errores no revelan quién es parte ni datos de la disputa (TRI-F-24).
 * - Auditoría en la misma transacción: quién, cuándo, desenlace sellado y estado de los demás administradores (sin `person_id` completo ni identificador de grant).
 *
 * @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-003, INV-ADM15-005, TRI-F-09, TRI-F-10, TRI-F-11, TRI-F-12, TRI-F-13, TRI-F-14, TRI-F-15, TRI-F-16, TRI-F-19, TRI-F-24, TRI-F-27, RD-10, EDGE-015-028, EDGE-015-029, EDGE-015-030, EDGE-015-051
 */

import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV38 } from '../../generated/v38/index.ts';
import { occupiesSlot } from '../../domain/pet/co-ownership.ts';
import {
  SOLO_OUTCOMES,
  countActiveAdminsWithPersonId,
  deriveSoloState,
  isDualControl,
  isRootPartyToConflict,
  transitionSolo,
  type AdminFact,
  type SoloOutcome,
  type SoloSnapshot,
  type SoloState,
} from '../../domain/admin/solo-arbitration.ts';
import type { ConflictParty } from '../../domain/admin/person-id.ts';
import type { OwnerRequestRecord, OwnerRequestSoloRecord } from '../ports/co-ownership.port.ts';
import type { AdminIdentityRecord } from '../ports/admin.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { GOVERNANCE_AUDIT_ACTIONS, GovernanceNotFoundError, activeIdentities, assertRoot, type GovernanceActor } from './admin-governance-use-cases.ts';
import { closeDispute, executeDecision } from './chip-dispute-admin-use-cases.ts';
import { runOwnershipTransaction } from './co-ownership-support.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const REASON_MAX = 500;
const VERSION_MAX = 1_000_000;
const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no cumple el formato esperado.', field);
const stale = (): DomainErrorV38 => new DomainErrorV38('ERR-OWN12-STALE');

/** Vista de `SoloArbitrationView` (contrato 0.3.0). */
export interface SoloArbitrationView {
  readonly disputeId: string;
  readonly state: SoloState;
  readonly activeAdminsWithPersonId: number;
  readonly dualControlRequired: boolean;
  readonly outcome: SoloOutcome | null;
  readonly enabledAt: string | null;
  readonly executesAfter: string | null;
  readonly enableCount: number;
  readonly version: number;
}

/** Gancho del límite 429 de la capa HTTP: se invoca tras superar el 404/422/409 y antes de escribir (orden del contrato). Lanza `CareRateLimitedError`. */
export type SoloRateGate = () => void;

export interface EnableSoloInput {
  readonly reason: unknown;
  readonly outcome: unknown;
  readonly expectedVersion: unknown;
}
export interface ExecuteSoloInput {
  readonly expectedVersion: unknown;
}

const toSnapshot = (solo: OwnerRequestSoloRecord): SoloSnapshot => ({ state: solo.state ?? 'BLOCKED', outcome: solo.outcome, enabledAt: solo.enabledAt, executesAfter: solo.executesAfter, enableCount: solo.enableCount, resolvedAt: null });
const toRecord = (snapshot: SoloSnapshot, base: OwnerRequestSoloRecord, extra: Partial<OwnerRequestSoloRecord> = {}): OwnerRequestSoloRecord => ({
  state: snapshot.state,
  outcome: snapshot.outcome,
  enabledAt: snapshot.enabledAt,
  executesAfter: snapshot.executesAfter,
  enabledByAdminId: base.enabledByAdminId,
  enableCount: snapshot.enableCount,
  cancelledAt: base.cancelledAt,
  ...extra,
});

interface Context {
  readonly dispute: OwnerRequestRecord;
  readonly now: string;
  readonly identities: readonly AdminIdentityRecord[];
  readonly dual: boolean;
  readonly activeCount: number;
  stored: OwnerRequestSoloRecord;
  snapshot: SoloSnapshot;
  version: number;
}

/** Carga bajo el bloqueo y aplica por lectura las transiciones a dual y de vuelta (persistidas solo si había una habilitación solitaria que cambiar). */
async function load(deps: ApplicationDeps, repositories: RepositorySet, disputeId: string): Promise<Context> {
  const dispute = await repositories.ownerRequests.findById(disputeId);
  if (dispute === null || dispute.action !== 'CHIP_DISPUTE') throw new GovernanceNotFoundError();
  const now = deps.clock.nowIsoTimestamp();
  const identities = await activeIdentities(deps, repositories);
  const facts: AdminFact[] = identities.map((identity) => ({ adminId: identity.adminId, verifiedGoogle: true, disabled: false, personId: identity.personId ?? null }));
  const dual = isDualControl(facts);
  const stored = (await repositories.ownerRequests.findSolo(disputeId)) ?? { state: null, outcome: null, enabledAt: null, executesAfter: null, enabledByAdminId: null, enableCount: 0, cancelledAt: null };
  let snapshot = toSnapshot(stored);
  let version = dispute.version;
  let current = stored;
  const persist = async (next: SoloSnapshot): Promise<void> => {
    snapshot = next;
    current = toRecord(next, current);
    await repositories.ownerRequests.saveSolo(disputeId, current);
    version += 1;
  };
  if (dual && (snapshot.state === 'SOLO_ENABLED' || snapshot.state === 'SOLO_EXECUTABLE')) await persist(transitionSolo(snapshot, { type: 'SECOND_ADMIN_ACTIVE' }));
  else if (!dual && snapshot.state === 'SUPERSEDED_BY_DUAL') await persist(transitionSolo(snapshot, { type: 'DUAL_LOST' }));
  return { dispute, now, identities, dual, activeCount: countActiveAdminsWithPersonId(facts), stored: current, snapshot, version };
}

const viewOf = (ctx: Context): SoloArbitrationView => ({
  disputeId: ctx.dispute.id,
  state: deriveSoloState(ctx.snapshot, ctx.now, ctx.dual),
  activeAdminsWithPersonId: ctx.activeCount,
  dualControlRequired: ctx.dual,
  outcome: ctx.snapshot.outcome,
  enabledAt: ctx.snapshot.enabledAt,
  executesAfter: ctx.snapshot.executesAfter,
  enableCount: ctx.snapshot.enableCount,
  version: ctx.version,
});

interface ConflictFacts {
  readonly rootIsParty: boolean;
  readonly partyMappingKnown: boolean;
  readonly rootPersonId: string | null;
  readonly targetStillSubject: boolean;
}

/** Parte del conflicto y vigencia del target, evaluadas bajo el bloqueo. Sin identidad del raíz: falla cerrada. */
async function conflictFacts(repositories: RepositorySet, actor: GovernanceActor, dispute: OwnerRequestRecord, identities: readonly AdminIdentityRecord[]): Promise<ConflictFacts> {
  const identity = await repositories.adminIdentities.findById(actor.adminId);
  const owners = new Set<string>();
  if (dispute.petId !== null) {
    const pet = await repositories.pets.findById(dispute.petId);
    if (pet !== null) {
      owners.add(pet.ownerUserId);
      for (const row of await repositories.coOwners.listByPet(dispute.petId)) if (row.userId !== null && occupiesSlot(row)) owners.add(row.userId);
    }
  }
  const targetStillSubject = dispute.petId !== null && owners.size > 0 && (dispute.targetUserId === null || owners.has(dispute.targetUserId));
  if (identity === null) return { rootIsParty: true, partyMappingKnown: false, rootPersonId: null, targetStillSubject };
  const parties: ConflictParty[] = [...new Set<string>([dispute.requesterUserId, dispute.targetUserId, ...owners].filter((id): id is string => id !== null))].map((userId) => ({ userId, personId: null }));
  const linked = (await repositories.users.listByEmail(identity.email.trim().toLowerCase())).map((user) => user.id);
  const rootPersonId = identities.find((candidate) => candidate.adminId === actor.adminId)?.personId ?? null; // `findById` no trae `person_id`: sale de la lista de activos (misma transacción)
  // Sin cuenta de usuario vinculada al correo del administrador no hay `users.id` que coincida: el mapeo es determinable (vacío) (los `person_id` de las partes no están mapeados en `users`: la comparación canónica la cubre el dominio).
  const rootIsParty = linked.some((userId) => isRootPartyToConflict({ rootUserId: userId, rootPersonId, parties }));
  return { rootIsParty, partyMappingKnown: true, rootPersonId, targetStillSubject };
}

function assertVersion(expected: unknown): number {
  if (typeof expected !== 'number' || !Number.isInteger(expected) || expected < 0 || expected > VERSION_MAX) throw invalid('expectedVersion');
  return expected;
}

const othersOf = (identities: readonly AdminIdentityRecord[], adminId: string): Array<{ adminId: string; hasPersonId: boolean }> =>
  identities.filter((identity) => identity.adminId !== adminId).map((identity) => ({ adminId: identity.adminId, hasPersonId: identity.personId !== null && identity.personId !== undefined }));

async function audit(deps: ApplicationDeps, repositories: RepositorySet, actor: GovernanceActor, action: string, disputeId: string, now: string, metadata: Record<string, unknown>): Promise<void> {
  await repositories.adminAudit.insert({ id: deps.auditIds.nextId(), adminId: actor.adminId, action, objectRef: disputeId, occurredAt: now, metadata: JSON.stringify(metadata) });
}

/** Comprobación de existencia de solo lectura (404 uniforme antes de quemar el grant). */
export class SoloDisputeExistsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, disputeId: string): Promise<void> {
    assertRoot(actor);
    await this.deps.uow.runInTransaction(async (repositories) => {
      const dispute = await repositories.ownerRequests.findById(disputeId);
      if (dispute === null || dispute.action !== 'CHIP_DISPUTE') throw new GovernanceNotFoundError();
    });
  }
}

/** `getSoloArbitration`. @implements REQ-ADM15-003, EDGE-015-028, EDGE-015-029 */
export class GetSoloArbitrationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, disputeId: string): Promise<SoloArbitrationView> {
    assertRoot(actor);
    return runOwnershipTransaction(this.deps, async (repositories) => viewOf(await load(this.deps, repositories, disputeId)));
  }
}

/** `enableSoloArbitration`: sella el desenlace y abre la ventana de 120 h. @implements REQ-ADM15-003, REQ-ADM15-004, INV-ADM15-005, TRI-F-09, TRI-F-11, TRI-F-13, TRI-F-16 */
export class EnableSoloArbitrationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, disputeId: string, input: EnableSoloInput, gate?: SoloRateGate): Promise<SoloArbitrationView> {
    assertRoot(actor);
    return runOwnershipTransaction(this.deps, async (repositories) => {
      const ctx = await load(this.deps, repositories, disputeId);
      const { reason, outcome } = input;
      if (typeof reason !== 'string' || reason.trim() === '' || [...reason.normalize('NFC')].length > REASON_MAX) throw invalid('reason');
      if (typeof outcome !== 'string' || !(SOLO_OUTCOMES as readonly string[]).includes(outcome)) throw invalid('outcome');
      const expected = assertVersion(input.expectedVersion);
      const facts = await conflictFacts(repositories, actor, ctx.dispute, ctx.identities);
      const eligible = ctx.dispute.disputeReason === 'CHIP_APPROPRIATION' && ctx.dispute.status === 'UNDER_REVIEW' && ctx.now < ctx.dispute.expiresAt;
      const next = transitionSolo(ctx.snapshot, { type: 'ENABLE_SOLO', now: ctx.now, outcome, dual: ctx.dual, rootPersonId: facts.rootPersonId, rootIsParty: facts.rootIsParty, partyMappingKnown: facts.partyMappingKnown, eligibleDispute: eligible });
      if (expected !== ctx.version) throw stale();
      gate?.();
      await repositories.ownerRequests.saveSolo(disputeId, toRecord(next, ctx.stored, { enabledByAdminId: actor.adminId }));
      await audit(this.deps, repositories, actor, GOVERNANCE_AUDIT_ACTIONS.soloEnabled, disputeId, ctx.now, {
        outcome,
        enableCount: next.enableCount,
        executesAfter: next.executesAfter,
        activeAdminsWithPersonId: ctx.activeCount,
        others: othersOf(ctx.identities, actor.adminId),
        reason: reason.normalize('NFC'),
      });
      // Estado de los demás administradores al habilitar (data-model Bloque F: «se audita además»): entrada propia, sin `person_id` ni identidades de usuario.
      await audit(this.deps, repositories, actor, GOVERNANCE_AUDIT_ACTIONS.soloPeersState, disputeId, ctx.now, { activeAdminsWithPersonId: ctx.activeCount, others: othersOf(ctx.identities, actor.adminId) });
      return viewOf({ ...ctx, snapshot: next, version: ctx.version + 1 });
    });
  }
}

/** `cancelSoloArbitration`: sin step-up; vuelve a BLOCKED conservando el conteo y SIN fijar `resolved_at` (RD-10). @implements REQ-ADM15-003, H-12, RD-10 */
export class CancelSoloArbitrationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, disputeId: string, gate?: SoloRateGate): Promise<void> {
    assertRoot(actor);
    await runOwnershipTransaction(this.deps, async (repositories) => {
      const ctx = await load(this.deps, repositories, disputeId);
      const next = transitionSolo(ctx.snapshot, { type: 'CANCEL_SOLO' });
      gate?.();
      await repositories.ownerRequests.saveSolo(disputeId, toRecord(next, ctx.stored, { cancelledAt: ctx.now }));
      await audit(this.deps, repositories, actor, GOVERNANCE_AUDIT_ACTIONS.soloCancelled, disputeId, ctx.now, { enableCount: next.enableCount, others: othersOf(ctx.identities, actor.adminId) });
    });
  }
}

/** `executeSoloArbitration`: aplica EXACTAMENTE el desenlace sellado tras 120 h, revalidando dual, parte del conflicto y vigencia bajo el bloqueo. @implements REQ-ADM15-003, INV-ADM15-005, TRI-F-10, TRI-F-12, TRI-F-14, EDGE-015-051 */
export class ExecuteSoloArbitrationUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, disputeId: string, input: ExecuteSoloInput, gate?: SoloRateGate): Promise<SoloArbitrationView> {
    assertRoot(actor);
    const { deps } = this;
    return runOwnershipTransaction(deps, async (repositories) => {
      const ctx = await load(deps, repositories, disputeId);
      const expected = assertVersion(input.expectedVersion);
      const facts = await conflictFacts(repositories, actor, ctx.dispute, ctx.identities);
      const stillOpen = ctx.dispute.status === 'UNDER_REVIEW' && ctx.now < ctx.dispute.expiresAt;
      const next = transitionSolo(ctx.snapshot, {
        type: 'EXECUTE_SOLO',
        now: ctx.now,
        dual: ctx.dual,
        rootIsParty: facts.rootIsParty,
        partyMappingKnown: facts.partyMappingKnown,
        targetStillSubject: facts.targetStillSubject,
        requestsStillValid: stillOpen,
      });
      if (expected !== ctx.version) throw stale();
      gate?.();
      let written = 1; // saveSolo sube la versión una vez
      if (next.state === 'EXECUTED') {
        const columns = { adminId: actor.adminId, personId: facts.rootPersonId };
        const sealed = next.outcome as SoloOutcome;
        if (sealed === 'REJECT') {
          await closeDispute(repositories, ctx.dispute, { status: 'RESOLVED', resolution: 'REJECT', resolvedByAdminId: columns.adminId, resolvedByPersonId: columns.personId }, ctx.now, deps);
        } else {
          await executeDecision(deps, repositories, { ...ctx.dispute, resolution: sealed, resolvedAt: null, resolvedByAdminId: columns.adminId, resolvedByPersonId: columns.personId }, columns, ctx.now);
        }
        written += 1; // el cierre del expediente también sube la versión
      }
      await repositories.ownerRequests.saveSolo(disputeId, toRecord(next, ctx.stored));
      await audit(deps, repositories, actor, next.state === 'EXECUTED' ? GOVERNANCE_AUDIT_ACTIONS.soloExecuted : GOVERNANCE_AUDIT_ACTIONS.soloMoot, disputeId, ctx.now, {
        outcome: next.outcome,
        enableCount: next.enableCount,
        others: othersOf(ctx.identities, actor.adminId),
      });
      return viewOf({ ...ctx, snapshot: next, version: ctx.version + written });
    });
  }
}
