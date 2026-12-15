/**
 * Casos de uso de la cuenta: perfil, cambio de contraseña y eliminación de cuenta en dos fases.
 * - REQ-ACC-001: edición de displayName, correo, idioma y zona horaria de pantalla (REQ-TIME-001: el timezone nunca
 *   altera un cálculo; los días civiles salen de ClockPort).
 * - REQ-AUTH2-003 / INV-AUTH-005: la contraseña actual incorrecta cuenta para el mismo limitador que el login (el
 *   fallo se confirma antes de responder), la nueva cumple INV-AUTH2-001 y las demás sesiones se revocan en la misma
 *   transacción que el cambio de hash, conservando la actual.
 * - REQ-ACC-002 / STATE-ACCOUNT-DELETE-001: la fase A (esquema, contraseña, forma del token, seudónimo) no escribe nada
 *   salvo el contador de fallos de contraseña; la fase B es una única transacción: consume el token, relee los
 *   bloqueos, borra de hoja a raíz, comprueba poscondiciones y confirma. Cualquier fallo de B revierte todo, incluido el
 *   consumo del token.
 * - B4/B5/B6 se releen dentro de la transacción (T249): hogar compartido, mascotas asignadas a un hogar con otros
 *   miembros ACTIVE y aserción de asignaciones ajenas en los hogares en cascada.
 * - T265: la fila ACCOUNT_DELETE (HMAC) y la seudonimización pasan por AuditLogPort/AuditPseudonymPort; el checkpoint del WAL va tras el commit (ADR-002-13).
 *
 * @implements REQ-ACC-001, REQ-ACC-002, REQ-AUTH2-003, REQ-TIME-001, STATE-ACCOUNT-DELETE-001, INV-AUTH2-001, INV-AUTH-005, INV-AUTH-003, INV-ARCH-001, INV-ARCH-005, ERR-AUTH-TOO-MANY-ATTEMPTS, ERR-AUTH-INVALID-CREDENTIALS, ERR-ACCOUNT-CONFIRMATION-MISMATCH, ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD, ERR-ACCOUNT-OWNS-SHARED-PETS, ERR-INTERNAL-UNEXPECTED, EDGE-023-007, EDGE-023-022, REQ-INV23-005, REQ-INV23-017, EDGE-024-020, EDGE-024-021, REQ-CTA24-004, REQ-OWN12-008
 */

import { deliverEmailVerification, issueEmailVerification, type PendingVerification } from './email-verification-use-cases.ts';
import { reconcileSuggestionGroups } from './suggestion-retention.ts';
import {
  DomainError,
  validateChangePasswordInput,
  validateDeleteAccountInput,
  validateUpdateProfileInput,
  type ChangePasswordInput,
  type DeleteAccountInput,
  type UpdateProfileInput,
  type UserSelfProfile,
} from '../../generated/index.ts';
import { parseBirthDateChange } from '../../domain/auth/birth-date.ts';
import { chooseHouseholdSuccessor, isConfirmationTokenShape, planHouseholdsForDeletion, planPetAssignmentsForDeletion } from '../../domain/account/account-deletion-guards.ts';
import type { LegacyHouseholdMember } from '../../domain/households/household-policies.ts';
import { userAvatarObjectKey } from '../../domain/media/media-keys.ts';
import { sceneQuotaKeyInput } from '../../domain/scene/scene-quota-key.ts';
import { assertIanaTimeZone } from '../../domain/account/profile-policy.ts';
import { assertNotLockedOut, evaluateLoginAttempt, invalidCredentialsError, normalizeLoginIdentifier } from '../../domain/auth/auth-policies.ts';
import { sessionStateAt } from '../../domain/auth/session-policy.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { recordAudit } from './audit-support.ts';
import { purgeObjects, reinforcePrefix, reinforceUserPrefix } from './media-use-cases.ts';
import { chooseSuccessor } from '../../domain/pet/co-ownership.ts';
import { CARE_AUTHOR_DELETED_LABEL } from '../../domain/care/care-actor.ts';
import type { PetProfile } from '../../domain/pet/pet-invariants.ts';
import { PetsLinkRevocation } from '../sharing/pets-link-revocation.ts';
import { runOwnershipTransaction, settledRequest, withEffectiveStatus } from './co-ownership-support.ts';
import { applyLeave, transferPetOnForcedAccountDeletion } from './co-ownership-use-cases.ts';
import { transferHouseholdOwnership } from '../../domain/households/household-policies.ts';
import { anonymizeActorNotices } from './notification-retention.ts';
import { recordRevoked } from './care-link-support.ts';
import { EmailInUseError, type SelfEmails } from '../../domain/auth/email-in-use.ts';
import { purgeAfterOf, reservedUntilOf, type DeactivationReason, type DeletionChannel } from '../../domain/account/user-existence-trace.ts';
import { selfEmailsOf } from './self-emails.ts';
import { deliverTransactional, pendingForPrimaryEmail, type PendingTransactional } from './transactional-email.ts';
import { mapEmailViolation } from './email-violation.ts';
import { assertMatchesAnnotatedSchema, assertMatchesSchema, toSelfProfile, type ApplicationDeps } from './use-case-support.ts';

