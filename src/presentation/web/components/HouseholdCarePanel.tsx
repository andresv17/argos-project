/**
 * Pestaña «Modo cuidador» del Tipi (Feature 014, Bloque C, T1935, `[GH:#93]`; REQ-CUI14-001..005, INV-CUI14-001, NFR-014-002). Una carga de `GET /households/{id}/care/today` agrupada por mascota; el
 * permiso de cada mascota (`access/me`, perezoso, concurrencia 4, caché por pestaña) solo decide qué botones se ofrecen: el servidor sigue siendo la autoridad en cada escritura. `listRoutines` se
 * consulta solo para mascotas sin pendientes hoy, para la «próxima rutina» (pura, `nextCareOccurrence`). Sin temporizador ni sondeo (EDGE-014-006): carga al abrir (o reingresar a) la pestaña y con «Actualizar»; sin eventos de foco ni visibilidad (INV-AUTH2-002).
 * `HouseholdCareView` es presentación pura (sin efectos), probada con respuestas simuladas.
 *
 * @implements REQ-CUI17-002, REQ-CUI17-005, SC-017-026
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createCareApi, type CareApi, type CareHistoryEntryView, type CareHouseholdTodayView, type CareOccurrenceView, type MyCareAccessView } from '../care-api.ts';
import {
  CARE_LIMITS_NOTICE,
  CARE_NO_REMINDERS_NOTICE,
  HCARE_ALL_DONE,
  HCARE_ALL_SHOWN,
  HCARE_HISTORY_EMPTY,
  HCARE_HISTORY_INTRO,
  HCARE_HISTORY_HIDE_ENTRIES,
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
  HCARE_FILTER_LEGEND,
  HCARE_SEE_ALL,
  HCARE_LOADING,
  HCARE_NONE_TODAY,
  HCARE_NO_ACCESS,
  HCARE_NO_NEXT,
  HCARE_NO_PETS,
  HCARE_NO_ROUTINES,
  HCARE_REFRESH,
  HCARE_REFRESHED,
  HCARE_REFRESH_LABEL,
  HCARE_RETRY,
  HCARE_BLOCK_FILTER_LINE,
  HCARE_BLOCK_TODAY_LINE,
  HCARE_BLOCK_TODAY_TITLE,
  HCARE_TITLE,
  LEVEL_LABEL,
  TIMEZONE_INLINE,
  TIMEZONE_LABEL,
  groupByTime,
  mapLimit,
  nextCareOccurrence,
  nextRoutineText,
  petFilterStatus,
  togglePet,
  type NextCareOccurrence,
} from '../care-view.ts';
import { formatCivilDate, loadRoutineHistory, mergeHistoryPage, type RoutineHistoryCard, type RoutineHistoryPage } from '../care-history.ts';
import { parsePetFilter, writePetFilter } from '../use-url-tab-state.ts';
import { browserRenewal } from '../browser-scheduler.ts';
import { LiveRegions, OccurrenceCard, messageOf, useCareActions, type ActionResult, type Pending } from './CareOccurrences.tsx';
import { Button } from './Field.tsx';
import { CarePurpose } from './CarePurpose.tsx';

/** Rutinas de una mascota sin pendientes hoy: su próxima rutina y cuántas activas tiene; `'failed'` si no se pudieron leer (la mascota solo dice «Sin pendientes hoy.»). */
export type RoutineInfo = { readonly next: NextCareOccurrence | null; readonly total: number } | 'failed';
export type PetAccess = MyCareAccessView | 'failed';
const ACCESS_CONCURRENCY = 4;
const BTN_CLASS = 'min-h-12 min-w-12 rounded-xl border border-border-strong bg-white px-4 text-sm font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-disabled:opacity-60';

/** Lee `?mascotas=` contra la lista cerrada y, si no es canónico, lo normaliza con `replace` (EDGE-017-001); `null` = «Todas». */
function readPetFilter(petIds: readonly string[]): readonly string[] | null {
  if (typeof window === 'undefined') return null;
  const parsed = parsePetFilter(window.location.search, petIds);
  if (parsed.canonical !== null && petIds.length > 0) window.history.replaceState(window.history.state, '', `${window.location.pathname}${parsed.canonical}${window.location.hash}`);
  return parsed.selected;
}

/** Mientras no llega `access/me` (o si falla) la mascota solo se consulta: ningún botón de escritura. */
const consultOnly = (petId: string): MyCareAccessView => ({ petId, caregiver: false, level: null, defaultedToViewOnly: false, careUntil: null, canViewRoutines: true, canLogCare: false, canManageRoutines: false, clinicalPermissionsUnchanged: true });

