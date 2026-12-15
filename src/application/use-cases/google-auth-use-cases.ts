/**
 * Casos de uso del acceso con Google (Feature 008, `#16`; REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-SSO8-005, REQ-VIN8-002, ADR-008-03, ADR-008-14).
 * - Estado del flujo en servidor (`oauth_flow_states`), identificado por el SHA-256 del identificador opaco de la cookie `argos_oauth`; un solo uso por compare-and-set
 *   (`oauthFlows.consume`). Al iniciar un flujo se purgan los estados vencidos (H-A1-4). El correo, el `sub` y los tokens no salen de aquí hacia logs ni errores.
 * - Todo fallo del retorno (cancelación, `state` ajeno o reutilizado, estado vencido, canje o `id_token` inválidos, correo titular de una cuenta verificada) es el MISMO
 *   `ERR-AUTH-GOOGLE-FAILED`; el canje en Google se hace FUERA de la transacción (no se mantiene una conexión abierta durante la red).
 * - El alta es insertar-o-recuperar sobre `(provider, provider_subject)` (EDGE-008-030): la cuenta nace con correo verificado y la contraseña centinela (ADR-008-14).
 * - No hay autovinculación por correo (INV-VIN8-005): una identidad se añade a una cuenta existente solo desde su sesión activa con la contraseña actual.
 *
 * @implements REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-SSO8-005, REQ-VIN8-002, REQ-VIN8-004, EDGE-008-001, EDGE-008-002, EDGE-008-027, EDGE-008-030, INV-VIN8-001, INV-VIN8-002, INV-VIN8-003, INV-VIN8-005, INV-AUTH-006, INV-ARCH-001, INV-ARCH-002, INV-ARCH-005, EDGE-023-018
 */

import { scheduleAdminPendingNotice } from './admin-pending-notice.ts';
import { deliverTransactional, pendingForPrimaryEmail, type PendingTransactional } from './transactional-email.ts';
import { grantUnifiedAiConsent, splitAiConsentFields } from './ai-consent-use-cases.ts';
import {
  constantTimeEqual,
  generateOneTimeToken,
  hashOneTimeToken,
  isWellFormedOneTimeToken,
  issueOneTimeToken,
  type IssuedOneTimeToken,
} from '../../domain/auth/one-time-token.ts';
import { ADULT_NOTICE_VERSION, requireAdultDeclaration } from '../../domain/auth/adult-declaration.ts';
import { TERMS_VERSION, requireTermsAcceptance } from '../../domain/auth/terms-acceptance.ts';
import { rejectBirthDateAtSignup } from '../../domain/auth/birth-date.ts';
import { assertUsernameAvailable, invalidCredentialsError } from '../../domain/auth/auth-policies.ts';
import { ACCOUNT_DELETE_REAUTH_MAX_AGE_SECONDS, isRecentAuthentication } from '../../domain/auth/reauthentication-policy.ts';
import { hashSessionToken, sessionStateAt } from '../../domain/auth/session-policy.ts';
import { NO_PASSWORD_SENTINEL, authMethodsOf, hasPassword } from '../../domain/auth/password-sentinel.ts';
import { usernameKeyOf } from '../../domain/account/user-existence-trace.ts';
import { DomainError } from '../../generated/index.ts';
import {
  validateGoogleChooseUsernameInput,
  validateGoogleLinkStartInput,
  type GoogleChooseUsernameInput,
  type GoogleLinkStartInput,
} from '../../generated/v31/index.ts';
import type { OAuthFlowIntent, OAuthFlowStateRecord, ProofIntent } from '../ports/auth-identity.port.ts';
import type { RepositorySet, UserAccount } from '../ports/repositories.port.ts';
import { verifyCurrentPassword } from './account-use-cases.ts';
import { recordAudit } from './audit-support.ts';
import { INITIAL_ACCOUNT_STATUS, isAccountActive, type AccountStatus } from '../../domain/account/account-status.ts';
import { isTemporaryPasswordExpired, startSession, type AccountStatusResult, type AuthenticatedSession } from './auth-use-cases.ts';
import { googleFailed, googleLinkConflict } from './google-errors.ts';
import { mapUsernameViolation } from './username-violation.ts';
import { EmailInUseError } from '../../domain/auth/email-in-use.ts';
import { mapEmailViolation } from './email-violation.ts';
import { assertMatchesSchema, type ApplicationDeps, type GoogleServices } from './use-case-support.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { findLiveInvitation } from './email-invitation-use-cases.ts';
import { consumeInvitationAtSignup, requireInvitationById, splitInviteToken } from './email-invitation-signup.ts';