async function requireAccount(repositories: RepositorySet, userId: string): Promise<UserAccount> {
  const account = await repositories.users.findById(userId);
  if (account === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
  return account;
}

/**
 * Verifica la contraseña actual con el limitador de INV-AUTH-005 (T3). Un intento bloqueado lanza
 * ERR-AUTH-TOO-MANY-ATTEMPTS sin verificar ni registrar; un fallo se registra y devuelve false. El éxito no borra los
 * fallos previos (T210 PENDIENTE: la spec solo fija ese borrado para el inicio de sesión; se elige el comportamiento
 * conservador).
 */
export async function verifyCurrentPassword(deps: ApplicationDeps, repositories: RepositorySet, account: UserAccount, password: string, now: string): Promise<boolean> {
  const failureKey = normalizeLoginIdentifier(account.username);
  const failures = await repositories.loginAttempts.listFailures(failureKey);
  assertNotLockedOut(failures, now);
  const matches = await deps.hasher.verify(password, account.passwordHash);
  const outcome = evaluateLoginAttempt(failures, now, () => matches);
  if (outcome.event === 'LOGIN_FAILURE') await repositories.loginAttempts.replaceFailures(failureKey, outcome.failures);
  return matches;
}

/** @implements REQ-ACC-001, REQ-TIME-001 */
export class UpdateProfileUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<UserSelfProfile> {
    const patch = assertMatchesSchema<UpdateProfileInput>('UpdateProfileInput', validateUpdateProfileInput, input);
    if (patch.timezone !== undefined) assertIanaTimeZone(patch.timezone);
    let verification: PendingVerification | null = null;
    const profile = await this.deps.uow.runInTransaction(async (repositories) => {
      const account = await requireAccount(repositories, userId);
      // 023 (REQ-AUT23-009, INV-023-010): el correo nuevo no puede ser el de otra cuenta (local ni de Google); 409 uniforme. Repetir el propio no cambia nada.
      if (typeof patch.email === 'string' && patch.email.toLowerCase() !== (account.email ?? '').toLowerCase() && (await repositories.users.isEmailInUse(patch.email.trim().toLowerCase(), userId))) throw new EmailInUseError();
      // 023 (BAJA-3 /trinity T3805, D23-19): cambiar el correo local limpia su verificación; repetir el propio (otra capitalización) no la toca.
      const emailChanged = typeof patch.email === 'string' && patch.email.trim().toLowerCase() !== (account.email ?? '').trim().toLowerCase();
      const { emailVerifiedAt: _previousVerification, ...unverified } = account;
      const updated: UserAccount = {
        ...(emailChanged ? unverified : account),
        ...(patch.displayName === undefined ? {} : { displayName: patch.displayName }),
        ...(patch.email === undefined ? {} : { email: patch.email }),
        ...(patch.preferredLanguage === undefined ? {} : { preferredLanguage: patch.preferredLanguage }),
        ...(patch.timezone === undefined ? {} : { timezone: patch.timezone }),
      };
      await mapEmailViolation(() => repositories.users.update(updated));
      if (emailChanged && account.emailVerifiedAt !== undefined) await repositories.users.clearEmailVerification(userId);
      // 023 F (T3810, D23-19): con la verificacion activa, el correo local nuevo emite su enlace (los tokens del correo anterior quedan consumidos); el envio va despues de la respuesta.
      if (emailChanged) {
        await repositories.emailVerifications.invalidateForUser(userId, this.deps.clock.nowIsoTimestamp());
        // 023 R1 (MEDIA-1 /trinity, EDGE-023-024): cambiar el correo local deja sin efecto un enlace de restablecimiento pendiente.
        await repositories.passwordResets.invalidateForUser(userId, this.deps.clock.nowIsoTimestamp());
        verification = await issueEmailVerification(this.deps, repositories, updated, this.deps.clock.nowIsoTimestamp());
      }
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: updated });
      const emails = selfEmailsOf(updated, await repositories.authIdentities.listByUser(userId));
      return { ...toSelfProfile(updated), emails };
    });
    deliverEmailVerification(this.deps, verification);
    return profile;
  }
}

/**
 * 023 (REQ-AUT23-012, contrato `auth-registration` 0.2.0, `setPrimaryEmail`): el titular elige su correo principal (local o de Google). La fuente elegida debe existir (sin correo local o sin Google vinculado:
 * 422 uniforme). Solo cambia `users.primary_email_source`; ningún correo se borra ni se sobrescribe (INV-023-009). Devuelve los correos propios.
 * @implements REQ-AUT23-011, REQ-AUT23-012, INV-023-009
 */
