/**
 * Casos de uso de autenticación: registro, login, logout, sesión actual y autenticación de peticiones.
 * - Precedencia: esquema (regla 4) y dominio (regla 5). El username se guarda tal como se escribió y es único por LOWER (REQ-LOG-002,
 *   INV-LOG-001); con espacios se rechaza en el registro. El login acepta usuario o correo (REQ-LOG-001): el identificador se recorta y se
 *   pasa a minúsculas con `normalizeLoginIdentifier`; un correo resuelve solo si hay EXACTAMENTE una cuenta (EDGE-007).
 * - INV-AUTH2-002: autenticar una petición válida renueva `lastActivityAt`; una rechazada no escribe nada. Excepción: `renew: false` (SC-ALM-036).
 * - INV-AUTH-006 / INV-LOG-002: si el usuario no existe, o el correo no tiene cuenta o tiene varias, LoginUseCase verifica la contraseña
 *   contra el hash ficticio, de modo que PasswordHasherPort.verify se invoca exactamente una vez en todas las ramas y el error es el
 *   mismo ERR-AUTH-INVALID-CREDENTIALS. Un intento bloqueado no verifica ni se registra (INV-AUTH-005, EDGE-029).
 * - Límite de intentos (REQ-LOG-001, SC-CAT-020, SC-CAT-030, INV-LOG-002): los fallos se cuentan SOLO bajo el identificador normalizado (minúsculas):
 *   el usuario y el correo de una misma cuenta tienen contadores independientes y un éxito borra únicamente la clave con la que se entró. Un
 *   correo existente, inexistente o ambiguo se comporta igual (H-T591-2). `verifyCurrentPassword` conserva la clave del username.
 * - Los fallos de login se confirman antes de devolver el error, para que el rollback no los borre.
 * - 009 (T1246, REQ-APR9-001, REQ-APR9-002, EDGE-009-005, EDGE-009-038): el registro crea la cuenta `PENDING` y NO abre sesión (devuelve `{ accountStatus }`); el login con credenciales
 *   válidas de una cuenta `PENDING` o `REJECTED` devuelve el estado sin sesión (con credenciales inválidas rige el mismo fallo uniforme); la guarda de sesión exige `ACTIVE`.
 *
 * @implements STATE-ACCT9-001, REQ-APR9-001, REQ-APR9-002, ERR-ACCOUNT-PENDING, ERR-ACCOUNT-REJECTED, EDGE-009-005, REQ-AUTH2-001, REQ-AUTH2-002, REQ-LOG-001, REQ-LOG-002, INV-LOG-002, REQ-AUTH-003, REQ-AUTH-004, INV-AUTH2-002, INV-AUTH-006, INV-ARCH-001, INV-ARCH-002, INV-ARCH-005, REQ-AUT23-008, SC-023-001, REQ-AUTH-001, REQ-ACC24-003, REQ-ACC24-004, REQ-USR24-005
 */

import { scheduleAdminPendingNotice } from './admin-pending-notice.ts';
import { deliverEmailVerification, issueEmailVerification, type PendingVerification } from './email-verification-use-cases.ts';
import { splitNewsletterOptIn } from './email-lists-signup.ts';
import { consumeInvitationAtSignup, requireInvitationFor, splitInviteToken } from './email-invitation-signup.ts';
import { grantUnifiedAiConsent, splitAiConsentFields } from './ai-consent-use-cases.ts';
import { addMillis } from '../../domain/auth/utc-timestamp.ts';
import { activityWriteWindow } from '../../domain/admin/user-activity.ts';
import { TEMPORARY_PASSWORD_TTL_HOURS } from '../../domain/platform/feature-023-limits.ts';
import { usernameKeyOf } from '../../domain/account/user-existence-trace.ts';
import { DomainError, type SessionView } from '../../generated/index.ts';
import { DomainError as DomainErrorV35 } from '../../generated/v35/index.ts';
import { INITIAL_ACCOUNT_STATUS, isAccountActive, type AccountStatus } from '../../domain/account/account-status.ts';
// 3.1.0 (feature 004): LoginInput acepta usuario o correo hasta 254 caracteres (REQ-LOG-001); el top-level generado sigue en 3.0.0.
import { validateLoginInput, type LoginInput } from '../../generated/v31/index.ts';
import {
  assertNotLockedOut,
  assertUsernameAvailable,
  invalidCredentialsError,
  isEmailIdentifier,
  normalizeLoginIdentifier,
  parseRegisterUserInput,
  requireRegistrationEmail,
  withLoginIdentifier,
} from '../../domain/auth/auth-policies.ts';
import { rejectBirthDateAtSignup } from '../../domain/auth/birth-date.ts';
import { ADULT_NOTICE_VERSION, requireAdultDeclaration } from '../../domain/auth/adult-declaration.ts';
import { TERMS_VERSION, requireTermsAcceptance } from '../../domain/auth/terms-acceptance.ts';
import { authMethodsOf, hasPassword, type AuthMethods } from '../../domain/auth/password-sentinel.ts';
import { assertAuthenticated, logout, openSession, renewSession, sessionExpiries, type SessionRecord } from '../../domain/auth/session-policy.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { recordAudit } from './audit-support.ts';
import { mapUsernameViolation } from './username-violation.ts';
import { EmailInUseError, type SelfEmails } from '../../domain/auth/email-in-use.ts';
import { selfEmailsOf } from './self-emails.ts';
import { recordActiveUser, recordUsage } from './usage-recorder.ts';
import { mapEmailViolation } from './email-violation.ts';
import { assertMatchesSchema, toSelfProfile, type ApplicationDeps } from './use-case-support.ts';

