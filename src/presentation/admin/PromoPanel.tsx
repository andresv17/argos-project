/**
 * Sección «Visitas y QR» de /admin (015, Bloque G, T2095, REQ-PUB15-004; diseño de `/sati`: `.specify/memory/audits/sati-015-bloqueG-2026-11-29.md` §3-§4). La ven los tres roles.
 * Visitas por fuente (Hoy, 7 días y 400 días, sin umbral: VR-4) en una sola estructura `<ul>`/`<dl>` (tarjetas a 320 px, rejilla desde 1024 px) y generador de QR con selector alimentado por la lista blanca vigente
 * (incluidas las fuentes con 0 visitas). Vista previa, descarga SVG y PNG por `data:` URI (nunca `blob:`) e impresión A6 con CSS propio; el QR solo contiene `?src=`.
 *
 * @implements REQ-PUB15-004, INV-PUB15-001, NFR-015-004
 */
import { AdminIcon } from './admin-icons.tsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { systemClock, type Clock } from './admin-clock.ts';
import { canSeeParameters, type SelfView } from './administrators-view.ts';
import { fetchParameters } from './parameters-api.ts';
import { createPromoQr, fetchVisits, type PromoQr } from './promo-api.ts';
import {
  PRINT_CAPTION,
  PRINT_NAME,
  PROMO_HEADING,
  PROMO_INTRO,
  QR_DOWNLOAD_FAILED,
  QR_DOWNLOAD_READY,
  QR_FAILED,
  QR_INVALID,
  QR_NO_SOURCES,
  QR_NO_SOURCES_SUPPORT,
  QR_PRINTING,
  QR_SIZE_NOTE,
  QR_URL_LABEL,
  VISITS_EMPTY,
  VISITS_ERROR,
  VISITS_FORBIDDEN,
  VISITS_LOADING,
  VISITS_REFRESHED,
  allZero,
  downloadDataUri,
  formatVisits,
  mergeVisits,
  parseSourceList,
  qrFileName,
  qrSources,
  sourceLabel,
  svgDataUri,
  svgToPngDataUrl,
  visitRanges,
  type SourceTotals,
} from './promo-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-full border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const CARD = 'min-w-0 max-w-full rounded-2xl border border-slate-200 bg-slate-50 p-5 [overflow-wrap:anywhere] sm:p-6';
const FIELD = `min-h-12 w-full rounded-lg border border-slate-500 bg-white px-3 text-base text-text-primary sm:max-w-xs ${FOCUS_RING}`;

type LoadState = 'loading' | 'ready' | 'error' | 'forbidden';

