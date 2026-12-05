/**
 * Acceso de administrador con usuario y contraseña (feature 021, Bloque O, `[GH:#139]`; anexo `admin-credentials-annex.md` APPROVED por Neo, T3110; REQ-ADM21-010..014, INV-021-009..011,
 * EDGE-021-025..029). Casos de uso: alta con contraseña temporal (`POST /api/admin/administrators` con `mode: "PASSWORD"`), acceso (`POST /api/admin/auth/password/login`), cambio obligatorio y
 * voluntario (`POST /api/admin/session/password`), credencial del administrador raíz (`POST /api/admin/me/credential`) y deshabilitar/reactivar.
 * - Seguridad IDÉNTICA a la del portal de usuarios y IMPORTADA, no copiada (INV-021-010): hash por el `PasswordHasherPort` inyectado (scrypt del adaptador vigente), política de
 *   `password-policy.ts`, bloqueo de `auth-policies.ts` (`assertNotLockedOut`, `evaluateLoginAttempt`), mismo error genérico y verificación ficticia (`deps.dummyPasswordHash`). El límite por IP
 *   (`LOGIN_IP_LIMIT`) lo aplica la capa HTTP con el mismo limitador del portal. Este módulo no declara ninguna constante de esos valores.
 * - La contraseña (temporal o no) no se persiste, registra ni audita (INV-021-009): solo la huella; la temporal sale UNA vez en la respuesta de creación.
 * - Sesión propia (`admin_credential_sessions`, solo el SHA-256) con la MISMA cookie y vigencias que la de Google; la resolución de ambos orígenes vive en `admin-use-cases.ts`.
 *
 * @implements REQ-ADM21-010, REQ-ADM21-011, REQ-ADM21-012, REQ-ADM21-013, REQ-ADM21-014, INV-021-009, INV-021-010, INV-021-011, EDGE-021-025, EDGE-021-026, EDGE-021-027, EDGE-021-029
 */

import { generatePersonId } from '../../domain/admin/person-id.ts';
import { checkGrant } from '../../domain/admin/delegate-rules.ts';
import {
  generateTemporaryPassword,
  isValidAdminUsername,
  normalizeAdminUsername,
  parseAdminCredentialStatus,
} from '../../domain/admin/admin-credential.ts';
import { parsePlatformRole, SUPER_ADMIN, type PlatformRole } from '../../domain/admin/platform-role.ts';
import { adminSessionPurgeCutoff } from '../../domain/auth/admin-session-policy.ts';
import { assertNotLockedOut, evaluateLoginAttempt, invalidCredentialsError, loginAttemptsExpiryCutoff } from '../../domain/auth/auth-policies.ts';
import { generateOneTimeToken } from '../../domain/auth/one-time-token.ts';
import { assertPasswordCompliant } from '../../domain/auth/password-policy.ts';
import { NO_PASSWORD_SENTINEL } from '../../domain/auth/password-sentinel.ts';
import { hashSessionToken } from '../../domain/auth/session-policy.ts';
import { DomainError as DomainErrorV37 } from '../../generated/v37/index.ts';
import { DomainError } from '../../generated/index.ts';
import type { AdminCredentialRecord } from '../ports/admin-credential.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { resolveAdminAccess, type AdminAccess } from './admin-access.ts';
import type { AdminServices, ApplicationDeps } from './use-case-support.ts';

/** Acciones de auditoría (cerradas; sin valores: ni la contraseña ni el usuario). */
export const ADMIN_CREDENTIAL_AUDIT_ACTIONS = {
  created: 'ADMIN_CREDENTIAL_CREATED',
  rootCreated: 'ADMIN_ROOT_CREDENTIAL_CREATED',
  passwordChanged: 'ADMIN_PASSWORD_CHANGED',
  disabled: 'ADMIN_CREDENTIAL_DISABLED',
  reactivated: 'ADMIN_CREDENTIAL_REACTIVATED',
  sessionStart: 'ADMIN_SESSION_START',
  otherSessionsRevoked: 'ADMIN_OTHER_SESSIONS_REVOKED',
} as const;

const NEW_PASSWORD_FIELD = 'newPassword';
const MAX_PASSWORD_LENGTH_FOR_LOGIN = 128;
/** Tope de filas que devuelve la lista de cuentas con contraseña (lectura acotada). */
export const ADMIN_CREDENTIAL_LIST_LIMIT = 200;