/**
 * `AccountStatusView` (002 3.4.0 / 004 3.5.0, DRAFT): el cuerpo cerrado que devuelven el registro, el login de una cuenta no `ACTIVE` y la elección de usuario de Google. Sin cookie, sin
 * perfil y sin correo (REQ-APR9-002).
 */
export interface AccountStatusResult {
  readonly accountStatus: AccountStatus;
}

/** Cierto si el resultado es el estado de una cuenta no `ACTIVE` (no hay sesión que emitir). */
export const isAccountStatusResult = (result: AuthenticatedSession | AccountStatusResult): result is AccountStatusResult => !('sessionToken' in result);

/** Error de la guarda de sesión para una cuenta no `ACTIVE` (defensa en profundidad; no revela motivo ni fecha). */
export function inactiveAccountError(status: AccountStatus): Error {
  return new DomainErrorV35(status === 'REJECTED' ? 'ERR-ACCOUNT-REJECTED' : 'ERR-ACCOUNT-PENDING');
}

/** 023 (T3579): `issuedAt` = `undefined` (la cuenta no tiene clave temporal) nunca vence; `null` (marca sin hora) falla cerrado. */
export function isTemporaryPasswordExpired(issuedAt: string | null | undefined, now: string): boolean {
  if (issuedAt === undefined) return false;
  return issuedAt === null || now >= addMillis(issuedAt, TEMPORARY_PASSWORD_TTL_HOURS * 3_600_000);
}

export interface AuthenticatedSession {
  /** Valor de la cookie argos_session; la capa HTTP lo envía con Set-Cookie. */
  readonly sessionToken: string;
  readonly session: SessionView & { readonly passwordChangeRequired?: true };
}

/**
 * Reglas del esquema de LoginInput (sin x-sdd-error: todo fallo de esquema es ERR-SCHEMA-VALIDATION-FAILED). El campo `username` conserva
 * su nombre por compatibilidad y trae un usuario o un correo; el recorte y la minúsculas los aplica `normalizeLoginIdentifier` después.
 */
function parseLoginInput(input: unknown): LoginInput {
  // 023 (REQ-AUT23-007): `identifier` (usuario o correo) se traslada al campo `username` del esquema cerrado vigente; `username` sigue valiendo como alias.
  return assertMatchesSchema<LoginInput>('LoginInput', validateLoginInput, withLoginIdentifier(input));
}

/**
 * SessionView 3.0.0: perfil propio, actividad y vencimientos derivados (INV-AUTH2-002). Con `authMethods` (008, contrato de identidad 3.2.0: campo opcional de
 * `UserSelfProfile`) añade los dos booleanos de métodos de acceso; sin él la forma es la de siempre.
 */
export function toSessionView(account: UserAccount, session: SessionRecord, authMethods: AuthMethods | undefined, emails: SelfEmails): SessionView {
  // 012 (anexo §1): `phone` aditivo y opcional de la cuenta PROPIA (E.164 o `null`); solo viaja en la sesión de su titular, nunca en vistas públicas ni de miembros.
  const own = { ...toSelfProfile(account), phone: account.phone ?? null };
  const withMethods = authMethods === undefined ? own : { ...own, authMethods };
  // 023 (REQ-AUT23-011, REQ-AUT23-012; E3 D23-24): solo el titular ve sus correos (local y de Google), el principal y `birthDateSet` (nunca la fecha); `emails` se emite siempre (google/local en null cuando no aplican, birthDateSet booleano).
  const user = { ...withMethods, emails };
  return { user, createdAt: session.createdAt, lastActivityAt: session.lastActivityAt, ...sessionExpiries(session) };
}

