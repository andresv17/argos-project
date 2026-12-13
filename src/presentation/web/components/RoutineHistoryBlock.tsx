/**
 * «Historial de rutinas» compartido por Tipis y la ficha de la mascota (Feature 017, Bloque J5, T2470; REQ-CUI17-007, REQ-CUI17-008; `AD-17-37`). `RoutineHistoryBlock` es la vista (solo lectura: ningún
 * botón de escritura para ningún nivel, ni para el titular) y `useRoutineHistory(api, petIds, today, …)` el estado: apertura perezosa, serie desplegada, reintento y «Más tomas», con concurrencia acotada.
 * Sin lectura nueva de servidor: `listRoutines(petId, true)` + `listLog` por mascota al abrir (`loadRoutineHistory`). Con una sola mascota (la ficha) no se pinta el `h4` del nombre; queda un texto
 * `sr-only` «{título}: {mascota}». El permiso (`canViewRoutines`, incluido `VIEW_ONLY` y `BASIC_LOG`) lo decide el servidor en cada lectura (H-17-J8).
 *
 * @implements REQ-CUI17-001, REQ-CUI17-007, REQ-CUI17-008, EDGE-017-031, SC-017-032
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CareApi, CareHistoryEntryView, CarePhotoApi, CarePhotoMeta } from '../care-api.ts';
import {
  HCARE_HISTORY_EMPTY,
  HCARE_HISTORY_HIDE_ENTRIES,
  HCARE_HISTORY_INTRO,
  HCARE_HISTORY_LOADING,
  HCARE_HISTORY_MORE_ENTRIES,
  HCARE_HISTORY_MORE_PENDING,
  HCARE_HISTORY_NO_ENTRIES,
  HCARE_HISTORY_RETENTION,
  HCARE_HISTORY_SHOW_ENTRIES,
  HCARE_HISTORY_TITLE,
  KIND_LABEL,
  doseText,
  hcareHistoryMoreLoaded,
  hcareHistoryPetEmpty,
  hcareHistoryPetFailed,
  mapLimit,
} from '../care-view.ts';
import { formatCivilDate, loadRoutineHistory, mergeHistoryPage, type RoutineHistoryCard, type RoutineHistoryPage } from '../care-history.ts';
import { CareBlock } from './CareBlock.tsx';
import { CarePhotoThumb } from './CarePhoto.tsx';

/** Historial de una mascota: cargando, listo (tarjetas + cursor de tomas) o fallido. `undefined` = aún no pedido (se muestra como cargando). */
export type PetHistory = { readonly status: 'loading' } | { readonly status: 'failed' } | ({ readonly status: 'ready' } & RoutineHistoryPage);
export interface HistoryState {
  readonly open: boolean;
  /** Series con las tomas desplegadas. */
  readonly expanded: readonly string[];
  readonly byPet: Readonly<Record<string, PetHistory | undefined>>;
}
export interface HistoryGroup {
  readonly petId: string;
  readonly petName: string;
}

/**
 * 023 Bloque I (T3696): fotos del cuidador por mascota para el historial del dueno. Una consulta de METADATOS por mascota (`GET /pets/{id}/care-photos`, sin URL) con cache por montaje; la miniatura pide
 * su URL firmada aparte. Un fallo de la lista simplemente no pinta miniaturas (el historial no cambia).
 */
interface PhotoLookup {
  readonly api: CarePhotoApi;
  readonly byPet: Map<string, Promise<ReadonlyMap<string, CarePhotoMeta>>>;
}
function loadPhotos(lookup: PhotoLookup, petId: string): Promise<ReadonlyMap<string, CarePhotoMeta>> {
  let found = lookup.byPet.get(petId);
  if (found === undefined) {
    found = lookup.api.list(petId).then(
      (rows) => new Map(rows.map((r) => [r.actionId, r] as const)),
      () => new Map<string, CarePhotoMeta>(),
    );
    lookup.byPet.set(petId, found);
  }
  return found;
}
function EntryPhoto({ lookup, petId, entry }: { readonly lookup: PhotoLookup; readonly petId: string; readonly entry: CareHistoryEntryView }): JSX.Element | null {
  const [meta, setMeta] = useState<CarePhotoMeta | null>(null);
  useEffect(() => {
    let live = true;
    void loadPhotos(lookup, petId).then((map) => {
      if (live) setMeta(map.get(entry.id) ?? null);
    });
    return () => {
      live = false;
    };
  }, [lookup, petId, entry.id]);
  return meta === null ? null : <CarePhotoThumb api={lookup.api} meta={meta} title={`${formatCivilDate(entry.occurrenceDate)} ${entry.occurrenceTime}`} />;
}