export class SetPrimaryEmailUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<SelfEmails> {
    const source = typeof input === 'object' && input !== null && !Array.isArray(input) && Object.keys(input).length === 1 ? (input as { source?: unknown }).source : undefined;
    if (source !== 'LOCAL' && source !== 'GOOGLE') throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'source: se requiere LOCAL o GOOGLE.', 'source');
    return this.deps.uow.runInTransaction(async (repositories) => {
      const account = await requireAccount(repositories, userId);
      const identities = await repositories.authIdentities.listByUser(userId);
      const current = selfEmailsOf(account, identities);
      const hasLocal = account.email !== null && account.email !== '';
      const hasGoogle = current.google !== null;
      if ((source === 'LOCAL' && !hasLocal) || (source === 'GOOGLE' && !hasGoogle)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'source: la fuente elegida no existe en la cuenta.', 'source');
      await repositories.users.setPrimaryEmailSource(userId, source);
      const next = { ...account, primaryEmailSource: source };
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next });
      return {
        primarySource: source,
        local: hasLocal ? { address: account.email!, verified: account.emailVerifiedAt !== undefined } : null,
        google: current.google,
        birthDateSet: account.birthDate !== undefined,
      };
    });
  }
}

/**
 * 023 E2 (D23-23, REQ-AUT23-014, contrato `auth-registration` 0.3.0, `setBirthDate`): el titular ingresa, cambia o borra su fecha de nacimiento OPCIONAL. Si la ingresa se valida >= 18 (y <= 120) en el
 * día civil del reloj; `null` la borra. Devuelve solo `{ birthDateSet }`: nunca la fecha. La auditoría de `USER` ya retira `birthDate` (INV-023-001) y nada se escribe en logs.
 * @implements REQ-AUT23-014, INV-023-001, EDGE-023-004
 */
export class SetBirthDateUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, input: unknown): Promise<{ readonly birthDateSet: boolean }> {
    const birthDate = parseBirthDateChange(input, this.deps.clock.todayIsoDate());
    return this.deps.uow.runInTransaction(async (repositories) => {
      const account = await requireAccount(repositories, userId);
      await repositories.users.setBirthDate(userId, birthDate);
      const { birthDate: _previous, ...rest } = account;
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: birthDate === null ? rest : { ...rest, birthDate } });
      return { birthDateSet: birthDate !== null };
    });
  }
}

/** @implements REQ-AUTH2-003, INV-AUTH2-001, INV-AUTH-005 */
export class ChangePasswordUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** 204 al cambiar; la sesión de `sessionToken` se conserva y las demás de la persona se revocan. */
  async execute(userId: string, sessionToken: string | null, input: unknown): Promise<204> {
    const valid = assertMatchesAnnotatedSchema<ChangePasswordInput>('ChangePasswordInput', validateChangePasswordInput, input);
    const now = this.deps.clock.nowIsoTimestamp();
    let notice: PendingTransactional | null = null;
    const changed = await this.deps.uow.runInTransaction(async (repositories) => {
      notice = null;
      const account = await requireAccount(repositories, userId);
      if (!(await verifyCurrentPassword(this.deps, repositories, account, valid.currentPassword, now))) return false;
      const changedAccount: UserAccount = { ...account, passwordHash: await this.deps.hasher.hash(valid.newPassword) };
      await repositories.users.update(changedAccount);
      // 023 R1 (MEDIA-1 /trinity, EDGE-023-024): un enlace de restablecimiento ya emitido deja de servir al cambiar la clave.
      await repositories.passwordResets.invalidateForUser(userId, now);
      // La vista canónica excluye passwordHash: la fila existe pero ambos hashes coinciden (INV-AUD-001).
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: changedAccount });
      if (sessionToken !== null) await repositories.sessions.revokeOthers(userId, sessionToken, now);
      // 023 F R2 (T3746, REQ-INV23-017): aviso de cambio de clave al correo PRINCIPAL (solo el instante; nunca la clave ni su pista), enviado despues de la respuesta.
      notice = await pendingForPrimaryEmail(this.deps, repositories, changedAccount, 'PASSWORD_CHANGED', { changedAt: now, scope: 'OTHERS' });
      return true;
    });
    if (!changed) throw invalidCredentialsError();
    deliverTransactional(this.deps, notice);
    return 204;
  }
}

/**
 * `changeTemporaryPassword` (023, T3579; auth-registration 0.5.0): desde la sesion restringida fija la contrasena definitiva SIN pedir la actual; limpia `must_change_password`, invalida la clave temporal (el hash se reemplaza), revoca las demas
 * sesiones y conserva la actual. La nueva cumple la politica de contrasena y no puede ser igual a la temporal (422 ERR-AUTH-WEAK-PASSWORD). La guarda de sesion ya exigio la restriccion (403 si la sesion es normal).
 * @implements REQ-USR23-009, REQ-USR23-010, INV-023-001
 */
export class ChangeTemporaryPasswordUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sessionToken: string | null, input: unknown): Promise<204> {
    const body = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
    if (body === null || Object.keys(body).some((key) => key !== 'newPassword')) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'ChangeTemporaryPasswordRequest: solo newPassword.', null);
    // Misma politica que `Password` (INV-AUTH2-001): se reutiliza el esquema anotado de ChangePasswordInput con un `currentPassword` de relleno que nunca se lee.
    const valid = assertMatchesAnnotatedSchema<ChangePasswordInput>('ChangePasswordInput', validateChangePasswordInput, { currentPassword: 'x', newPassword: body['newPassword'] });
    const now = this.deps.clock.nowIsoTimestamp();
    await this.deps.uow.runInTransaction(async (repositories) => {
      const account = await requireAccount(repositories, userId);
      if (await this.deps.hasher.verify(valid.newPassword, account.passwordHash)) throw new DomainError('ERR-AUTH-WEAK-PASSWORD', undefined, 'newPassword');
      const changedAccount: UserAccount = { ...account, passwordHash: await this.deps.hasher.hash(valid.newPassword) };
      await repositories.users.update(changedAccount);
      await repositories.users.setTemporaryPasswordState(userId, null);
      await repositories.passwordResets.invalidateForUser(userId, now);
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: changedAccount });
      if (sessionToken !== null) await repositories.sessions.revokeOthers(userId, sessionToken, now);
    });
    return 204;
  }
}

/** @implements REQ-ACC-002, STATE-ACCOUNT-DELETE-001, REQ-AUD-001 */
export class DeleteAccountUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sessionToken: string | null, input: unknown): Promise<204> {
    // A1: esquema (frase literal y contraseña). El token es opcional en el esquema: su forma se resuelve en A2.
    const request = assertMatchesSchema<DeleteAccountInput>('DeleteAccountInput', validateDeleteAccountInput, input);
    const now = this.deps.clock.nowIsoTimestamp();
    // A2: contraseña actual con el limitador (único efecto: el contador de fallos) y forma del token.
    const verified = await this.deps.uow.runInTransaction(async (repositories) =>
      verifyCurrentPassword(this.deps, repositories, await requireAccount(repositories, userId), request.password, now),
    );
    if (!verified) throw invalidCredentialsError();
    const token = request.backupConfirmationToken;
    if (!isConfirmationTokenShape(token)) throw new DomainError('ERR-ACCOUNT-CONFIRMATION-MISMATCH');
    // A3: seudónimo HMAC-SHA256 del userId (cálculo puro, mismo secreto y formato para executorUserId y entityId).
    const pseudonym = this.deps.auditPseudonym.hmacUserId(userId, this.deps.auditHmacSecret);

    // REQ-GCS-004: claves de medios y avatares de todas las mascotas propias; se encolan en la transacción y se borran tras el COMMIT.
    const objectKeys: string[] = [];
    let ownedPetIdsForCleanup: string[] = [];
    let deletionNotice: PendingTransactional | null = null;
    await runOwnershipTransaction(this.deps, async (repositories) => {
      objectKeys.length = 0;
      deletionNotice = null;
      // B2: la sesión y la cuenta siguen vigentes (petición simultánea).
      const account = await repositories.users.findById(userId);
      const session = sessionToken === null ? null : await repositories.sessions.findByToken(sessionToken);
      if (account === null || session === null || session.userId !== userId || sessionStateAt(session, now) !== 'AUTHENTICATED') {
        throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      }
      // B3: consumo condicional del token; el rollback posterior lo revierte.
      if (!(await this.deps.backupTokens.consume(repositories, userId, token, now))) throw new DomainError('ERR-ACCOUNT-CONFIRMATION-MISMATCH');
      // B4..B10: bloqueos por hogar y mascotas compartidas, escena, auditoría y borrado de hoja a raíz (cascada compartida con la vía de Google de 009).
      const erased = await eraseAccountInTransaction(this.deps, repositories, {
        userId,
        account,
        pseudonym,
        now,
        channel: 'SELF_PORTAL',
        rejectBlocked: (block) => new DomainError(block.blockingHouseholdIds.length > 0 ? 'ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD' : 'ERR-ACCOUNT-OWNS-SHARED-PETS'),
      });
      objectKeys.push(...erased.objectKeys);
      ownedPetIdsForCleanup = erased.ownedPetIds;
      deletionNotice = erased.notice;
    });
    deliverTransactional(this.deps, deletionNotice); // 023 F R2 (T3746): aviso de baja tras el commit (destinatario ya resuelto antes del borrado)
    // Tras el commit: borrado inmediato de los objetos y refuerzo por `list` (REQ-GCS-004); lo que falle lo reintenta el mantenimiento.
    await purgeObjects(this.deps, objectKeys);
    await reinforcePrefix(this.deps, ownedPetIdsForCleanup);
    await reinforceUserPrefix(this.deps, userId); // 011 (INV-PRF11-001): la foto de perfil y lo que sobre bajo `users/<userId>/`
    // Checkpoint del WAL con truncado (ADR-002-13). Un fallo no revierte la eliminación.
    await this.deps.uow.checkpointAfterCommit?.();
    return 204;
  }
}

