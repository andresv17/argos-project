/**
 * Gestión de usuarios de `/admin` (023, Bloque C, #164; contrato `admin-users` 0.1.0 APPROVED por Neo, T3572): consulta paginada por cursor con total, detalle, historial de los últimos 10 aceptados, reinicio de cuota por usuario,
 * revocar sesiones, desbloquear y clave temporal. La BAJA vive en `admin-user-deactivation-use-case.ts` (step-up de gobernanza `deactivate_user`).
 *
 * - Vista SEGURA: nunca correo, fecha de nacimiento, edad ni contraseña (INV-023-001, D23-23). `userRef` = `users.id` de una cuenta ACTIVE o el id propio de una fila de la traza (INACTIVE); opaco para el cliente.
 * - Lectura: los roles de la matriz (registro central); las acciones exigen SUPER_ADMIN también aquí (defensa en profundidad, D23-11).
 * - Auditoría (`admin_audit_entries`): acción cerrada, `objectRef` = seudónimo HMAC de la cuenta (nunca username ni id), metadata solo con códigos (función); sin datos personales.
 * - TODO(T3575 compile): el compilador de la 023 no genera tipos de `admin-users` 0.1.0 (solo auth-registration, ai-assistant y admin-parameters); las formas están tipadas a mano según el contrato.
 *
 * 024 (Bloque B, #179; contrato `admin-users` 0.2.0 APPROVED por Neo, T3921): `lastActiveAt` en la vista (solo SUPER_ADMIN y OPERATOR), historial de reinicios de cuota (`listUserQuotaResets`) y registro del reinicio en la misma transaccion.
 *
 * @implements REQ-USR24-003, REQ-USR24-004, REQ-USR24-007, REQ-USR24-008, INV-024-002, EDGE-024-003, EDGE-024-022, REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-006, REQ-USR23-007, REQ-USR23-009, REQ-USR23-010, REQ-USR23-011, INV-023-001, INV-023-002, ERR-USR23-GOOGLE-ONLY, ERR-USR23-NOT-FOUND, SC-023-003
 */
import { generateTemporaryPassword } from '../../domain/admin/admin-credential.ts';
import { DomainError as DomainErrorV37 } from '../../generated/v37/index.ts';
import { DomainError as DomainErrorV46 } from '../../generated/v46/index.ts';
import { DomainError } from '../../generated/index.ts';
import { bogotaDayBounds } from '../../domain/suggestions/suggestion-quota.ts';
import { usernameKeyOf, type DeactivationReason } from '../../domain/account/user-existence-trace.ts';
import { isLockedOut, normalizeLoginIdentifier } from '../../domain/auth/auth-policies.ts';
import { hasPassword } from '../../domain/auth/password-sentinel.ts';
import { userQuotaWindow } from '../../domain/scene/scene-limits.ts';
import { purgeAfterOf } from '../../domain/account/user-existence-trace.ts';
import type { QuotaResetPosition } from '../ports/admin-quota-reset-log.port.ts';
import type { DirectoryPosition, DirectoryRow } from '../ports/user-existence-trace.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { periodStartDay } from '../../domain/ai/ai-days.ts';
import { OWNER_WINDOW_PREFIX, readAiParameters } from './ai-assistant-use-cases.ts';
import { sceneQuotaKeyOf } from './scene-email-quota-support.ts';
import { readSceneLimits } from './scene-limits-runtime.ts';
import { suggestionDailyKey, suggestionDailyUsed } from './suggestion-core.ts';
import { readSuggestionParameters } from './suggestions-use-cases.ts';
import type { ApplicationDeps, SceneServices } from './use-case-support.ts';

/** Acciones auditadas de la gestión de usuarios (cerradas; sin valores personales). */
export const ADMIN_USERS_AUDIT_ACTIONS = {
  quotaReset: 'ADMIN_USER_QUOTA_RESET',
  sessionsRevoked: 'ADMIN_USER_SESSIONS_REVOKED',
  unlocked: 'ADMIN_USER_UNLOCKED',
  passwordReset: 'ADMIN_USER_PASSWORD_RESET',
  deactivated: 'ADMIN_USER_DEACTIVATED',
} as const;