/**
 * Resolutor del identificador de inicio de sesión (REQ-LOG-001, INV-LOG-002): `identifier` ya viene de `normalizeLoginIdentifier`. Con `@`
 * se busca por correo y solo resuelve si hay EXACTAMENTE una cuenta (cero o varias: null, EDGE-007); sin `@` se busca por username sin
 * distinguir mayúsculas. Nunca lanza por «no existe»: el llamador verifica contra el hash ficticio y responde el error genérico.
 */
export async function resolveLoginAccount(repositories: RepositorySet, identifier: string): Promise<UserAccount | null> {
  if (!isEmailIdentifier(identifier)) return repositories.users.findByUsername(identifier);
  // 023 (REQ-AUT23-007, D23-20): el correo local Y el de Google identifican a la cuenta; la misma cuenta por las dos vias cuenta una sola vez.
  const matches = await repositories.users.listByEmail(identifier);
  const viaGoogle = await repositories.authIdentities.findByEmail(identifier);
  const owners = new Map(matches.map((account) => [account.id, account] as const));
  if (viaGoogle !== null && !owners.has(viaGoogle.userId)) {
    const account = await repositories.users.findById(viaGoogle.userId);
    if (account !== null) owners.set(account.id, account);
  }
  return owners.size === 1 ? [...owners.values()][0]! : null;
}

export async function startSession(deps: ApplicationDeps, repositories: RepositorySet, account: UserAccount, now: string, authMethods?: AuthMethods): Promise<AuthenticatedSession> {
  const sessionToken = deps.tokens.nextSessionToken();
  const session = openSession(account.id, now);
  await repositories.sessions.save(sessionToken, session);
  await recordUsage(repositories, now, 'LOGINS'); // 024 (Bloque M, T4134): solo un numero por dia; best-effort.
  return { sessionToken, session: toSessionView(account, session, authMethods, selfEmailsOf(account, await repositories.authIdentities.listByUser(account.id))) };
}

async function currentSession(repositories: RepositorySet, sessionToken: string | null): Promise<SessionRecord | null> {
  return sessionToken === null ? null : repositories.sessions.findByToken(sessionToken);
}

