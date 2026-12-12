/** @implements SC-015-034, SC-015-035, EDGE-015-034, EDGE-015-035, ERR-ADM15-PERSON-ID-TAKEN, REQ-USR23-012 */
/**
 * Gobernanza de `/admin` (Feature 015, Bloque F, T2075, GH #91; `admin-governance.openapi.yaml` 0.3.0 APPROVED): `person_id` de administradores y step-up de las acciones propias de gobernanza.
 * - SOLO el SUPER_ADMIN RAÍZ opera (los casos de uso lo comprueban de nuevo: el rol y la raíz salen de la base en la petición, nunca de la cookie).
 * - `person_id`: formato cerrado, unicidad por FORMA CANÓNICA en minúsculas contra TODAS las identidades (sin oráculo: el 409 es el mismo para el valor propio y el ajeno), motivo obligatorio al cambiar un valor
 *   ya asignado (EDGE-015-052). El valor completo sale UNA sola vez, en la respuesta de `SetAdministratorPersonIdUseCase`; toda lectura posterior y la auditoría llevan solo la máscara (`abc…xyz` si longitud >= 24).
 * - Auditoría en la MISMA transacción, sin el valor completo, el valor anterior en claro ni el identificador del grant. El motivo vive solo en `metadata` (decisión N2-B pendiente de Neo, opción a).
 * - Administrador ACTIVO = identidad con acceso vigente resuelto desde la base (`resolveAdminAccess`): raíz, o delegado `ACTIVE` coherente; los desactivados no se listan ni se pueden dirigir (404 uniforme).
 *
 * @implements REQ-ADM15-002, INV-ADM15-002, INV-ADM15-004, INV-ADM15-006, TRI-F-17, TRI-F-18, TRI-F-20, TRI-F-25, TRI-F-27, EDGE-015-050, EDGE-015-052, RD-03, RD-06, M-1, M-4
 */

import { canonicalPersonId, isValidPersonId, maskPersonId } from '../../domain/admin/person-id.ts';
import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV37 } from '../../generated/v37/index.ts';
import { DomainError as DomainErrorV39 } from '../../generated/v39/index.ts';
import type { AdminIdentityRecord } from '../ports/admin.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { resolveAdminAccess } from './admin-access.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Acciones auditadas de la gobernanza (cerradas; sin valores). */
export const GOVERNANCE_AUDIT_ACTIONS = {
  stepUpIssued: 'ADMIN_GOVERNANCE_STEPUP',
  personIdSet: 'ADMIN_PERSON_ID_SET',
  soloEnabled: 'ADMIN_SOLO_ENABLED',
  soloCancelled: 'ADMIN_SOLO_CANCELLED',
  soloExecuted: 'ADMIN_SOLO_EXECUTED',
  soloMoot: 'ADMIN_SOLO_MOOT',
  soloPeersState: 'ADMIN_SOLO_PEERS_STATE',
} as const;

/** Acciones del `StepUpGrant` de gobernanza (`cancel_solo` NO existe: H-12). */
/** 023 (T3578, admin-governance 0.4.0): `deactivate_user`; (T3579, 0.4.1): `reset_password` (targetId = users.id de la cuenta). */
export type GovernanceStepUpAction = 'set_person_id' | 'enable_solo' | 'execute_solo' | 'deactivate_user' | 'reset_password';
export const GOVERNANCE_STEP_UP_ACTIONS: readonly GovernanceStepUpAction[] = ['set_person_id', 'enable_solo', 'execute_solo', 'deactivate_user', 'reset_password'];

/** Recurso inexistente, desactivado o ajeno: la capa HTTP lo traduce al 404 uniforme. */
export class GovernanceNotFoundError extends Error {
  constructor() {
    super('No encontrado.');
    this.name = 'GovernanceNotFoundError';
  }
}