export type QuotaFeature = 'SCENES' | 'ASSISTANT' | 'SUGGESTIONS';
export const QUOTA_FEATURES: readonly QuotaFeature[] = ['SCENES', 'ASSISTANT', 'SUGGESTIONS'];

export interface QuotaCounter {
  readonly used: number;
  readonly limit: number;
}
export interface AdminUserView {
  /** Referencia opaca de la fila (ver nota de contrato en el informe: `AdminUserSummary` 0.1.0 no la declara y es imprescindible para direccionar las acciones). */
  readonly userRef: string;
  readonly username: string;
  readonly status: 'ACTIVE' | 'INACTIVE';
  readonly requestedAt: string;
  readonly acceptedAt: string | null;
  readonly deletedAt: string | null;
  readonly deletionChannel: 'ADMIN_BAJA' | 'SELF_PORTAL' | null;
  /** Contrato 0.1.3: código de la baja administrativa; `null` en ACTIVE, SELF_PORTAL y bajas históricas sin dato. */
  readonly deletionReason: DeactivationReason | null;
  /** Contrato 0.1.1: solo ACTIVE; derivado de isLockedOut (no almacenado). */
  readonly locked?: boolean;
  readonly quota?: { readonly scenes: QuotaCounter; readonly assistant: QuotaCounter; readonly suggestions: QuotaCounter };
  /** 024 (admin-users 0.2.0): ultima actividad UTC (minuto) o `null` = «Sin dato». Solo se incluye para SUPER_ADMIN y OPERATOR en /admin (INV-024-002); nunca para el usuario ni SUPPORT. */
  readonly lastActiveAt?: string | null;
}
export interface AdminUserPage {
  readonly items: readonly AdminUserView[];
  readonly nextCursor: string | null;
  readonly total: number;
}

/** Administrador de la petición (rol resuelto desde la base por la puerta única). */
export interface AdminActor {
  readonly adminId: string;
  readonly role: string;
}

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const Q_MAX = 64;
const SCENE_UTC_OFFSET_MINUTES = -300;
/** Roles que ven `lastActiveAt` (024, D24-16): SUPER_ADMIN y OPERATOR; SUPPORT no entra a Gestion de usuarios (403 en el registro de roles). */
const ACTIVITY_ROLES: readonly string[] = ['SUPER_ADMIN', 'OPERATOR'];
const canSeeActivity = (actor: AdminActor | undefined): boolean => actor !== undefined && ACTIVITY_ROLES.includes(actor.role);
const REF = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const invalid = (field: string, detail: string): DomainError => new DomainError('ERR-SCHEMA-VALIDATION-FAILED', detail, field);
export const userNotFound = (): DomainErrorV46 => new DomainErrorV46('ERR-USR23-NOT-FOUND');

/** Solo SUPER_ADMIN; cualquier otro rol recibe el 403 de rol de la puerta única. */
export function assertSuperAdmin(actor: AdminActor): void {
  if (actor.role !== 'SUPER_ADMIN') throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
}

/** Referencia desconocida o mal formada = el mismo 404 (sin distinguir). */
export const requireRef = (ref: string): string => {
  if (!REF.test(ref)) throw userNotFound();
  return ref.toLowerCase();
};