/** Inicio de un flujo: la URL a la que navega la SPA y el identificador opaco que la capa HTTP entrega en la cookie `argos_oauth` (nunca se guarda en claro). */
export interface GoogleAuthorizationStart {
  readonly authorizationUrl: string;
  readonly oauthToken: string;
}

/**
 * Resultado del retorno de Google: sesión abierta, vinculación hecha (SIN sesión nueva: se conserva la de origen, REQ-VIN8-004), prueba de titularidad registrada
 * (009, REQ-DEL9-001: tampoco emite sesión ni borra nada) o paso «Elige tu usuario» con un identificador nuevo para `argos_oauth`.
 */
export type GoogleCallbackResult =
  | ({ readonly kind: 'SESSION' } & AuthenticatedSession)
  | { readonly kind: 'ACCOUNT_STATUS'; readonly accountStatus: Exclude<AccountStatus, 'ACTIVE'> }
  | { readonly kind: 'LINKED' }
  | { readonly kind: 'REAUTHENTICATED'; readonly intent?: 'CREATE_PASSWORD' }
  | { readonly kind: 'CHOOSE_USERNAME'; readonly oauthToken: string };

export interface GoogleCallbackInput {
  /** Valor de la cookie `argos_oauth`; `null` si no llegó. */
  readonly oauthToken: string | null;
  readonly code?: string | undefined;
  readonly state?: string | undefined;
  /** Cualquier valor de `error` que Google envíe (p. ej. `access_denied`): se trata como fallo uniforme y no se refleja. */
  readonly error?: string | undefined;
}

/**
 * Sin la configuración de Google (`deps.google` ausente) las operaciones fallan cerrado. `startGoogleLogin` y `startGoogleLink` no declaran el 400 en el contrato: ahí es
 * un fallo de configuración del servidor (`ERR-INTERNAL-UNEXPECTED`, 500); el callback y la elección de usuario responden el 400 uniforme.
 */
export function requireGoogle(deps: ApplicationDeps, onMissing: () => Error = googleFailed): GoogleServices {
  if (deps.google === undefined) throw onMissing();
  return deps.google;
}

export const serverMisconfigured = (): Error => new DomainError('ERR-INTERNAL-UNEXPECTED');

/** Correo en minúsculas y sin espacios (la unicidad del titular verificado es por `lower(email)`). */
const normalizeEmail = (email: string): string => email.trim().toLowerCase();

/** Hash del identificador de la cookie si tiene la forma exacta (43 caracteres base64url); `null` si falta o está mal formado. */
const hashOfCookie = (oauthToken: string | null): string | null => (oauthToken !== null && isWellFormedOneTimeToken(oauthToken) ? hashOneTimeToken(oauthToken) : null);

