/**
 * Perfil del administrador conectado en la cabecera de /admin (021, #139, REQ-ADM21-003; DD-21-08 reabierto por Neo 2026-12-04): avatar circular con su foto propia (`/api/admin/me/avatar`,
 * misma cookie `argos_admin_session`) o, si no hay foto o no carga, las iniciales de su nombre; a la derecha el nombre real y el rol debajo. Sin nombre se usan las iniciales del rol; sin perfil
 * aún, «AD» y ningún rótulo. Es el acceso a «Mi perfil» (ajuste de Neo 2026-12-05: ya no es pestaña de la navegación): enlace `?tab=mi-perfil` que, con `onOpen`, navega sin recargar. En 320 px el texto queda solo para lectores de pantalla.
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

export function AdminProfileBadge({ self, onOpen, active = false }: { readonly self: SelfView | null; readonly onOpen?: (() => void) | undefined; readonly active?: boolean }): JSX.Element {
  const [failedVersion, setFailedVersion] = useState<number | null>(null);
  const photo = self !== null && self.avatarVersion !== undefined && failedVersion !== self.avatarVersion ? `/api/admin/me/avatar?v=${self.avatarVersion}` : null;
  return (
    <a
      href="?tab=mi-perfil"
      aria-current={active ? 'page' : undefined}
      onClick={(event) => {
        // Clic con modificador o botón distinto del principal: navegación nativa (nueva pestaña/ventana), como en AdminNav.
        if (onOpen === undefined || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        onOpen();
      }}
      className="inline-flex min-h-12 min-w-12 items-center gap-2 rounded-full px-1 transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight sm:gap-3"
    >
      <span className="sr-only">Mi perfil: </span>
      <span aria-hidden="true" className="flex h-9 w-9 shrink-0 sm:h-10 sm:w-10 items-center justify-center overflow-hidden rounded-full bg-forest text-sm font-semibold text-white">
        {photo !== null ? <img src={photo} alt="" width={40} height={40} className="h-full w-full object-cover" onError={() => setFailedVersion(self?.avatarVersion ?? null)} /> : self === null ? 'AD' : profileInitials(self.displayName, self.role)}
      </span>
      {self === null ? null : (
        <span className="sr-only min-w-0 sm:not-sr-only sm:grid sm:max-w-48 sm:leading-tight">
          {self.displayName === undefined ? null : <span className="truncate text-sm font-semibold text-white">{self.displayName}</span>}
          <span className="text-xs font-semibold text-white">{ROLE_LABEL[self.role]}</span>
        </span>
      )}
    </a>
  );
}
