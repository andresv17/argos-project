/**
 * Baja administrativa de una cuenta (023, Bloque C, T3578, #164; contrato `admin-users` 0.1.0 `deactivateUser` + `admin-governance` 0.4.0 `deactivate_user`, APPROVED por Neo, T3572; REQ-USR23-008, D23-10).
 * - Solo SUPER_ADMIN (el step-up lo emite solo el raíz). La capa HTTP ya aplicó: límite 429 (antes de reverificar), origen, esquema del cuerpo y consumo del grant ligado a (adminId, users.id, deactivate_user).
 * - Doble confirmación: `confirm: true` y `confirmUsername` idéntico al de la cuenta (422 si no coincide; nunca se registra ni se repite). Motivo codificado (`reason`, enum cerrado; sin texto libre).
 * - Reutiliza la cascada de la baja voluntaria (`eraseAccountInTransaction`) SIN contraseña ni token de respaldo del titular. 024 (T3943, decisión de Neo 2026-12-14): baja FORZADA sin 409; la propiedad del hogar compartido y las mascotas sin sucesor pasan al miembro ACTIVE más antiguo (prioridad ADMIN); sin ACTIVE se borran como en 023. La autobaja voluntaria NO cambia (409, EDGE-024-021 = B). Deja la traza con canal `ADMIN_BAJA`
 *   en la MISMA transacción (EDGE-023-006: una sola fila aunque haya baja voluntaria simultánea; la segunda operación encuentra la cuenta ausente).
 * - Auditoría (`admin_audit_entries`): acción cerrada, `objectRef` = seudónimo HMAC de la cuenta y metadata solo con el código del motivo; sin username, correo, texto libre ni identificador del grant.
 *
 * 024 (T3942, EDGE-024-026, REQ-USR24-010): 409 `ERR-USR24-LAST-SUPER-ADMIN` si la cuenta objetivo es la del propio actor o la ultima persona SUPER_ADMIN efectiva; el chequeo toma el candado de la guarda de delegados en la MISMA transaccion de la baja.
 *
 * @implements REQ-USR24-010, REQ-USR24-009, EDGE-024-004, REQ-USR23-008, REQ-USR23-004, INV-023-001, INV-023-002, EDGE-023-006, EDGE-024-025, EDGE-024-026, EDGE-024-027, EDGE-024-021
 */
import { DEACTIVATION_REASONS, type DeactivationReason } from '../../domain/account/user-existence-trace.ts';
import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV47 } from '../../generated/v47/index.ts';
import { deliverTransactional, type PendingTransactional } from './transactional-email.ts';
import { eraseAccountInTransaction } from './account-use-cases.ts';
import { ADMIN_USERS_AUDIT_ACTIONS, assertSuperAdmin, auditUserAction, requireRef, userNotFound, type AdminActor } from './admin-users-use-cases.ts';
import { isRootEmail } from '../../domain/admin/delegate-rules.ts';
import { SUPER_ADMIN } from '../../domain/admin/platform-role.ts';
import { runOwnershipTransaction } from './co-ownership-support.ts';
import { purgeObjects, reinforcePrefix, reinforceUserPrefix } from './media-use-cases.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import type { ApplicationDeps } from './use-case-support.ts';

const normalizeEmail = (email: string): string => email.trim().toLowerCase();
/** Piso del limite de lectura de delegados; la guarda lee `max(piso, total)` para no truncar (H-4). */
const DELEGATE_LIST_FLOOR = 1000;

const invalid = (field: string, detail: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);

/** Campos del cuerpo (sin `stepUpGrantId`, que ya consumió la capa HTTP). */
export interface DeactivateUserInput {
  readonly confirm: unknown;
  readonly confirmUsername: unknown;
  readonly reason: unknown;
}

