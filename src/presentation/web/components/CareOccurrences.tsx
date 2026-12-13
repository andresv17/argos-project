/**
 * Tarjeta de ocurrencia del Modo cuidador y su lógica de registrar/revertir/conflicto (Feature 012, T1656; extraída en 014, Bloque C, T1933, `[GH:#93]`, SIN cambio de comportamiento) para
 * que la ficha (`CarePanel`) y el Tipi (`HouseholdCarePanel`) usen la misma tarjeta. El servidor decide en cada escritura; los códigos de error se traducen a texto sin repetir datos ajenos.
 *
 * @implements REQ-CAR12-003, REQ-CAR12-004, REQ-CUI14-002, REQ-CUI14-006
 */
import { useEffect, useState, type FormEvent } from 'react';
import { CareApiError, careProblemMessage, type CareApi, type CarePhotoApi, type CarePhotoMeta, type CareOccurrenceView, type MyCareAccessView } from '../care-api.ts';
import { CarePhotoPrepareError } from '../care-photo-reduce.ts';
import { CARE_PHOTO_TEXTS } from '../care-photo-view.ts';
import { DOUBLE_DOSE_WARNING, KIND_LABEL, REVERT_FORBIDDEN_TEXT, STATE_LABEL, canOfferRevert, conflictText, doseText } from '../care-view.ts';
import { browserRenewal } from '../browser-scheduler.ts';
import { CarePhotoFailure, CarePhotoPicker, CarePhotoThumb } from './CarePhoto.tsx';
import { Button } from './Field.tsx';

export const messageOf = (error: unknown): string =>
  error instanceof CareApiError ? careProblemMessage(error.code, error.field, error.retryAfterSeconds) : careProblemMessage('ERR-INTERNAL-UNEXPECTED');

/** Mueve el foco al elemento por id; en un campo de fecha (fieldset) entra en su primer segmento. */
export const focusId = (id: string): void => {
  const element = document.getElementById(id);
  if (element === null) return;
  if (element instanceof HTMLFieldSetElement) element.querySelector('input')?.focus();
  else element.focus();
};
export const TEXTAREA_CLASS = 'min-h-12 w-full rounded-xl border border-border-strong bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota';

/** Regiones live persistentes (montadas vacías y luego llenadas): WCAG 4.1.3. */
export function LiveRegions({ error, notice }: { readonly error: string | null; readonly notice: string | null }): JSX.Element {
  return (
    <>
      <div role="alert">{error === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}</div>
      <div role="status" aria-live="polite">{notice === null ? null : <p className="rounded-2xl border border-forest/20 bg-lime/30 px-4 py-3 text-sm font-semibold text-forest">{notice}</p>}</div>
    </>
  );
}

export type Pending = { readonly key: string; readonly mode: 'skip' | 'revert' } | null;

/** 023 Bloque I: la foto fallo tras registrar la tarea (la tarea YA existe). */
export interface CarePhotoFailureState {
  readonly key: string;
  readonly petId: string;
  readonly entryId: string;
  readonly file: File;
  readonly text: string;
}
/** Foto opcional en la tarjeta (solo si hay cliente de fotos): el fallo pendiente de la tarjeta y sus tres salidas. Ausente = sin foto, flujo de siempre. */
export interface CardPhoto {
  /** Cliente de fotos: la tarjeta de una tarea HECHA consulta si tiene foto y, solo si la hay, muestra la miniatura (la leen los propietarios; para el resto el servidor responde 404 y no se pinta nada). */
  readonly api?: CarePhotoApi | undefined;
  readonly failure: CarePhotoFailureState | null;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onSkip: () => void;
  readonly onCancel: () => void;
}
/**
 * Miniatura de la foto de una tarea HECHA en la tarjeta (bug 2026-12-13: la foto se subia pero solo se veia en el historial de rutinas cerradas, nunca en la tarjeta de la rutina activa).
 * Una consulta de metadatos (`GET /pets/{id}/care-photos?entryIds=`); sin foto o sin permiso no pinta nada. `refreshKey` vuelve a consultar cuando una foto pendiente termina de subirse.
 */
export function CardEntryPhoto({ api, petId, entryId, petLabel, refreshKey }: { readonly api: CarePhotoApi; readonly petId: string; readonly entryId: string; readonly petLabel: string; readonly refreshKey: boolean }): JSX.Element | null {
  const [meta, setMeta] = useState<CarePhotoMeta | null>(null);
  useEffect(() => {
    let live = true;
    api.list(petId, [entryId]).then(
      (rows) => {
        if (live) setMeta(rows.find((row) => row.actionId === entryId) ?? null);
      },
      () => {
        if (live) setMeta(null);
      },
    );
    return () => {
      live = false;
    };
  }, [api, petId, entryId, refreshKey]);
  return meta === null ? null : <CarePhotoThumb api={api} meta={meta} title={petLabel} />;
}