/** Estado AUTHORIZATION nuevo (intención LOGIN, LINK o DELETE) y URL de Google. Purga antes los estados vencidos (H-A1-4). `maxAgeSeconds` solo en DELETE (009: autenticación reciente). */
export async function beginAuthorization(
  google: GoogleServices,
  repositories: RepositorySet,
  now: string,
  intent: OAuthFlowIntent,
  userId: string | null,
  originSessionHash: string | null,
  maxAgeSeconds?: number,
  invitationId: string | null = null,
): Promise<GoogleAuthorizationStart> {
  await repositories.oauthFlows.purgeExpired(now);
  const issued = issueOneTimeToken(google.entropy, now);
  const state = generateOneTimeToken(google.entropy);
  const nonce = generateOneTimeToken(google.entropy);
  const codeVerifier = generateOneTimeToken(google.entropy);
  await repositories.oauthFlows.insert({
    tokenHash: issued.tokenHash,
    phase: 'AUTHORIZATION',
    intent,
    state,
    nonce,
    codeVerifier,
    userId,
    originSessionHash,
    pendingSubject: null,
    pendingEmail: null,
    invitationId,
    createdAt: now,
    expiresAt: issued.expiresAt,
    consumedAt: null,
  });
  return { oauthToken: issued.token, authorizationUrl: google.oidc.authorizationUrl({ state, nonce, codeVerifier, ...(maxAgeSeconds === undefined ? {} : { maxAgeSeconds }) }) };
}

async function insertUsernameStep(repositories: RepositorySet, issued: IssuedOneTimeToken, now: string, sub: string, email: string, invitationId: string | null = null): Promise<void> {
  await repositories.oauthFlows.insert({
    tokenHash: issued.tokenHash,
    phase: 'USERNAME',
    intent: 'LOGIN',
    state: null,
    nonce: null,
    codeVerifier: null,
    userId: null,
    originSessionHash: null,
    pendingSubject: sub,
    pendingEmail: email,
    invitationId,
    createdAt: now,
    expiresAt: issued.expiresAt,
    consumedAt: null,
  });
}

/** Métodos de acceso de una cuenta ya cargada (lee sus identidades dentro de la transacción en curso). */
async function authMethodsFor(repositories: RepositorySet, account: UserAccount) {
  return authMethodsOf(account.passwordHash, (await repositories.authIdentities.listByUser(account.id)).length);
}

/** 023 (T3579): cuenta con marca de clave temporal vencida = clave local retirada (centinela) y marca limpia; sin marca vencida devuelve la cuenta intacta. */
async function retireExpiredTemporaryPassword(repositories: RepositorySet, account: UserAccount, now: string): Promise<UserAccount> {
  if (account.mustChangePassword !== true || !isTemporaryPasswordExpired(account.temporaryPasswordIssuedAt ?? null, now)) return account;
  const { mustChangePassword: _mark, temporaryPasswordIssuedAt: _issuedAt, ...rest } = account;
  const retired: UserAccount = { ...rest, passwordHash: NO_PASSWORD_SENTINEL };
  await repositories.users.update(retired);
  await repositories.users.setTemporaryPasswordState(account.id, null);
  return retired;
}

/** @implements REQ-SSO8-001, REQ-SSO8-004, ADR-008-03 */
export class StartGoogleLoginUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<GoogleAuthorizationStart> {
    const google = requireGoogle(this.deps, serverMisconfigured);
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction((repositories) => beginAuthorization(google, repositories, now, 'LOGIN', null, null));
  }
}

/**
 * 023 F (4B, REQ-INV23-006, EDGE-023-003): inicio del alta con Google desde `/register?invite=`. El token llega en el CUERPO (nunca en la URL), debe estar vigente (404 uniforme si no) y el estado del flujo solo
 * guarda el id opaco de la invitacion. El correo de Google se compara con el hash al volver: otro correo = el mismo 404 y no se crea cuenta.
 * @implements REQ-INV23-006, REQ-INV23-010, EDGE-023-002, EDGE-023-003
 */
export class StartGoogleInviteUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: unknown): Promise<GoogleAuthorizationStart> {
    const body = typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
    if (body === null || Object.keys(body).some((k) => k !== 'inviteToken')) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'El cuerpo debe llevar solo inviteToken.', 'inviteToken');
    const { token } = splitInviteToken(body);
    if (token === undefined) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'Falta inviteToken.', 'inviteToken');
    const google = requireGoogle(this.deps, serverMisconfigured);
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const row = await findLiveInvitation(repositories, token, now);
      if (row === null) throw new DomainErrorV46('ERR-INV23-NOT-FOUND');
      return beginAuthorization(google, repositories, now, 'LOGIN', null, null, undefined, row.id);
    });
  }
}