export class DeactivateUserUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * La cuenta objetivo corresponde a una persona administradora por IDENTIDAD, no solo por correo (H-2, H-3 del acta /lock Bloque B r2).
   * - Autobaja = el `provider_subject` de Google del actor coincide con el de alguna identidad de la cuenta (aunque los correos difieran), o el correo de la identidad del actor es uno de los de la cuenta.
   * - Los correos de la cuenta son: los de sus identidades de Google (verificados), el de la identidad de administrador que comparte `sub` con ellas y `users.email` SOLO si ninguna identidad de Google de OTRA cuenta
   *   lo tiene (los indices unicos de `users.email` y `auth_identities.email` son independientes: un correo ajeno a la cuenta no la marca como SUPER_ADMIN).
   * - Misma normalizacion que el resto del sistema (`trim().toLowerCase()`); no se introducen reglas de alias.
   * Ultima = tras la baja no quedaria ninguna persona SUPER_ADMIN efectiva distinta de la objetivo.
   */
  private async assertNotSelfNorLastSuperAdmin(repositories: RepositorySet, actor: AdminActor, account: UserAccount): Promise<void> {
    const lastSuperAdmin = (): DomainErrorV47 => new DomainErrorV47('ERR-USR24-LAST-SUPER-ADMIN');
    const emails = new Set<string>();
    const subjects = new Set<string>();
    const identities = await repositories.authIdentities.listByUser(account.id);
    const actorIdentity = await repositories.adminIdentities.findById(actor.adminId);
    for (const identity of identities) {
      subjects.add(identity.providerSubject);
      if (identity.email !== undefined) emails.add(normalizeEmail(identity.email));
      const admin = await repositories.adminIdentities.findBySubject(identity.provider, identity.providerSubject);
      if (admin !== null) {
        if (actorIdentity !== null && admin.adminId === actorIdentity.adminId) throw lastSuperAdmin(); // autobaja por identidad (mismo sub), con cualquier correo de cuenta
        emails.add(normalizeEmail(admin.email));
      }
    }
    if (account.email !== null && account.email !== '') {
      const local = normalizeEmail(account.email);
      const owner = await repositories.authIdentities.findByEmail(local);
      if (owner === null || owner.userId === account.id) emails.add(local);
    }
    if (actorIdentity !== null && emails.has(normalizeEmail(actorIdentity.email))) throw lastSuperAdmin();
    const rootEmails = (this.deps.admin?.allowedEmails ?? []).map(normalizeEmail);
    await repositories.adminDelegates.lockForGuard(); // serializa dos bajas simultaneas (H-2a): SELECT ... FOR UPDATE en PostgreSQL; el candado de escritura ya lo da SQLite
    const delegates = (await repositories.adminDelegates.list(Math.max(DELEGATE_LIST_FLOOR, await repositories.adminDelegates.countRows()))).filter((d) => d.status === 'ACTIVE' && d.role === SUPER_ADMIN);
    const superEmails = new Set<string>([...rootEmails, ...delegates.map((d) => normalizeEmail(d.email))]);
    const targetIsSuper = [...emails].some((e) => superEmails.has(e) || isRootEmail(e, rootEmails));
    if (targetIsSuper) {
      const remaining = [...superEmails].filter((e) => !emails.has(e));
      if (remaining.length === 0) throw lastSuperAdmin();
    }
    // H-1 = A (decision de Neo, 2026-12-14): la baja de la persona retira SU fila de delegado (ACTIVE/INVITED, por correo o `sub` de la identidad) en la MISMA transaccion, con sus sesiones de administracion.
    // La guarda anterior ya garantiza que quede otro SUPER_ADMIN efectivo; la raiz (lista cerrada) no es fila de delegado y no se toca.
    for (const delegate of await repositories.adminDelegates.list(Math.max(DELEGATE_LIST_FLOOR, await repositories.adminDelegates.countRows()))) {
      if (delegate.status !== 'ACTIVE' && delegate.status !== 'INVITED') continue;
      if (isRootEmail(normalizeEmail(delegate.email), rootEmails)) continue;
      const mine = emails.has(normalizeEmail(delegate.email)) || (delegate.providerSubject !== null && subjects.has(delegate.providerSubject));
      if (!mine) continue;
      const now = this.deps.clock.nowIsoTimestamp();
      if (!(await repositories.adminDelegates.replace({ ...delegate, status: 'DISABLED', disabledAt: now, invitedExpiresAt: null, updatedAt: now }, delegate))) throw lastSuperAdmin(); // otra escritura gano: fallo seguro
      await repositories.adminSessions.deleteByAdminId(delegate.adminId);
    }
  }

  async execute(actor: AdminActor, userRef: string, input: DeactivateUserInput): Promise<void> {
    assertSuperAdmin(actor);
    const ref = requireRef(userRef);
    if (input.confirm !== true) throw invalid('confirm', 'confirm debe ser true.');
    if (typeof input.confirmUsername !== 'string' || input.confirmUsername.length < 1 || input.confirmUsername.length > 30) throw invalid('confirmUsername', 'confirmUsername no es valido.');
    const reason = input.reason;
    if (typeof reason !== 'string' || !(DEACTIVATION_REASONS as readonly string[]).includes(reason)) throw invalid('reason', 'reason no es valido.');
    const confirmUsername = input.confirmUsername;
    const now = this.deps.clock.nowIsoTimestamp();
    const pseudonym = this.deps.auditPseudonym.hmacUserId(ref, this.deps.auditHmacSecret);
    const objectKeys: string[] = [];
    let ownedPetIds: string[] = [];
    let deletionNotice: PendingTransactional | null = null;
    await runOwnershipTransaction(this.deps, async (repositories) => {
      objectKeys.length = 0;
      deletionNotice = null;
      const entry = await repositories.userExistenceTrace.findDirectoryEntry(ref);
      const account = entry !== null && entry.status === 'ACTIVE' ? await repositories.users.findByIdForUpdate(ref) : null;
      if (account === null) throw userNotFound(); // ya eliminada (p. ej. baja voluntaria concurrente), inexistente o INACTIVE
      if (confirmUsername !== account.username) throw invalid('confirmUsername', 'confirmUsername no coincide con la cuenta.');
      await this.assertNotSelfNorLastSuperAdmin(repositories, actor, account);
      const erased = await eraseAccountInTransaction(this.deps, repositories, {
        userId: ref,
        account,
        pseudonym,
        now,
        channel: 'ADMIN_BAJA',
        deletionReason: reason as DeactivationReason,
        forceTransfer: true,
        rejectBlocked: (block) => new DomainError(block.blockingHouseholdIds.length > 0 ? 'ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD' : 'ERR-ACCOUNT-OWNS-SHARED-PETS'),
      });
      objectKeys.push(...erased.objectKeys);
      ownedPetIds = erased.ownedPetIds;
      deletionNotice = erased.notice;
      await auditUserAction(this.deps, repositories, { adminId: actor.adminId, action: ADMIN_USERS_AUDIT_ACTIONS.deactivated, userId: ref, now, metadata: { reason } });
    });
    deliverTransactional(this.deps, deletionNotice); // 023 F R2 (T3746): la baja administrativa tambien avisa al correo principal (resuelto antes del borrado)
    // Tras el commit: borrado de los objetos y refuerzo por `list` (REQ-GCS-004); lo que falle lo reintenta el mantenimiento.
    await purgeObjects(this.deps, objectKeys);
    await reinforcePrefix(this.deps, ownedPetIds);
    await reinforceUserPrefix(this.deps, ref);
    await this.deps.uow.checkpointAfterCommit?.();
  }
}
