/**
 * Navegación por secciones del portal /admin (Feature 013, Bloque D; 019 T2613: barra oscura midnight, DIF-19-12). Enlaces `?tab=<sección>` con `preventDefault` + `pushState` (017, T2322; sin recarga, y navegan por URL si no hay JS); la activa lleva `aria-current="page"`.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, NFR-013-002, REQ-TAB17-001
 */
import type { AdminSection, AdminSectionId } from './admin-sections.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight';

export function AdminNav(props: { readonly sections: readonly AdminSection[]; readonly active: AdminSectionId | null; readonly onNavigate: (id: AdminSectionId) => void }): JSX.Element {
  return (
    <nav aria-label="Secciones de administración">
      <ul className="flex flex-wrap items-center gap-1">
        {props.sections.map((section) => {
          const current = section.id === props.active;
          return (
            <li key={section.id} className="max-w-full">
              <a
                href={`?tab=${section.id}`}
                aria-current={current ? 'page' : undefined}
                onClick={(event) => {
                  // Clic con modificador o botón distinto del principal: navegación nativa (nueva pestaña/ventana).
                  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  props.onNavigate(section.id);
                }}
                className={`relative inline-flex min-h-12 max-w-full items-center whitespace-normal break-words px-4 text-sm font-semibold transition-colors hover:text-white ${
                  current ? 'text-white/90 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-terracota-soft' : 'text-white/60'
                } ${FOCUS_RING}`}
              >
                {section.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