const HISTORY_CONCURRENCY = 4;
const BTN_CLASS = 'min-h-12 min-w-12 rounded-xl border border-border-strong bg-white px-4 text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-disabled:opacity-60';
const DAY_ABBR = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const;
const daysText = (days: readonly number[]): string => (days.length === 7 ? 'todos los días' : days.map((n) => DAY_ABBR[n - 1] ?? '').filter((d) => d !== '').join(', '));

/** Una toma del historial: texto, sin controles de escritura (ni para `VIEW_ONLY` ni para `BASIC_LOG`). */
function HistoryEntry({ entry, petId, lookup }: { readonly entry: CareHistoryEntryView; readonly petId: string; readonly lookup: PhotoLookup | null }): JSX.Element {
  const dose = doseText(entry.doseAmountAtTime ?? null, entry.doseUnitAtTime ?? null);
  const done = entry.status === 'DONE';
  return (
    <li className="grid min-w-0 gap-1 rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-900">
      <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="tabular-nums">{`${formatCivilDate(entry.occurrenceDate)} ${entry.occurrenceTime}`}</span>
        <span className="font-semibold"><span aria-hidden="true">{done ? '✓ ' : '– '}</span>{done ? 'Hecha' : 'Omitida'}</span>
        {entry.late ? <span>tarde</span> : null}
        {dose === null ? null : <span>{dose}</span>}
        {entry.performedByDisplayName === null || entry.performedByDisplayName === undefined ? null : <span className="break-words">{`por ${entry.performedByDisplayName}`}</span>}
      </p>
      {entry.note === '' || entry.note === undefined ? null : <p className="break-words text-slate-800">{entry.note}</p>}
      {lookup === null || !done ? null : <EntryPhoto lookup={lookup} petId={petId} entry={entry} />}
    </li>
  );
}

