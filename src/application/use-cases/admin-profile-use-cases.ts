/**
 * Perfil propio del administrador conectado (021, `#139`). Dos capas:
 * - REQ-ADM21-003 (cabecera, `GET /api/admin/me*`): el nombre visible y la foto salen PRIMERO de `admin_profiles` (si hay fila/foto, Bloque I-bis) y, si no, de la CUENTA DE USUARIO cuyo correo
 *   VERIFICADO coincide con el de la identidad de administración (`users.findVerifiedByEmail`); una cuenta con ese correo sin verificar NO se vincula. Solo lectura: no renueva ni audita y el correo
 *   nunca sale.
 * - REQ-ADM21-005..007 (Bloque I-bis, `GET`/`PUT /api/admin/profile`, foto propia y `POST /api/admin/session/revoke-others`): el SUJETO es siempre el `adminId` de la sesión (INV-021-012), el
 *   nombre y las preferencias no entran en la auditoría ni en los registros, `If-Match` protege la escritura (428/412) y la foto vive en el prefijo propio `admins/` (INV-021-013), con el mismo saneo
 *   que la foto de cuenta (`sanitizeUserAvatar`: <= 512 KiB, cuadrada 64..1024) y la misma cola de borrado.
 *
 * @implements REQ-ADM21-003, REQ-ADM21-005, REQ-ADM21-006, REQ-ADM21-007, INV-021-005, INV-021-012, INV-021-013, EDGE-021-031, EDGE-021-032
 */
import { DEFAULT_ADMIN_PREFERENCES, parseAdminProfileUpdate, type AdminProfilePreferences } from '../../domain/admin/admin-profile.ts';
import { AdminProblemError } from '../../domain/admin/admin-problems.ts';
import type { PlatformRole } from '../../domain/admin/platform-role.ts';
import { sha256Hex } from '../../domain/audit/sha256.ts';
import { hashSessionToken } from '../../domain/auth/session-policy.ts';
import { sanitizeUserAvatar, userAvatarMimeOf } from '../../domain/images/user-avatar-image.ts';
import { adminAvatarObjectKey } from '../../domain/media/index.ts';
import { DomainError } from '../../generated/v37/index.ts';
import type { AdminProfileRecord } from '../ports/admin-profile.port.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { mapStorageError, purgeObjects, requireMedia } from './media-use-cases.ts';
import { GetUserAvatarUseCase, type UserAvatarImage } from './user-avatar-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

/** Acciones de auditoría de I-bis (cerradas; sin valores: ni el nombre ni las preferencias, INV-021-012). */
export const ADMIN_PROFILE_AUDIT_ACTIONS = {
  updated: 'ADMIN_PROFILE_UPDATED',
  avatarSet: 'ADMIN_PROFILE_AVATAR_SET',
  avatarRemoved: 'ADMIN_PROFILE_AVATAR_REMOVED',
} as const;

export interface AdminProfile {
  readonly displayName: string | null;
  readonly avatarVersion: number | null;
}

/** `id` de la cuenta de usuario vinculada (correo verificado idéntico) y su nombre visible, o `null`. */
async function linkedAccount(repositories: RepositorySet, adminId: string): Promise<{ readonly id: string; readonly displayName: string } | null> {
  const identity = await repositories.adminIdentities.findById(adminId);
  if (identity === null) return null;
  const user = await repositories.users.findVerifiedByEmail(identity.email.trim().toLowerCase());
  return user === null ? null : { id: user.id, displayName: user.displayName };
}

const avatarVersionOf = (profile: AdminProfileRecord | null): number | null => (profile === null || profile.avatarObjectId === null ? null : profile.avatarVersion);

/** @implements REQ-ADM21-003 */
export class GetAdminProfileUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Precedencia (spec 021-ter, reconciliación): `admin_profiles` primero; si no hay nombre o foto propios, la cuenta de usuario vinculada. */
  async execute(adminId: string): Promise<AdminProfile> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const own = await repositories.adminProfiles.find(adminId);
      const ownVersion = avatarVersionOf(own);
      if (own?.displayName != null && ownVersion !== null) return { displayName: own.displayName, avatarVersion: ownVersion };
      const account = await linkedAccount(repositories, adminId);
      const avatar = account === null ? null : await repositories.users.findAvatar(account.id);
      const linkedVersion = avatar === null || avatar.objectId === null ? null : avatar.version;
      return { displayName: own?.displayName ?? account?.displayName ?? null, avatarVersion: ownVersion ?? linkedVersion };
    });
  }
}