/** Resultado de una acción: `ok`; `error` (el formulario sigue abierto con la nota); `closed` (la acción ya no aplica: el formulario se cierra). */
export type ActionResult = 'ok' | 'error' | 'closed';

/** Un pendiente del día con sus acciones. */
export function OccurrenceCard({ occ, access, busy, pending, onPending, onLog, onRevert, petId, errorText, photo }: {
  readonly occ: CareOccurrenceView;
  readonly access: MyCareAccessView;
  readonly busy: boolean;
  readonly pending: Pending;
  readonly onPending: (next: Pending) => void;
  readonly onLog: (occ: CareOccurrenceView, status: 'DONE' | 'SKIPPED', note: string, photo?: File | null) => Promise<ActionResult>;
  readonly onRevert: (occ: CareOccurrenceView, reason: string) => Promise<ActionResult>;
  readonly petId: string;
  readonly errorText: string | null;
  /** 023 Bloque I (T3696): foto opcional; ausente = sin foto. */
  readonly photo?: CardPhoto | undefined;
}): JSX.Element {
  const key = `${occ.routineId}|${occ.occurrenceTime}`;
  const [text, setText] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const open = pending !== null && pending.key === key ? pending.mode : null;
  const entry = occ.logEntry;
  const dose = doseText(occ.doseAmount, occ.doseUnit);
  const warnId = `care-warn-${petId}-${key.replace(/[^0-9a-zA-Z]/g, '')}`;
  const isMedication = occ.kind === 'MEDICATION';
  const canAct = access.canLogCare && entry === null;
  // La interfaz no ofrece lo que el servidor rechaza: el autor no titular solo deshace dentro de 10 minutos (care-log.ts `assertCanRevert`).
  const canRevert = canOfferRevert({ canLogCare: access.canLogCare, canManageRoutines: access.canManageRoutines, entry, nowMs: browserRenewal.now() });
  const labelId = `${warnId}-label`;
  const cardId = `${warnId}-card`;
  const skipId = `${warnId}-skip`;
  const revertId = `${warnId}-revert`;
  const textId = `${warnId}-text`;
  const isOpen = open === 'skip' ? canAct : open === 'revert' ? canRevert : false;
  // WCAG 2.4.3: al abrir un formulario el foco entra en su primer campo.
  useEffect(() => {
    if (open !== null) focusId(textId);
  }, [open, textId]);
  const settle = (result: ActionResult): void => {
    if (result !== 'error') focusId(cardId); // el disparador desaparece: el foco queda en la tarjeta, que es estable
  };
  return (
    <li id={cardId} tabIndex={-1} className="grid min-w-0 gap-2 rounded-xl border border-border-strong p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota" aria-labelledby={labelId}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p id={labelId} className="text-base font-semibold text-slate-900">
          {`${KIND_LABEL[occ.kind]}: ${occ.title}`}
          {dose === null ? '' : ` · ${dose}`}
        </p>
        <p className="text-sm font-semibold text-slate-900">{`Estado: ${STATE_LABEL[occ.state]}`}</p>
      </div>
      {occ.instructions === null || occ.instructions === '' ? null : <p className="text-sm text-slate-800">{`Instrucciones: ${occ.instructions}`}</p>}
      {entry === null ? null : (
        <p className="text-sm text-slate-800">
          {`${entry.status === 'DONE' ? 'Hecho' : 'Omitido'}${entry.late ? ' con retraso' : ''}`}
          {entry.performedByDisplayName === null ? '' : ` por ${entry.performedByDisplayName}`}
          {entry.note === '' ? '' : `. Nota: ${entry.note}`}
        </p>
      )}
      {entry !== null && entry.status === 'DONE' && photo?.api !== undefined ? <CardEntryPhoto api={photo.api} petId={petId} entryId={entry.id} petLabel={`${occ.title} de las ${occ.occurrenceTime}`} refreshKey={photo.failure === null || photo.failure.key !== key} /> : null}
      {canAct && photo !== undefined ? <CarePhotoPicker idPrefix={cardId} file={photoFile} onFile={setPhotoFile} disabled={busy} /> : null}
      {photo?.failure != null && photo.failure.key === key ? (
        <CarePhotoFailure idPrefix={cardId} text={photo.failure.text} busy={photo.busy} canCancel={canRevert} onRetry={photo.onRetry} onSkip={photo.onSkip} onCancel={photo.onCancel} />
      ) : null}
      {canAct ? (
        <div className="grid gap-2">
          {isMedication ? <p id={warnId} className="text-sm font-semibold text-slate-900">{DOUBLE_DOSE_WARNING}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} {...(isMedication ? { describedBy: warnId } : {})} ariaLabel={`Marcar como hecho: ${occ.title} de las ${occ.occurrenceTime}`} onClick={() => void onLog(occ, 'DONE', '', photoFile).then((result) => { if (result === 'ok') setPhotoFile(null); settle(result); })}>
              {photoFile === null ? 'Marcar como hecho' : CARE_PHOTO_TEXTS.markWithPhoto}
            </Button>
            <Button id={skipId} variant="secondary" disabled={busy} ariaLabel={`Omitir: ${occ.title} de las ${occ.occurrenceTime}`} onClick={() => { setText(''); onPending({ key, mode: 'skip' }); }}>
              Omitir
            </Button>
          </div>
        </div>
      ) : null}
      {canRevert ? (
        <div>
          <Button id={revertId} variant="secondary" disabled={busy} ariaLabel={`Deshacer el registro: ${occ.title} de las ${occ.occurrenceTime}`} onClick={() => { setText(''); onPending({ key, mode: 'revert' }); }}>
            Deshacer el registro
          </Button>
        </div>
      ) : null}
      {open === null || !isOpen ? null : (
        <form
          className="grid gap-2 rounded-xl border border-border-strong bg-white p-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void (open === 'skip' ? onLog(occ, 'SKIPPED', text.trim()) : onRevert(occ, text.trim())).then(settle);
          }}
        >
          <label htmlFor={textId} className="text-sm font-semibold text-slate-900">
            {open === 'skip'
              ? isMedication ? 'Nota (obligatoria al omitir una medicina)' : 'Nota (opcional)'
              : access.canManageRoutines ? 'Motivo (obligatorio pasados 10 minutos desde el registro)' : 'Motivo (opcional)'}
          </label>
          <textarea id={textId} value={text} maxLength={140} rows={2} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLASS} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>{open === 'skip' ? 'Confirmar omisión' : 'Confirmar reversión'}</Button>
            <Button variant="secondary" onClick={() => { focusId(open === 'skip' ? skipId : revertId); onPending(null); }}>Cancelar</Button>
          </div>
        </form>
      )}
      {/* El error de la acción aparece junto a ella (WCAG 3.3.1, 4.1.3), no solo arriba fuera de pantalla a 320 px. */}
      <div role="alert">{errorText === null ? null : <p className="rounded-2xl border border-danger bg-red-50 px-4 py-3 text-sm text-red-900">{errorText}</p>}</div>
    </li>
  );
}