const invalid = (detail: string, field: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function requireAdmin(deps: ApplicationDeps): AdminServices {
  if (deps.admin === undefined) throw new DomainError('ERR-INTERNAL-UNEXPECTED');
  return deps.admin;
}

async function audit(deps: ApplicationDeps, repositories: RepositorySet, adminId: string, action: string, objectRef: string | null, now: string): Promise<void> {
  await repositories.adminAudit.insert({ id: deps.ids.nextId(), adminId, action, objectRef, occurredAt: now });
}

/** Rol del actor releído de la base DENTRO de la transacción; solo SUPER_ADMIN gestiona cuentas (la puerta única ya lo comprobó antes del cuerpo). */
async function requireSuperAdmin(deps: ApplicationDeps, repositories: RepositorySet, adminId: string): Promise<AdminAccess> {
  const access = await resolveAdminAccess(repositories, requireAdmin(deps).allowedEmails, adminId);
  if (access === null || access.role !== SUPER_ADMIN) throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
  return access;
}

function parseUsername(value: unknown): { readonly username: string; readonly usernameLower: string } {
  if (!isValidAdminUsername(value)) throw invalid('username debe tener 3 a 64 caracteres de A-Z, a-z, 0-9, punto, guion y guion bajo.', 'username');
  return { username: value, usernameLower: normalizeAdminUsername(value) };
}

/** Resultado de una creación: la contraseña temporal sale solo aquí (`no-store` en la capa HTTP). */
export interface CreatedPasswordAdmin {
  readonly adminId: string;
  readonly username: string;
  readonly role: PlatformRole;
  readonly temporaryPassword: string;
  readonly mustChangePassword: true;
}

/** @implements REQ-ADM21-010, INV-021-009, EDGE-021-027 */
export class CreatePasswordAdminUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Cuerpo `{ mode: "PASSWORD", username, role }` (objeto cerrado). */
  async execute(input: { readonly actorAdminId: string; readonly body: unknown }): Promise<CreatedPasswordAdmin> {
    const admin = requireAdmin(this.deps);
    const body = input.body;
    if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto.', 'body');
    const extra = Object.keys(body).find((key) => key !== 'mode' && key !== 'username' && key !== 'role');
    if (extra !== undefined) throw invalid('El cuerpo contiene una propiedad no permitida.', 'body');
    if (body['mode'] !== 'PASSWORD') throw invalid('mode debe ser PASSWORD.', 'mode');
    const { username, usernameLower } = parseUsername(body['username']);
    const role = parsePlatformRole(body['role']);
    if (role === null) throw invalid('role debe ser SUPER_ADMIN, OPERATOR o SUPPORT.', 'role');
    const temporaryPassword = generateTemporaryPassword(admin.entropy);
    const passwordHash = await this.deps.hasher.hash(temporaryPassword);
    const now = this.deps.clock.nowIsoTimestamp();
    const adminId = this.deps.ids.nextId();
    await this.deps.uow.runInTransaction(async (repositories) => {
      const actor = await requireSuperAdmin(this.deps, repositories, input.actorAdminId);
      const grant = checkGrant(actor, null, role);
      if (!grant.ok) throw new DomainErrorV37(grant.code);
      const created = await repositories.adminCredentials.insertIfAbsent({
        adminId,
        username,
        usernameLower,
        passwordHash,
        mustChangePassword: true,
        passwordChangedAt: null,
        role,
        status: 'ACTIVE',
        personId: generatePersonId(admin.entropy),
        createdByAdminId: actor.adminId,
        createdAt: now,
        updatedAt: now,
      });
      if (!created) throw new DomainError('ERR-AUTH-USERNAME-TAKEN', undefined, 'username');
      await audit(this.deps, repositories, actor.adminId, ADMIN_CREDENTIAL_AUDIT_ACTIONS.created, adminId, now);
    });
    return { adminId, username, role, temporaryPassword, mustChangePassword: true };
  }
}

export type AdminPasswordLoginResult = { readonly sessionToken: string; readonly mustChangePassword: boolean };