/** @implements REQ-ADM21-003, REQ-ADM21-006 */
export class GetAdminAvatarUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** La foto propia si existe; si no, la de la cuenta vinculada; sin ninguna: el 404 de catálogo del avatar (la interfaz cae a las iniciales). */
  async execute(adminId: string, version: unknown): Promise<UserAvatarImage> {
    const own = await this.deps.uow.runInTransaction((repositories) => repositories.adminProfiles.find(adminId));
    if (own?.avatarObjectId != null) return readOwnAvatar(this.deps, adminId, own, version);
    const account = await this.deps.uow.runInTransaction((repositories) => linkedAccount(repositories, adminId));
    if (account === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
    return new GetUserAvatarUseCase(this.deps).execute(account.id, version);
  }
}

function parseVersion(value: unknown): number | null {
  if (value === undefined) return null;
  const parsed = typeof value === 'string' && /^[0-9]{1,9}$/.test(value) ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'v debe ser un entero mayor o igual que 1.', 'v');
  return parsed;
}

async function readOwnAvatar(deps: ApplicationDeps, adminId: string, profile: AdminProfileRecord, version: unknown): Promise<UserAvatarImage> {
  const media = requireMedia(deps);
  const requested = parseVersion(version);
  if (profile.avatarObjectId === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
  let object;
  try {
    object = await media.storage.get(adminAvatarObjectKey(adminId, profile.avatarObjectId));
  } catch (error) {
    throw mapStorageError(error);
  }
  if (object === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
  const mime = userAvatarMimeOf(object.bytes);
  if (mime === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
  return { bytes: object.bytes, contentType: mime, cacheable: requested === profile.avatarVersion };
}

// --- Bloque I-bis: edición del perfil propio -------------------------------------------------------------------------------------------------

export interface AdminOwnProfileView {
  readonly displayName: string | null;
  /** Correo de la identidad de Google; ausente en una cuenta solo con contraseña. */
  readonly email?: string;
  readonly role: PlatformRole;
  readonly isRoot: boolean;
  readonly avatarVersion: number | null;
  readonly preferences: AdminProfilePreferences;
  /** Métodos de acceso de la cuenta (como `AuthMethods` del portal): la interfaz decide si ofrece «Cambiar contraseña» (DD-21-16, DD-21-23). */
  readonly authMethods: { readonly google: boolean; readonly password: boolean };
}

export interface AdminOwnProfileResult {
  readonly profile: AdminOwnProfileView;
  readonly etag: string;
}

/** Etag opaco de la versión de la fila (la ausente es la versión 0): cambia con cualquier escritura; distinto por administrador y sin datos personales. */
export function adminProfileEtag(adminId: string, version: number): string {
  return `"${sha256Hex(`admin-profile\n${adminId}\n${version}`).slice(0, 32)}"`;
}

const IF_MATCH = /^"[A-Za-z0-9_-]{8,64}"$/;

function preferencesOf(row: AdminProfileRecord | null): AdminProfilePreferences {
  return row === null ? DEFAULT_ADMIN_PREFERENCES : { language: 'es', timeZone: row.timeZone, notifyPendingRegistrations: row.notifyPendingRegistrations, notifyOpenDisputes: row.notifyOpenDisputes };
}

async function viewOf(repositories: RepositorySet, session: { readonly adminId: string; readonly role: PlatformRole; readonly isRoot: boolean }, row: AdminProfileRecord | null): Promise<AdminOwnProfileResult> {
  const identity = await repositories.adminIdentities.findById(session.adminId);
  const credential = await repositories.adminCredentials.findByAdminId(session.adminId);
  return {
    profile: {
      displayName: row?.displayName ?? null,
      ...(identity === null ? {} : { email: identity.email }),
      role: session.role,
      isRoot: session.isRoot,
      avatarVersion: avatarVersionOf(row),
      preferences: preferencesOf(row),
      authMethods: { google: identity !== null, password: credential !== null },
    },
    etag: adminProfileEtag(session.adminId, row?.version ?? 0),
  };
}

type SessionSubject = { readonly adminId: string; readonly role: PlatformRole; readonly isRoot: boolean };

/** @implements REQ-ADM21-005, INV-021-012, EDGE-021-031 */
export class GetAdminOwnProfileUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Sin fila devuelve los valores por defecto con 200 (nunca 404); lee solo la fila del `adminId` de la sesión. */
  async execute(session: SessionSubject): Promise<AdminOwnProfileResult> {
    return this.deps.uow.runInTransaction(async (repositories) => viewOf(repositories, session, await repositories.adminProfiles.find(session.adminId)));
  }
}

function newRow(adminId: string, now: string): AdminProfileRecord {
  return {
    adminId,
    displayName: null,
    language: 'es',
    timeZone: null,
    notifyPendingRegistrations: DEFAULT_ADMIN_PREFERENCES.notifyPendingRegistrations,
    notifyOpenDisputes: DEFAULT_ADMIN_PREFERENCES.notifyOpenDisputes,
    avatarVersion: 0,
    avatarObjectId: null,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
}

/** @implements REQ-ADM21-005, INV-021-012, EDGE-021-031, EDGE-021-032 */
export class UpdateAdminOwnProfileUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Orden: `If-Match` ausente (428) -> forma del `If-Match` y del cuerpo (422) -> versión obsoleta (412) -> escritura. Reemplazo parcial a nivel de campo raíz. */
  async execute(input: { readonly session: SessionSubject; readonly ifMatch: unknown; readonly body: unknown }): Promise<AdminOwnProfileResult> {
    if (input.ifMatch === undefined) throw new AdminProblemError('ERR-ADM21-PRECONDITION-REQUIRED');
    if (typeof input.ifMatch !== 'string' || !IF_MATCH.test(input.ifMatch)) throw new DomainError('ERR-SCHEMA-VALIDATION-FAILED', 'If-Match debe ser el etag vigente del perfil.', 'If-Match');
    const update = parseAdminProfileUpdate(input.body);
    const now = this.deps.clock.nowIsoTimestamp();
    const adminId = input.session.adminId;
    return this.deps.uow.runInTransaction(async (repositories) => {
      const current = await repositories.adminProfiles.findForUpdate(adminId);
      if (input.ifMatch !== adminProfileEtag(adminId, current?.version ?? 0)) throw new DomainError('ERR-ADM11-PRECONDITION-FAILED');
      const base = current ?? newRow(adminId, now);
      const next: AdminProfileRecord = {
        ...base,
        ...(update.displayName === undefined ? {} : { displayName: update.displayName }),
        ...(update.preferences === undefined
          ? {}
          : { timeZone: update.preferences.timeZone, notifyPendingRegistrations: update.preferences.notifyPendingRegistrations, notifyOpenDisputes: update.preferences.notifyOpenDisputes }),
        updatedAt: now,
      };
      const written = current === null ? await repositories.adminProfiles.insertIfAbsent(next) : await repositories.adminProfiles.replace(next, current.version);
      if (!written) throw new DomainError('ERR-ADM11-PRECONDITION-FAILED');
      // Auditoría SIN valores: solo quién y cuándo (INV-021-012).
      await repositories.adminAudit.insert({ id: this.deps.ids.nextId(), adminId, action: ADMIN_PROFILE_AUDIT_ACTIONS.updated, objectRef: null, occurredAt: now });
      return viewOf(repositories, input.session, { ...next, version: (current?.version ?? 0) + 1 });
    });
  }
}

/** @implements REQ-ADM21-006, INV-021-013 */
export class PutAdminOwnAvatarUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Mismo protocolo que la foto de cuenta (intención -> `put` fuera de transacción -> transacción final con cola de la clave anterior), con clave en `admins/`. */
  async execute(adminId: string, bytes: Uint8Array): Promise<{ readonly avatarVersion: number }> {
    const media = requireMedia(this.deps);
    const { deps } = this;
    const verdict = sanitizeUserAvatar(bytes);
    if (!verdict.ok) {
      throw verdict.reason === 'TOO_LARGE'
        ? new DomainError('ERR-MEDIA-TOO-LARGE')
        : verdict.reason === 'TYPE'
          ? new DomainError('ERR-MEDIA-TYPE-NOT-ALLOWED')
          : new DomainError('ERR-PRF11-AVATAR-INVALID-IMAGE');
    }
    const objectId = deps.ids.nextId();
    const key = adminAvatarObjectKey(adminId, objectId);
    await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'INTENT', deps.clock.nowIsoTimestamp()));
    try {
      await media.storage.put(key, verdict.bytes, verdict.mime);
    } catch (error) {
      throw mapStorageError(error);
    }
    let previousKey: string | null = null;
    try {
      const version = await deps.uow.runInTransaction(async (r) => {
        const now = deps.clock.nowIsoTimestamp();
        let current = await r.adminProfiles.findForUpdate(adminId);
        if (current === null) {
          await r.adminProfiles.insertIfAbsent(newRow(adminId, now));
          current = await r.adminProfiles.findForUpdate(adminId);
        }
        if (current === null) throw new DomainError('ERR-INTERNAL-UNEXPECTED');
        previousKey = current.avatarObjectId === null ? null : adminAvatarObjectKey(adminId, current.avatarObjectId);
        const next: AdminProfileRecord = { ...current, avatarVersion: current.avatarVersion + 1, avatarObjectId: objectId, updatedAt: now };
        if (!(await r.adminProfiles.replace(next, current.version))) throw new DomainError('ERR-ADM11-PRECONDITION-FAILED');
        if (previousKey !== null) await r.mediaQueue.enqueue(previousKey, 'DELETE', now);
        await r.mediaQueue.remove(key);
        await r.adminAudit.insert({ id: deps.ids.nextId(), adminId, action: ADMIN_PROFILE_AUDIT_ACTIONS.avatarSet, objectRef: null, occurredAt: now });
        return next.avatarVersion;
      });
      if (previousKey !== null) await purgeObjects(deps, [previousKey]);
      return { avatarVersion: version };
    } catch (error) {
      try {
        await deps.uow.runInTransaction((r) => r.mediaQueue.enqueue(key, 'DELETE', deps.clock.nowIsoTimestamp()));
        await purgeObjects(deps, [key]);
      } catch {
        // la fila INTENT sigue; el mantenimiento la convierte en DELETE tras 1 h
      }
      throw error;
    }
  }
}