/** @implements REQ-VIN8-002, REQ-VIN8-004, INV-VIN8-003, INV-VIN8-005, ADR-008-14 */
export class StartGoogleLinkUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * Vincula Google a la cuenta de la sesión activa. Orden: esquema; cuenta sin contraseña (centinela) => 409 sin tocar el contador; contraseña actual con el contador de
   * intentos de REQ-LOG-001 (`ERR-AUTH-INVALID-CREDENTIALS`, el fallo se confirma antes de responder); cuenta que ya tiene Google => 409. El estado guarda el hash de la sesión
   * de origen (`sessionToken`, el mismo SHA-256 de `sessions.token_hash`; nunca el token): el retorno de Google no trae la cookie `Strict` y así sabe cuál conservar (H-A21-2).
   */
  async execute(userId: string, sessionToken: string, input: unknown): Promise<GoogleAuthorizationStart> {
    const valid = assertMatchesSchema<GoogleLinkStartInput>('GoogleLinkStartInput', validateGoogleLinkStartInput, input);
    const google = requireGoogle(this.deps, serverMisconfigured);
    const now = this.deps.clock.nowIsoTimestamp();
    const started = await this.deps.uow.runInTransaction(async (repositories) => {
      const account = await repositories.users.findById(userId);
      if (account === null) throw new DomainError('ERR-AUTH-UNAUTHENTICATED');
      if (!hasPassword(account.passwordHash)) throw googleLinkConflict();
      if (!(await verifyCurrentPassword(this.deps, repositories, account, valid.currentPassword, now))) return null;
      if ((await repositories.authIdentities.listByUser(userId)).length > 0) throw googleLinkConflict();
      return beginAuthorization(google, repositories, now, 'LINK', userId, hashSessionToken(sessionToken));
    });
    if (started === null) throw invalidCredentialsError();
    return started;
  }
}

/** @implements REQ-SSO8-001, REQ-SSO8-003, REQ-SSO8-004, REQ-SSO8-005, REQ-VIN8-002, EDGE-008-001, EDGE-008-002, INV-VIN8-001, INV-VIN8-002, INV-VIN8-005 */
export class CompleteGoogleLoginUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: GoogleCallbackInput): Promise<GoogleCallbackResult> {
    const google = requireGoogle(this.deps);
    const now = this.deps.clock.nowIsoTimestamp();
    const tokenHash = hashOfCookie(input.oauthToken);
    // Compare-and-set: el estado se consume SIEMPRE que la cookie sea válida, aunque el retorno venga con error o con un `state` ajeno (un `state` reutilizado pierde aquí).
    const flow = tokenHash === null ? null : await this.deps.uow.runInTransaction((repositories) => repositories.oauthFlows.consume(tokenHash, now, 'AUTHORIZATION'));
    if (flow === null || flow.state === null || flow.nonce === null || flow.codeVerifier === null) throw googleFailed();
    if (input.error !== undefined || input.code === undefined || input.code === '' || input.state === undefined || input.state === '' || !constantTimeEqual(flow.state, input.state)) throw googleFailed();

    let identity: { readonly sub: string; readonly email: string; readonly authTime?: number | undefined };
    try {
      identity = await google.oidc.complete({ code: input.code, codeVerifier: flow.codeVerifier, nonce: flow.nonce });
    } catch {
      throw googleFailed();
    }
    if (typeof identity.sub !== 'string' || identity.sub === '' || typeof identity.email !== 'string' || identity.email.trim() === '') throw googleFailed();
    const email = normalizeEmail(identity.email);

