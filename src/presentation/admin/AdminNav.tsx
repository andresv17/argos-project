/**
 * Navegación por secciones del portal /admin (Feature 013, Bloque D). Enlaces `?tab=<sección>` con `preventDefault` + `pushState` (017, T2322; sin recarga, y navegan por URL si no hay JS); la activa lleva `aria-current="page"`.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, NFR-013-002, REQ-TAB17-001
 */
import type { AdminSection, AdminSectionId } from './admin-sections.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function AdminNav(props: { readonly sections: readonly AdminSection[]; readonly active: AdminSectionId | null; readonly onNavigate: (id: AdminSectionId) => void }): JSX.Element {
  return (
    <nav aria-label="Secciones de administración" className="mb-4">
      <ul className="flex flex-wrap gap-2">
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
                  current ? 'border-primary bg-accent font-semibold text-primary underline decoration-2 underline-offset-4' : 'border-slate-300 bg-white font-medium text-text-primary hover:underline'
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