/** @implements REQ-ADM21-011, INV-021-010, EDGE-021-025, EDGE-021-026 */
export class PasswordLoginAdminUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** `null` = credenciales inválidas (el llamador responde el error genérico y anota el fallo por IP). Cuenta bloqueada: lanza `ERR-AUTH-TOO-MANY-ATTEMPTS` sin escribir. */
  async execute(body: unknown, previousSessionToken: string | null = null): Promise<AdminPasswordLoginResult | null> {
    const admin = requireAdmin(this.deps);
    if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto.', 'body');
    const extra = Object.keys(body).find((key) => key !== 'username' && key !== 'password');
    if (extra !== undefined) throw invalid('El cuerpo contiene una propiedad no permitida.', 'body');
    const { username, password } = body;
    if (typeof username !== 'string' || username.length === 0 || username.length > 254) throw invalid('username es obligatorio.', 'username');
    if (typeof password !== 'string' || password.length === 0 || password.length > MAX_PASSWORD_LENGTH_FOR_LOGIN) throw invalid('password es obligatorio.', 'password');
    // H-RAMA-021O-02: un usuario con formato inválido no puede existir; se responde el mismo fallo genérico SIN guardar el valor (la tabla de intentos no admite texto libre). Una verificación ficticia mantiene el tiempo comparable.
    if (!isValidAdminUsername(username)) {
      await this.deps.hasher.verify(password, this.deps.dummyPasswordHash);
      return null;
    }
    const key = normalizeAdminUsername(username);
    const now = this.deps.clock.nowIsoTimestamp();
    const sessionToken = generateOneTimeToken(admin.entropy);
    return this.deps.uow.runInTransaction(async (repositories): Promise<AdminPasswordLoginResult | null> => {
      const account = await repositories.adminCredentials.findByUsernameLower(key);
      const failures = await repositories.adminCredentials.listFailures(key);
      assertNotLockedOut(failures, now);
      // Acota la tabla: los fallos fuera de la ventana de bloqueo (TTL del portal, `loginAttemptsExpiryCutoff`) ya no cuentan y se borran en cada acceso.
      await repositories.adminCredentials.purgeFailuresBefore(loginAttemptsExpiryCutoff(now));
      // Una sola verificación en TODAS las ramas (hash ficticio si no hay cuenta): tiempo comparable (EDGE-021-025).
      const matches = await this.deps.hasher.verify(password, account?.passwordHash ?? this.deps.dummyPasswordHash);
      const role = account === null ? null : parsePlatformRole(account.role);
      const usable = account !== null && matches && role !== null && parseAdminCredentialStatus(account.status) === 'ACTIVE';
      const outcome = evaluateLoginAttempt(failures, now, () => usable);
      if (!usable || account === null) {
        await repositories.adminCredentials.replaceFailures(key, outcome.failures);
        return null;
      }
      await repositories.adminCredentials.replaceFailures(key, []);
      // Rehash transparente si la huella usa un coste anterior (la contraseña ya fue verificada).
      if (this.deps.hasher.needsRehash?.(account.passwordHash) === true) {
        await repositories.adminCredentials.replacePassword(account.adminId, account.passwordHash, {
          passwordHash: await this.deps.hasher.hash(password),
          mustChangePassword: account.mustChangePassword,
          passwordChangedAt: account.passwordChangedAt,
          updatedAt: now,
        });
      }
      await repositories.adminCredentials.purgeSessionsCreatedBefore(adminSessionPurgeCutoff(now));
      // H-TRINITY-021O BAJA-2: la cookie previa del mismo navegador se invalida (solo ese token; compare-and-set, sin efecto si no existe o ya estaba revocada). No toca otras sesiones del usuario.
      if (previousSessionToken !== null && previousSessionToken.length > 0 && previousSessionToken.length <= 256) {
        const previousHash = hashSessionToken(previousSessionToken);
        if (!(await repositories.adminCredentials.revokeSession(previousHash, now))) await repositories.adminSessions.revoke(previousHash, now);
      }
      await repositories.adminCredentials.insertSession({ tokenHash: hashSessionToken(sessionToken), adminId: account.adminId, createdAt: now, lastActivityAt: now, revokedAt: null });
      await audit(this.deps, repositories, account.adminId, ADMIN_CREDENTIAL_AUDIT_ACTIONS.sessionStart, null, now);
      return { sessionToken, mustChangePassword: account.mustChangePassword };
    });
  }
}