/** Lo que impide eliminar la cuenta: hogares de la persona con otro miembro ACTIVE y/o mascotas suyas asignadas a un hogar con otro miembro ACTIVE (REQ-ACC-002, D9-24 = A). */
export interface ErasureBlock {
  readonly blockingHouseholdIds: readonly string[];
  readonly blockingAssignments: ReadonlyArray<{ readonly petId: string; readonly householdId: string }>;
  /** Membresías de todos los hogares implicados (propios y de asignación), para contar miembros ACTIVE sin otra lectura. */
  readonly memberships: readonly LegacyHouseholdMember[];
}

export interface ErasureOutcome {
  /** Claves de medios encoladas en la transacción; se borran tras el COMMIT (REQ-GCS-004). */
  readonly objectKeys: string[];
  readonly ownedPetIds: string[];
  /** 023 F R2 (T3746): aviso `ACCOUNT_DELETED` resuelto ANTES de borrar el correo (el destinatario solo vive en memoria hasta el envio tras el commit). */
  readonly notice: PendingTransactional | null;
}

/**
 * Cascada de la eliminación de cuenta de REQ-ACC-002 dentro de la transacción de la fase B (B4..B10): plan de hogares y de mascotas releído, rechazo si algo bloquea
 * (`rejectBlocked` elige el código: la vía por contraseña de 004 usa ERR-ACCOUNT-OWNS-SHARED-HOUSEHOLD / ERR-ACCOUNT-OWNS-SHARED-PETS y la vía de Google de 009,
 * ERR-ACCOUNT-DELETE-HOUSEHOLDS-ACTIVE con la lista de hogares), escena, auditoría ACCOUNT_DELETE con seudónimo HMAC y borrado de hoja a raíz con su poscondición.
 * Una sola implementación para las dos vías de eliminación (T1284: no se duplica la regla).
 * @implements REQ-ACC-002, STATE-ACCOUNT-DELETE-001, REQ-AUD-001, REQ-DEL9-001
 */
