/**
 * Navegación por secciones del portal /admin (Feature 013, Bloque D; 019 T2613: barra oscura midnight, DIF-19-12). Enlaces `?tab=<sección>` con `preventDefault` + `pushState` (017, T2322; sin recarga, y navegan por URL si no hay JS); la activa lleva `aria-current="page"`.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, NFR-013-002, REQ-TAB17-001
 */
import type { AdminSection, AdminSectionId } from './admin-sections.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-lime focus-visible:ring-offset-2 focus-visible:ring-offset-midnight';

export function AdminNav(props: { readonly sections: readonly AdminSection[]; readonly active: AdminSectionId | null; readonly onNavigate: (id: AdminSectionId) => void }): JSX.Element {
  return (
    <nav aria-label="Secciones de administración" className="mb-4 rounded-2xl bg-midnight p-2 shadow-2xl">
      <ul className="flex flex-wrap gap-1">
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
                className={`inline-flex min-h-12 max-w-full items-center whitespace-normal break-words rounded-full border px-4 text-sm ${
                  current ? 'border-transparent bg-white/10 font-semibold text-white underline decoration-lime decoration-2 underline-offset-4' : 'border-transparent font-medium text-white/70 hover:text-white hover:underline'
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