/** @implements REQ-ADM21-006, INV-021-012, INV-021-013 */
export class GetAdminOwnAvatarUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Solo la foto PROPIA de la sesión (sin respaldo a la cuenta vinculada); sin foto = 404 de catálogo. */
  async execute(adminId: string, version: unknown): Promise<UserAvatarImage> {
    const own = await this.deps.uow.runInTransaction((repositories) => repositories.adminProfiles.find(adminId));
    if (own === null || own.avatarObjectId === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
    return readOwnAvatar(this.deps, adminId, own, version);
  }
}

/** @implements REQ-ADM21-006, INV-021-013 */
export class DeleteAdminOwnAvatarUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Idempotente: solo pone `avatar_object_id = NULL` (la versión no baja) y encola la clave anterior. */
  async execute(adminId: string): Promise<void> {
    const { deps } = this;
    const key = await deps.uow.runInTransaction(async (r) => {
      const current = await r.adminProfiles.findForUpdate(adminId);
      if (current === null || current.avatarObjectId === null) return null;
      const now = deps.clock.nowIsoTimestamp();
      const objectKey = adminAvatarObjectKey(adminId, current.avatarObjectId);
      await r.mediaQueue.enqueue(objectKey, 'DELETE', now);
      if (!(await r.adminProfiles.replace({ ...current, avatarObjectId: null, updatedAt: now }, current.version))) throw new DomainError('ERR-ADM11-PRECONDITION-FAILED');
      await r.adminAudit.insert({ id: deps.ids.nextId(), adminId, action: ADMIN_PROFILE_AUDIT_ACTIONS.avatarRemoved, objectRef: null, occurredAt: now });
      return objectKey;
    });
    if (key !== null) await purgeObjects(deps, [key]);
  }
}

/** @implements REQ-ADM21-007, INV-021-012 */
export class RevokeOtherAdminSessionsUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Revoca solo las OTRAS sesiones del mismo `admin_id` (de ambos orígenes) y conserva la actual; idempotente (0 si no hay otras). Audita solo el conteo, nunca identificadores. */
  async execute(input: { readonly adminId: string; readonly sessionToken: string }): Promise<{ readonly revoked: number }> {
    const keep = hashSessionToken(input.sessionToken);
    const now = this.deps.clock.nowIsoTimestamp();
    return this.deps.uow.runInTransaction(async (repositories) => {
      const revoked = (await repositories.adminSessions.revokeOthers(input.adminId, keep, now)) + (await repositories.adminCredentials.revokeOtherSessions(input.adminId, keep, now));
      await repositories.adminAudit.insert({ id: this.deps.ids.nextId(), adminId: input.adminId, action: 'ADMIN_OTHER_SESSIONS_REVOKED', objectRef: String(revoked), occurredAt: now });
      return { revoked };
    });
  }
}