/** @implements REQ-AUTH2-001, INV-ARCH-002, REQ-AUT23-001, REQ-AUT23-002, REQ-AUT23-003, REQ-AUT23-005, INV-023-001, INV-023-004 */
export class RegisterUserUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: unknown): Promise<AccountStatusResult> {
    return (await this.executeWithAccount(input)).result;
  }

  /** 024-02 (D24-09 = B): igual que `execute` y además el id de la cuenta creada, SOLO para que la ruta firme el ticket de «en revisión» (nunca va al cuerpo). */
  async executeWithAccount(input: unknown): Promise<{ readonly result: AccountStatusResult; readonly userId: string }> {
    // 010 (REQ-MEN10-001, INV-MEN10-001): la declaración 18+ se exige ANTES del esquema y de cualquier consulta de existencia; el rechazo es uniforme.
    // 021 (REQ-REG21-002, EDGE-021-015): `termsAccepted` se exige justo despues de 18+ (orden fijo) y tambien ANTES de la existencia; 422 uniforme.
    // 022 E1 (D22-19): la casilla opcional de IA se separa antes del esquema cerrado de 021 (orden de validacion intacto); sin marcarla el registro sigue igual.
    const ai = splitAiConsentFields(input);
    // 023 F (T3628, REQ-INV23-006): `inviteToken` opcional del enlace `/register?invite=`; se separa antes del esquema cerrado (no cambia el orden de validacion) y solo se interpreta dentro de la transaccion.
    const invite = splitInviteToken(ai.rest);
    // 023 F R4 (T3764, auth-registration 0.6.0): casilla opcional `newsletterOptIn` (NO premarcada); un valor no booleano es 422 uniforme y se separa antes del esquema cerrado.
    const newsletter = splitNewsletterOptIn(invite.rest);
    // 023 E2 (D23-23, REQ-AUT23-003): el alta NO acepta fecha de nacimiento (solo adultDeclaration); si llega, 422 uniforme tras 18+ y Terminos y antes de toda consulta.
    const checked = requireTermsAcceptance(requireAdultDeclaration(newsletter.rest));
    rejectBirthDateAtSignup(checked);
    const valid = parseRegisterUserInput(checked);
    // 023 (REQ-AUT23-001, REQ-AUT23-002): correo obligatorio, de cualquier dominio y normalizado (recorte + minusculas).
    const email = requireRegistrationEmail(valid.email);
    const now = this.deps.clock.nowIsoTimestamp();
    let verification: PendingVerification | null = null;
    const result = await this.deps.uow.runInTransaction(async (repositories) => {
      // 023 F (T3628, EDGE-023-002): con invitacion, token invalido/vencido/usado/revocado o correo distinto del invitado = el mismo 404 uniforme, antes de cualquier otra consulta.
      const invitation = invite.token === undefined ? null : await requireInvitationFor(this.deps, repositories, invite.token, email, now);
      const existing = await repositories.users.findByUsername(valid.username);
      // 023 (Bloque C, T3586, D23-05 b, INV-023-004; reserva de 30 dias, `reserved_until > now`): las dos comprobaciones corren siempre y comparten el error uniforme de usuario no disponible (sin revelar si el nombre esta reservado por una baja).
      const reserved = await repositories.userExistenceTrace.isUsernameReserved(usernameKeyOf(valid.username), now);
      if (existing !== null) assertUsernameAvailable(valid.username, [existing.username]);
      if (reserved) throw new DomainError('ERR-AUTH-USERNAME-TAKEN', undefined, 'username');
      // 023 (REQ-AUT23-009, INV-023-010, EDGE-023-020): el correo es unico en todo el sistema (local y de Google); en PostgreSQL esta comprobacion toma antes un bloqueo consultivo por correo. 409 uniforme.
      if (await repositories.users.isEmailInUse(email, null)) throw new EmailInUseError();
      const account: UserAccount = {
        id: this.deps.ids.nextId(),
        username: valid.username,
        displayName: valid.displayName,
        createdAt: now,
        email,
        preferredLanguage: 'es',
        timezone: this.deps.clock.timeZone,
        passwordHash: await this.deps.hasher.hash(valid.password),
        accountStatus: INITIAL_ACCOUNT_STATUS,
        adultDeclaredAt: now,
        adultNoticeVersion: ADULT_NOTICE_VERSION,
        termsAcceptedAt: now,
        termsVersion: TERMS_VERSION,
      };
      // Carrera entre dos altas del mismo username (INV-LOG-001): la base es la última defensa y su violación es ERR-AUTH-USERNAME-TAKEN, no un 500.
      await mapEmailViolation(() => mapUsernameViolation(() => repositories.users.insert(account)));
      await recordAudit(this.deps, repositories, { executorUserId: account.id, mutationType: 'CREATE', entityType: 'USER', entityId: account.id, previous: null, next: account });
      // 023 F (T3628, REQ-INV23-007/008): el token se consume en la MISMA transaccion del alta (un solo uso; la carrera pierde con 404); la cuenta ya nace PENDING y queda ligada a quien invita.
      if (invitation !== null) await consumeInvitationAtSignup(this.deps, repositories, invitation, account, this.deps.clock.nowIsoTimestamp()); // H-08 (/lock): instante fresco al consumir (el hash de contrasena tardo)
      if (ai.aiConsentAccepted) await grantUnifiedAiConsent(this.deps, repositories, account.id); // misma transaccion que la cuenta
      // 023 F R4: alta explicita en Novedades con consent_at, en la MISMA transaccion (si falla el guardado, el registro falla como error interno, no como 422 del valor); no se audita la bandera (INV-023-013).
      if (newsletter.optIn) await repositories.emailSubscriptions.set(account.id, 'NOVEDADES', true, 'REGISTRATION', now);
      // 023 F (T3810, D23-19): con `email.verification_required` activo el registro emite el token de verificacion (solo hash) y el correo sale despues de la respuesta; apagado, no escribe nada.
      verification = await issueEmailVerification(this.deps, repositories, account, now);
      return { result: { accountStatus: INITIAL_ACCOUNT_STATUS }, userId: account.id };
    });
    deliverEmailVerification(this.deps, verification);
    scheduleAdminPendingNotice(this.deps); // 023 F R2 (T3745): aviso opcional a administradores (apagado por defecto, con tope de frecuencia)
    return result;
  }
}

