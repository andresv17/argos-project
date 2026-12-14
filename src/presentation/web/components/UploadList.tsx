/**
 * Lista de subida del cargador múltiple del álbum (Feature 017, T2353; REQ-MED17-002, EDGE-017-003, SC-017-007; diseño `claude/sati-017-T2350-2026-12-01.md` §3.1, §3.2, §3.7 y §3.8): una fila por foto con
 * su estado en TEXTO y con un ícono distinto (nunca solo color), `<progress>` determinado por fotos procesadas, EXACTAMENTE un `role="status"` (el resumen) y ningún `role="alert"` por fila (los errores
 * por fila son texto estático, para no producir una ráfaga de anuncios). Presentacional: la cola vive en `upload-queue.ts` y el contenedor es `PhotoAlbum`.
 *
 * @implements REQ-MED17-002, EDGE-017-003, SC-017-007
 */
import type { Ref } from 'react';
import { formatBytes } from '../media-view.ts';
import { UPLOAD_COPY, type UploadRow, type UploadRowStatus } from '../upload-queue.ts';

export interface UploadListViewProps {
  readonly idPrefix: string;
  /** Nivel del encabezado «Subida de fotos»: uno por debajo del álbum (2 si el álbum es h1; 5 si es h4). */
  readonly headingLevel: 2 | 3 | 5;
  readonly rows: readonly UploadRow[];
  readonly summary: string;
  readonly progress: { readonly processed: number; readonly total: number };
  /** Con 2 o más reintentables (la cola lo decide). */
  readonly canRetryAll: boolean;
  /** Terminó la corrida: aparece «Terminar». */
  readonly finished: boolean;
  /** Antes de «Subir»: las fotos en espera se pueden quitar de la tanda. */
  readonly canRemoveQueued?: boolean;
  readonly onRetry: (id: string) => void;
  readonly onRetryFailed: () => void;
  readonly onRemove: (id: string) => void;
  readonly onFinish: () => void;
  /** Para llevar el foco al encabezado al pulsar «Subir» (2.4.3). */
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

const BUTTON = 'min-h-12 min-w-12 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-admin-meadow focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

/** Ícono distinto por estado (decorativo: el texto ya informa). Girar solo bajo `motion-safe:`. */
function StatusIcon({ status }: { readonly status: UploadRowStatus }): JSX.Element {
  const common = { 'aria-hidden': true as const, viewBox: '0 0 24 24', width: 16, height: 16, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: 'shrink-0' };
  if (status === 'DONE') return <svg {...common}><path d="M5 12l5 5 9-10" /></svg>;
  if (status === 'FAILED') return <svg {...common}><path d="M6 6l12 12M18 6L6 18" /></svg>;
  if (status === 'SKIPPED') return <svg {...common}><path d="M12 4l9 16H3z" /><path d="M12 10v4M12 17.5v.01" /></svg>;
  if (status === 'UPLOADING') return <svg {...common} className="shrink-0 motion-safe:animate-pulse"><path d="M12 19V6M6 12l6-6 6 6" /></svg>;
  if (status === 'PREPARING') return <svg {...common} className="shrink-0 motion-safe:animate-spin"><path d="M21 12a9 9 0 11-3-6.7" /></svg>;
  return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
}

/** Texto del estado de una fila: el detalle de §3.6 si lo hay y, si no, el nombre del estado. */
export function uploadRowText(row: UploadRow): string {
  if (row.detail !== null) return row.detail;
  if (row.status === 'PREPARING') return UPLOAD_COPY.preparing;
  if (row.status === 'UPLOADING') return UPLOAD_COPY.running;
  if (row.status === 'DONE') return UPLOAD_COPY.done;
  return UPLOAD_COPY.queued;
}

export function UploadListView({ idPrefix, headingLevel, rows, summary, progress, canRetryAll, finished, canRemoveQueued = false, onRetry, onRetryFailed, onRemove, onFinish, headingRef }: UploadListViewProps): JSX.Element {
  const Heading = `h${headingLevel}` as 'h2' | 'h3' | 'h5';
  const titleId = `${idPrefix}-up-title`;
  const statusId = `${idPrefix}-up-status`;
  const retryable = rows.filter((r) => r.retryable && (r.status === 'FAILED' || r.status === 'SKIPPED'));
  return (
    <section aria-labelledby={titleId} className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <Heading id={titleId} ref={headingRef} tabIndex={-1} className="text-base font-semibold text-slate-900 focus:outline-none">
        {UPLOAD_COPY.title}
      </Heading>
      <progress max={Math.max(progress.total, 1)} value={progress.processed} aria-labelledby={statusId} className="h-3 w-full max-w-md overflow-hidden rounded-full accent-forest [&::-moz-progress-bar]:bg-forest [&::-webkit-progress-bar]:rounded-full [&::-webkit-progress-bar]:bg-midnight/10 [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-forest" />
      <p id={statusId} role="status" className="break-words text-sm text-slate-900">
        {summary}
      </p>
      <ul aria-label={UPLOAD_COPY.listLabel} className="grid min-w-0 gap-2">
        {rows.map((row) => {
          const failed = row.status === 'FAILED' || row.status === 'SKIPPED';
          const canRetry = row.retryable && failed;
          const canRemove = failed || (row.status === 'QUEUED' && canRemoveQueued);
          return (
            <li
              key={row.id}
              id={`${idPrefix}-up-row-${row.id}`}
              tabIndex={-1}
              className={`grid min-w-0 gap-2 rounded-xl border px-3 py-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start ${failed ? 'border-danger bg-red-50' : 'border-slate-200 bg-white'}`}
            >
              <div className="grid min-w-0 gap-1">
                <p className="break-words text-sm font-semibold text-slate-900">
                  {row.name}
                  <span className="ml-2 font-normal text-slate-700">{formatBytes(row.sizeBytes)}</span>
                </p>
                <p className={`flex min-w-0 items-start gap-2 break-words text-sm ${failed ? 'text-red-900' : 'text-slate-800'}`}>
                  <StatusIcon status={row.status} />
                  <span className="min-w-0">{uploadRowText(row)}</span>
                </p>
              </div>
              {canRetry || canRemove ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-none sm:grid-flow-col">
                  {canRetry ? (
                    <button type="button" aria-label={`${UPLOAD_COPY.retry} ${row.name}`} onClick={() => onRetry(row.id)} className={BUTTON}>
                      {UPLOAD_COPY.retry}
                    </button>
                  ) : null}
                  {canRemove ? (
                    <button type="button" aria-label={`${UPLOAD_COPY.remove} ${row.name}`} onClick={() => onRemove(row.id)} className={BUTTON}>
                      {UPLOAD_COPY.remove}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {canRetryAll ? (
        <button type="button" onClick={onRetryFailed} className={`${BUTTON} w-full sm:w-auto sm:justify-self-start`}>
          {`Reintentar las que fallaron (${retryable.length})`}
        </button>
      ) : null}
      {finished ? (
        <button type="button" onClick={onFinish} className={`${BUTTON} w-full sm:w-auto sm:justify-self-start`}>
          {UPLOAD_COPY.finish}
        </button>
      ) : null}
    </section>
  );
}