const encodeCursor = (position: DirectoryPosition): string => Buffer.from(`${position.key}|${position.ref}`, 'utf8').toString('base64url');
function decodeCursor(cursor: unknown): DirectoryPosition {
  if (typeof cursor !== 'string' || cursor.length < 1 || cursor.length > 256 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw invalid('cursor', 'El cursor de paginacion no es valido.');
  const [key, ref, ...rest] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (rest.length > 0 || key === undefined || ref === undefined || key === '' || !REF.test(ref) || encodeCursor({ key, ref }) !== cursor) throw invalid('cursor', 'El cursor de paginacion no es valido.');
  return { key, ref };
}
function parseLimit(value: unknown): number {
  if (value === undefined) return DEFAULT_LIMIT;
  if (typeof value !== 'string' || !/^\d{1,3}$/.test(value) || Number(value) < 1 || Number(value) > MAX_LIMIT) throw invalid('limit', 'limit debe ser un entero entre 1 y 50.');
  return Number(value);
}
function parseStatus(value: unknown): 'ACTIVE' | 'INACTIVE' | 'ALL' {
  if (value === undefined) return 'ALL';
  if (value === 'ACTIVE' || value === 'INACTIVE' || value === 'ALL') return value;
  throw invalid('status', 'status debe ser ACTIVE, INACTIVE o ALL.');
}
function parseQuery(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || [...value].length > Q_MAX) throw invalid('q', 'q debe ser texto de hasta 64 caracteres.');
  return usernameKeyOf(value.trim());
}

/** Lectura de los contadores propios de una cuenta ACTIVE con los límites vigentes (una lectura de parámetros por página). */
async function quotaReader(deps: ApplicationDeps, r: RepositorySet): Promise<(userId: string) => Promise<NonNullable<AdminUserView['quota']>>> {
  const today = deps.clock.todayIsoDate();
  const svc = deps.scene;
  const sceneLimits = await readSceneLimits(r, svc ?? ({} as SceneServices));
  const window = userQuotaWindow(sceneLimits.userQuotaPeriod, today, svc?.utcOffsetMinutes ?? SCENE_UTC_OFFSET_MINUTES).windowKey;
  const ai = await readAiParameters(r);
  const suggestions = await readSuggestionParameters(r);
  const bounds = bogotaDayBounds(today);
  return async (userId) => ({
    scenes: { used: deps.sceneQuotaKey === undefined ? 0 : await r.sceneEmailQuota.used(await sceneQuotaKeyOf(deps, r, userId), window), limit: sceneLimits.userQuotaMax },
    assistant: { used: await r.aiUsage.used({ scope: 'OWNER', subjectKey: userId, day: today, kind: 'CALL' }), limit: ai.ownerPeriodQuota },
    suggestions: { used: await suggestionDailyUsed(r, userId, today, bounds.fromIso, bounds.toIso), limit: suggestions.dailyLimit },
  });
}

async function viewOf(row: DirectoryRow, quota: Awaited<ReturnType<typeof quotaReader>>, r: RepositorySet, nowIso: string, lastActive: ReadonlyMap<string, string | null> | null = null): Promise<AdminUserView> {
  const base = { userRef: row.ref, username: row.username, status: row.status, requestedAt: row.requestedAt, acceptedAt: row.acceptedAt, deletedAt: row.deletedAt, deletionChannel: row.deletionChannel, deletionReason: row.deletionReason, ...(lastActive === null ? {} : { lastActiveAt: lastActive.get(row.ref) ?? null }) };
  return row.status === 'ACTIVE' ? { ...base, locked: isLockedOut(await r.loginAttempts.listFailures(normalizeLoginIdentifier(row.username)), nowIso), quota: await quota(row.ref) } : base;
}

/** @implements REQ-USR23-001, REQ-USR23-002, REQ-USR23-003, REQ-USR23-011, INV-023-001 */
export class ListAdminUsersUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(input: { readonly q?: unknown; readonly status?: unknown; readonly cursor?: unknown; readonly limit?: unknown }, actor?: AdminActor): Promise<AdminUserPage> {
    const query = { q: parseQuery(input.q), status: parseStatus(input.status) };
    const limit = parseLimit(input.limit);
    const after = input.cursor === undefined ? null : decodeCursor(input.cursor);
    return this.deps.uow.runInTransaction(async (r) => {
      const rows = await r.userExistenceTrace.listDirectory(query, after, limit + 1);
      const total = await r.userExistenceTrace.countDirectory(query);
      const page = rows.slice(0, limit);
      const read = await quotaReader(this.deps, r);
      const items: AdminUserView[] = [];
      const lastActive = canSeeActivity(actor) ? await r.userActivity.lastActiveOf(page.filter((row) => row.status === 'ACTIVE').map((row) => row.ref)) : null;
      for (const row of page) items.push(await viewOf(row, read, r, this.deps.clock.nowIsoTimestamp(), lastActive));
      const last = page[page.length - 1];
      return { items, nextCursor: rows.length > limit && last !== undefined ? encodeCursor({ key: last.usernameKey, ref: last.ref }) : null, total };
    });
  }
}

