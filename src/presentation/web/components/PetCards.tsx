/**
 * Directorio de mascotas: filtros por texto y por los cinco valores del contrato (Todos, Perros, Gatos, Otros y Con
 * alertas sanitarias) y riel de opciones `listbox` WAI-ARIA con foco itinerante (flechas, Inicio, Fin, Enter, Espacio).
 * El riel es un contenedor `flex` con scroll (Opción A de Neo, blueprint §4.8). Desde 019 (draft 1, REQ-MAS19-001) es horizontal en TODOS los anchos y cada opción es una píldora.
 * Cada opción lleva los datos de la tarjeta del contrato y nunca los calcula.
 *
 * @implements REQ-FAL7-003, REQ-FAL7-007, REQ-UI-001, REQ-UI-004, REQ-UI-007, REQ-UI2-002, REQ-UI2-003, REQ-PET2-002, REQ-MAS19-001, REQ-RSP20-004
 */
import { useRef, type KeyboardEvent } from 'react';
import { OwnerBadge } from './OwnerBadge.tsx';
import { PetAvatar } from './PetAvatar.tsx';
import {
  alertsLine,
  alertTone,
  canSeeAlerts,
  formatAge,
  formatKg,
  isReadOnly,
  nextFocusIndex,
  PET_FILTER_OPTIONS,
  SPECIES_LABEL,
  type AlertTone,
  type PetCardView,
  type PetFilterValue,
  avatarVersionOf,
  deceasedBadgeText,
  livedText,
} from '../view-model.ts';

const FIELD_CLASS =
  'min-h-12 w-full rounded-xl border border-border-strong bg-white px-3 py-3 text-text-primary placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

export function PetFilter({ q, species, onChange }: {
  readonly q: string;
  /** Valor del filtro del contrato; vacío equivale a «Todos». */
  readonly species: PetFilterValue | '';
  readonly onChange: (q: string, species: PetFilterValue | '') => void;
}): JSX.Element {
  return (
    <form role="search" aria-label="Filtrar mascotas" className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => e.preventDefault()}>
      <label className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
        Buscar mascota
        <input
          type="search"
          placeholder="Escribe un nombre"
          aria-label="Buscar mascota por nombre"
          value={q}
          maxLength={50}
          onChange={(e) => onChange(e.target.value, species)}
          className={FIELD_CLASS}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-slate-800">
        Filtrar por especie
        <select value={species === '' ? 'ALL' : species} onChange={(e) => onChange(q, e.target.value === 'ALL' ? '' : (e.target.value as PetFilterValue))} className={FIELD_CLASS}>
          {PET_FILTER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </form>
  );
}

const TONE_CLASS: Readonly<Record<AlertTone, string>> = {
  DANGER: 'bg-red-100 text-red-900',
  WARNING: 'bg-amber-100 text-amber-900',
  NEUTRAL: 'bg-slate-100 text-slate-800',
};

/** Indicador compacto del riel en móvil (020, T2736): total de alertas activas, o ✓ si no hay ninguna; el detalle va en el nombre accesible. */
export function compactAlertsText(summary: { readonly overdueCount: number; readonly dueSoonCount: number }): string {
  const total = summary.overdueCount + summary.dueSoonCount;
  return total === 0 ? '✓' : String(total);
}

/** «Selecciona una mascota para ver su ficha.» solo tiene sentido si hay mascotas que seleccionar (REQ-PRF21-002). */
export const shouldShowSelectPrompt = (cardCount: number): boolean => cardCount > 0;

