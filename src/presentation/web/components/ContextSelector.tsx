/**
 * Selector de contexto: "Mis mascotas" y cada hogar ACTIVE, como `tablist` WAI-ARIA con foco itinerante
 * (flechas, Inicio, Fin) y activación automática. Sin recarga de página.
 *
 * @implements REQ-UI-001, REQ-UI-004, REQ-MAS19-001
 */
import { useRef, type KeyboardEvent } from 'react';
import { nextFocusIndex, type ContextOption } from '../view-model.ts';

export const PET_PANEL_ID = 'pet-panel';

export function ContextSelector({ options, activeId, onSelect, label = 'Contexto de mascotas' }: {
  readonly options: readonly Pick<ContextOption, 'id' | 'label'>[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
  readonly label?: string;
}): JSX.Element {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const next = nextFocusIndex(event.key, index, options.length);
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    const option = options[next];
    if (option !== undefined) onSelect(option.id);
  };
  return (
    <div role="tablist" aria-label={label} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-xl border border-white/50 bg-white/60 p-1">
      {options.map((option, index) => {
        const selected = option.id === activeId;
        return (
          <button
            key={option.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            id={`context-tab-${option.id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={PET_PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(option.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={`relative min-h-12 shrink-0 whitespace-nowrap rounded-lg px-4 text-sm tracking-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
              selected ? 'bg-white font-bold text-midnight shadow-sm' : 'font-medium text-midnight/60 hover:text-midnight'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
