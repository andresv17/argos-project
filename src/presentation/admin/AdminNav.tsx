/**
 * Navegación por secciones del portal /admin (Feature 013, Bloque D). Anclas nativas a `#<sección>` (sin router); la activa lleva `aria-current="page"`.
 *
 * @implements REQ-ADM13-001, REQ-ADM13-003, NFR-013-002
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
                href={`#${section.id}`}
                aria-current={current ? 'page' : undefined}
                onClick={() => props.onNavigate(section.id)}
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
