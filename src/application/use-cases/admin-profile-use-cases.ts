/**
 * Perfil propio del administrador conectado (021, #139, REQ-ADM21-003; DD-21-08 reabierto por Neo 2026-12-04). El nombre visible y la foto de la persona salen de la CUENTA DE USUARIO cuyo
 * correo VERIFICADO coincide con el de la identidad de administración (`users.findVerifiedByEmail`, a lo sumo una por el índice único parcial); una cuenta con ese correo sin verificar NO se
 * vincula. Sin cuenta o sin identidad todo es `null` (la interfaz cae a las iniciales del rol). Solo lectura: no renueva ni audita, y el correo nunca sale. La foto se sirve por el mismo
 * caso de uso que la cuenta (`GetUserAvatarUseCase`), pero con el `id` resuelto aquí desde la sesión de administración, nunca recibido del cliente.
 *
 * @implements REQ-ADM21-003, INV-021-005
 */
import { DomainError } from '../../generated/v37/index.ts';
import type { RepositorySet } from '../ports/repositories.port.ts';
import { GetUserAvatarUseCase, type UserAvatarImage } from './user-avatar-use-cases.ts';
import type { ApplicationDeps } from './use-case-support.ts';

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

/** @implements REQ-ADM21-003 */
export class GetAdminProfileUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  async execute(adminId: string): Promise<AdminProfile> {
    return this.deps.uow.runInTransaction(async (repositories) => {
      const account = await linkedAccount(repositories, adminId);
      if (account === null) return { displayName: null, avatarVersion: null };
      const avatar = await repositories.users.findAvatar(account.id);
      return { displayName: account.displayName, avatarVersion: avatar === null || avatar.objectId === null ? null : avatar.version };
    });
  }
}

/** @implements REQ-ADM21-003 */
export class GetAdminAvatarUseCase {
  constructor(private readonly deps: ApplicationDeps) {}

  /** Sin cuenta vinculada o sin foto: el 404 de catálogo del avatar (la interfaz cae a las iniciales). */
  async execute(adminId: string, version: unknown): Promise<UserAvatarImage> {
    const account = await this.deps.uow.runInTransaction((repositories) => linkedAccount(repositories, adminId));
    if (account === null) throw new DomainError('ERR-PRF11-AVATAR-NOT-FOUND');
    return new GetUserAvatarUseCase(this.deps).execute(account.id, version);
  }
}