export async function eraseAccountInTransaction(
  deps: ApplicationDeps,
  repositories: RepositorySet,
  params: { readonly userId: string; readonly account: UserAccount; readonly pseudonym: string; readonly now: string; readonly channel: DeletionChannel; readonly deletionReason?: DeactivationReason; /** 024: baja ADMINISTRATIVA forzada: en vez de rechazar, transfiere hogar y mascotas sin sucesor al miembro ACTIVE mas antiguo (prioridad ADMIN). */ readonly forceTransfer?: boolean; readonly rejectBlocked: (block: ErasureBlock) => Error },
): Promise<ErasureOutcome> {
  const { userId, account, pseudonym, now, channel } = params;
  const objectKeys: string[] = [];
  // B4: hogares de la persona con otro miembro ACTIVE (releído dentro de la transacción).
  const own = await repositories.households.listMembershipsOfUsers([userId]);
  const householdIds = [...new Set(own.map((m) => m.householdId))];
  const memberships = (await Promise.all(householdIds.map((id) => repositories.households.listMemberships(id)))).flat();
  const plan = planHouseholdsForDeletion(userId, memberships);
  // 012 (REQ-OWN12-008 (c), REQ-OWN12-011): una mascota con un co-propietario ACTIVE NO se elimina con la cuenta de su principal: hereda el de menor `joined_at`. Solo se eliminan las que no tienen sucesor.
  // Las mascotas se procesan en orden estable `pet_id ASC` (sin interbloqueos) y el bloqueo por mascota lo toma `applyLeave`.
  const allOwnedPets = (await repositories.pets.listByOwners([userId])).sort((a, b) => (a.id < b.id ? -1 : 1));
  const coOwnedPetIds = (await repositories.coOwners.listByUser(userId)).filter((row) => row.status === 'ACTIVE').map((row) => row.petId);
  const inheriting: string[] = [];
  const ownedPets: PetProfile[] = [];
  for (const pet of allOwnedPets) {
    const successor = chooseSuccessor({ leavingUserId: userId, coOwners: withEffectiveStatus(await repositories.coOwners.listByPet(pet.id), now), accountDeletion: true });
    if (successor === null) ownedPets.push(pet);
    else inheriting.push(pet.id);
  }
  // 024 (REQ-USR24-009): en la baja forzada las mascotas sin sucesor que estan asignadas a un hogar con otro miembro ACTIVE no se borran: pasan al sucesor de ese hogar.
  const forced = params.forceTransfer === true;
  const forcedPets: Array<{ readonly petId: string; readonly newOwnerUserId: string }> = [];
  let candidateMemberships: LegacyHouseholdMember[] = [];
  if (forced) {
    const candidateAssignments = (await Promise.all(ownedPets.map((pet) => repositories.assignments.listByPet(pet.id)))).flat();
    const candidateHouseholdIds = [...new Set(candidateAssignments.map((a) => a.householdId))].sort();
    candidateMemberships = (await Promise.all(candidateHouseholdIds.map((id) => repositories.households.listMemberships(id)))).flat();
    for (const pet of [...ownedPets]) {
      const target = candidateAssignments
        .filter((a) => a.petId === pet.id)
        .map((a) => a.householdId)
        .sort()
        .map((householdId) => chooseHouseholdSuccessor(candidateMemberships, householdId, userId))
        .find((m) => m !== null);
      if (target === undefined || target === null) continue;
      forcedPets.push({ petId: pet.id, newOwnerUserId: target.userId });
      ownedPets.splice(ownedPets.indexOf(pet), 1);
    }
  }
  const ownedPetIds = ownedPets.map((p) => p.id);
  const staying = [...new Set([...inheriting, ...coOwnedPetIds])];
  // B5: mascotas propias SIN sucesor asignadas a un hogar con otro miembro ACTIVE; B6: aserción de seguridad (las de co-propiedad se desasignan antes de la cascada).
  const assignmentLists = await Promise.all([
    ...[...ownedPetIds, ...staying].map((id) => repositories.assignments.listByPet(id)),
    ...plan.cascadeHouseholdIds.map((id) => repositories.assignments.listByHousehold(id)),
  ]);
  const assignments = assignmentLists.flat();
  const assignedHouseholdIds = [...new Set(assignments.map((a) => a.householdId))];
  const assignedMemberships = (await Promise.all(assignedHouseholdIds.map((id) => repositories.households.listMemberships(id)))).flat();
  const petPlan = planPetAssignmentsForDeletion(userId, ownedPetIds, assignments, assignedMemberships, plan.cascadeHouseholdIds);
  if (!forced && (plan.blockingHouseholdIds.length > 0 || petPlan.blockingAssignments.length > 0)) {
    throw params.rejectBlocked({ blockingHouseholdIds: plan.blockingHouseholdIds, blockingAssignments: petPlan.blockingAssignments, memberships: [...memberships, ...assignedMemberships] });
  }
  if (planPetAssignmentsForDeletion(userId, [...ownedPetIds, ...staying, ...forcedPets.map((f) => f.petId)], assignments, assignedMemberships, plan.cascadeHouseholdIds).foreignAssignmentsInCascade.length > 0) {
    throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'Un hogar en cascada contiene asignaciones de mascotas de otra persona; se revierte sin borrar datos ajenos.');
  }
  // 024 (baja forzada): la propiedad de los hogares compartidos pasa al sucesor ANTES de borrar las membresias; despues las mascotas sin sucesor.
  if (forced) {
    for (const householdId of plan.blockingHouseholdIds) {
      const successor = chooseHouseholdSuccessor(memberships, householdId, userId);
      if (successor === null) continue;
      const out = transferHouseholdOwnership(memberships, householdId, userId, successor.userId, now);
      // Primero la fila de la persona (queda ADMIN sin propiedad; se borra mas abajo): el indice unico admite un solo propietario por hogar.
      for (const row of out.memberships.filter((m) => m.householdId === householdId && (m.userId === userId || m.membershipId === successor.membershipId)).sort((a, b) => Number(b.userId === userId) - Number(a.userId === userId))) await repositories.households.saveMembership(row);
      await repositories.households.updateOwner(householdId, successor.userId);
      await recordAudit(deps, repositories, { executorUserId: pseudonym, mutationType: 'OWNERSHIP_TRANSFER', entityType: 'HOUSEHOLD', entityId: householdId, previous: { householdId, owner: 'LEAVING' }, next: { householdId, owner: 'SUCCESSOR', kind: 'FORCED_ADMIN_DEACTIVATION' } });
    }
    const memberHouseholdsOf = (newOwnerUserId: string): Set<string> => new Set([...memberships, ...assignedMemberships, ...candidateMemberships].filter((m) => m.userId === newOwnerUserId && m.status === 'ACTIVE').map((m) => m.householdId));
    for (const { petId, newOwnerUserId } of [...forcedPets].sort((a, b) => (a.petId < b.petId ? -1 : 1))) {
      await transferPetOnForcedAccountDeletion(deps, repositories, { petId, leavingUserId: userId, newOwnerUserId, memberHouseholdIds: memberHouseholdsOf(newOwnerUserId) });
    }
  }
  // 012: sucesión del principal y salida del co-propietario ANTES de la auditoría de la cuenta (así B8 seudonimiza también sus filas), en orden `pet_id ASC` bajo el bloqueo por mascota.
  for (const petId of [...staying].sort()) await applyLeave(deps, repositories, { petId, leavingUserId: userId, accountDeletion: true });
  // 006 (T865, REQ-ESC6-029, REQ-ESC6-032): ANTES de borrar nada, la escena encola sus objetos y la foto, arrastra la cuota y seudonimiza sus columnas sin FK; misma transacción.
  await deps.sceneHooks?.onAccountDeleting(repositories, { userId, pseudonym, householdIds: [...plan.cascadeHouseholdIds], now });
  // B7: una sola fila ACCOUNT_DELETE/USER con el HMAC en executorUserId y entityId (sin userId en claro).
  await recordAudit(deps, repositories, { executorUserId: pseudonym, mutationType: 'ACCOUNT_DELETE', entityType: 'USER', entityId: pseudonym, previous: { accountStatus: account.accountStatus ?? 'ACTIVE', createdAt: account.createdAt, channel }, next: null, keyedHash: true }); // 024 T3944: campos minimos (sin id ni username) y HMAC con clave del servidor
  // B8: el historial previo del usuario (executorUserId y entityId de filas USER) pasa a su HMAC.
  await deps.auditLog.pseudonymizeUser(repositories, userId, pseudonym);
  // B9: de hoja a raíz.
  for (const pet of ownedPets) {
    // 012 (REQ-PET-004, NFR-012-009): las invitaciones se cancelan y las solicitudes no-disputa `PENDING` pasan a `CANCELLED` (se conservan 90 días; el expediente de una disputa sobrevive con `pet_id` nulo, INV-CHP12-005).
    for (const row of await repositories.coOwners.listByPet(pet.id)) {
      if (row.status !== 'INVITED') continue;
      await repositories.coOwners.transition(row.id, 'INVITED', { status: 'CANCELLED', leftAt: now });
      await repositories.notifications.resolveBySource(row.id, now); // 016 REQ-EMI16-007 / EDGE-016-027: sin avisos huérfanos de la clase dirigida
    }
    for (const request of await repositories.ownerRequests.listByPet(pet.id)) {
      if (request.status === 'PENDING' && request.action !== 'CHIP_DISPUTE') {
        await repositories.ownerRequests.update(settledRequest(request, { status: 'CANCELLED', decidedAt: now }), 'PENDING');
        await repositories.notifications.resolveBySource(request.id, now); // 016 REQ-EMI16-007
      }
    }
    objectKeys.push(...(await repositories.mediaQueue.enqueueObjectsOfPet(pet.id, now)));
    await repositories.records.deleteForPet(pet.id);
    await PetsLinkRevocation.revokeForPetDeleted(deps, repositories, { petId: pet.id, actorUserId: null, now }); // ENM-005-E §5.1: la supresión de la mascota revoca los `PETS` ajenos que la contienen ANTES de la cascada
    await repositories.assignments.deleteForPet(pet.id);
    await repositories.pets.delete(pet.id);
  }
  // 023 F (T3632, REQ-INV23-005, EDGE-023-007): las invitaciones por correo PENDIENTES del invitador quedan REVOKED (el enlace deja de servir); la fila solo guarda hashes y no referencia a la cuenta borrada por clave foranea.
  await repositories.emailInvitations.anonymizeForUser(userId, pseudonym); // C-5: las PENDING quedan REVOKED y la fila deja de enlazar a la persona y a su correo (inviter -> seudonimo, consumed_by -> NULL, email_hash -> ceros)
  await repositories.invitations.deleteForUser(userId);
  for (const householdId of plan.cascadeHouseholdIds) {
    await repositories.invitations.deleteForHousehold(householdId);
    await repositories.assignments.deleteForHousehold(householdId);
  }
  await repositories.households.deleteMembershipsOfUser(userId);
  for (const householdId of plan.cascadeHouseholdIds) await repositories.households.deleteWithMemberships(householdId);
  await repositories.sessions.deleteByUser(userId);
  await repositories.confirmationTokens.deleteForUser(userId);
  await repositories.rateLimits.deleteForUser(userId);
  // Feature 005 (REQ-VET-008, REQ-VET-010): los enlaces del creador caen por cascada con `users.delete`; la auditoría no tiene clave foránea y pasa a actor nulo en esta misma transacción.
  await repositories.shareAudit.clearActor(userId);
  await repositories.loginAttempts.deleteFailures(normalizeLoginIdentifier(account.username));
  // 011 (#78, INV-PRF11-001, SC-011-060, Trinity H-8/H-9): la foto de perfil entra en la cola con `DELETE` en ESTA transacción, con el candado del usuario tomado (un `PUT` en vuelo ya no
  // puede publicar una foto nueva: su transacción final ve la fila ausente y descarta su objeto). Mismo camino para la vía con contraseña y la de Google.
  await repositories.users.findByIdForUpdate(userId);
  // 012 (NFR-012-009, SC-012-076, SC-012-108): `user_id`, `invited_by_user_id`, `requester`, `target`, `rejected_by`, `resolved_by`, `second_approver`, `approver_set` y `approvals` pasan a NULL / seudónimo.
  await repositories.coOwners.pseudonymizeUser(userId, pseudonym);
  await repositories.ownerRequests.pseudonymizeUser(userId, pseudonym);
  await repositories.coOwnerUnresolved.deleteForInviter(userId); // 015 (C7, B-3): nadie lee el `username_typed` de quien se va; la clave foránea también cascada
  await repositories.shareLinks.pseudonymizePetOwnerSnapshot(userId, pseudonym); // rama R-04: enlaces de OTROS creadores que guardaron al principal que se va
  const avatar = await repositories.users.findAvatar(userId);
  if (avatar !== null && avatar.objectId !== null) {
    const avatarKey = userAvatarObjectKey(userId, avatar.objectId);
    await repositories.mediaQueue.enqueue(avatarKey, 'DELETE', now);
    objectKeys.push(avatarKey);
  }
  // 023 I (0.2.0): las fotos que esta cuenta subio como cuidadora NO se borran con la baja; la FK `ON DELETE SET NULL` las deja sin autor y se muestran como «Cuidador».
  // 015 Bloque E (A-1, EDGE-015-023, REQ-ENL15-005): ANTES de `users.delete` (la FK pondría `created_by_user_id` y la autoría en NULL) los enlaces ACTIVOS del creador se revocan con `ACCOUNT_DELETED` (traza solo con el id del enlace, N-1)
  // y las filas de cuidado de la cuenta autora reciben «Usuario eliminado»: tras el `SET NULL` la autoría sigue siendo no nula y el `CHECK` de autoría (fase B del despliegue) queda íntegro. Misma transacción.
  // 023 I (ALTA-1 de /rama T3699, D23-12): `recordRevoked` (traza + aviso del enlace) en lugar de solo la traza.
  const accountDeletedRevocation = { revokedAt: now, revokedByUserId: null, reason: 'ACCOUNT_DELETED' } as const;
  await recordRevoked(repositories, await repositories.careLinks.revokeActiveOfCreator(userId, accountDeletedRevocation, now), accountDeletedRevocation);
  await repositories.careLog.markDeletedAuthor(userId, CARE_AUTHOR_DELETED_LABEL);
  // 016 (Q16-16 = B, EDGE-016-028, REQ-RET16-003): ANTES de `users.delete` (la FK `SET NULL` pondría `actor_user_id` en NULL pero dejaría el nombre en `params`), el nombre del actor se sustituye en los avisos ajenos; misma transacción.
  await anonymizeActorNotices(repositories, userId, null);
  // 017 (AD-17-30, dictamen /rama 2.3): una cuenta SIN correo usa la clave `user:<userId>`, que no puede reaparecer: su fila se borra con la cuenta (opcion B). Con correo la fila `mail:` NO se toca
  // (opcion A, anti-abuso, EDGE-017-021): permanece hasta el fin de su ventana y la purga el mantenimiento.
  if (deps.sceneQuotaKey !== undefined && (account.email ?? '').trim() === '') {
    await repositories.sceneEmailQuota.deleteByKey(deps.sceneQuotaKey.derive(sceneQuotaKeyInput({ userId, email: null })));
  }
  // 022 (T3268, INV-022-009, EDGE-022-006): `ai_usage` OWNER no tiene FK (clave de texto): se borra de forma explicita ANTES de la cuenta; `ai_consents` cae por la cascada de la FK.
  await repositories.aiUsage.deleteOwner(userId);
  // 022 E1 (D22-17, INV-022-009, REQ-IAD22-018): borrado EXPLICITO del historial del asistente de la cuenta (ademas del `ON DELETE CASCADE`); la prueba de residuos lo verifica.
  await repositories.aiAssistantTurns.deleteByUser(userId);
  // 022 (T3316, D22-14, REQ-SUG22-012): las sugerencias caen por la cascada de la FK; el grupo que se queda SIN autores (los de grupos fusionados cuentan) se borra con su embedding y titulos, en esta transaccion.
  const suggestionGroupIds = await repositories.suggestions.groupIdsOfUser(userId);
  // 023 (Bloque C, T3573, D23-05 a, REQ-USR23-004, EDGE-023-006): traza minima en la MISMA transaccion y para AMBOS canales (una sola fila por cuenta; `reserved_until` = baja + 30 dias, `purge_after` = baja + 36 meses, motivo solo en la baja admin). Solo el nombre y las fechas: sin correo, nacimiento, edad ni id.
  await repositories.userExistenceTrace.recordDeletion({ id: deps.ids.nextId(), username: account.username, requestedAt: account.createdAt, acceptedAt: null, deletedAt: now, channel, reason: params.deletionReason ?? null, reservedUntil: reservedUntilOf(now), purgeAfter: purgeAfterOf(now) });
  // 024 (Bloque B, T3931, REQ-USR24-009, INV-024-004): en la MISMA transaccion el historial de reinicios de cuota queda ANONIMIZADO (`target_ref` = NULL; se conservan funcion, instante, valores y actor; purga a los 36 meses desde cada reinicio).
  await repositories.adminQuotaResetLog.anonymizeTarget(userId);
  // 023 F R2 (T3746, REQ-INV23-017): el destinatario (correo principal) se lee AHORA, antes de que `users.delete` y la cascada borren el correo y las identidades; el aviso no repite datos de la cuenta y sale tras el commit.
  const notice = await pendingForPrimaryEmail(deps, repositories, account, 'ACCOUNT_DELETED', { deletedAt: now });
  await repositories.users.delete(userId);
  await reconcileSuggestionGroups(repositories, suggestionGroupIds);
  // B10: poscondición: ninguna fila referencia al usuario (la cascada de la clave foránea elimina también `auth_identities` y los estados de flujo).
  if ((await repositories.users.countReferences(userId)) !== 0) {
    throw new DomainError('ERR-INTERNAL-UNEXPECTED', 'La eliminación de la cuenta dejó filas que referencian al usuario; se revierte.');
  }
  return { objectKeys, ownedPetIds, notice };
}