/** Administrador raíz autenticado por la puerta única (rol y raíz resueltos desde la base). */
export interface GovernanceActor {
  readonly adminId: string;
  readonly role: string;
  readonly isRoot: boolean;
}

export const MAX_ADMINISTRATORS = 50;
const REASON_MAX = 500;
const invalid = (field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'La petición no cumple el formato esperado.', field);

/** Solo el SUPER_ADMIN raíz; cualquier otro (delegado, OPERATOR, SUPPORT) recibe el mismo 403 de rol que la puerta única. */
export function assertRoot(actor: GovernanceActor): void {
  if (actor.role !== 'SUPER_ADMIN' || !actor.isRoot) throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
}

/** Identidades de administradores ACTIVOS (acceso vigente resuelto desde la base), con su `person_id` canónico en `personId` tal como se guardó. */
export async function activeIdentities(deps: ApplicationDeps, repositories: RepositorySet): Promise<AdminIdentityRecord[]> {
  const all = await repositories.adminIdentities.listAll(MAX_ADMINISTRATORS * 4);
  const rootEmails = deps.admin?.allowedEmails ?? [];
  const active: AdminIdentityRecord[] = [];
  for (const identity of all) {
    if ((await resolveAdminAccess(repositories, rootEmails, identity.adminId)) !== null) active.push(identity);
  }
  return active.slice(0, MAX_ADMINISTRATORS);
}

export interface AdministratorPersonView {
  readonly adminId: string;
  readonly hasPersonId: boolean;
  readonly personIdMasked: string | null;
}

const viewOf = (adminId: string, personId: string | null): AdministratorPersonView => ({ adminId, hasPersonId: personId !== null, personIdMasked: personId === null ? null : maskPersonId(personId) });

/** `listAdministratorPersons`: estado de `person_id` de los administradores activos, SIEMPRE enmascarado y sin correo, nombre, IP ni agente. @implements REQ-ADM15-002, INV-ADM15-006, RD-01, RD-02 */
export class ListAdministratorPersonsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor): Promise<AdministratorPersonView[]> {
    assertRoot(actor);
    return this.deps.uow.runInTransaction(async (repositories) => (await activeIdentities(this.deps, repositories)).map((identity) => viewOf(identity.adminId, identity.personId ?? null)));
  }
}

/**
 * Comprobación previa de un grant: el objetivo existe (`set_person_id`: administrador ACTIVO; `enable_solo`/`execute_solo`: expediente `CHIP_DISPUTE`) y se audita la emisión. No cambia ningún estado.
 * @implements INV-ADM15-004, TRI-F-23, TRI-F-27
 */
export class AuthorizeGovernanceStepUpUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, action: GovernanceStepUpAction, targetId: string): Promise<void> {
    assertRoot(actor);
    await this.deps.uow.runInTransaction(async (repositories) => {
      if (action === 'set_person_id') {
        if (!(await activeIdentities(this.deps, repositories)).some((identity) => identity.adminId === targetId)) throw new GovernanceNotFoundError();
      } else if (action === 'deactivate_user' || action === 'reset_password') {
        // 023 (admin-governance 0.4.0): la cuenta debe existir y estar ACTIVE; inexistente o ya dada de baja = 404 uniforme.
        const account = await repositories.users.findById(targetId);
        if (account === null || (account.accountStatus ?? 'ACTIVE') !== 'ACTIVE') throw new GovernanceNotFoundError();
      } else {
        const dispute = await repositories.ownerRequests.findById(targetId);
        if (dispute === null || dispute.action !== 'CHIP_DISPUTE') throw new GovernanceNotFoundError();
      }
      await repositories.adminAudit.insert({
        id: this.deps.auditIds.nextId(),
        adminId: actor.adminId,
        action: GOVERNANCE_AUDIT_ACTIONS.stepUpIssued,
        // La baja de una cuenta audita un seudonimo HMAC (nunca el id de la cuenta, INV-023-001); el resto, el id del administrador o de la disputa como en 015.
        objectRef: action === 'deactivate_user' || action === 'reset_password' ? this.deps.auditPseudonym.hmacUserId(targetId, this.deps.auditHmacSecret) : targetId,
        occurredAt: this.deps.clock.nowIsoTimestamp(),
        metadata: JSON.stringify({ action }),
      });
    });
  }
}