/**
 * 024-02 (REQ-ACC24-001, REQ-ACC24-002, INV-024-004): estado de la propia solicitud para el portador del ticket. Solo lee `users`; devuelve `null` si la cuenta ya no existe o su estado
 * no es uno de los tres de solicitud. No escribe, no consume nada y no devuelve datos de la persona.
 * @implements REQ-ACC24-001, REQ-ACC24-002, INV-024-004
 */
export class GetRegistrationStatusUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * `issuedAt` = instante de emisión del ticket. El ticket queda CONSUMIDO (`null`) si la cuenta ya inició sesión después de emitirlo (alguna sesión con actividad >= `issuedAt`): un valor de cookie copiado
   * no sirve tras el inicio de sesión aunque no se borrara (D24-09 = B: el consumo se marca al iniciar sesión con éxito; sin tabla, se deriva de las sesiones).
   */
  async execute(userId: string, issuedAt: string): Promise<'PENDING' | 'APPROVED' | 'REJECTED' | null> {
    const found = await this.deps.uow.runInTransaction(async (repositories) => ({ account: await repositories.users.findById(userId), lastActivity: await repositories.sessions.findLastActivityOfUser(userId) }));
    const account = found.account;
    if (account === null || (found.lastActivity !== null && found.lastActivity >= issuedAt)) return null;
    const status = account.accountStatus;
    // El contrato nombra APPROVED a la cuenta ya aprobada: ACTIVE en el dominio (ausente = cuenta previa a 009, también ACTIVE; `isAccountActive`).
    if (isAccountActive(status)) return 'APPROVED';
    return status === 'PENDING' || status === 'REJECTED' ? status : null;
  }
}

/** @implements REQ-AUTH2-002, REQ-LOG-001, INV-AUTH-006, INV-LOG-002, REQ-AUT23-006, REQ-AUT23-007, INV-023-004, EDGE-023-005, EDGE-023-015 */
export class LoginUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: unknown): Promise<AuthenticatedSession | AccountStatusResult> {
    const credentials = parseLoginInput(input);
    const identifier = normalizeLoginIdentifier(credentials.username);
    const now = this.deps.clock.nowIsoTimestamp();
    const result = await this.deps.uow.runInTransaction(async (repositories) => {
      const account = await resolveLoginAccount(repositories, identifier);
      const failures = await repositories.loginAttempts.listFailures(identifier);
      assertNotLockedOut(failures, now);
      const matches = await this.deps.hasher.verify(credentials.password, account?.passwordHash ?? this.deps.dummyPasswordHash);
      // ADR-008-14: una cuenta sin contraseña (centinela) nunca entra por contraseña, aunque un hasher distinto del scrypt respondiera `true`.
      // 023 (T3579, auth-registration 0.5.0): con la clave temporal vencida (24 h desde la emision) el login es el 401 uniforme, como una clave incorrecta.
      if (account !== null && matches && hasPassword(account.passwordHash) && !isTemporaryPasswordExpired(account.mustChangePassword === true ? (account.temporaryPasswordIssuedAt ?? null) : undefined, now)) {
        await repositories.loginAttempts.replaceFailures(identifier, []);
        // 018 (H-S4-02): rehash al iniciar sesión si el hash guardado usa un N anterior (la contraseña ya fue verificada; solo cambia el hash).
        if (account.passwordHash !== undefined && this.deps.hasher.needsRehash?.(account.passwordHash) === true) {
          await repositories.users.update({ ...account, passwordHash: await this.deps.hasher.hash(credentials.password) });
        }
        // EDGE-009-005: credenciales válidas de una cuenta PENDING o REJECTED = estado en el cuerpo, sin sesión ni cookie (el fallo con credenciales inválidas sigue siendo el uniforme).
        if (!isAccountActive(account.accountStatus)) return { accountStatus: account.accountStatus! };
        const started = await startSession(this.deps, repositories, account, now);
        // Clave temporal vigente: sesion RESTRINGIDA (solo cambiar la contrasena y cerrar sesion); 200 con passwordChangeRequired = true, sin codigo de error.
        return account.mustChangePassword === true ? { ...started, session: { ...started.session, passwordChangeRequired: true as const } } : started;
      }
      await repositories.loginAttempts.replaceFailures(identifier, [...failures, now]);
      return null;
    });
    if (result === null) throw invalidCredentialsError();
    return result;
  }
}