/** @implements REQ-USR23-002, REQ-USR23-003, EDGE-023-006 */
export class GetAdminUserUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(userRef: string, actor?: AdminActor): Promise<AdminUserView> {
    const ref = requireRef(userRef);
    return this.deps.uow.runInTransaction(async (r) => {
      const row = await r.userExistenceTrace.findDirectoryEntry(ref);
      if (row === null) throw userNotFound();
      const lastActive = canSeeActivity(actor) ? await r.userActivity.lastActiveOf(row.status === 'ACTIVE' ? [row.ref] : []) : null;
      return viewOf(row, await quotaReader(this.deps, r), r, this.deps.clock.nowIsoTimestamp(), lastActive);
    });
  }
}

/** Los últimos 10 aceptados con aceptación real (REQ-USR23-006). */
export class ListAcceptedSignupsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(): Promise<{ readonly items: ReadonlyArray<{ readonly username: string; readonly requestedAt: string; readonly acceptedAt: string }> }> {
    return this.deps.uow.runInTransaction(async (r) => ({ items: await r.userExistenceTrace.listAccepted(10) }));
  }
}

/** Cuenta ACTIVE direccionable: la referencia es el `users.id` (una INACTIVE o desconocida = 404). */
export async function requireActiveAccount(r: RepositorySet, ref: string) {
  const row = await r.userExistenceTrace.findDirectoryEntry(ref);
  if (row === null || row.status !== 'ACTIVE') throw userNotFound();
  const account = await r.users.findByIdForUpdate(ref);
  if (account === null) throw userNotFound();
  return account;
}

export function auditUserAction(deps: ApplicationDeps, r: RepositorySet, entry: { readonly adminId: string; readonly action: string; readonly userId: string; readonly now: string; readonly metadata?: Record<string, string> }): Promise<void> {
  return r.adminAudit.insert({
    id: deps.auditIds.nextId(),
    adminId: entry.adminId,
    action: entry.action,
    objectRef: deps.auditPseudonym.hmacUserId(entry.userId, deps.auditHmacSecret),
    occurredAt: entry.now,
    ...(entry.metadata === undefined ? {} : { metadata: JSON.stringify(entry.metadata) }),
  });
}

/** Contadores del dia y del mes civil de la persona en el asistente (CALL y REFUSAL): solo numeros, nunca texto. Devuelve las filas borradas. Los usa tambien el reinicio de administradores (023, T3617). */
export async function resetAssistantCounters(r: RepositorySet, userId: string, today: string): Promise<number> {
  // 023 (T3618, 1.15.2 (e)): se borra desde el menor entre el dia 1 del mes y el inicio de la ventana vigente (una semana puede haber empezado el mes anterior) e incluye la fila de ventana `win:`+usuario.
  const params = await readAiParameters(r);
  const monthStart = `${today.slice(0, 7)}-01`;
  const windowStart = periodStartDay(params.globalQuotaPeriod, today);
  const from = windowStart < monthStart ? windowStart : monthStart;
  return (await r.aiUsage.resetOwner(userId, from)) + (await r.aiUsage.resetOwner(`${OWNER_WINDOW_PREFIX}${userId}`, from));
}