/** Cuerpo de `setAdministratorPersonId` ya extraído por la capa HTTP (cuerpo cerrado): los valores llegan sin tipar y se validan aquí. */
export interface SetPersonIdInput {
  readonly personId: unknown;
  readonly reason: unknown;
}

/** `AdministratorPersonAssignment`: la ÚNICA respuesta que lleva el valor completo (M-1). */
export interface AdministratorPersonAssignment extends AdministratorPersonView {
  readonly personId: string;
}

/**
 * `setAdministratorPersonId`. Orden: existencia del destino (404) -> esquema y motivo (422) -> unicidad canónica (409). La lectura de las identidades y la escritura ocurren en la MISMA transacción
 * serializada (SQLite `BEGIN IMMEDIATE`; en PostgreSQL el índice `lower(person_id)` de T2076 es la red de seguridad de la carrera).
 * @implements REQ-ADM15-002, INV-ADM15-006, TRI-F-17, TRI-F-18, TRI-F-20, TRI-F-25, EDGE-015-050, EDGE-015-052, RD-03, M-1, M-4
 */
export class SetAdministratorPersonIdUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: GovernanceActor, targetAdminId: string, input: SetPersonIdInput): Promise<AdministratorPersonAssignment> {
    assertRoot(actor);
    return this.deps.uow.runInTransaction(async (repositories) => {
      const identities = await activeIdentities(this.deps, repositories);
      const target = identities.find((identity) => identity.adminId === targetAdminId);
      if (target === undefined) throw new GovernanceNotFoundError();
      if (!isValidPersonId(input.personId)) throw invalid('personId');
      const personId = input.personId;
      const previous = target.personId ?? null;
      const reason = input.reason;
      if (reason !== undefined && reason !== null && (typeof reason !== 'string' || [...reason.normalize('NFC')].length > REASON_MAX)) throw invalid('reason');
      const hasReason = typeof reason === 'string' && reason.trim() !== '';
      if (previous !== null && !hasReason) throw invalid('reason'); // cambiar un valor ya asignado exige motivo (EDGE-015-052)
      // Unicidad por forma canónica contra TODAS las identidades (también la propia y las desactivadas: el índice las cubre); mismo 409 sin importar quién lo posee (sin oráculo).
      const canonical = canonicalPersonId(personId);
      const everyone = await repositories.adminIdentities.listAll(MAX_ADMINISTRATORS * 4);
      if (everyone.some((identity) => identity.personId !== null && identity.personId !== undefined && canonicalPersonId(identity.personId) === canonical)) throw new DomainErrorV39('ERR-ADM15-PERSON-ID-TAKEN');
      if (!(await repositories.adminIdentities.setPersonId(targetAdminId, personId))) throw new GovernanceNotFoundError();
      const maskedPrevious = previous === null ? null : maskPersonId(previous);
      await repositories.adminAudit.insert({
        id: this.deps.auditIds.nextId(),
        adminId: actor.adminId,
        action: GOVERNANCE_AUDIT_ACTIONS.personIdSet,
        objectRef: targetAdminId,
        occurredAt: this.deps.clock.nowIsoTimestamp(),
        // Solo máscaras (nulas si la longitud es < 24: ningún fragmento) y el motivo; nunca el valor completo ni el anterior en claro (RD-03).
        metadata: JSON.stringify({ hadPrevious: previous !== null, previous: maskedPrevious, value: maskPersonId(personId), ...(hasReason ? { reason: (reason as string).normalize('NFC') } : {}) }),
      });
      return { ...viewOf(targetAdminId, personId), personId };
    });
  }
}
