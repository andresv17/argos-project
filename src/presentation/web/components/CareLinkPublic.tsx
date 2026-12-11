/**
 * Vistas de la pantalla PÚBLICA del enlace temporal `/c/#token` (Feature 015, Bloque E, GH #90, T2058; acta /sati 3370ae2 §1, D1A, D5A, D6A, MAG-E-03, MAG-E-09). Presentación pura exportada para
 * probarla sin DOM: estados de la página, lista de tarjetas de hoy y diálogo de deshacer una toma de medicación. Todo texto del enlace (nombre de la mascota, etiqueta, títulos, instrucciones)
 * se pinta como texto de React (escapado); sin `innerHTML`, sin enlaces salientes y sin navegación. Botones de 48 px, foco visible y nombres accesibles que empiezan por el texto visible.
 *
 * @implements REQ-PUB19-001, REQ-ENL15-002, REQ-ENL15-003, REQ-ENL15-007, INV-ENL15-001, INV-ENL15-009, INV-ENL15-010, MAG-E-03, MAG-E-09, NFR-015-001
 */
import type { ReactNode } from 'react';
import * as t from '../care-link-public-view.ts';
import type { PublicCard } from '../care-link-public-view.ts';
import type { CareLinkPublicView } from '../care-link-public-api.ts';
import { Button } from './Field.tsx';
import { Icon } from './icons.tsx';
import { PublicHeader } from './PublicHeader.tsx';
import { ModalShell } from './CareLinksPanel.tsx';
import { CarePhotoFailure, CarePhotoPicker } from './CarePhoto.tsx';
import { CARE_PHOTO_RETENTION_LINK, CARE_PHOTO_TEXTS } from '../care-photo-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const domId = (key: string): string => key.replace(/[^0-9a-zA-Z]/g, '');
export const publicCardId = (key: string): string => `pub-card-${domId(key)}`;
export const publicUndoId = (key: string): string => `pub-undo-${domId(key)}`;
export const PUBLIC_HEADING_ID = 'pub-heading';
export const PUBLIC_TODAY_ID = 'pub-today';

/** Marco común: sin navegación ni enlaces, `lang="es"` y gutter de 16 px (320 px sin desborde horizontal). */
function Frame({ children }: { readonly children: ReactNode }): JSX.Element {
  return (
    <div lang="es" className="min-h-screen bg-admin-cream text-slate-900">
      <PublicHeader width="max-w-2xl" />
      {children}
    </div>
  );
}

export type StatusScreenKind = 'OPENING' | 'MISSING' | 'INACTIVE' | 'RATE_LIMITED' | 'ERROR';

/** Pantallas sin datos de la mascota. `INACTIVE` es UNA sola para cualquier 404 (D1A): ni título, ni color ni icono distinguen el motivo. */
export function StatusScreen({ kind, lostWork = false, retryReady = true, onRetry }: { readonly kind: StatusScreenKind; readonly lostWork?: boolean; readonly retryReady?: boolean; readonly onRetry?: () => void }): JSX.Element {
  const retry =
    onRetry === undefined ? null : (
      <button
        id="pub-retry"
        type="button"
        aria-disabled={!retryReady}
        onClick={() => {
          if (retryReady) onRetry();
        }}
        className={`min-h-12 w-fit rounded-full bg-midnight px-5 text-sm font-semibold text-white hover:bg-forest aria-disabled:opacity-60 ${FOCUS_RING}`}
      >
        {t.PUBLIC_RETRY}
      </button>
    );
  return (
    <Frame>
      <main className="mx-auto grid w-full max-w-2xl gap-3 px-4 py-6">
        {kind === 'OPENING' ? (
          <>
            <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t.PUBLIC_OPENING_TITLE}</h1>
            <div role="status" aria-live="polite"><p className="text-slate-800">{t.PUBLIC_OPENING_STATUS}</p></div>
          </>
        ) : kind === 'MISSING' ? (
          <>
            <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t.PUBLIC_MISSING_TITLE}</h1>
            <p className="text-slate-800">{t.PUBLIC_MISSING_BODY}</p>
          </>
        ) : kind === 'INACTIVE' ? (
          <>
            <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t.PUBLIC_INACTIVE_TITLE}</h1>
            <div role="status" aria-live="polite">
              <p className="text-slate-800">{t.PUBLIC_INACTIVE_BODY}</p>
              {lostWork ? <p className="mt-2 text-slate-800">{t.PUBLIC_LOST_WORK}</p> : null}
            </div>
          </>
        ) : kind === 'RATE_LIMITED' ? (
          <>
            <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t.PUBLIC_RATE_TITLE}</h1>
            <div role="alert"><p className="text-slate-800">{t.PUBLIC_RATE_BODY}</p></div>
            {retry}
          </>
        ) : (
          <>
            <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className="text-xl font-semibold focus:outline-none">{t.PUBLIC_TITLE_INITIAL}</h1>
            <div role="alert"><p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{t.PUBLIC_NETWORK_ERROR}</p></div>
            {retry}
          </>
        )}
      </main>
    </Frame>
  );
}