export interface CareActionOutcome {
  readonly result: ActionResult;
  /** Texto de error de la acción (junto a la tarjeta); `null` si salió bien. */
  readonly text: string | null;
  /** Aviso de éxito (región de estado); `null` si falló. */
  readonly notice: string | null;
}

/**
 * Ejecuta una acción de cuidado y la traduce a resultado. Ante un error el formulario NO se cierra ni pierde la nota (M-3); solo se cierra si la acción ya no aplica: la ocurrencia ya fue
 * registrada (409, con quién y cuándo, REQ-CAR12-003) o el servidor negó deshacer (`forbiddenText`).
 */
export async function runCareAction(work: () => Promise<string>, forbiddenText?: string): Promise<CareActionOutcome> {
  try {
    return { result: 'ok', text: null, notice: await work() };
  } catch (e) {
    const conflict = e instanceof CareApiError && e.code === 'ERR-CAR12-ALREADY-LOGGED';
    const forbidden = e instanceof CareApiError && e.code === 'ERR-ACC-FORBIDDEN' && forbiddenText !== undefined;
    return { result: conflict || forbidden ? 'closed' : 'error', text: conflict ? conflictText(e.existing) : forbidden ? forbiddenText : messageOf(e), notice: null };
  }
}

/** Estado y acciones de registrar/omitir/revertir compartidos por la ficha y el Tipi; `reload` recarga la lista tras cada acción y avisa su error de carga con `onError`. */
export function useCareActions(api: CareApi, reload: (onError: (message: string) => void) => Promise<void>, photoApi: CarePhotoApi | null = null) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [actionError, setActionError] = useState<{ readonly key: string; readonly text: string } | null>(null);
  const [photoFailure, setPhotoFailure] = useState<CarePhotoFailureState | null>(null);

  const run = async (key: string, work: () => Promise<string>, forbiddenText?: string): Promise<ActionResult> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    setActionError(null);
    const outcome = await runCareAction(work, forbiddenText);
    if (outcome.notice !== null) setNotice(outcome.notice);
    if (outcome.text !== null) setActionError({ key, text: outcome.text });
    if (outcome.result !== 'error') setPending(null);
    setBusy(false);
    await reload(setError);
    return outcome.result;
  };
  /** 023 Bloque I: reduce la foto en el cliente y la sube; `null` = guardada, texto = por que fallo (la tarea ya esta registrada). */
  const uploadPhoto = async (entryId: string, file: File): Promise<string | null> => {
    if (photoApi === null) return null;
    try {
      await photoApi.attach(entryId, photoApi.prepare === undefined ? file : await photoApi.prepare(file));
      return null;
    } catch (e) {
      return e instanceof CarePhotoPrepareError ? e.message : messageOf(e);
    }
  };
  const onLog = (petId: string, occ: CareOccurrenceView, status: 'DONE' | 'SKIPPED', note: string, photo: File | null = null): Promise<ActionResult> =>
    run(`${occ.routineId}|${occ.occurrenceTime}`, async () => {
      const { entry } = await api.logEntry(petId, { routineId: occ.routineId, occurrenceDate: occ.occurrenceDate, occurrenceTime: occ.occurrenceTime, status, ...(note === '' ? {} : { note }) });
      if (status === 'DONE' && photo !== null && photoApi !== null) {
        // Orden registro -> foto (B4): la tarea ya existe; si la foto falla NO se da por hecha en silencio: se ofrece Reintentar, Marcar sin foto o Cancelar.
        const failure = await uploadPhoto(entry.id, photo);
        if (failure === null) {
          setPhotoFailure(null);
          return CARE_PHOTO_TEXTS.doneWithPhoto;
        }
        setPhotoFailure({ key: `${occ.routineId}|${occ.occurrenceTime}`, petId, entryId: entry.id, file: photo, text: failure });
        return CARE_PHOTO_TEXTS.doneAwaitingPhoto;
      }
      return status === 'DONE' ? 'Registrado como hecho.' : 'Registrado como omitido.';
    });
  const retryPhoto = async (): Promise<void> => {
    if (photoFailure === null) return;
    setBusy(true);
    setNotice(null);
    const failure = await uploadPhoto(photoFailure.entryId, photoFailure.file);
    if (failure === null) {
      setPhotoFailure(null);
      setNotice(CARE_PHOTO_TEXTS.doneWithPhoto);
    } else setPhotoFailure({ ...photoFailure, text: failure });
    setBusy(false);
  };
  const skipPhoto = (): void => {
    setPhotoFailure(null);
    setNotice(CARE_PHOTO_TEXTS.doneWithoutPhoto);
  };
  const cancelPhotoAction = async (): Promise<void> => {
    if (photoFailure === null) return;
    setBusy(true);
    try {
      await api.revertEntry(photoFailure.petId, photoFailure.entryId); // dentro de `canRevertUntil` (la reversion existente de 012)
      setPhotoFailure(null);
      setNotice(CARE_PHOTO_TEXTS.cancelled);
      await reload(setError);
    } catch {
      setPhotoFailure({ ...photoFailure, text: CARE_PHOTO_TEXTS.cancelFailed });
    }
    setBusy(false);
  };
  const onRevert = (petId: string, occ: CareOccurrenceView, reason: string): Promise<ActionResult> => {
    const id = occ.logEntry?.id;
    if (id === undefined) return Promise.resolve('error');
    return run(
      `${occ.routineId}|${occ.occurrenceTime}`,
      async () => {
        await api.revertEntry(petId, id, reason === '' ? undefined : reason);
        return 'Registro deshecho.';
      },
      REVERT_FORBIDDEN_TEXT,
    );
  };
  const cardPhoto = (failure: CarePhotoFailureState | null): CardPhoto | undefined =>
    photoApi === null ? undefined : { api: photoApi, failure, busy, onRetry: () => void retryPhoto(), onSkip: skipPhoto, onCancel: () => void cancelPhotoAction() };
  return { error, setError, notice, setNotice, busy, pending, setPending, actionError, onLog, onRevert, photoFailure, cardPhoto };
}
