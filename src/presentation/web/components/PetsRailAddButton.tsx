/**
 * Botón circular «+» del riel de Mis mascotas (019 Draft 1; 020 T2711, REQ-UXM20-001): alterna (abre/cierra) el formulario de alta. `aria-expanded` refleja el estado y el
 * nombre accesible sigue siendo «Nueva mascota». El foco vuelve a este botón al cerrar (lo gestiona la página con `buttonRef`).
 *
 * @implements REQ-UXM20-001
 */
import type { ReactElement, Ref } from 'react';

export interface PetsRailAddButtonProps {
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly buttonRef?: Ref<HTMLButtonElement>;
}

export function PetsRailAddButton({ open, onToggle, buttonRef }: PetsRailAddButtonProps): ReactElement {
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-expanded={open}
      onClick={onToggle}
      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-midnight/40 text-midnight/70 transition hover:border-midnight hover:bg-white/60 hover:text-midnight focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M12 5v14M5 12h14" />
      </svg>
      <span className="sr-only">Nueva mascota</span>
    </button>
  );
}

/** Siguiente modo de la página al pulsar «+»: abre si no estaba abierto el alta; si ya lo estaba, vuelve a la vista (REQ-UXM20-001). */
export function nextModeOnAddToggle<M extends string>(current: M, create: M, view: M): M {
  return current === create ? view : create;
}