/** @implements REQ-AUTH-003 */
export class LogoutUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Idempotente: siempre 204 (D-04); solo revoca una sesión AUTHENTICATED. */
  async execute(sessionToken: string | null): Promise<204> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const session = await currentSession(repositories, sessionToken);
      const result = logout(session, now);
      if (result.session !== session) {
        await repositories.sessions.save(sessionToken!, result.session!);
      }
      return result.response;
    });
  }
}

/** Best-effort (D24-16): no propaga errores ni escribe fuera de la regla condicional. @implements REQ-USR24-007, EDGE-024-005, INV-024-002 */
async function recordUserActivity(repositories: RepositorySet, userId: string, nowIso: string): Promise<void> {
  try {
    const touched = await repositories.userActivity.touch(userId, activityWriteWindow(nowIso));
    // 024 (Bloque M, T4135, REQ-EST24-003): usuarios activos por conteo en la escritura (solo numeros, sin identificadores).
    if (touched.written) await recordActiveUser(repositories, nowIso, touched.previous);
  } catch {
    // Sin datos personales en el log; la siguiente peticion reintenta.
  }
}

/** @implements REQ-AUTH-004, INV-AUTH2-002 */
export class AuthenticateRequestUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * userId de la sesión vigente, que además renueva `lastActivityAt` (evento REQUEST). Sin sesión, revocada o vencida
   * por inactividad o por tope: ERR-AUTH-UNAUTHENTICATED sin escribir nada. Con `renew: false` (renovación pasiva del visor,
   * SC-ALM-036) valida con las mismas reglas y el mismo error pero NO guarda `lastActivityAt`; por omisión renueva (fail-safe).
   */
  async execute(sessionToken: string | null, options: { readonly renew?: boolean; readonly restriction?: 'DENY' | 'REQUIRE' } = {}): Promise<string> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const passive = options.renew === false;
      const current = await currentSession(repositories, sessionToken);
      const renewed = passive ? assertAuthenticated(current, now) : renewSession(current, now);
      // 009 (REQ-APR9-001, EDGE-009-038): la guarda exige `ACTIVE`. Una sesión viva de una cuenta que dejó de serlo responde 403 y no escribe nada (el error revierte la transacción).
      const status = await repositories.sessions.findOwnerAccountStatus(renewed.userId);
      if (status === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      if (!isAccountActive(status)) throw inactiveAccountError(status);
      // 023 (T3579): sesion restringida por clave temporal. Vencida (24 h) = 401 como sin sesion; vigente = 403 ERR-ACC-FORBIDDEN en toda ruta salvo `changeTemporaryPassword` (`restriction: 'REQUIRE'`, que a su vez exige la restriccion).
      const restriction = await repositories.sessions.findOwnerPasswordRestriction(renewed.userId);
      if (restriction !== null && isTemporaryPasswordExpired(restriction.issuedAt, now)) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      if ((restriction !== null) !== (options.restriction === 'REQUIRE')) throw new DomainError('ERR-ACC-FORBIDDEN');
      if (!passive) {
        // 024 (Bloque B, T3933, D24-16, REQ-USR24-007): ultima actividad de la cuenta, escritura condicional y atomica (a lo sumo una por hora UTC y una al cambiar el dia civil de Bogota), best-effort: un fallo nunca rompe la peticion. Solo la lee /admin (INV-024-002).
        // Orden unico usuario -> sesion (lock MEDIA-3): igual que la baja (`users` y luego `sessions`), sin inversion; en PostgreSQL la escritura va en SAVEPOINT (lock MEDIA-2), asi un fallo no aborta la renovacion.
        await recordUserActivity(repositories, renewed.userId, now);
        await repositories.sessions.save(sessionToken!, renewed);
      }
      return renewed.userId;
    });
  }
}

/** @implements REQ-AUTH-004, INV-AUTH2-002 */
export class GetCurrentSessionUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Sesión vigente tal como está persistida (la renovación ya la hizo `AuthenticateRequestUseCase`). */
  async execute(sessionToken: string | null): Promise<SessionView> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const session = assertAuthenticated(await currentSession(repositories, sessionToken), now);
      const account = await repositories.users.findById(session.userId);
      if (account === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      const identities = await repositories.authIdentities.listByUser(account.id);
      return toSessionView(account, session, authMethodsOf(account.passwordHash, identities.length), selfEmailsOf(account, identities));
    });
  }
}