/** Historial de una mascota: cargando, listo (tarjetas + cursor de tomas) o fallido. `undefined` = aún no pedido (se muestra como cargando). */
export type PetHistory = { readonly status: 'loading' } | { readonly status: 'failed' } | ({ readonly status: 'ready' } & RoutineHistoryPage);
export interface HistoryState {
  readonly open: boolean;
  /** Series con las tomas desplegadas. */
  readonly expanded: readonly string[];
  readonly byPet: Readonly<Record<string, PetHistory | undefined>>;
}

export interface HouseholdCareViewProps {
  readonly householdId: string;
  /** Mascotas asignadas al Tipi según la pestaña «Mascotas»; `null` mientras carga. */
  readonly petCount: number | null;
  readonly status: 'loading' | 'ready' | 'error';
  readonly today: CareHouseholdTodayView | null;
  readonly error: string | null;
  readonly notice: string | null;
  readonly busy: boolean;
  readonly pending: Pending;
  readonly actionError: { readonly key: string; readonly text: string } | null;
  readonly access: Readonly<Record<string, PetAccess | undefined>>;
  readonly routines: Readonly<Record<string, RoutineInfo | undefined>>;
  /** Ids de las mascotas mostradas (filtro multiselección, 017); todas por defecto. */
  readonly selected: readonly string[];
  readonly onSelectPets: (ids: readonly string[], notice?: string | null) => void;
  readonly onSeeAll: () => void;
  /** Aviso del filtro, anunciado en la misma región `role="status"` del panel. */
  readonly filterNotice: string | null;
  /** Historial de rutinas (solo lectura; 017, T2382). */
  readonly history: HistoryState;
  readonly onToggleHistory: () => void;
  readonly onToggleSeries: (seriesId: string) => void;
  readonly onRetryHistory?: (petId: string) => void;
  readonly onMoreHistory?: (petId: string) => void;
  readonly onRefresh: () => void;
  readonly onPending: (next: Pending) => void;
  readonly onLog: (petId: string, occ: CareOccurrenceView, status: 'DONE' | 'SKIPPED', note: string) => Promise<ActionResult>;
  readonly onRevert: (petId: string, occ: CareOccurrenceView, reason: string) => Promise<ActionResult>;
}


const DAY_ABBR = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'] as const;
const daysText = (days: readonly number[]): string => (days.length === 7 ? 'todos los días' : days.map((n) => DAY_ABBR[n - 1] ?? '').filter((d) => d !== '').join(', '));

/** Una toma del historial: texto, sin controles de escritura (ni para `VIEW_ONLY` ni para `BASIC_LOG`). */
function HistoryEntry({ entry }: { readonly entry: CareHistoryEntryView }): JSX.Element {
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
    </li>
  );
}

function HistoryCard({ card, open, hasMore, onToggle }: { readonly card: RoutineHistoryCard; readonly open: boolean; readonly hasMore: boolean; readonly onToggle: () => void }): JSX.Element {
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
              <HistoryEntry key={e.id} entry={e} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-800">{hasMore ? HCARE_HISTORY_MORE_PENDING : HCARE_HISTORY_NO_ENTRIES}</p>
        )}
      </div>
    </li>
  );
}