    // 023 F R2 (T3746, REQ-INV23-017): el aviso de vinculacion se resuelve DENTRO de la transaccion (correo principal) y se envia despues del commit.
    const sink: { notice: PendingTransactional | null } = { notice: null };
    const result = await this.deps.uow.runInTransaction((repositories) => {
      sink.notice = null;
      if (flow.intent === 'DELETE' || flow.intent === 'CREATE_PASSWORD') return this.proveOwnership(repositories, flow, identity.sub, identity.authTime, now, flow.intent);
      return flow.intent === 'LINK' ? this.link(repositories, flow, identity.sub, email, now, sink) : this.login(google, repositories, identity.sub, email, now, flow.invitationId ?? null);
    });
    deliverTransactional(this.deps, sink.notice);
    return result;
  }

  /**
   * 009 (REQ-DEL9-001, INV-DEL9-001, EDGE-009-031): el retorno de la reautenticación de borrado solo REGISTRA la prueba de titularidad (marca `pendingSubject` de la fila ya
   * consumida); no abre sesión, no vincula y no borra. Se acredita únicamente si: la sesión de origen sigue viva y es de la misma cuenta, la cuenta sigue sin contraseña, el `sub`
   * verificado por Google es el vinculado a la cuenta y la autenticación es reciente (`auth_time` dentro de `max_age`). Cualquier otra cosa es el 400 uniforme y no deja marca.
   */
  private async proveOwnership(repositories: RepositorySet, flow: OAuthFlowStateRecord, sub: string, authTime: number | undefined, now: string, intent: ProofIntent): Promise<GoogleCallbackResult> {
    const userId = flow.userId;
    const originHash = flow.originSessionHash;
    if (userId === null || originHash === null) throw googleFailed();
    const origin = await repositories.sessions.findByTokenHash(originHash);
    if (origin === null || origin.userId !== userId || sessionStateAt(origin, now) !== 'AUTHENTICATED') throw googleFailed();
    const account = await repositories.users.findById(userId);
    if (account === null || hasPassword(account.passwordHash)) throw googleFailed();
    const linked = await repositories.authIdentities.listByUser(userId);
    if (!linked.some((identity) => identity.providerSubject === sub)) throw googleFailed();
    if (!isRecentAuthentication(authTime, now, ACCOUNT_DELETE_REAUTH_MAX_AGE_SECONDS)) throw googleFailed();
    // 024 (T3974): la misma acreditacion sirve a CREATE_PASSWORD (cuenta sin contrasena local, `sub` vinculado, autenticacion reciente); la marca lleva SU intencion y no sirve a la otra.
    if (!(await repositories.oauthFlows.markDeletionProof(flow.tokenHash, sub, intent))) throw googleFailed();
    return intent === 'CREATE_PASSWORD' ? { kind: 'REAUTHENTICATED', intent } : { kind: 'REAUTHENTICATED' }; // 024: la SPA sabe que debe abrir el paso 2 de «Crear contrasena»
  }

  private async login(google: GoogleServices, repositories: RepositorySet, sub: string, email: string, now: string, invitationId: string | null): Promise<GoogleCallbackResult> {
    const identity = await repositories.authIdentities.findBySubject('GOOGLE', sub);
    if (identity !== null) {
      const account = await repositories.users.findById(identity.userId);
      if (account === null) throw googleFailed();
      // 009 (REQ-APR9-002, EDGE-009-005, EDGE-009-038): solo una cuenta ACTIVE recibe sesión; PENDING y REJECTED no crean fila de sesión ni cookie (el estado se muestra tras Google verificado).
      if (!isAccountActive(account.accountStatus)) return { kind: 'ACCOUNT_STATUS', accountStatus: account.accountStatus as Exclude<AccountStatus, 'ACTIVE'> };
      // 023 (T3579): la clave temporal vencida (24 h) no bloquea el acceso con Google. Se retira la clave local (centinela: el login local con ella sigue dando 401) y se limpia la marca, para que la sesion no quede restringida por una clave ya muerta.
      const sessionAccount = await retireExpiredTemporaryPassword(repositories, account, now);
      const started = await startSession(this.deps, repositories, sessionAccount, now, await authMethodsFor(repositories, sessionAccount));
      // Orden de Neo: las sesiones restringidas previas (login local con la clave temporal antes de las 24 h) se revocan en la misma transaccion; solo queda abierta la de Google.
      if (sessionAccount !== account) await repositories.sessions.revokeOthersByTokenHash(account.id, hashSessionToken(started.sessionToken), now);
      return { kind: 'SESSION', ...started };
    }
    // 023 (D23-20, REQ-AUT23-009): el correo de Google ya no se «reclama» ni se libera: si ya es de otra cuenta, el paso de elegir usuario responde 409 ERR-AUTH23-EMAIL-IN-USE sin cambiar nada.
    // 023 F (4B, EDGE-023-003): con invitacion, el correo de Google debe ser el invitado (hash); si no, el mismo 404 uniforme y no hay paso de usuario ni cuenta.
    if (invitationId !== null) await requireInvitationById(this.deps, repositories, invitationId, email, now);
    const issued = issueOneTimeToken(google.entropy, now);
    await insertUsernameStep(repositories, issued, now, sub, email, invitationId);
    return { kind: 'CHOOSE_USERNAME', oauthToken: issued.token };
  }

  private async link(repositories: RepositorySet, flow: OAuthFlowStateRecord, sub: string, email: string, now: string, sink: { notice: PendingTransactional | null }): Promise<GoogleCallbackResult> {
    const userId = flow.userId;
    if (userId === null) throw googleFailed();
    const originHash = flow.originSessionHash;
    if (originHash === null) throw googleFailed();
    // REQ-VIN8-004, H-A21-2: la vinculación solo se completa si la sesión que la inició sigue viva (existe, no está revocada, es de la misma cuenta y no venció por inactividad ni por
    // el tope de 24 h). Se consulta SIN renovarla: el retorno de Google no trae la cookie `Strict`, así que esta comprobación es lo que ata el flujo a la sesión de origen.
    const origin = await repositories.sessions.findByTokenHash(originHash);
    if (origin === null || origin.userId !== userId || sessionStateAt(origin, now) !== 'AUTHENTICATED') throw googleFailed();
    const account = await repositories.users.findById(userId);
    if (account === null || !hasPassword(account.passwordHash)) throw googleFailed();
    if ((await repositories.authIdentities.listByUser(userId)).length > 0) throw googleFailed();
    // 023 (D23-20, EDGE-023-018/019): el correo de Google se GUARDA aparte (nunca borra ni sobrescribe `users.email`). Si es de OTRA cuenta (local o de Google): 409 sin cambios. Si coincide con el correo local de
    // la MISMA cuenta, se acepta y ese correo queda verificado. Un `sub` que ya pertenece a otra cuenta (o a esta) no se vincula.
    // SC-008-014: un `sub` que ya tiene cuenta se rechaza ANTES de mirar el correo (fallo uniforme, sin revelar a quien pertenece).
    if ((await repositories.authIdentities.findBySubject('GOOGLE', sub)) !== null) throw googleFailed();
    if (await repositories.users.isEmailInUse(email, userId)) throw new EmailInUseError();
    const linked = await mapEmailViolation(() => repositories.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: sub, userId, createdAt: now, email }));
    if (!linked) throw googleFailed();
    if (account.email !== null && account.email.toLowerCase() === email.toLowerCase()) await repositories.users.markEmailVerified(userId, now);
    // REQ-VIN8-004: se conserva la sesión de origen (la actual) y se revocan las demás; no se emite sesión nueva ni Set-Cookie.
    await repositories.sessions.revokeOthersByTokenHash(userId, originHash, now);
    // 023 R1 (MEDIA-1 /trinity, EDGE-023-024): vincular Google deja sin efecto un enlace de restablecimiento pendiente.
    await repositories.passwordResets.invalidateForUser(userId, now);
    // La auditoría no lleva correo ni `sub` (la vista canónica de USER excluye el hash y los datos de Google no entran).
    await recordAudit(this.deps, repositories, { executorUserId: userId, mutationType: 'UPDATE', entityType: 'USER', entityId: userId, previous: account, next: account });
    // 023 F R2 (T3746): aviso de seguridad al correo PRINCIPAL; lleva solo el instante (no repite el correo ni el nombre de la cuenta de Google).
    sink.notice = await pendingForPrimaryEmail(this.deps, repositories, account, 'GOOGLE_LINKED', { linkedAt: now });
    return { kind: 'LINKED' };
  }
}