export function PetCardList({ cards, activePetId, onSelect, emptyHint, emptyHighlight = false }: {
  readonly cards: readonly PetCardView[];
  readonly activePetId: string | null;
  readonly onSelect: (petId: string) => void;
  /** Segunda línea del estado vacío (depende del contexto); sin ella solo se muestra la primera. */
  readonly emptyHint?: string;
  /** 021 (T3056, REQ-PRF21-001): primer ingreso sin mascotas en «Mis mascotas»: estado vacío destacado (borde forest de 2 px, fondo accent-soft). */
  readonly emptyHighlight?: boolean;
}): JSX.Element {
  const refs = useRef<Array<HTMLLIElement | null>>([]);
  if (cards.length === 0 && emptyHighlight) {
    return (
      <div role="status" className="flex min-w-0 max-w-prose items-start gap-4 rounded-2xl border-2 border-forest bg-accent-soft p-5 text-sm text-text-primary">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-forest bg-lime text-forest">
          <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </span>
        <p className="min-w-0">
          <span className="mb-0.5 block text-base font-semibold">Aún no tienes mascotas</span>
          <span className="font-semibold">No hay mascotas en este contexto.</span>
          {emptyHint === undefined ? null : <span className="block">{emptyHint}</span>}
        </p>
      </div>
    );
  }
  if (cards.length === 0) {
    return (
      <div className="text-sm text-slate-800">
        <p className="font-semibold">No hay mascotas en este contexto.</p>
        {emptyHint === undefined ? null : <p className="text-text-muted">{emptyHint}</p>}
      </div>
    );
  }
  const focusIndex = Math.max(0, cards.findIndex((c) => c.profile.id === activePetId));
  const onKeyDown = (event: KeyboardEvent<HTMLLIElement>, index: number): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const card = cards[index];
      if (card !== undefined) onSelect(card.profile.id);
      return;
    }
    const next = nextFocusIndex(event.key, index, cards.length);
    if (next === null) return;
    event.preventDefault();
    refs.current[next]?.focus();
    const card = cards[next];
    if (card !== undefined) onSelect(card.profile.id);
  };
  return (
    <ul
      role="listbox"
      aria-label="Mascotas"
      className="flex min-w-0 max-w-full snap-x items-center gap-3 overflow-x-auto rounded-full border border-white bg-white/50 p-1.5 shadow-sm"
    >
      {cards.map((card, index) => {
        const selected = card.profile.id === activePetId;
        return (
          <li
            key={card.profile.id}
            ref={(el) => {
              refs.current[index] = el;
            }}
            role="option"
            aria-selected={selected}
            tabIndex={index === focusIndex ? 0 : -1}
            data-pet-id={card.profile.id}
            onClick={() => onSelect(card.profile.id)}
            onKeyDown={(e) => onKeyDown(e, index)}
            className={`flex min-h-12 shrink-0 cursor-pointer snap-start items-center gap-2 rounded-full px-3 py-2 focus-visible:outline-none md:gap-3 md:px-4 focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 focus-visible:ring-offset-white ${
              selected ? 'scale-100 bg-midnight text-white shadow-lg transition-all hover:scale-105' : 'text-midnight/60 transition-all hover:bg-white/60'
            }`}
          >
            <span aria-hidden="true" className={`inline-flex rounded-full ${selected ? 'ring-2 ring-lime/50' : 'grayscale'}`}>
              <PetAvatar name={card.profile.name} petId={card.profile.id} avatarVersion={avatarVersionOf(card.profile)} colorToken={card.owner.colorToken} size={32} />
            </span>
            <span className="grid min-w-0 text-left">
              <span className={`max-w-[7rem] truncate text-sm md:max-w-[10rem] ${selected ? 'font-bold' : 'font-semibold'}`}>{card.profile.name}</span>
              <span className={`hidden text-xs tabular-nums md:inline ${selected ? 'text-white/80' : 'text-midnight/60'}`}>{`${SPECIES_LABEL[card.profile.species]} · ${livedText(card.profile, card.computedAge) ?? formatAge(card.computedAge)} · ${formatKg(card.latestWeightKg)}`}</span>
            </span>
            {deceasedBadgeText(card.profile) === null ? (
              canSeeAlerts(card.myRole) ? ( // T2721: sin READ_ALERTS no hay línea de alertas
                <>
                  {/* 020 (T2736): en móvil un indicador compacto (número o ✓) con el texto completo como nombre accesible y tooltip; desde md la línea completa. */}
                  <span
                    role="img"
                    aria-label={alertsLine(card.alertsSummary)}
                    title={alertsLine(card.alertsSummary)}
                    data-alert-compact=""
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums md:hidden ${TONE_CLASS[alertTone(card.alertsSummary)]}`}
                  >
                    <span aria-hidden="true">{compactAlertsText(card.alertsSummary)}</span>
                  </span>
                  <span className={`hidden whitespace-nowrap rounded-[10px] px-2 text-xs font-bold md:inline ${TONE_CLASS[alertTone(card.alertsSummary)]}`}>{alertsLine(card.alertsSummary)}</span>
                </>
              ) : null
            ) : (
              <span className="whitespace-nowrap rounded-[10px] border border-slate-500 bg-slate-100 px-2 text-xs font-bold text-slate-900">{deceasedBadgeText(card.profile)}</span>
            )}
            <span className="hidden rounded-full bg-white px-2 py-0.5 md:inline-flex">
              <OwnerBadge owner={card.owner} readOnly={isReadOnly(card.permissions)} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