/** Sección «Historial de rutinas» (colapsada; carga perezosa en el contenedor). Solo lectura: sin acciones de escritura para ningún nivel. */
function HistorySection({ groups, props }: { readonly groups: ReadonlyArray<{ readonly petId: string; readonly petName: string }>; readonly props: HouseholdCareViewProps }): JSX.Element {
  const { history } = props;
  const bodyId = 'hcare-history-body';
  const states = groups.map((g) => ({ group: g, value: history.byPet[g.petId] }));
  const allEmpty = states.length > 0 && states.every((x) => x.value !== undefined && x.value.status === 'ready' && x.value.cards.length === 0);
  const loading = history.open && states.some((x) => x.value === undefined || x.value.status === 'loading');
  return (
    <section aria-labelledby="hcare-history-title" aria-busy={loading} className="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-white p-4 md:p-5">
      <h3 id="hcare-history-title" className="text-lg font-semibold text-slate-900">{HCARE_HISTORY_TITLE}</h3>
      <p className="text-sm text-slate-800">{HCARE_HISTORY_INTRO}</p>
      <p className="text-sm text-slate-800">{HCARE_HISTORY_RETENTION}</p>
      <div>
        <button type="button" aria-expanded={history.open ? 'true' : 'false'} aria-controls={bodyId} onClick={props.onToggleHistory} className={`${BTN_CLASS} w-full sm:w-auto`}>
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
                  const headingId = `hcare-history-pet-${group.petId}`;
                  return (
                    <div key={group.petId} className="grid min-w-0 gap-2">
                      <h4 id={headingId} className="break-words text-base font-semibold text-slate-900">{group.petName}</h4>
                      {value.status === 'failed' ? (
                        <>
                          <p className="text-sm text-slate-800">{hcareHistoryPetFailed(group.petName)}</p>
                          <div>
                            <button type="button" onClick={() => props.onRetryHistory?.(group.petId)} className={`${BTN_CLASS} w-full sm:w-auto`}>Reintentar</button>
                          </div>
                        </>
                      ) : value.cards.length === 0 ? (
                        <p className="text-sm text-slate-800">{hcareHistoryPetEmpty(group.petName)}</p>
                      ) : (
                        <>
                          <ul aria-labelledby={headingId} className="grid min-w-0 gap-3">
                            {value.cards.map((card) => (
                              <HistoryCard key={card.seriesId} card={card} open={history.expanded.includes(card.seriesId)} hasMore={value.nextCursor !== null} onToggle={() => props.onToggleSeries(card.seriesId)} />
                            ))}
                          </ul>
                          {value.nextCursor === null ? null : (
                            <div>
                              <button type="button" onClick={() => props.onMoreHistory?.(group.petId)} className={`${BTN_CLASS} w-full sm:w-auto`}>{HCARE_HISTORY_MORE_ENTRIES}</button>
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
    </section>
  );
}

/** Vista del panel: grupos por mascota, filtro, estados vacíos neutros (EDGE-014-004/005) y tarjetas de la ficha (`OccurrenceCard`). */
export function HouseholdCareView(props: HouseholdCareViewProps): JSX.Element {
  const { householdId, petCount, status, today, access, routines } = props;
  const groups = today === null ? [] : [...today.pets].sort((a, b) => a.petName.localeCompare(b.petName, 'es'));
  const allIds = groups.map((g) => g.petId);
  const shown = groups.filter((g) => props.selected.includes(g.petId));
  const selectedCount = shown.length;
  const noRoutinesAtAll = groups.length > 0 && groups.every((g) => g.items.length === 0 && routines[g.petId] !== undefined && routines[g.petId] !== 'failed' && (routines[g.petId] as { total: number }).total === 0);
  const actions = (
    <div className="flex min-w-0 flex-wrap items-end gap-3">
      <Button variant="secondary" disabled={props.busy || status === 'loading'} ariaLabel={HCARE_REFRESH_LABEL} onClick={props.onRefresh}>{HCARE_REFRESH}</Button>
    </div>
  );
  const counterId = `hcare-filter-count-${householdId}`;
  const filter =
    groups.length >= 2 ? (
      <fieldset aria-describedby={counterId} className="grid min-w-0 gap-2 border-0 p-0">
        <legend className="sr-only">{HCARE_FILTER_LEGEND}</legend>
        <p id={counterId} className="text-sm text-slate-800">{`${selectedCount} de ${groups.length} mascotas`}</p>
        <button type="button" aria-disabled={selectedCount === groups.length ? 'true' : undefined} onClick={() => (selectedCount === groups.length ? undefined : props.onSeeAll())} className={`${BTN_CLASS} w-full sm:w-auto sm:justify-self-start`}>{HCARE_SEE_ALL}</button>
        <div className="grid min-w-0 gap-1 sm:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => (
            <label key={g.petId} className="flex min-h-12 min-w-0 cursor-pointer items-center gap-3 rounded-xl px-2 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={props.selected.includes(g.petId)}
                onChange={() => {
                  const out = togglePet(allIds, props.selected, g.petId);
                  props.onSelectPets(out.selected, out.notice);
                }}
                className="h-6 w-6 shrink-0 accent-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
              />
              <span className="min-w-0 break-words">{g.petName}</span>
            </label>
          ))}
        </div>
      </fieldset>
    ) : null;
  const filterBlock =
    filter === null ? null : (
      <section aria-labelledby="hcare-block-filter-title" className="grid min-w-0 gap-2 rounded-2xl border border-border-strong bg-white p-4 md:p-5">
        <h3 id="hcare-block-filter-title" className="text-lg font-semibold text-slate-900">{HCARE_FILTER_LEGEND}</h3>
        <p className="text-sm text-slate-800">{HCARE_BLOCK_FILTER_LINE}</p>
        {filter}
      </section>
    );
  return (
    <section aria-label={HCARE_TITLE} aria-busy={status === 'loading'} className="grid min-w-0 gap-4 lg:gap-6">
      <CarePurpose audience="TIPI" idPrefix="hcare">
        {petCount === 0 ? null : (
          <>
            <p>{`${TIMEZONE_LABEL}${today === null ? '' : ` · ${today.date}`}`}</p>
            <p>{`${CARE_LIMITS_NOTICE}.`}</p>
            <p>{CARE_NO_REMINDERS_NOTICE}</p>
          </>
        )}
      </CarePurpose>
      {petCount === 0 ? (
        <p className="text-sm text-slate-800">{HCARE_NO_PETS}</p>
      ) : (
        <>
          <LiveRegions error={props.error} notice={props.filterNotice ?? props.notice} />
          {status === 'loading' ? <p className="text-sm text-slate-700">{HCARE_LOADING}</p> : null}
          {status === 'error' ? (
            <div>
              <Button variant="secondary" onClick={props.onRefresh}>{HCARE_RETRY}</Button>
            </div>
          ) : null}
          {status === 'ready' ? (
            <>
              {filterBlock}
              <section aria-labelledby="hcare-block-today-title" className="grid min-w-0 gap-3 rounded-2xl border border-border-strong bg-white p-4 md:p-5">
                <h3 id="hcare-block-today-title" className="text-lg font-semibold text-slate-900">{HCARE_BLOCK_TODAY_TITLE}</h3>
                <p className="text-sm text-slate-800">{HCARE_BLOCK_TODAY_LINE}</p>
                {actions}
                {groups.length === 0 ? (
                  <p className="text-sm text-slate-800">{HCARE_NO_ACCESS}</p>
                ) : noRoutinesAtAll ? (
                  <p className="text-sm text-slate-800">{HCARE_NO_ROUTINES}</p>
                ) : (
                  <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                    {shown.map((group) => {
                      const loaded = access[group.petId];
                      const petAccess = loaded === undefined || loaded === 'failed' ? consultOnly(group.petId) : loaded;
                      const viewOnly = loaded !== undefined && loaded !== 'failed' && !loaded.canLogCare;
                      const info = routines[group.petId];
                      const allDone = group.items.length > 0 && group.items.every((i) => i.state !== 'PENDING' && i.state !== 'OVERDUE');
                      const headingId = `hcare-pet-${group.petId}`;
                      return (
                        <section key={group.petId} aria-labelledby={headingId} className="grid min-w-0 content-start gap-2 border-t border-border-strong pt-3 first:border-t-0 first:pt-0">
                          <h4 id={headingId} className="break-words text-base font-semibold text-slate-900">{group.petName}</h4>
                          {viewOnly ? <p className="text-sm text-slate-800">{LEVEL_LABEL.VIEW_ONLY}</p> : null}
                          {group.items.length === 0 ? (
                            <>
                              <p className="text-sm text-slate-800">{HCARE_NONE_TODAY}</p>
                              {info === undefined || info === 'failed' ? null : <p className="break-words text-sm text-slate-800">{info.next === null ? HCARE_NO_NEXT : nextRoutineText(info.next)}</p>}
                            </>
                          ) : (
                            <>
                              {allDone ? <p className="text-sm font-semibold text-slate-900">{HCARE_ALL_DONE}</p> : null}
                              {groupByTime(group.items).map((slot) => (
                                <div key={slot.time} className="grid min-w-0 gap-2">
                                  <h5 className="text-sm font-semibold tabular-nums text-slate-900">{`${slot.time} (${TIMEZONE_INLINE})`}</h5>
                                  <ul className="grid min-w-0 gap-2">
                                    {slot.items.map((occ) => {
                                      const key = `${occ.routineId}|${occ.occurrenceTime}`;
                                      return (
                                        <OccurrenceCard
                                          key={key}
                                          occ={occ}
                                          access={petAccess}
                                          busy={props.busy}
                                          pending={props.pending}
                                          onPending={props.onPending}
                                          onLog={(o, s, note) => props.onLog(group.petId, o, s, note)}
                                          onRevert={(o, reason) => props.onRevert(group.petId, o, reason)}
                                          petId={group.petId}
                                          errorText={props.actionError !== null && props.actionError.key === key ? props.actionError.text : null}
                                        />
                                      );
                                    })}
                                  </ul>
                                </div>
                              ))}
                            </>
                          )}
                        </section>
                      );
                    })}
                  </div>
                )}
              </section>
              {groups.length > 0 ? <HistorySection groups={shown} props={props} /> : null}
            </>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Contenedor: carga, permisos perezosos, filtro y acciones. La API se memoiza (nunca `create*Api()` como valor por defecto de props). */
export function HouseholdCarePanel({ householdId, petCount, api: apiProp }: { readonly householdId: string; readonly petCount: number | null; readonly api?: CareApi }): JSX.Element {
  const api = useMemo(() => apiProp ?? createCareApi(), [apiProp]);
  const [today, setToday] = useState<CareHouseholdTodayView | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [access, setAccess] = useState<Readonly<Record<string, PetAccess | undefined>>>({});
  const [routines, setRoutines] = useState<Readonly<Record<string, RoutineInfo | undefined>>>({});
  const [pick, setPick] = useState<readonly string[] | null>(null);
  const [filterNotice, setFilterNotice] = useState<string | null>(null);
  const [histOpen, setHistOpen] = useState(false);
  const [histExpanded, setHistExpanded] = useState<readonly string[]>([]);
  const [histByPet, setHistByPet] = useState<Readonly<Record<string, PetHistory | undefined>>>({});
  const histRequested = useRef(new Set<string>());
  const loaded = useRef(false);
  const cached = useRef({ access: new Set<string>(), routines: new Set<string>() });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  /** Resuelve lo que falta por mascota: `access/me` para las que tienen pendientes; `listRoutines` para las que no. Caché por pestaña; `force` la ignora («Actualizar»). */
  const resolveExtras = useCallback(
    async (view: CareHouseholdTodayView, force: boolean): Promise<void> => {
      const needAccess = view.pets.filter((p) => p.items.length > 0 && (force || !cached.current.access.has(p.petId)));
      const needRoutines = view.pets.filter((p) => p.items.length === 0 && (force || !cached.current.routines.has(p.petId)));
      await Promise.all([
        mapLimit(needAccess, ACCESS_CONCURRENCY, async (pet) => {
          let value: PetAccess;
          try {
            value = await api.myAccess(pet.petId);
          } catch {
            value = 'failed';
          }
          cached.current.access.add(pet.petId);
          if (alive.current) setAccess((prev) => ({ ...prev, [pet.petId]: value }));
        }),
        mapLimit(needRoutines, ACCESS_CONCURRENCY, async (pet) => {
          let value: RoutineInfo;
          try {
            const list = await api.listRoutines(pet.petId);
            value = { next: nextCareOccurrence(list, browserRenewal.now()), total: list.filter((r) => r.active).length };
          } catch {
            value = 'failed';
          }
          cached.current.routines.add(pet.petId);
          if (alive.current) setRoutines((prev) => ({ ...prev, [pet.petId]: value }));
        }),
      ]);
    },
    [api],
  );

  /** Una sola llamada `householdToday`; devuelve si salió bien. Un fallo posterior a la primera carga conserva lo ya mostrado y avisa en la región de error. */
  const load = useCallback(
    async (onError: (message: string) => void, force = false): Promise<boolean> => {
      try {
        const view = await api.householdToday(householdId);
        if (!alive.current) return true;
        loaded.current = true;
        setToday(view);
        setStatus('ready');
        setLoadError(null);
        void resolveExtras(view, force);
        return true;
      } catch (e) {
        if (!alive.current) return false;
        const text = messageOf(e);
        if (loaded.current) onError(text);
        else {
          setStatus('error');
          setLoadError(text);
        }
        return false;
      }
    },
    [api, householdId, resolveExtras],
  );
  const { error, setError, notice, setNotice, busy, pending, setPending, actionError, onLog, onRevert } = useCareActions(api, (onError) => load(onError).then(() => undefined));

  const skip = petCount === 0;
  useEffect(() => {
    if (!skip) void load(setError);
  }, [skip, load, setError]);
  const refresh = (): void => {
    setError(null);
    setNotice(null);
    histRequested.current = new Set<string>();
    setHistByPet({});
    if (!loaded.current) setStatus('loading');
    void load(setError, true).then((ok) => {
      if (ok && alive.current) setNotice(HCARE_REFRESHED);
    });
  };
  // Lista cerrada del filtro: las mascotas visibles del Tipi, en el orden de los grupos. La URL (`?mascotas=`) se lee al llegar la lista y se normaliza con `replace` (EDGE-017-001).
  const petList = useMemo(() => (today === null ? [] : [...today.pets].sort((a, b) => a.petName.localeCompare(b.petName, 'es'))), [today]);
  const petIds = useMemo(() => petList.map((p) => p.petId), [petList]);
  const idsKey = petIds.join('|');
  useEffect(() => {
    if (today !== null) setPick(readPetFilter(petIds));
  }, [idsKey]);
  const selected = pick === null ? petIds : petIds.filter((id) => pick.includes(id));
  const onSelectPets = (ids: readonly string[], notice: string | null = null): void => {
    const next = petIds.filter((id) => ids.includes(id));
    const all = next.length === petIds.length;
    setPick(all ? null : next);
    writePetFilter(all ? null : next, petIds);
    const names = petList.filter((p) => next.includes(p.petId)).map((p) => p.petName);
    setFilterNotice(notice ?? (all ? HCARE_ALL_SHOWN : petFilterStatus(names, petIds.length)));
  };
  const onSeeAll = (): void => onSelectPets(petIds);

  /** Historial perezoso (AD-17-37): solo al abrir la sección, solo de las mascotas visibles que aún no se pidieron, con concurrencia acotada. `force` ignora la caché («Actualizar», «Reintentar»). */
  const loadHistory = useCallback(
    async (ids: readonly string[], force: boolean): Promise<void> => {
      if (today === null) return;
      const need = ids.filter((id) => force || !histRequested.current.has(id));
      for (const id of need) histRequested.current.add(id);
      if (need.length === 0) return;
      setHistByPet((prev) => ({ ...prev, ...Object.fromEntries(need.map((id) => [id, { status: 'loading' } as const])) }));
      await mapLimit(need, ACCESS_CONCURRENCY, async (id) => {
        let value: PetHistory;
        try {
          value = { status: 'ready', ...(await loadRoutineHistory(api, id, today.date)) };
        } catch {
          value = { status: 'failed' };
          histRequested.current.delete(id);
        }
        if (alive.current) setHistByPet((prev) => ({ ...prev, [id]: value }));
      });
    },
    [api, today],
  );
  const selectedKey = selected.join('|');
  useEffect(() => {
    if (histOpen) void loadHistory(selected, false);
  }, [histOpen, selectedKey, loadHistory]);
  const onToggleHistory = (): void => setHistOpen((open) => !open);
  const onToggleSeries = (seriesId: string): void => setHistExpanded((prev) => (prev.includes(seriesId) ? prev.filter((x) => x !== seriesId) : [...prev, seriesId]));
  const onRetryHistory = (petId: string): void => {
    void loadHistory([petId], true);
  };
  const onMoreHistory = (petId: string): void => {
    const current = histByPet[petId];
    if (today === null || current === undefined || current.status !== 'ready' || current.nextCursor === null) return;
    const before = current.cards.reduce((n, c) => n + c.entries.length, 0);
    void loadRoutineHistory(api, petId, today.date, current.nextCursor)
      .then((page) => {
        if (!alive.current) return;
        const merged = mergeHistoryPage(current, page);
        setHistByPet((prev) => ({ ...prev, [petId]: { status: 'ready', ...merged } }));
        setFilterNotice(hcareHistoryMoreLoaded(merged.cards.reduce((n, c) => n + c.entries.length, 0) - before));
      })
      .catch(() => {
        if (alive.current) setFilterNotice(hcareHistoryPetFailed(petList.find((p) => p.petId === petId)?.petName ?? ''));
      });
  };
  return (
    <HouseholdCareView
      householdId={householdId}
      petCount={petCount}
      status={status}
      today={today}
      error={error ?? loadError}
      notice={notice}
      busy={busy}
      pending={pending}
      actionError={actionError}
      access={access}
      routines={routines}
      selected={selected}
      onSelectPets={onSelectPets}
      onSeeAll={onSeeAll}
      filterNotice={filterNotice}
      history={{ open: histOpen, expanded: histExpanded, byPet: histByPet }}
      onToggleHistory={onToggleHistory}
      onToggleSeries={onToggleSeries}
      onRetryHistory={onRetryHistory}
      onMoreHistory={onMoreHistory}
      onRefresh={refresh}
      onPending={setPending}
      onLog={onLog}
      onRevert={onRevert}
    />
  );
}
