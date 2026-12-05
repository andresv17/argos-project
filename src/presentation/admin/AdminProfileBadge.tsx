/**
 * Perfil del administrador conectado en la cabecera de /admin (021, #139, REQ-ADM21-003; DD-21-08 reabierto por Neo 2026-12-04): avatar circular con su foto propia (`/api/admin/me/avatar`,
 * misma cookie `argos_admin_session`) o, si no hay foto o no carga, las iniciales de su nombre; a la derecha el nombre real y el rol debajo. Sin nombre se usan las iniciales del rol; sin perfil
 * aún, «AD» y ningún rótulo. Sin subida de imagen en /admin (la foto se cambia en la cuenta de usuario). En 320 px el texto queda solo para lectores de pantalla.
 *
 * @implements REQ-ADM21-003, REQ-VIS19-004
 */
import { useState } from 'react';
import { ROLE_LABEL, type PlatformRole, type SelfView } from './administrators-view.ts';

const ROLE_INITIALS: Readonly<Record<PlatformRole, string>> = { SUPER_ADMIN: 'SA', OPERATOR: 'OP', SUPPORT: 'SO' };

/** Primera letra de la primera y de la última palabra del nombre, en mayúscula (una sola si es una palabra); sin nombre, las del rol. */
export function profileInitials(displayName: string | null | undefined, role: PlatformRole): string {
  const words = (displayName ?? '').trim().split(/\s+/).filter((word) => word !== '');
  if (words.length === 0) return ROLE_INITIALS[role];
  const letters = [words[0]!, ...(words.length > 1 ? [words[words.length - 1]!] : [])].map((word) => Array.from(word)[0]!);
  return letters.join('').toLocaleUpperCase('es');
}

export function AdminProfileBadge({ self }: { readonly self: SelfView | null }): JSX.Element {
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const photo = self !== null && self.avatarVersion !== undefined && failedVersion !== self.avatarVersion ? `/api/admin/me/avatar?v=${self.avatarVersion}` : null;
  return (
    <>
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 sm:h-10 sm:w-10 items-center justify-center overflow-hidden rounded-full bg-forest text-sm font-semibold text-white">
        {photo !== null ? <img src={photo} alt="" width={40} height={40} className="h-full w-full object-cover" onError={() => setFailedVersion(self?.avatarVersion ?? null)} /> : self === null ? 'AD' : profileInitials(self.displayName, self.role)}
      </span>
      {self === null ? null : (
        <span className="sr-only min-w-0 sm:not-sr-only sm:grid sm:max-w-48 sm:leading-tight">
          {self.displayName === undefined ? null : <span className="truncate text-sm font-semibold text-white">{self.displayName}</span>}
          <span className="text-xs font-semibold text-white">{ROLE_LABEL[self.role]}</span>
        </span>
      )}
    </>
  );
}