/** Envios de sugerencias del dia: se borra el contador y se fija la linea base de las filas vivas (las ya enviadas dejan de contar; solo cuentan los envios posteriores). Devuelve las filas borradas. */
export async function resetSuggestionCounters(r: RepositorySet, userId: string, today: string): Promise<number> {
  const bounds = bogotaDayBounds(today);
  const live = await r.suggestions.countCreatedBetween(userId, bounds.fromIso, bounds.toIso);
  const removed = await r.aiUsage.resetOwner(`sug:${userId}`, today);
  await r.aiUsage.setCount({ ...suggestionDailyKey(userId, today), kind: 'REFUSAL' }, live);
  // 023 (T3618, 1.15.2 (e)): tambien el contador personal mensual de envios (`sm:`+usuario, desde el dia 1 del mes).
  return removed + (await r.aiUsage.resetOwner(`sm:${userId}`, `${today.slice(0, 7)}-01`));
}

const QUOTA_KEY = { SCENES: 'scenes', ASSISTANT: 'assistant', SUGGESTIONS: 'suggestions' } as const;

/** `resetUserQuota`: cuerpo cerrado `{ feature, confirm: true }`. Solo SUPER_ADMIN. Serializacion por usuario (EDGE-024-023): la lectura de `valueBefore`, el reinicio y la fila de historial van en UNA `runInTransaction`, que el adaptador serializa (SQLite: cola + `BEGIN IMMEDIATE`; PostgreSQL: `pg_advisory_xact_lock`). @implements REQ-USR23-007, EDGE-024-023 */
export class ResetUserQuotaUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, userRef: string, body: unknown): Promise<{ readonly feature: QuotaFeature }> {
    assertSuperAdmin(actor);
    if (typeof body !== 'object' || body === null || Array.isArray(body)) throw invalid('body', 'El cuerpo debe ser un objeto.');
    if (Object.keys(body).some((key) => key !== 'feature' && key !== 'confirm')) throw invalid('body', 'El cuerpo contiene una propiedad no permitida.');
    const { feature, confirm } = body as { feature?: unknown; confirm?: unknown };
    if (confirm !== true) throw invalid('confirm', 'confirm debe ser true.');
    if (typeof feature !== 'string' || !(QUOTA_FEATURES as readonly string[]).includes(feature)) throw invalid('feature', 'feature debe ser SCENES, ASSISTANT o SUGGESTIONS.');
    const ref = requireRef(userRef);
    const now = this.deps.clock.nowIsoTimestamp();
    const today = this.deps.clock.todayIsoDate();
    await this.deps.uow.runInTransaction(async (r) => {
      const account = await requireActiveAccount(r, ref);
      const readQuota = await quotaReader(this.deps, r);
      const key = QUOTA_KEY[feature as QuotaFeature];
      const valueBefore = (await readQuota(account.id))[key].used;
      if (feature === 'SCENES') {
        // Sin la clave dedicada de la cuota no se puede derivar la clave de la persona: fallo explicito (500) en lugar de un 200 falso sin efecto ni auditoria de un reinicio que no ocurrio.
        if (this.deps.sceneQuotaKey === undefined) throw new Error('El reinicio de la cuota de escenas requiere la clave dedicada de la cuota (sceneQuotaKey).');
        await r.sceneEmailQuota.deleteByKey(await sceneQuotaKeyOf(this.deps, r, account.id));
      } else if (feature === 'ASSISTANT') {
        await resetAssistantCounters(r, account.id, today);
      } else {
        await resetSuggestionCounters(r, account.id, today);
      }
      // 024 (Bloque B, T3929, REQ-USR24-003, EDGE-024-003): el historial se escribe en la MISMA unidad de trabajo; si falla el registro, falla el reinicio. Solo referencias opacas, funcion, instante y valores (sin texto libre).
      const valueAfter = (await readQuota(account.id))[key].used;
      await r.adminQuotaResetLog.insert({ id: this.deps.auditIds.nextId(), targetRef: account.id, actorRef: actor.adminId, feature: feature as QuotaFeature, resetAt: now, valueBefore, valueAfter, purgeAfter: purgeAfterOf(now) });
      await auditUserAction(this.deps, r, { adminId: actor.adminId, action: ADMIN_USERS_AUDIT_ACTIONS.quotaReset, userId: account.id, now, metadata: { feature } });
    });
    return { feature: feature as QuotaFeature };
  }
}

