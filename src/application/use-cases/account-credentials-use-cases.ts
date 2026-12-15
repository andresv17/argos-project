/**
 * Credenciales de la cuenta (feature 024, Bloque D, GH #180; contrato `account-credentials` 0.1.0, APPROVED T3971; REQ-CRD24-002, REQ-CRD24-003, REQ-CRD24-004, REQ-CRD24-005).
 * - `StartCreatePasswordReauthUseCase`: solo para una cuenta SIN contrasena local con Google vinculado; guarda el estado de flujo con intencion `CREATE_PASSWORD` (usuario, hash de la sesion de origen) y devuelve la URL de Google con
 *   `max_age` y `prompt=login`. El retorno es el callback de 008/009, que solo registra la prueba (patron de `account-google-deletion-use-cases.ts`).
 * - `CreateLocalPasswordUseCase` (`createLocalPassword`, `POST /account/password/create`): fase A sin escrituras (esquema cerrado y politica de contrasenas) y fase B en UNA transaccion: cuenta y sesion vigentes, cuenta sin contrasena
 *   (si ya la tiene, 409 `ERR-CRD24-PASSWORD-ALREADY-SET` sin sobrescribir), prueba `CREATE_PASSWORD` vigente ligada a ESTA sesion, al `sub` vinculado y al usuario (si no, 403 `ERR-CRD24-REAUTH-REQUIRED`; sin `reauthGrantId` en el cuerpo),
 *   consumo de la prueba por compare-and-set y `UPDATE ... WHERE password_hash = <centinela>` (T24-01): si cualquiera falla, todo se revierte, incluido el consumo de la prueba. Cierra las demas sesiones y envia `PASSWORD_CREATED` post-commit.
 *   Una prueba de `DELETE` no sirve aqui ni al reves (la intencion es parte de la consulta y del consumo).
 * - `UnlinkGoogleUseCase` (`unlinkGoogle`, `DELETE /account/google`): solo con contrasena local (409 `ERR-CRD24-LAST-ACCESS-METHOD`) Y correo local VERIFICADO (409 `ERR-CRD24-NO-LOCAL-EMAIL`, EDGE-024-030); confirma con la contrasena actual
 *   reutilizando `verifyCurrentPassword` (el MISMO contador de fallos por usuario que `changePassword` y `deleteAccount`; el 429 se evalua ANTES del hash, T24-05). Resuelve el destinatario del aviso ANTES de quitar la identidad (falla cerrada,
 *   EDGE-024-032), quita la identidad, devuelve el correo principal al local, invalida las pruebas de Google del usuario (EDGE-024-031), audita y envia `GOOGLE_UNLINKED` post-commit. Las sesiones vigentes se conservan.
 *
 * @implements REQ-CRD24-002, REQ-CRD24-003, REQ-CRD24-004, REQ-CRD24-005, EDGE-024-008, EDGE-024-009, EDGE-024-029, EDGE-024-030, EDGE-024-031, EDGE-024-032, INV-024-005, ERR-CRD24-PASSWORD-ALREADY-SET, ERR-CRD24-REAUTH-REQUIRED, ERR-CRD24-LAST-ACCESS-METHOD, ERR-CRD24-NO-LOCAL-EMAIL, SC-024-004
 */
import { validateChangePasswordInput, type ChangePasswordInput } from '../../generated/index.ts';
import { DomainError } from '../../generated/index.ts';
import { DomainError as DomainErrorV47 } from '../../generated/v47/index.ts';
import { invalidCredentialsError } from '../../domain/auth/auth-policies.ts';
import { ACCOUNT_DELETE_REAUTH_MAX_AGE_SECONDS } from '../../domain/auth/reauthentication-policy.ts';
import { hasPassword } from '../../domain/auth/password-sentinel.ts';
import { hashSessionToken, sessionStateAt } from '../../domain/auth/session-policy.ts';
import { verifyCurrentPassword } from './account-use-cases.ts';
import { recordAudit } from './audit-support.ts';
import { beginAuthorization, requireGoogle, serverMisconfigured, type GoogleAuthorizationStart } from './google-auth-use-cases.ts';
import { deliverTransactional, pendingForFirstPassword, type PendingTransactional } from './transactional-email.ts';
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
  for (const key of Object.keys(body)) if (key !== 'newPassword') throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'Campo no permitido.', key);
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