/** Señal interna: otra transacción ganó el insertar-o-recuperar de la identidad; se revierte y se recupera la cuenta ganadora. */
class SubjectAlreadyClaimed extends Error {}

/** @implements REQ-SSO8-003, REQ-LOG-002, EDGE-008-027, EDGE-008-030, ADR-008-14, INV-AUTH-001, REQ-AUT23-003, REQ-AUT23-005, INV-023-001, EDGE-023-004 */
export class ChooseGoogleUsernameUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(oauthToken: string | null, input: unknown): Promise<AuthenticatedSession | AccountStatusResult> {
    // 010 (H-03 opción A, EDGE-010-010): `adultDeclaration` se valida ANTES de todo, también antes de consumir el estado OAuth: el 422 no lo consume y el reintento con casilla crea la cuenta.
    // 021 (EDGE-021-016): `termsAccepted` se valida tras 18+ y tambien ANTES de consumir el estado OAuth (el 422 no lo consume).
    // Regla 4: el esquema (cuerpo cerrado: ni correo, ni rol, ni estado de cuenta) se valida antes de tocar el estado del flujo.
    // 022 E1 (D22-19): la casilla opcional de IA se separa antes del esquema cerrado de 021 (orden de validacion intacto).
    const ai = splitAiConsentFields(input);
    // 023 E2 (D23-23, REQ-AUT23-003): el alta NO acepta fecha de nacimiento (solo adultDeclaration); si llega, 422 uniforme tras 18+ y Terminos y antes de toda consulta.
    const checked = requireTermsAcceptance(requireAdultDeclaration(ai.rest));
    rejectBirthDateAtSignup(checked);
    const valid = assertMatchesSchema<GoogleChooseUsernameInput>('GoogleChooseUsernameInput', validateGoogleChooseUsernameInput, checked);
    requireGoogle(this.deps);
    const now = this.deps.clock.nowIsoTimestamp();
    const tokenHash = hashOfCookie(oauthToken);
    if (tokenHash === null) throw googleFailed();
    try {
      const created = await this.deps.uow.runInTransaction((repositories) => this.createAccount(repositories, tokenHash, valid.username, now, ai.aiConsentAccepted));
      scheduleAdminPendingNotice(this.deps); // 023 F R2 (T3745): aviso opcional a administradores por la solicitud nueva (apagado por defecto)
      return created;
    } catch (error) {
      if (!(error instanceof SubjectAlreadyClaimed)) throw error;
    }
    // Carrera perdida: la transacción se revirtió entera (también el consumo del estado); se consume de nuevo y se recupera la cuenta ganadora, nunca un 500.
    return this.deps.uow.runInTransaction(async (repositories) => {
      const flow = await repositories.oauthFlows.consume(tokenHash, now, 'USERNAME');
      const identity = flow?.pendingSubject == null ? null : await repositories.authIdentities.findBySubject('GOOGLE', flow.pendingSubject);
      const account = identity === null ? null : await repositories.users.findById(identity.userId);
      if (account === null) throw googleFailed();
      return this.outcomeFor(repositories, account, now);
    });
  }

  /** Cuenta ya existente para ese `sub`: sesión solo si está ACTIVE; si no, el estado sin cookie (009, EDGE-009-005, EDGE-009-006). */
  private async outcomeFor(repositories: RepositorySet, account: UserAccount, now: string): Promise<AuthenticatedSession | AccountStatusResult> {
    if (!isAccountActive(account.accountStatus)) return { accountStatus: account.accountStatus as AccountStatus };
    return startSession(this.deps, repositories, account, now, await authMethodsFor(repositories, account));
  }

  private async createAccount(repositories: RepositorySet, tokenHash: string, username: string, now: string, aiConsentAccepted: boolean): Promise<AuthenticatedSession | AccountStatusResult> {
    const flow = await repositories.oauthFlows.consume(tokenHash, now, 'USERNAME');
    if (flow === null || flow.pendingSubject === null || flow.pendingEmail === null) throw googleFailed();
    const sub = flow.pendingSubject;
    const email = flow.pendingEmail;
    // Insertar-o-recuperar: si el `sub` ya tiene cuenta (otra pestaña terminó antes) se inicia sesión en ESA cuenta y no se crea otra.
    const existing = await repositories.authIdentities.findBySubject('GOOGLE', sub);
    if (existing !== null) {
      const account = await repositories.users.findById(existing.userId);
      if (account === null) throw googleFailed();
      return this.outcomeFor(repositories, account, now);
    }
    const sameUsername = await repositories.users.findByUsername(username);
    // 023 (Bloque C, T3586, D23-05 b, INV-023-004): reserva de 30 dias del nombre de una cuenta eliminada; mismo error uniforme que un usuario ocupado.
    const reserved = await repositories.userExistenceTrace.isUsernameReserved(usernameKeyOf(username), now);
    if (sameUsername !== null) assertUsernameAvailable(username, [sameUsername.username]);
    if (reserved) throw new DomainError('ERR-AUTH-USERNAME-TAKEN', undefined, 'username');
    // 023 (D23-20, REQ-AUT23-009): el correo verificado por Google ya no libera el de otra cuenta (retirado D8-14); si es de otra cuenta (local o de Google) = 409 ERR-AUTH23-EMAIL-IN-USE y no cambia nada.
    if (await repositories.users.isEmailInUse(email, null)) throw new EmailInUseError();
    // 023 F (4B): invitacion vigente con el mismo correo (hash) o 404 uniforme; se consume en esta misma transaccion tras el alta.
    const invitation = flow.invitationId == null ? null : await requireInvitationById(this.deps, repositories, flow.invitationId, email, now);
    const account: UserAccount = {
      id: this.deps.ids.nextId(),
      username,
      displayName: username,
      createdAt: now,
      email,
      emailVerifiedAt: now,
      preferredLanguage: 'es',
      timezone: this.deps.clock.timeZone,
      passwordHash: NO_PASSWORD_SENTINEL,
      accountStatus: INITIAL_ACCOUNT_STATUS,
      adultDeclaredAt: now,
      adultNoticeVersion: ADULT_NOTICE_VERSION,
      termsAcceptedAt: now,
      termsVersion: TERMS_VERSION,
    };
    await mapEmailViolation(() => mapUsernameViolation(() => repositories.users.insert(account)));
    if (!(await mapEmailViolation(() => repositories.authIdentities.insertIfAbsent({ provider: 'GOOGLE', providerSubject: sub, userId: account.id, createdAt: now, email })))) throw new SubjectAlreadyClaimed();
    await recordAudit(this.deps, repositories, { executorUserId: account.id, mutationType: 'CREATE', entityType: 'USER', entityId: account.id, previous: null, next: account });
    if (aiConsentAccepted) await grantUnifiedAiConsent(this.deps, repositories, account.id); // 022 E1: misma transaccion que la cuenta
    if (invitation !== null) await consumeInvitationAtSignup(this.deps, repositories, invitation, account, now);
    return { accountStatus: INITIAL_ACCOUNT_STATUS }; // 009 (EDGE-009-006): la cuenta nace PENDING sin sesión
  }
}