/** @implements REQ-ADM21-012, REQ-ADM21-014, INV-021-011 */
export class ChangeAdminPasswordUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * Cuerpo `{ currentPassword, newPassword }`. Sirve al cambio obligatorio (la «actual» es la temporal) y al voluntario (DD-21-23). Verifica la actual con el mismo bloqueo del acceso (un fallo
   * suma al contador del usuario), aplica la política, guarda la huella nueva con `must_change = 0` y revoca todas las demás sesiones del administrador (también las de Google si es el raíz).
   */
  async execute(input: { readonly adminId: string; readonly sessionToken: string; readonly body: unknown }): Promise<{ readonly sessionToken: string }> {
    const body = input.body;
    if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto.', 'body');
    const extra = Object.keys(body).find((key) => key !== 'currentPassword' && key !== 'newPassword');
    if (extra !== undefined) throw invalid('El cuerpo contiene una propiedad no permitida.', 'body');
    const { currentPassword, newPassword } = body;
    if (typeof currentPassword !== 'string' || currentPassword.length === 0 || currentPassword.length > MAX_PASSWORD_LENGTH_FOR_LOGIN) throw invalid('currentPassword es obligatorio.', 'currentPassword');
    assertPasswordCompliant(newPassword, NEW_PASSWORD_FIELD);
    if (newPassword === currentPassword) throw new DomainError('ERR-AUTH-WEAK-PASSWORD', undefined, NEW_PASSWORD_FIELD);
    const now = this.deps.clock.nowIsoTimestamp();
    const nextHash = await this.deps.hasher.hash(newPassword as string);
    // H-TRINITY-021O BAJA-1: el token de la sesión en curso se rota (la sesión previa queda revocada y se emite una nueva).
    const rotatedToken = generateOneTimeToken(requireAdmin(this.deps).entropy);
    const changed = await this.deps.uow.runInTransaction(async (repositories) => {
      const account = await repositories.adminCredentials.findByAdminId(input.adminId);
      if (account === null) return null;
      const failureKey = account.usernameLower;
      const failures = await repositories.adminCredentials.listFailures(failureKey);
      assertNotLockedOut(failures, now);
      const matches = await this.deps.hasher.verify(currentPassword, account.passwordHash);
      const outcome = evaluateLoginAttempt(failures, now, () => matches);
      if (!matches) {
        await repositories.adminCredentials.replaceFailures(failureKey, outcome.failures);
        return false;
      }
      if (failures.length > 0) await repositories.adminCredentials.replaceFailures(failureKey, []);
      if (!(await repositories.adminCredentials.replacePassword(account.adminId, account.passwordHash, { passwordHash: nextHash, mustChangePassword: false, passwordChangedAt: now, updatedAt: now }))) return false;
      await repositories.adminCredentials.revokeOtherSessions(account.adminId, null, now);
      await repositories.adminSessions.revokeOthers(account.adminId, null, now);
      await repositories.adminCredentials.insertSession({ tokenHash: hashSessionToken(rotatedToken), adminId: account.adminId, createdAt: now, lastActivityAt: now, revokedAt: null });
      await audit(this.deps, repositories, account.adminId, ADMIN_CREDENTIAL_AUDIT_ACTIONS.passwordChanged, null, now);
      return true;
    });
    if (changed === null) throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    if (!changed) throw invalidCredentialsError();
    return { sessionToken: rotatedToken };
  }
}

/** @implements REQ-ADM21-013 */
export class CreateRootCredentialUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * DD-21-22: solo el administrador RAÍZ con sesión de Google vigente (`origin` lo resuelve la puerta única) crea SU credencial; nadie más (ni otro SUPER_ADMIN) ni una sesión por contraseña.
   * Cuerpo `{ username }`. La contraseña temporal se muestra una vez y el cambio es obligatorio. Conserva el `admin_id` y el `person_id` de la identidad de Google.
   */
  async execute(input: { readonly adminId: string; readonly origin: 'GOOGLE' | 'PASSWORD'; readonly body: unknown }): Promise<{ readonly username: string; readonly temporaryPassword: string; readonly mustChangePassword: true }> {
    const admin = requireAdmin(this.deps);
    const body = input.body;
    if (!isRecord(body)) throw invalid('El cuerpo debe ser un objeto.', 'body');
    const extra = Object.keys(body).find((key) => key !== 'username');
    if (extra !== undefined) throw invalid('El cuerpo contiene una propiedad no permitida.', 'body');
    const { username, usernameLower } = parseUsername(body['username']);
    const now = this.deps.clock.nowIsoTimestamp();
    const temporaryPassword = generateTemporaryPassword(admin.entropy);
    const passwordHash = await this.deps.hasher.hash(temporaryPassword);
    await this.deps.uow.runInTransaction(async (repositories) => {
      const access = await resolveAdminAccess(repositories, admin.allowedEmails, input.adminId);
      if (access === null || !access.isRoot || input.origin !== 'GOOGLE') throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
      if ((await repositories.adminCredentials.findByAdminId(access.adminId)) !== null) throw new DomainErrorV37('ERR-ADM11-INVALID-TRANSITION');
      const created = await repositories.adminCredentials.insertIfAbsent({
        adminId: access.adminId,
        username,
        usernameLower,
        passwordHash,
        mustChangePassword: true,
        passwordChangedAt: null,
        role: SUPER_ADMIN,
        status: 'ACTIVE',
        personId: await repositories.adminIdentities.findPersonId(access.adminId),
        createdByAdminId: access.adminId,
        createdAt: now,
        updatedAt: now,
      });
      if (!created) throw new DomainError('ERR-AUTH-USERNAME-TAKEN', undefined, 'username');
      await audit(this.deps, repositories, access.adminId, ADMIN_CREDENTIAL_AUDIT_ACTIONS.rootCreated, access.adminId, now);
    });
    return { username, temporaryPassword, mustChangePassword: true };
  }
}