export const lastAccessMethod = (): DomainErrorV47 => new DomainErrorV47('ERR-CRD24-LAST-ACCESS-METHOD');
export const noLocalEmail = (): DomainErrorV47 => new DomainErrorV47('ERR-CRD24-NO-LOCAL-EMAIL');
/** EDGE-024-031: segundo intento (la cuenta ya no tiene Google): 409 con codigo propio ERR-CRD24-GOOGLE-NOT-LINKED (error-catalog 0.2.2, no reintentable). Un unico punto de cambio. */
export const googleNotLinked = (): DomainErrorV47 => new DomainErrorV47('ERR-CRD24-GOOGLE-NOT-LINKED');

function parseUnlinkInput(input: unknown): string {
  const fail = (field: string): never => {
    throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'UnlinkGoogleInput: no cumple el esquema.', field);
  };
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return fail('currentPassword');
  const body = input as Record<string, unknown>;
  for (const key of Object.keys(body)) if (key !== 'currentPassword') return fail(key);
  const password = body['currentPassword'];
  if (typeof password !== 'string' || password.length < 1 || password.length > 128) return fail('currentPassword');
  return password;
}

/** @implements REQ-CRD24-003, REQ-CRD24-005, INV-024-005, EDGE-024-009, EDGE-024-030, EDGE-024-031, EDGE-024-032 */
export class UnlinkGoogleUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userId: string, sessionToken: string | null, input: unknown): Promise<204> {
    const currentPassword = parseUnlinkInput(input);
    if (sessionToken === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
    const now = this.deps.clock.nowIsoTimestamp();
    let notice: PendingTransactional | null = null;
    const done = await this.deps.uow.runInTransaction(async (repositories) => {
      notice = null;
      const account = await repositories.users.findById(userId);
      const session = await repositories.sessions.findByToken(sessionToken);
      if (account === null || session === null || session.userId !== userId || sessionStateAt(session, now) !== 'AUTHENTICATED') throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      // INV-024-005: sin contrasena local, Google es el unico metodo de acceso.
      if (!hasPassword(account.passwordHash)) throw lastAccessMethod();
      // T24-05: contador compartido por usuario; el 429 sale ANTES del hash. Un fallo se registra (se confirma la transaccion) y se responde despues como credenciales invalidas uniformes.
      if (!(await verifyCurrentPassword(this.deps, repositories, account, currentPassword, now))) return false;
      const identities = await repositories.authIdentities.listByUser(userId);
      if (!identities.some((identity) => identity.provider === 'GOOGLE')) throw googleNotLinked();
      // D24-13 / EDGE-024-030: tras desvincular el unico correo es el local; debe existir y estar verificado.
      const localEmail = account.email === null || account.email === undefined ? '' : account.email.trim().toLowerCase();
      if (localEmail === '' || account.emailVerifiedAt === undefined) throw noLocalEmail();
      // EDGE-024-009 / EDGE-024-032 [DECISION-NEO-2026-12-14-D]: aviso unico, best-effort, post-commit, SOLO al correo local (nunca a Google); sin reintento ni outbox. El destinatario es el correo local ya validado arriba, asi que no hay «fallo de resolucion» posible.
      const pending: PendingTransactional | null = this.deps.email === undefined ? null : { to: localEmail, type: 'GOOGLE_UNLINKED', fields: { username: account.username, unlinkedAt: now } };
      // H5 / BAJA-1: si una desvinculacion simultanea ya quito la identidad, borra 0 filas: 409 sin aviso ni auditoria duplicados (la transaccion se revierte).
      if ((await repositories.authIdentities.deleteByUserAndProvider(userId, 'GOOGLE')) === 0) throw googleNotLinked();
      await repositories.oauthFlows.deleteProofsByUser(userId); // EDGE-024-031: las pruebas de Google emitidas para la cuenta dejan de servir
      if ((account.primaryEmailSource ?? 'LOCAL') === 'GOOGLE') await repositories.users.setPrimaryEmailSource(userId, 'LOCAL'); // REQ-AUT23-012: el principal vuelve al local
      const { primaryEmailSource: _google, ...local } = account;
      await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: local });
      notice = pending;
      return true;
    });
    if (!done) throw invalidCredentialsError();
    deliverTransactional(this.deps, notice); // post-commit; un fallo del proveedor no revierte la desvinculacion
    return 204;
  }
}