/** Tabla de visitas: una estructura (`ul` de `dl`); tarjeta por fuente a 320 px y rejilla de 4 columnas desde 1024 px con fila de encabezados. */
export function VisitsList({ rows }: { readonly rows: readonly SourceTotals[] }): JSX.Element {
  return (
    <div data-testid="promo-visits" className="lg:overflow-hidden lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white">
      <div aria-hidden="true" className="hidden grid-cols-[minmax(0,1fr)_6rem_6rem_6rem] gap-x-4 border-b border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-text-muted lg:grid">
        <span>Fuente</span>
        <span className="text-right">Hoy</span>
        <span className="text-right">7 días</span>
        <span className="text-right">400 días</span>
      </div>
      <ul className="mt-2 grid gap-3 lg:mt-0 lg:gap-0">
        {rows.map((row) => (
          <li key={row.src} data-testid={`promo-row-${row.src}`} className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere] lg:grid lg:grid-cols-[minmax(0,1fr)_6rem_6rem_6rem] lg:gap-x-4 lg:rounded-none lg:border-0 lg:border-b lg:border-slate-200 lg:hover:bg-slate-50">
            <p className="break-words text-base font-semibold text-text-primary">{sourceLabel(row.src)}</p>
            <dl className="mt-2 grid gap-1 text-sm text-text-primary lg:mt-0 lg:contents">
              {(
                [
                  ['Hoy', row.today],
                  ['7 días', row.week],
                  ['400 días', row.retention],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 lg:block lg:text-right">
                  <dt className="text-text-muted lg:sr-only">{label}</dt>
                  <dd className="tabular-nums">{formatVisits(value)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Hoja A6 montada en una raíz propia, hija directa de `document.body` (hermana de la app): solo marca, QR y leyenda; no pinta la fuente. */
function PrintSheet({ qrSrc }: { readonly qrSrc: string }): JSX.Element {
  return (
    <div className="promo-a6" data-testid="promo-a6" lang="es">
      <h2 className="promo-a6__name">{PRINT_NAME}</h2>
      <img className="promo-a6__code" src={qrSrc} alt="Código QR de Tipi" />
      <p className="promo-a6__caption">{PRINT_CAPTION}</p>
    </div>
  );
}

function printSheet(qrSrc: string): void {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  root.render(<PrintSheet qrSrc={qrSrc} />);
  document.body.classList.add('printing-promo');
  const done = (): void => {
    document.body.classList.remove('printing-promo');
    window.removeEventListener('afterprint', done);
    root.unmount();
    host.remove();
  };
  window.addEventListener('afterprint', done);
  // La raíz se pinta de forma asíncrona: se espera un fotograma antes de abrir el diálogo de impresión.
  window.requestAnimationFrame(() => window.print());
}

export interface QrGeneratorProps {
  readonly sources: readonly string[];
  readonly canEditParameters: boolean;
  readonly source: string;
  readonly busy: boolean;
  readonly result: { readonly src: string; readonly qr: PromoQr; readonly dataUri: string } | null;
  readonly error: string | null;
  readonly status: string;
  readonly onSource: (value: string) => void;
  readonly onGenerate: () => void;
  readonly onDownloadSvg: () => void;
  readonly onDownloadPng: () => void;
  readonly onPrint: () => void;
  readonly resultRef?: React.RefObject<HTMLHeadingElement>;
}

/** Vista pura del generador (sin efectos). */
export function QrGeneratorView(props: QrGeneratorProps): JSX.Element {
  const { sources, result } = props;
  return (
    <div data-testid="promo-qr" className={`mt-6 ${CARD}`}>
      <h3 className="break-words font-display text-lg text-midnight">Generar QR promocional</h3>
      {sources.length === 0 ? (
        <p className="mt-2 text-sm text-text-muted">{props.canEditParameters ? QR_NO_SOURCES : QR_NO_SOURCES_SUPPORT}</p>
      ) : (
        <form
          className="mt-3 grid gap-2"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            props.onGenerate();
          }}
        >
          <label htmlFor="promo-source" className="text-sm font-semibold text-text-primary">
            Fuente
          </label>
          <select id="promo-source" value={props.source} onChange={(event) => props.onSource(event.target.value)} className={FIELD}>
            {sources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
          <div>
            <button type="submit" aria-disabled={props.busy ? 'true' : undefined} className={`${PRIMARY} gap-2 ${props.busy ? 'opacity-70' : ''}`}>
              <AdminIcon name="qr" className="h-4 w-4" />
              {props.busy ? 'Generando…' : 'Generar QR'}
            </button>
          </div>
        </form>
      )}
      <div role="status" className="mt-3 text-sm font-medium text-text-primary">
        {props.status}
      </div>
      {props.error !== null ? (
        <p role="alert" className="mt-3 text-sm font-medium text-danger">
          {props.error}
        </p>
      ) : null}
      {result !== null ? (
        <div data-testid="promo-qr-result" className="mt-4 grid gap-3 border-t border-slate-200 pt-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-8">
          <h4 ref={props.resultRef} tabIndex={-1} className={`break-words text-base font-semibold text-text-primary ${FOCUS_RING}`}>
            QR de {result.src}
          </h4>
          <img src={result.dataUri} alt={`Código QR de la fuente ${result.src}`} className="h-48 w-48 rounded-xl border border-slate-300 bg-white p-4 lg:order-last lg:row-span-4 lg:row-start-1 lg:col-start-2 lg:h-60 lg:w-60" style={{ imageRendering: 'pixelated' }} />
          <div>
            <p className="text-sm font-semibold text-text-primary">{QR_URL_LABEL}</p>
            <p data-testid="promo-qr-url" className="mt-1 break-all rounded-lg border border-slate-200 bg-white p-3 font-mono text-sm text-midnight">
              {result.qr.url}
            </p>
          </div>
          <p className="text-sm text-text-muted">{QR_SIZE_NOTE}</p>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <button type="button" className={OUTLINE} onClick={props.onDownloadSvg}>
              Descargar SVG
            </button>
            <button type="button" className={OUTLINE} onClick={props.onDownloadPng}>
              Descargar PNG
            </button>
            <button type="button" className={`${OUTLINE} gap-2`} onClick={props.onPrint}>
              <AdminIcon name="printer" className="h-4 w-4" />
              Imprimir hoja
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PromoPanel({ self, onSessionLost: onSessionLostProp, clock = systemClock }: { readonly self: SelfView | null; readonly onSessionLost: () => void; readonly clock?: Clock }): JSX.Element {
  const onSessionLostRef = useRef(onSessionLostProp);
  onSessionLostRef.current = onSessionLostProp;
  const canEditParameters = canSeeParameters(self);
  const [state, setState] = useState<LoadState>('loading');
  const [rows, setRows] = useState<readonly SourceTotals[]>([]);
  const [whitelist, setWhitelist] = useState<readonly string[] | null>(null);
  const [refreshed, setRefreshed] = useState(false);
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<QrGeneratorProps['result']>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const resultRef = useRef<HTMLHeadingElement>(null);
  const focusResult = useRef(false);

  const load = useCallback(
    async (announce: boolean): Promise<void> => {
      if (!announce) setState('loading');
      setRefreshed(false);
      const ranges = visitRanges(clock());
      const [today, week, retention, params] = await Promise.all([
        fetchVisits(ranges.today.from, ranges.today.to),
        fetchVisits(ranges.week.from, ranges.week.to),
        fetchVisits(ranges.retention.from, ranges.retention.to),
        canEditParameters ? fetchParameters() : Promise.resolve(null),
      ]);
      const outcomes = [today, week, retention];
      if (outcomes.some((o) => o.kind === 'SESSION_LOST')) return onSessionLostRef.current();
      if (outcomes.some((o) => o.kind === 'FORBIDDEN')) return setState('forbidden');
      if (today.kind !== 'OK' || week.kind !== 'OK' || retention.kind !== 'OK') return setState('error');
      setRows(mergeVisits(today.value, week.value, retention.value));
      if (params !== null && params.kind === 'OK') {
        const configured = params.value.find((p) => p.key === 'public.promo_sources');
        setWhitelist(configured === undefined ? null : parseSourceList(configured.value));
      }
      setState('ready');
      if (announce) setRefreshed(true);
    },
    [clock, canEditParameters],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const sources = qrSources(whitelist, rows);
  // Mantiene una fuente válida seleccionada cuando cambia la lista.
  useEffect(() => {
    if (sources.length > 0 && !sources.includes(source)) setSource(sources[0] ?? '');
  }, [sources, source]);

  useEffect(() => {
    if (result !== null && focusResult.current) {
      focusResult.current = false;
      resultRef.current?.focus();
    }
  }, [result]);

  const generate = async (): Promise<void> => {
    if (busy || source === '') return;
    setBusy(true);
    setError(null);
    setStatus('');
    const outcome = await createPromoQr(source);
    setBusy(false);
    if (outcome.kind === 'SESSION_LOST') return onSessionLostRef.current();
    if (outcome.kind !== 'OK') {
      setResult(null);
      setError(outcome.kind === 'INVALID' ? QR_INVALID : QR_FAILED);
      return;
    }
    const dataUri = svgDataUri(outcome.value.qrSvg);
    if (dataUri === null) {
      setResult(null);
      setError(QR_FAILED);
      return;
    }
    focusResult.current = true;
    setResult({ src: source, qr: outcome.value, dataUri });
    setStatus(`QR de ${source} generado.`);
  };

  const changeSource = (value: string): void => {
    // Cambiar la fuente destruye la vista previa anterior (sin estado persistente en el navegador).
    setSource(value);
    setResult(null);
    setError(null);
    setStatus('');
  };

  const downloadSvg = (): void => {
    if (result === null || result.dataUri === '') return;
    downloadDataUri(result.dataUri, qrFileName(result.src, 'svg'));
    setStatus(QR_DOWNLOAD_READY);
  };
  const downloadPng = (): void => {
    if (result === null) return;
    const png = svgToPngDataUrl(result.qr.qrSvg);
    if (png === null) return setStatus(QR_DOWNLOAD_FAILED);
    downloadDataUri(png, qrFileName(result.src, 'png'));
    setStatus(QR_DOWNLOAD_READY);
  };
  const print = (): void => {
    if (result === null) return;
    setStatus(QR_PRINTING);
    printSheet(result.dataUri);
  };

  return (
    <section aria-labelledby="promo-heading" className="mt-6 max-w-3xl rounded-3xl border border-hairline bg-white p-6 shadow-sm md:p-8 lg:max-w-none">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="promo-heading" tabIndex={-1} className="break-words font-display text-2xl text-midnight focus:outline-none">
          {PROMO_HEADING}
        </h2>
        {state === 'ready' ? (
          <button type="button" className={`${OUTLINE} gap-2`} onClick={() => void load(true)}>
            <AdminIcon name="refresh" className="h-4 w-4" />
            Actualizar
          </button>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-text-muted">{PROMO_INTRO}</p>

      <div className="mt-4" aria-busy={state === 'loading' ? 'true' : undefined}>
        {state === 'loading' ? (
          <p role="status" className="text-base text-text-primary">
            {VISITS_LOADING}
          </p>
        ) : null}
        {state === 'forbidden' ? <p className="text-sm font-medium text-danger">{VISITS_FORBIDDEN}</p> : null}
        {state === 'error' ? (
          <div role="alert" className="grid gap-3">
            <p className="text-sm font-medium text-danger">{VISITS_ERROR}</p>
            <button type="button" className={OUTLINE} onClick={() => void load(false)}>
              Reintentar
            </button>
          </div>
        ) : null}
        {state === 'ready' ? (
          <>
            {allZero(rows) ? <p className="text-base text-text-primary">{VISITS_EMPTY}</p> : null}
            {rows.length > 0 ? <VisitsList rows={rows} /> : null}
          </>
        ) : null}
        <div role="status" className="mt-2 text-sm font-medium text-text-primary">
          {refreshed ? VISITS_REFRESHED : ''}
        </div>
      </div>

      {state === 'ready' ? (
        <QrGeneratorView
          sources={sources}
          canEditParameters={canEditParameters}
          source={source}
          busy={busy}
          result={result}
          error={error}
          status={status}
          onSource={changeSource}
          onGenerate={() => void generate()}
          onDownloadSvg={downloadSvg}
          onDownloadPng={downloadPng}
          onPrint={print}
          resultRef={resultRef}
        />
      ) : null}
    </section>
  );
}