/** `revokeUserSessions`: revoca todas las sesiones de la cuenta; no desbloquea. @implements REQ-USR23-010 */
export class RevokeUserSessionsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, userRef: string): Promise<void> {
    assertSuperAdmin(actor);
    const ref = requireRef(userRef);
    const now = this.deps.clock.nowIsoTimestamp();
    await this.deps.uow.runInTransaction(async (r) => {
      const account = await requireActiveAccount(r, ref);
      await r.sessions.revokeOthersByTokenHash(account.id, '', now);
      await r.passwordResets.invalidateForUser(account.id, now); // 023 R1 (MEDIA-1 /trinity): revocar las sesiones tambien anula enlaces de restablecimiento pendientes
      await auditUserAction(this.deps, r, { adminId: actor.adminId, action: ADMIN_USERS_AUDIT_ACTIONS.sessionsRevoked, userId: account.id, now });
    });
  }
}

/** `unlockUserAccount`: borra los fallos de acceso; 409 si la cuenta no esta bloqueada. No revoca sesiones. @implements REQ-USR23-010 */
export class UnlockUserAccountUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, userRef: string): Promise<void> {
    assertSuperAdmin(actor);
    const ref = requireRef(userRef);
    const now = this.deps.clock.nowIsoTimestamp();
    await this.deps.uow.runInTransaction(async (r) => {
      const account = await requireActiveAccount(r, ref);
      const identifier = normalizeLoginIdentifier(account.username);
      if (!isLockedOut(await r.loginAttempts.listFailures(identifier), now)) throw new DomainErrorV37('ERR-ADM11-INVALID-TRANSITION', 'La cuenta no esta bloqueada.'); // 409 sin codigo propio en el catalogo 023 (el contrato solo dice «la cuenta no esta bloqueada»): se reutiliza el 409 de transicion invalida de 011
      await r.loginAttempts.deleteFailures(identifier);
      await auditUserAction(this.deps, r, { adminId: actor.adminId, action: ADMIN_USERS_AUDIT_ACTIONS.unlocked, userId: account.id, now });
    });
  }
}

/**
 * `adminResetUserPassword` (D23-10 A): clave temporal por CSPRNG que cumple la politica, mostrada UNA vez en la respuesta (nunca en auditoria, logs ni BD en claro) y con las sesiones de la cuenta revocadas.
 * 409 `ERR-USR23-GOOGLE-ONLY` si la cuenta no tiene contrasena local. @implements REQ-USR23-009
 */
export class AdminResetUserPasswordUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, userRef: string): Promise<{ readonly temporaryPassword: string }> {
    assertSuperAdmin(actor);
    const ref = requireRef(userRef);
    const entropy = this.deps.admin?.entropy;
    if (entropy === undefined) throw new DomainError('ERR-INTERNAL-UNEXPECTED');
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (r) => {
      const account = await requireActiveAccount(r, ref);
      if (!hasPassword(account.passwordHash)) throw new DomainErrorV46('ERR-USR23-GOOGLE-ONLY');
      const temporaryPassword = generateTemporaryPassword(entropy);
      await r.users.update({ ...account, passwordHash: await this.deps.hasher.hash(temporaryPassword) });
      await r.users.setTemporaryPasswordState(account.id, now); // T3579: must_change_password = true y hora de emision (caducidad de 24 h)
      await r.sessions.revokeOthersByTokenHash(account.id, '', now);
      await r.passwordResets.invalidateForUser(account.id, now); // 023 R1 (MEDIA-1 /trinity): la clave temporal anula un enlace de restablecimiento pendiente
      await auditUserAction(this.deps, r, { adminId: actor.adminId, action: ADMIN_USERS_AUDIT_ACTIONS.passwordReset, userId: account.id, now });
      return { temporaryPassword };
    });
  }
}