/** Foto opcional de una tarjeta del enlace (023, Bloque I, T3696): archivo elegido y, si el registro funciono y la foto fallo, sus tres salidas. Ausente = sin foto, flujo de siempre. */
export interface PublicCardPhoto {
  readonly file: File | null;
  readonly onFile: (file: File | null) => void;
  readonly failure: { readonly text: string } | null;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onSkip: () => void;
  readonly onCancel: () => void;
}

/** Una tarjeta de ocurrencia (acta §1.3). Cada estado dice su texto: nunca solo color. */
export function PublicOccurrenceCard({ card, label, busy, error, onMark, onUndo, photo }: {
  readonly card: PublicCard;
  readonly label: string;
  readonly busy: boolean;
  readonly error: string | null;
  readonly onMark: (card: PublicCard) => void;
  readonly onUndo: (card: PublicCard) => void;
  readonly photo?: PublicCardPhoto | undefined;
}): JSX.Element {
  const medication = card.kind === 'MEDICATION';
  const warnId = `pub-warn-${domId(card.key)}`;
  const headId = `pub-head-${domId(card.key)}`;
  const own = t.cardIsOwn(card, label);
  return (
    <li>
      <article aria-labelledby={headId} className={`flex min-w-0 items-start gap-4 rounded-2xl border p-4 ${card.status === 'DONE' ? 'border-green-200 bg-green-50' : 'border-slate-100 bg-slate-50'}`}>
        {/* Draft 9: icono en círculo (píldora azul para medicación; verde con visto si ya se hizo). Decorativo: el estado siempre va en texto. */}
        <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${card.status === 'DONE' ? 'bg-green-100 text-green-700' : medication ? 'bg-blue-100 text-blue-700' : 'bg-slate-200 text-slate-700'}`}>
          <Icon name={medication ? 'pill' : 'calendar'} className="h-5 w-5" />
        </span>
        <div className="grid min-w-0 flex-1 gap-2">
        <h3 id={publicCardId(card.key)} tabIndex={-1} className={`break-words text-base font-semibold text-slate-900 ${FOCUS_RING}`}>
          <span id={headId}>{`${card.time} · ${card.title}`}</span>
        </h3>
        <dl className="grid gap-1 text-sm text-slate-800">
          <div className="flex flex-wrap gap-x-2"><dt className="font-semibold">Clase:</dt><dd>{t.kindLabel(card.kind)}</dd></div>
          {card.dose === null ? null : <div className="flex flex-wrap gap-x-2"><dt className="font-semibold">Dosis:</dt><dd>{card.dose}</dd></div>}
          {card.instructions === null ? null : <div className="flex flex-wrap gap-x-2"><dt className="font-semibold">Instrucciones:</dt><dd className="min-w-0 whitespace-pre-line break-words">{card.instructions}</dd></div>}
        </dl>
        <p className="w-fit rounded-full border border-slate-700 px-3 py-1 text-sm font-semibold text-slate-900">{`Estado: ${t.PUBLIC_BADGE[card.status]}`}</p>
        {card.status === 'DONE' ? <p className="text-sm text-slate-800">{t.cardDoneText(card, label)}</p> : null}
        {t.cardShowsMedOverdue(card) ? <p className="text-sm font-semibold text-slate-900">{t.PUBLIC_MED_OVERDUE}</p> : null}
        {photo !== undefined && t.cardCanMark(card) ? <CarePhotoPicker idPrefix={`pub-${domId(card.key)}`} file={photo.file} onFile={photo.onFile} disabled={busy} retention={CARE_PHOTO_RETENTION_LINK} /> : null}
        {photo?.failure != null && card.status === 'DONE' ? (
          <CarePhotoFailure idPrefix={`pub-${domId(card.key)}`} text={photo.failure.text} busy={photo.busy || busy} canCancel={!medication && own && card.canRevert} onRetry={photo.onRetry} onSkip={photo.onSkip} onCancel={photo.onCancel} />
        ) : null}
        {t.cardCanMark(card) ? (
          <div className="grid gap-2 sm:flex-row sm:items-center sm:justify-between sm:flex">
            {medication ? <p id={warnId} className="text-sm font-semibold text-slate-900">{t.PUBLIC_DOUBLE_DOSE}</p> : null}
            <div className="grid sm:flex sm:ml-auto">
              <Button id={`pub-mark-${domId(card.key)}`} ariaLabel={t.markLabel(card.title, card.time)} {...(medication ? { describedBy: warnId } : {})} onClick={() => { if (!busy) onMark(card); }}>
                {photo?.file == null ? t.PUBLIC_MARK : CARE_PHOTO_TEXTS.markWithPhotoFem}
              </Button>
            </div>
          </div>
        ) : null}
        {own && card.canRevert && card.entryId !== null ? (
          <div className="grid sm:flex">
            <Button id={publicUndoId(card.key)} variant="secondary" ariaLabel={t.undoLabel(card.title, card.time)} onClick={() => { if (!busy) onUndo(card); }}>
              {t.PUBLIC_UNDO}
            </Button>
          </div>
        ) : null}
        {error === null ? null : <div role="alert"><p className="rounded-xl border border-danger bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p></div>}
        </div>
        {card.status === 'DONE' ? <Icon name="check-circle" className="h-6 w-6 shrink-0 self-center text-green-700" /> : null}
      </article>
    </li>
  );
}

/** Barra de avance del draft 9: porcentaje de las tarjetas de hoy ya hechas (se calcula de las mismas tarjetas, sin datos nuevos). */
function CompletionBar({ cards }: { readonly cards: readonly PublicCard[] }): JSX.Element {
  const percent = Math.round((cards.filter((card) => card.status === 'DONE').length / cards.length) * 100);
  return (
    <div className="pt-2" data-testid="care-progress">
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        <div className="h-full bg-midnight" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-right text-[10px] font-bold text-slate-600">{`${percent}% completado`}</p>
    </div>
  );
}

/** Vista válida (acta §1.1): nombre de la mascota, etiqueta y vencimiento, alcance, «Hoy», próxima y pie. Sin alergias ni historial; el servidor no los envía. */
export function PublicReady({ view, cards, nowMs, busyKey, cardErrors, notice, onMark, onUndo, photoFor }: {
  readonly view: CareLinkPublicView;
  readonly cards: readonly PublicCard[];
  readonly nowMs: number;
  readonly busyKey: string | null;
  readonly cardErrors: Readonly<Record<string, string>>;
  readonly notice: string | null;
  readonly onMark: (card: PublicCard) => void;
  readonly onUndo: (card: PublicCard) => void;
  /** 023 Bloque I: foto opcional por tarjeta; ausente = sin foto. */
  readonly photoFor?: ((card: PublicCard) => PublicCardPhoto | undefined) | undefined;
}): JSX.Element {
  return (
    <Frame>
      <main className="mx-auto w-full max-w-2xl px-4 py-4">
       <div className="overflow-hidden rounded-[32px] bg-white shadow-xl">
        <div className="flex items-center justify-between gap-4 bg-midnight p-6 text-white">
        <div className="grid min-w-0 gap-1">
          <span className="text-[10px] font-bold text-white/70">Rutina para hoy</span>
          <h1 id={PUBLIC_HEADING_ID} tabIndex={-1} className={`break-words font-display text-3xl ${FOCUS_RING}`}>{t.publicTitle(view.petName)}</h1>
          <p className="break-words text-sm text-white/80">{t.publicContextLine(view.label, view.expiresAt)}</p>
          <p className="text-sm text-white/80">{t.PUBLIC_SCOPE}</p>
        </div>
          <Icon name="calendar" className="h-6 w-6 shrink-0 text-white/80" />
        </div>
        <div className="grid gap-4 p-6">
        <div role="status" aria-live="polite">{notice === null ? null : <p className="rounded-2xl border border-forest/20 bg-lime/30 px-4 py-3 text-sm font-semibold text-forest">{notice}</p>}</div>
        <section aria-labelledby={PUBLIC_TODAY_ID} className="grid gap-3">
          <h2 id={PUBLIC_TODAY_ID} tabIndex={-1} className={`text-lg font-semibold ${FOCUS_RING}`}>{t.publicTodayHeading(nowMs)}</h2>
          {view.routines.length === 0 ? (
            <p className="text-slate-800">{t.PUBLIC_NO_ROUTINES}</p>
          ) : cards.length === 0 ? (
            <>
              <p className="text-slate-800">{t.PUBLIC_NOTHING_TODAY}</p>
              {view.next === null ? null : <p className="break-words font-semibold text-slate-900">{t.publicNextText(view.next, nowMs)}</p>}
            </>
          ) : (
            <ul className="grid gap-3">
              {cards.map((card) => (
                <PublicOccurrenceCard key={card.key} card={card} label={view.label} busy={busyKey === card.key} error={(cardErrors[card.key] ?? '') === '' ? null : cardErrors[card.key]!} onMark={onMark} onUndo={onUndo} photo={photoFor?.(card)} />
              ))}
            </ul>
          )}
          {cards.length === 0 ? null : <CompletionBar cards={cards} />}
        </section>
        </div>
       </div>
      </main>
      <footer className="mx-auto grid w-full max-w-2xl gap-2 px-4 pb-8 text-sm text-slate-800">
        <p>{t.PUBLIC_FOOTER_RELOAD}</p>
        <p>{t.PUBLIC_FOOTER_HIDDEN}</p>
      </footer>
    </Frame>
  );
}

/** Deshacer una toma de MEDICACIÓN (MAG-E-03): `alertdialog` con casilla obligatoria; el foco inicial es «Cancelar» (acción segura); Escape cancela. */
export function UndoMedicationDialog({ checked, error, busy, onChecked, onConfirm, onCancel }: {
  readonly checked: boolean;
  readonly error: string | null;
  readonly busy: boolean;
  readonly onChecked: (value: boolean) => void;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): JSX.Element {
  return (
    <ModalShell labelId="pub-undo-title" initialId="pub-undo-cancel" onEscape={onCancel} role="alertdialog" describedBy="pub-undo-body">
      <h2 id="pub-undo-title" className="text-lg font-semibold text-slate-900">{t.UNDO_DIALOG_TITLE}</h2>
      <p id="pub-undo-body" className="text-sm text-slate-800">{t.UNDO_DIALOG_BODY}</p>
      <label htmlFor="pub-undo-check" className="flex min-h-12 items-center gap-3 text-sm font-medium text-slate-900">
        <input
          id="pub-undo-check"
          type="checkbox"
          checked={checked}
          onChange={(event) => onChecked(event.target.checked)}
          {...(error === null ? {} : { 'aria-invalid': true, 'aria-describedby': 'pub-undo-error' })}
          className={`h-6 w-6 shrink-0 accent-primary ${FOCUS_RING}`}
        />
        <span>{t.UNDO_CONFIRM_CHECK}</span>
      </label>
      <div role="alert">{error === null ? null : <p id="pub-undo-error" className="rounded-xl border border-danger bg-red-50 px-3 py-2 text-sm text-red-900">{error}</p>}</div>
      <div className="grid gap-2 sm:flex sm:flex-row-reverse sm:justify-start">
        <button
          type="button"
          aria-disabled={!checked || busy}
          onClick={() => {
            if (busy) return;
            onConfirm();
          }}
          className={`min-h-12 rounded-full bg-danger px-5 text-sm font-semibold text-white hover:bg-red-800 aria-disabled:opacity-60 ${FOCUS_RING}`}
        >
          {t.UNDO_CONFIRM}
        </button>
        <button id="pub-undo-cancel" type="button" onClick={onCancel} className={`min-h-12 rounded-full border border-primary bg-white px-5 text-sm font-semibold text-primary hover:bg-meadow ${FOCUS_RING}`}>
          {t.UNDO_CANCEL}
        </button>
      </div>
    </ModalShell>
  );
}
