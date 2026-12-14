/**
 * Sección «Estadísticas» de /admin (024, Bloque M, T4136 parte web; REQ-EST24-001, REQ-EST24-004; prototipo APROBADO `claude/prototipos-024-bloque-m/`, valores por defecto a..i).
 * Rango Desde/Hasta con atajos 7/30/90/366 días (inicial: 30), totales por métrica en 6 grupos, detalle por día o por mes con tabla y barra decorativa (`aria-hidden`) y los estados
 * cargando, sin datos, 403 (SUPPORT), 429 y rango no válido (cliente y 422). Solo totales agregados: sin personas ni dinero (INV-024-003).
 *
 * @implements REQ-EST24-001, REQ-EST24-004, INV-024-003, NFR-024-004
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { systemClock, type Clock } from './admin-clock.ts';
import { StatusBubble } from './StatusBubble.tsx';
import { fetchUsageStats, USAGE_METRICS, type UsageMetric, type UsageStats } from './usage-stats-api.ts';
import {
  DEFAULT_RANGE_DAYS,
  DETAIL_BARS_NOTE,
  METRIC_GROUPS,
  METRIC_LABEL,
  METRIC_UNIT,
  PRESET_DAYS,
  RANGE_HINT,
  RANGE_INVALID_TITLE,
  STATS_EMPTY_TITLE,
  STATS_ERROR,
  STATS_FORBIDDEN_BODY,
  STATS_FORBIDDEN_TITLE,
  STATS_HEADING,
  STATS_INTRO,
  STATS_LOADING,
  STATS_RATE_BODY,
  STATS_RATE_TITLE,
  barPercent,
  dayCountText,
  detailCaption,
  detailTable,
  formatCount,
  formatDay,
  isEmptyStats,
  presetRange,
  rangeDays,
  totalOf,
  validateRange,
  type Granularity,
} from './usage-stats-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-white shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const PRESSED = `${BUTTON} border-midnight bg-midnight text-white hover:bg-forest`;
const CARD = 'min-w-0 max-w-full rounded-2xl border border-slate-200 bg-slate-50 p-5 [overflow-wrap:anywhere] sm:p-6';

type LoadState = { readonly kind: 'loading' } | { readonly kind: 'ready'; readonly stats: UsageStats } | { readonly kind: 'forbidden' } | { readonly kind: 'rate' } | { readonly kind: 'error' };

/** Totales por grupo (tarjetas con cifra grande y rótulo). */
export function UsageTotalsView({ stats }: { readonly stats: UsageStats }): JSX.Element {
  const n = rangeDays(stats.from, stats.to) ?? 0;
  return (
    <section aria-labelledby="stats-totals-title" className={CARD}>
      <h3 id="stats-totals-title" className="font-display text-lg text-midnight">
        Totales del rango
      </h3>
      <p className="mt-1 text-sm text-text-muted">
        Del {formatDay(stats.from)} al {formatDay(stats.to)} ({dayCountText(n)}, hora de Bogotá). Usuarios activos del día: suma de los días del rango. Usuarios activos del mes: el máximo del rango.
      </p>
      {METRIC_GROUPS.map((group) => (
        <div key={group.title} className="mt-4" data-testid={`stats-group-${group.title}`}>
          <h4 className="text-base font-semibold text-text-primary">{group.title}</h4>
          <ul className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {group.metrics.map((metric) => (
              <li key={metric} data-testid={`stats-total-${metric}`} className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                <span className="block text-3xl font-bold leading-tight tabular-nums text-midnight">{formatCount(totalOf(stats, metric))}</span>
                <span className="text-sm text-text-muted">{METRIC_LABEL[metric]}</span>
                {METRIC_UNIT[metric] === undefined ? null : <span className="block text-xs text-text-muted">{METRIC_UNIT[metric]}</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** Detalle por día o por mes: valor siempre en texto; la barra es decorativa. */
export function UsageDetailView(props: { readonly stats: UsageStats; readonly metric: UsageMetric; readonly granularity: Granularity; readonly onMetric: (m: UsageMetric) => void; readonly onGranularity: (g: Granularity) => void }): JSX.Element {
  const { stats, metric, granularity } = props;
  const table = detailTable(stats, metric, granularity);
  return (
    <section aria-labelledby="stats-detail-title" className={`mt-6 ${CARD}`}>
      <h3 id="stats-detail-title" className="font-display text-lg text-midnight">
        Detalle por día o por mes
      </h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <label htmlFor="stats-metric" className="text-sm font-semibold text-text-primary">
            Métrica
          </label>
          <select id="stats-metric" value={metric} onChange={(e) => props.onMetric(e.target.value as UsageMetric)} className="field text-base">
            {USAGE_METRICS.map((m) => (
              <option key={m} value={m}>
                {METRIC_LABEL[m]}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <label htmlFor="stats-gran" className="text-sm font-semibold text-text-primary">
            Agrupar por
          </label>
          <select id="stats-gran" value={granularity} onChange={(e) => props.onGranularity(e.target.value as Granularity)} className="field text-base">
            <option value="DAY">Día</option>
            <option value="MONTH">Mes</option>
          </select>
        </div>
      </div>
      <div role="region" aria-labelledby="stats-caption" tabIndex={0} className={`mt-3 max-h-[28rem] overflow-auto rounded-lg border border-slate-200 bg-white ${FOCUS_RING}`}>
        <table className="w-full min-w-[20rem] border-collapse text-sm" data-testid="stats-detail-table">
          <caption id="stats-caption" className="px-3 py-2 text-left font-semibold text-text-primary">
            {detailCaption(metric, granularity, table)}
          </caption>
          <thead className="bg-slate-100 text-left">
            <tr>
              <th scope="col" className="px-3 py-2">
                {granularity === 'DAY' ? 'Día' : 'Mes'}
              </th>
              <th scope="col" className="px-3 py-2 text-right">
                Total
              </th>
              <th scope="col" className="w-1/3 px-3 py-2">
                <span className="sr-only">Proporción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => (
              <tr key={row.label} className="border-t border-slate-200">
                <th scope="row" className="px-3 py-2 text-left font-normal">
                  {row.label}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{formatCount(row.value)}</td>
                <td aria-hidden="true" className="px-3 py-2">
                  <span className="block h-2.5 min-w-[2px] rounded-full bg-midnight" style={{ width: `${barPercent(row.value, table.max)}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-sm text-text-muted">{DETAIL_BARS_NOTE}</p>
    </section>
  );
}

export function UsageStatsPanel({ onSessionLost: onSessionLostProp, clock = systemClock }: { readonly onSessionLost: () => void; readonly clock?: Clock }): JSX.Element {
  const onSessionLostRef = useRef(onSessionLostProp);
  onSessionLostRef.current = onSessionLostProp;
  const initial = presetRange(clock(), DEFAULT_RANGE_DAYS);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [preset, setPreset] = useState<number | null>(DEFAULT_RANGE_DAYS);
  const [rangeError, setRangeError] = useState<string | null>(null);
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [metric, setMetric] = useState<UsageMetric>('LOGINS');
  const [granularity, setGranularity] = useState<Granularity>('DAY');
  const request = useRef(0);

  const load = useCallback(async (f: string, t: string): Promise<void> => {
    const ticket = ++request.current;
    setState({ kind: 'loading' });
    const outcome = await fetchUsageStats(f, t);
    if (ticket !== request.current) return;
    if (outcome.kind === 'SESSION_LOST') return onSessionLostRef.current();
    if (outcome.kind === 'OK') return setState({ kind: 'ready', stats: outcome.value });
    if (outcome.kind === 'FORBIDDEN') return setState({ kind: 'forbidden' });
    if (outcome.kind === 'RATE_LIMITED') return setState({ kind: 'rate' });
    if (outcome.kind === 'INVALID') {
      setRangeError(validateRange(f, t) ?? 'El servidor no aceptó el rango. Revisa las fechas.');
      return setState({ kind: 'error' });
    }
    setState({ kind: 'error' });
  }, []);

  useEffect(() => {
    void load(initial.from, initial.to);
    // Solo la carga inicial: los cambios de rango pasan por «Aplicar rango» o los atajos.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = (f: string, t: string): boolean => {
    const message = validateRange(f, t);
    setRangeError(message);
    if (message !== null) return false;
    void load(f, t);
    return true;
  };
  const onPreset = (days: number): void => {
    const next = presetRange(clock(), days);
    setFrom(next.from);
    setTo(next.to);
    setPreset(days);
    apply(next.from, next.to);
  };

  const invalid = rangeError !== null;
  return (
    <section aria-labelledby="stats-heading" className="mt-6 max-w-3xl rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8 lg:max-w-none">
      <h2 id="stats-heading" tabIndex={-1} className={`break-words font-display text-2xl text-midnight ${FOCUS_RING}`}>
        {STATS_HEADING}
      </h2>
      <p className="mt-1 text-sm text-text-muted">{STATS_INTRO}</p>

      <form
        noValidate
        data-testid="stats-range-form"
        className={`mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] ${CARD}`}
        onSubmit={(event) => {
          event.preventDefault();
          setPreset(null);
          apply(from, to);
        }}
      >
        <div className="grid gap-1">
          <label htmlFor="stats-from" className="text-sm font-semibold text-text-primary">
            Desde
          </label>
          <input id="stats-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-describedby="stats-range-hint" {...(invalid ? { 'aria-invalid': 'true' as const } : {})} className="field text-base" />
        </div>
        <div className="grid gap-1">
          <label htmlFor="stats-to" className="text-sm font-semibold text-text-primary">
            Hasta
          </label>
          <input id="stats-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-describedby="stats-range-hint" {...(invalid ? { 'aria-invalid': 'true' as const } : {})} className="field text-base" />
        </div>
        <div className="self-end">
          <button type="submit" className={PRIMARY}>
            Aplicar rango
          </button>
        </div>
        <p id="stats-range-hint" className="text-sm text-text-muted sm:col-span-2 lg:col-span-3">
          {RANGE_HINT}
        </p>
        <div role="group" aria-label="Rangos rápidos" className="flex flex-wrap gap-2 sm:col-span-2 lg:col-span-3">
          {PRESET_DAYS.map((days) => (
            <button key={days} type="button" aria-pressed={preset === days} className={`${preset === days ? PRESSED : OUTLINE} sm:w-auto`} onClick={() => onPreset(days)}>
              {days} días
            </button>
          ))}
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          {rangeError === null ? null : (
            <StatusBubble variant="error">
              <strong>{RANGE_INVALID_TITLE}</strong> {rangeError}
            </StatusBubble>
          )}
        </div>
      </form>

      <div className="mt-4" aria-live="polite" aria-busy={state.kind === 'loading' ? 'true' : undefined}>
        {state.kind === 'loading' ? (
          <p className="text-base text-text-primary">
            {STATS_LOADING}
          </p>
        ) : null}
        {state.kind === 'forbidden' ? (
          <div data-testid="stats-forbidden">
            <StatusBubble variant="error">
              <strong>{STATS_FORBIDDEN_TITLE}</strong> {STATS_FORBIDDEN_BODY}
            </StatusBubble>
          </div>
        ) : null}
        {state.kind === 'rate' ? (
          <div className="grid gap-3" data-testid="stats-rate">
            <StatusBubble variant="warning">
              <strong>{STATS_RATE_TITLE}</strong> {STATS_RATE_BODY}
            </StatusBubble>
            <div>
              <button type="button" className={PRIMARY} onClick={() => apply(from, to)}>
                Reintentar
              </button>
            </div>
          </div>
        ) : null}
        {state.kind === 'error' && !invalid ? (
          <div className="grid gap-3">
            <StatusBubble variant="error">{STATS_ERROR}</StatusBubble>
            <div>
              <button type="button" className={OUTLINE} onClick={() => apply(from, to)}>
                Reintentar
              </button>
            </div>
          </div>
        ) : null}
        {state.kind === 'ready' ? (
          <>
            {isEmptyStats(state.stats) ? (
              <div className="mb-4 rounded-2xl border border-slate-200 bg-white p-6 text-center" data-testid="stats-empty">
                <h3 className="font-display text-lg text-midnight">{STATS_EMPTY_TITLE}</h3>
                <p className="mt-1 text-sm text-text-muted">
                  No hay registros entre {formatDay(state.stats.from)} y {formatDay(state.stats.to)}. Prueba con un rango más amplio. Los datos se conservan 24 meses.
                </p>
              </div>
            ) : null}
            <UsageTotalsView stats={state.stats} />
            <UsageDetailView stats={state.stats} metric={metric} granularity={granularity} onMetric={setMetric} onGranularity={setGranularity} />
          </>
        ) : null}
      </div>
    </section>
  );
}