export interface QuotaResetItemView {
  readonly id: string;
  readonly feature: QuotaFeature;
  readonly resetAt: string;
  readonly valueBefore: number;
  readonly valueAfter: number;
  readonly actorRef: string;
  /**
   * Nombre visible (perfil) o usuario del administrador que reinicio la cuota (HUM 024, orden de Neo); `null` si no tiene ninguno de los dos.
   * Campo de lectura ADITIVO del DTO interno: nunca el correo. El contrato admin-users 0.2.0 (APPROVED) no se modifica; la enmienda queda a /architect.
   */
  readonly actorName: string | null;
}
export interface QuotaResetPageView {
  readonly items: readonly QuotaResetItemView[];
  readonly nextCursor: string | null;
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const encodeResetCursor = (position: QuotaResetPosition): string => Buffer.from(`${position.resetAt}|${position.id}`, 'utf8').toString('base64url');
function decodeResetCursor(cursor: unknown): QuotaResetPosition {
  if (typeof cursor !== 'string' || cursor.length < 1 || cursor.length > 256 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw invalid('cursor', 'El cursor de paginacion no es valido.');
  const [resetAt, id, ...rest] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (rest.length > 0 || resetAt === undefined || id === undefined || !ISO_INSTANT.test(resetAt) || !/^[A-Za-z0-9_-]{1,64}$/.test(id) || encodeResetCursor({ resetAt, id }) !== cursor) throw invalid('cursor', 'El cursor de paginacion no es valido.');
  return { resetAt, id };
}

/**
 * `listUserQuotaResets` (admin-users 0.2.0): historial de reinicios de cuota de un usuario, el mas reciente primero, paginado por cursor (limite 1..50, defecto 20). Rol OPERATIONS (SUPER_ADMIN y OPERATOR); SUPPORT = 403.
 * Un usuario dado de baja devuelve la lista vacia (el historial se anonimiza en la baja). Un cursor no reconocido es 422, nunca el inicio de la lista (EDGE-024-022).
 *
 * @implements REQ-USR24-004, REQ-USR24-003, EDGE-024-022
 */
export class ListUserQuotaResetsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(actor: AdminActor, userRef: string, input: { readonly cursor?: unknown; readonly limit?: unknown }): Promise<QuotaResetPageView> {
    if (!canSeeActivity(actor)) throw new DomainErrorV37('ERR-ADM11-ROLE-NOT-AUTHORIZED');
    const ref = requireRef(userRef);
    const limit = parseLimit(input.limit);
    const after = input.cursor === undefined ? null : decodeResetCursor(input.cursor);
    return this.deps.uow.runInTransaction(async (r) => {
      const entry = await r.userExistenceTrace.findDirectoryEntry(ref);
      if (entry === null) throw userNotFound();
      if (entry.status !== 'ACTIVE') return { items: [], nextCursor: null };
      const rows = await r.adminQuotaResetLog.listByTarget(ref, after, limit + 1);
      const page = rows.slice(0, limit);
      const last = page[page.length - 1];
      const names = new Map<string, string | null>();
      for (const actorRef of new Set(page.map((row) => row.actorRef))) {
        const profile = await r.adminProfiles.find(actorRef);
        const shown = profile?.displayName?.trim() ?? '';
        names.set(actorRef, shown !== '' ? shown : ((await r.adminCredentials.findByAdminId(actorRef))?.username ?? null));
      }
      return {
        items: page.map((row) => ({ id: row.id, feature: row.feature, resetAt: row.resetAt, valueBefore: row.valueBefore, valueAfter: row.valueAfter, actorRef: row.actorRef, actorName: names.get(row.actorRef) ?? null })),
        nextCursor: rows.length > limit && last !== undefined ? encodeResetCursor({ resetAt: last.resetAt, id: last.id }) : null,
      };
    });
  }
}
