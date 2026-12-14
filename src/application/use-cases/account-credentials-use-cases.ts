/**
 * Credenciales de la cuenta (feature 024, Bloque D, GH #180; contrato `account-credentials` 0.1.0, APPROVED T3971; REQ-CRD24-002, REQ-CRD24-003, REQ-CRD24-004, REQ-CRD24-005).
 * - `StartCreatePasswordReauthUseCase`: solo para una cuenta SIN contrasena local con Google vinculado; guarda el estado de flujo con intencion `CREATE_PASSWORD` (usuario, hash de la sesion de origen) y devuelve la URL de Google con
 *   `max_age` y `prompt=login`. El retorno es el callback de 008/009, que solo registra la prueba (patron de `account-google-deletion-use-cases.ts`).
 * - `CreateLocalPasswordUseCase` (`createLocalPassword`, `POST /account/password/create`): fase A sin escrituras (esquema cerrado y politica de contrasenas) y fase B en UNA transaccion: cuenta y sesion vigentes, cuenta sin contrasena
 *   (si ya la tiene, 409 `ERR-CRD24-PASSWORD-ALREADY-SET` sin sobrescribir), prueba `CREATE_PASSWORD` vigente ligada a ESTA sesion, al `sub` vinculado y al usuario (si no, 403 `ERR-CRD24-REAUTH-REQUIRED`; sin `reauthGrantId` en el cuerpo),
 *   consumo de la prueba por compare-and-set y `UPDATE ... WHERE password_hash = <centinela>` (T24-01): si cualquiera falla, todo se revierte, incluido el consumo de la prueba. Cierra las demas sesiones y envia `PASSWORD_CREATED` post-commit.
 *   Una prueba de `DELETE` no sirve aqui ni al reves (la intencion es parte de la consulta y del consumo).
 *
 * @implements REQ-CRD24-002, REQ-CRD24-004, EDGE-024-008, EDGE-024-029, INV-024-005, ERR-CRD24-PASSWORD-ALREADY-SET, ERR-CRD24-REAUTH-REQUIRED
 */
import { validateChangePasswordInput, type ChangePasswordInput } from '../../generated/index.ts';
import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV47 } from '../../generated/v47/index.ts';
import { ACCOUNT_DELETE_REAUTH_MAX_AGE_SECONDS } from '../../domain/auth/reauthentication-policy.ts';
import { hasPassword } from '../../domain/auth/password-sentinel.ts';
import { hashSessionToken, sessionStateAt } from '../../domain/auth/session-policy.ts';
import { recordAudit } from './audit-support.ts';
import { beginAuthorization, requireGoogle, serverMisconfigured, type GoogleAuthorizationStart } from './google-auth-use-cases.ts';
import { deliverTransactional, pendingForFirstPassword } from './transactional-email.ts';
import { assertMatchesAnnotatedSchema, type ApplicationDeps } from './use-case-support.ts';

export const reauthRequiredForPassword = (): DomainErrorV47 => new DomainErrorV47('ERR-CRD24-REAUTH-REQUIRED');
export const passwordAlreadySet = (): DomainErrorV47 => new DomainErrorV47('ERR-CRD24-PASSWORD-ALREADY-SET');

/** @implements REQ-CRD24-002, EDGE-024-008 */
export class StartCreatePasswordReauthUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sessionToken: string): Promise<GoogleAuthorizationStart> {
    const google = requireGoogle(this.deps, serverMisconfigured);
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const account = await repositories.users.findById(userId);
      if (account === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      if (hasPassword(account.passwordHash)) throw passwordAlreadySet();
      if ((await repositories.authIdentities.listByUser(userId)).length === 0) throw reauthRequiredForPassword();
      return beginAuthorization(google, repositories, now, 'CREATE_PASSWORD', userId, hashSessionToken(sessionToken), ACCOUNT_DELETE_REAUTH_MAX_AGE_SECONDS);
    });
  }
}

/** Esquema cerrado de `createLocalPassword`: solo `newPassword`, con la politica vigente (la de registro y `changePassword`); el `currentPassword` de relleno nunca se lee. */
function parseCreateInput(input: unknown): string {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'El cuerpo debe ser un objeto.', 'newPassword');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) if (key !== 'newPassword') throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', `Campo no permitido: ${key}.`, key);
  return assertMatchesAnnotatedSchema<ChangePasswordInput>('ChangePasswordInput', validateChangePasswordInput, { currentPassword: 'x', newPassword: body['newPassword'] }).newPassword;
}

/** @implements REQ-CRD24-002, REQ-CRD24-004, EDGE-024-008, EDGE-024-029, ERR-CRD24-PASSWORD-ALREADY-SET, ERR-CRD24-REAUTH-REQUIRED */
export class CreateLocalPasswordUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sessionToken: string | null, input: unknown): Promise<204> {
    // A1: esquema cerrado y politica de contrasenas (sin escrituras; una contrasena debil no consume la prueba).
    const newPassword = parseCreateInput(input);
    if (sessionToken === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
    const originHash = hashSessionToken(sessionToken);
    const now = this.deps.clock.nowIsoTimestamp();
    const notices = await this.deps.uow.runInTransaction(async (repositories) => {
      // B1: cuenta y sesion vigentes (peticion simultanea).
      const account = await repositories.users.findById(userId);
      const session = await repositories.sessions.findByToken(sessionToken);
      if (account === null || session === null || session.userId !== userId || sessionStateAt(session, now) !== 'AUTHENTICATED') throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      // B2: con contrasena local NUNCA se sobrescribe (409), sin mirar la prueba.
      if (hasPassword(account.passwordHash)) throw passwordAlreadySet();
      // B3: prueba CREATE_PASSWORD de ESTA sesion y del `sub` vinculado (cualquier otra situacion = el mismo 403); se consume por compare-and-set.
      const proof = await repositories.oauthFlows.findDeletionProof(userId, originHash, now, 'CREATE_PASSWORD');
      if (proof === null || proof.pendingSubject === null) throw reauthRequiredForPassword();
      const linked = await repositories.authIdentities.listByUser(userId);
      if (!linked.some((identity) => identity.providerSubject === proof.pendingSubject)) throw reauthRequiredForPassword();
      if (!(await repositories.oauthFlows.consumeDeletionProof(proof.tokenHash, now, 'CREATE_PASSWORD'))) throw reauthRequiredForPassword();
      // B4: UPDATE condicional del centinela en la MISMA transaccion; si no cambia exactamente 1 fila (carrera perdida) todo se revierte, incluido el consumo de la prueba.
      const passwordHash = await this.deps.hasher.hash(newPassword);
      if (!(await repositories.users.setFirstPasswordHash(userId, passwordHash))) throw passwordAlreadySet();
      const changed = { ...account, passwordHash };
      await repositories.passwordResets.invalidateForUser(userId, now);
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: changed });
      await repositories.sessions.revokeOthers(userId, sessionToken, now);
      return pendingForFirstPassword(this.deps, repositories, changed, 'ACCOUNT_PAGE', now);
    });
    deliverTransactional(this.deps, notices);
    return 204;
  }
}