/** Vista de una cuenta con contraseña para la lista de `/admin`: nunca la huella ni la contraseña (INV-021-009). */
export interface PasswordAdminView {
  readonly adminId: string;
  readonly username: string;
  readonly role: string;
  readonly status: string;
  readonly mustChangePassword: boolean;
  readonly createdAt: string;
}

const viewOf = (record: AdminCredentialRecord): PasswordAdminView => ({
  adminId: record.adminId,
  username: record.username,
  role: record.role,
  status: record.status,
  mustChangePassword: record.mustChangePassword,
  createdAt: record.createdAt,
});

/** @implements REQ-ADM21-010 */
export class ListPasswordAdminsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<readonly PasswordAdminView[]> {
    return this.deps.uow.runInTransaction(async (repositories) => (await repositories.adminCredentials.list(ADMIN_CREDENTIAL_LIST_LIMIT)).map(viewOf));
  }
}

/** @implements REQ-ADM21-014, EDGE-021-029 */
export class SetPasswordAdminStatusUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /**
   * Deshabilitar revoca de inmediato todas las sesiones de la cuenta; reactivar conserva `must_change` y la huella (EDGE-021-029). `null` si `adminId` no es una cuenta con contraseña
   * (el llamador sigue con el delegado de Google). Autoafectación y concesión del rol, como los delegados.
   */
  async execute(input: { readonly actorAdminId: string; readonly adminId: string; readonly to: 'ACTIVE' | 'DISABLED' }): Promise<PasswordAdminView | null> {
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const actor = await requireSuperAdmin(this.deps, repositories, input.actorAdminId);
      const target = await repositories.adminCredentials.findByAdminId(input.adminId);
      if (target === null) return null;
      if (actor.adminId === target.adminId) throw new DomainErrorV37('ERR-ADM11-SELF-MODIFICATION-FORBIDDEN');
      const targetRole = parsePlatformRole(target.role);
      const grant = checkGrant(actor, targetRole, null);
      if (!grant.ok) throw new DomainErrorV37(grant.code);
      // H-RAMA-02 (DD-21-35): un raiz no deshabilita la credencial de otro raiz (checkGrant deja pasar a todo raiz).
      if (input.to === 'DISABLED' && (await resolveAdminAccess(repositories, requireAdmin(this.deps).allowedEmails, target.adminId))?.isRoot === true) throw new DomainErrorV37('ERR-ADM11-ROOT-PROTECTED');
      // H-RAMA-04 (EDGE-021-036): una cuenta anonimizada (huella = centinela) no se reactiva.
      if (target.passwordHash === NO_PASSWORD_SENTINEL) throw new DomainErrorV37('ERR-ADM11-INVALID-TRANSITION');
      if (parseAdminCredentialStatus(target.status) === input.to) throw new DomainErrorV37('ERR-ADM11-INVALID-TRANSITION');
      await repositories.adminCredentials.setStatus(target.adminId, input.to, now);
      if (input.to === 'DISABLED') await repositories.adminCredentials.deleteSessionsByAdminId(target.adminId);
      await audit(this.deps, repositories, actor.adminId, input.to === 'DISABLED' ? ADMIN_CREDENTIAL_AUDIT_ACTIONS.disabled : ADMIN_CREDENTIAL_AUDIT_ACTIONS.reactivated, target.adminId, now);
      return viewOf({ ...target, status: input.to, updatedAt: now });
    });
  }
}