function HistoryCard({ card, open, hasMore, onToggle, petId, lookup }: { readonly card: RoutineHistoryCard; readonly open: boolean; readonly hasMore: boolean; readonly onToggle: () => void; readonly petId: string; readonly lookup: PhotoLookup | null }): JSX.Element {
  const bodyId = `hcare-series-${card.seriesId}`;
  const dose = doseText(card.doseAmount ?? null, card.doseUnit ?? null);
  const pauta = [dose, (card.timesOfDay ?? []).join(', '), daysText(card.daysOfWeek ?? [])].filter((x): x is string => x !== null && x !== '').join(' · ');
  const count = card.entries.length;
  return (
    <li className="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-white p-4">
      <h5 className="break-words text-base font-semibold text-slate-900">{card.title}</h5>
      <p className="text-sm text-slate-800">{KIND_LABEL[card.kind] ?? ''}</p>
      {pauta === '' ? null : <p className="break-words text-sm text-slate-800">{pauta}</p>}
      <p className="text-sm text-slate-800">{card.endDate === null ? `Desde ${formatCivilDate(card.startDate)}` : `Del ${formatCivilDate(card.startDate)} al ${formatCivilDate(card.endDate)}`}</p>
      <p className="text-sm font-semibold text-slate-900">{`${card.status === 'DEACTIVATED' ? 'Desactivada el' : 'Finalizó el'} ${formatCivilDate(card.statusDate)}`}</p>
      <div>
        <button type="button" aria-expanded={open ? 'true' : 'false'} aria-controls={bodyId} onClick={onToggle} className={`${BTN_CLASS} w-full sm:w-auto`}>
          {open ? HCARE_HISTORY_HIDE_ENTRIES : HCARE_HISTORY_SHOW_ENTRIES}
          {count > 0 ? ` (${count})` : ''}
        </button>
      </div>
      <div id={bodyId}>
        {!open ? null : count > 0 ? (
          <ul className="grid min-w-0 gap-2">
            {card.entries.map((e) => (
              <HistoryEntry key={e.id} entry={e} petId={petId} lookup={lookup} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-800">{hasMore ? HCARE_HISTORY_MORE_PENDING : HCARE_HISTORY_NO_ENTRIES}</p>
        )}
      </div>
    </li>
  );
}

export interface RoutineHistoryBlockProps {
  /** Prefijo de ids: `{idPrefix}-title`, `-body` y `-pet-{petId}` (Tipis: `hcare-history`). */
  readonly idPrefix: string;
  readonly groups: readonly HistoryGroup[];
  readonly history: HistoryState;
  readonly onToggleHistory: () => void;
  readonly onToggleSeries: (seriesId: string) => void;
  readonly onRetryHistory?: ((petId: string) => void) | undefined;
  readonly onMoreHistory?: ((petId: string) => void) | undefined;
  /** 023 Bloque I: cliente de fotos del cuidador (miniaturas del dueno); ausente o `null` = historial de siempre. */
  readonly photoApi?: CarePhotoApi | null | undefined;
}

/** Bloque «Historial de rutinas» (colapsado; carga perezosa en `useRoutineHistory`). Solo lectura. Con una sola mascota no pinta el `h4` del nombre. */
export function RoutineHistoryBlock({ idPrefix, groups, history, onToggleHistory, onToggleSeries, onRetryHistory, onMoreHistory, photoApi }: RoutineHistoryBlockProps): JSX.Element {
  const lookup = useMemo<PhotoLookup | null>(() => (photoApi == null ? null : { api: photoApi, byPet: new Map() }), [photoApi]);
  const bodyId = `${idPrefix}-body`;
  const single = groups.length === 1;
  const states = groups.map((g) => ({ group: g, value: history.byPet[g.petId] }));
  const allEmpty = states.length > 0 && states.every((x) => x.value !== undefined && x.value.status === 'ready' && x.value.cards.length === 0);
  const loading = history.open && states.some((x) => x.value === undefined || x.value.status === 'loading');
  return (
    <CareBlock titleId={`${idPrefix}-title`} title={HCARE_HISTORY_TITLE} line={HCARE_HISTORY_INTRO} compact busy={loading}>
      <p className="text-sm text-slate-800">{HCARE_HISTORY_RETENTION}</p>
      <div>
        <button type="button" aria-expanded={history.open ? 'true' : 'false'} aria-controls={bodyId} onClick={onToggleHistory} className={`${BTN_CLASS} w-full sm:w-auto`}>
          <span className="sr-only">{`${HCARE_HISTORY_TITLE}: `}</span>
          {history.open ? 'Ocultar' : 'Mostrar'}
        </button>
      </div>
      <div id={bodyId} className="grid min-w-0 gap-3">
        {!history.open ? null : (
          <>
            {loading ? <p className="text-sm text-slate-700">{HCARE_HISTORY_LOADING}</p> : null}
            {allEmpty ? <p className="text-sm text-slate-800">{HCARE_HISTORY_EMPTY}</p> : null}
            {allEmpty
              ? null
              : states.map(({ group, value }) => {
                  if (value === undefined || value.status === 'loading') return null;
                  const headingId = `${idPrefix}-pet-${group.petId}`;
                  return (
                    <div key={group.petId} className="grid min-w-0 gap-2">
                      {single ? (
                        <span id={headingId} className="sr-only">{`${HCARE_HISTORY_TITLE}: ${group.petName}`}</span>
                      ) : (
                        <h4 id={headingId} className="break-words text-base font-semibold text-slate-900">{group.petName}</h4>
                      )}
                      {value.status === 'failed' ? (
                        <>
                          <p className="text-sm text-slate-800">{hcareHistoryPetFailed(group.petName)}</p>
                          <div>
                            <button type="button" onClick={() => onRetryHistory?.(group.petId)} className={`${BTN_CLASS} w-full sm:w-auto`}>Reintentar</button>
                          </div>
                        </>
                      ) : value.cards.length === 0 ? (
                        <p className="text-sm text-slate-800">{hcareHistoryPetEmpty(group.petName)}</p>
                      ) : (
                        <>
                          <ul aria-labelledby={headingId} className="grid min-w-0 gap-3">
                            {value.cards.map((card) => (
                              <HistoryCard key={card.seriesId} card={card} open={history.expanded.includes(card.seriesId)} hasMore={value.nextCursor !== null} onToggle={() => onToggleSeries(card.seriesId)} petId={group.petId} lookup={lookup} />
                            ))}
                          </ul>
                          {value.nextCursor === null ? null : (
                            <div>
                              <button type="button" onClick={() => onMoreHistory?.(group.petId)} className={`${BTN_CLASS} w-full sm:w-auto`}>{HCARE_HISTORY_MORE_ENTRIES}</button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  );
                })}
          </>
        )}
      </div>
    </CareBlock>
  );
}

export interface RoutineHistoryController {
  readonly history: HistoryState;
  readonly onToggleHistory: () => void;
  readonly onToggleSeries: (seriesId: string) => void;
  readonly onRetryHistory: (petId: string) => void;
  readonly onMoreHistory: (petId: string) => void;
  /** Olvida lo cargado (tras «Actualizar» o un cambio de rutinas): si la sección está abierta, se vuelve a pedir. */
  readonly reset: () => void;
}

/**
 * Estado del historial (AD-17-37): lectura perezosa solo al abrir la sección, solo de las mascotas indicadas que aún no se pidieron, con concurrencia acotada. `today` = fecha civil de Bogotá (`null` mientras
 * no se conoce: no se pide nada). `onNotice` recibe los avisos «N tomas más» y el fallo de «Más tomas».
 */
export function useRoutineHistory(api: CareApi, petIds: readonly string[], today: string | null, onNotice: (text: string) => void, petNameOf: (petId: string) => string): RoutineHistoryController {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  const [byPet, setByPet] = useState<Readonly<Record<string, PetHistory | undefined>>>({});
  const [generation, setGeneration] = useState(0);
  const requested = useRef(new Set<string>());
  const alive = useRef(true);
  const notice = useRef(onNotice);
  notice.current = onNotice;
  const nameOf = useRef(petNameOf);
  nameOf.current = petNameOf;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(
    async (ids: readonly string[], force: boolean): Promise<void> => {
      if (today === null) return;
      const need = ids.filter((id) => force || !requested.current.has(id));
      for (const id of need) requested.current.add(id);
      if (need.length === 0) return;
      setByPet((prev) => ({ ...prev, ...Object.fromEntries(need.map((id) => [id, { status: 'loading' } as const])) }));
      await mapLimit(need, HISTORY_CONCURRENCY, async (id) => {
        let value: PetHistory;
        try {
          value = { status: 'ready', ...(await loadRoutineHistory(api, id, today)) };
        } catch {
          value = { status: 'failed' };
          requested.current.delete(id);
        }
        if (alive.current) setByPet((prev) => ({ ...prev, [id]: value }));
      });
    },
    [api, today],
  );
  const idsKey = petIds.join('|');
  useEffect(() => {
    if (open) void load(petIds, false);
  }, [open, idsKey, load, generation]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = useCallback((): void => {
    requested.current = new Set<string>();
    setByPet({});
    setGeneration((g) => g + 1);
  }, []);
  const onMoreHistory = (petId: string): void => {
    const current = byPet[petId];
    if (today === null || current === undefined || current.status !== 'ready' || current.nextCursor === null) return;
    const before = current.cards.reduce((n, c) => n + c.entries.length, 0);
    void loadRoutineHistory(api, petId, today, current.nextCursor)
      .then((page) => {
        if (!alive.current) return;
        const merged = mergeHistoryPage(current, page);
        setByPet((prev) => ({ ...prev, [petId]: { status: 'ready', ...merged } }));
        notice.current(hcareHistoryMoreLoaded(merged.cards.reduce((n, c) => n + c.entries.length, 0) - before));
      })
      .catch(() => {
        if (alive.current) notice.current(hcareHistoryPetFailed(nameOf.current(petId)));
      });
  };
  return {
    history: { open, expanded, byPet },
    onToggleHistory: () => setOpen((o) => !o),
    onToggleSeries: (seriesId) => setExpanded((prev) => (prev.includes(seriesId) ? prev.filter((x) => x !== seriesId) : [...prev, seriesId])),
    onRetryHistory: (petId) => {
      void load([petId], true);
    },
    onMoreHistory,
    reset,
  };
}
