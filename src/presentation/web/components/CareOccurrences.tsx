/**
 * Tarjeta de ocurrencia del Modo cuidador y su lógica de registrar/revertir/conflicto (Feature 012, T1656; extraída en 014, Bloque C, T1933, `[GH:#93]`, SIN cambio de comportamiento) para
 * que la ficha (`CarePanel`) y el Tipi (`HouseholdCarePanel`) usen la misma tarjeta. El servidor decide en cada escritura; los códigos de error se traducen a texto sin repetir datos ajenos.
 *
 * @implements REQ-CAR12-003, REQ-CAR12-004, REQ-CUI14-002, REQ-CUI14-006
 */
import { useEffect, useState, type FormEvent } from 'react';
import { CareApiError, careProblemMessage, type CareApi, type CareOccurrenceView, type MyCareAccessView } from '../care-api.ts';
import { DOUBLE_DOSE_WARNING, KIND_LABEL, REVERT_FORBIDDEN_TEXT, STATE_LABEL, canOfferRevert, conflictText, doseText } from '../care-view.ts';
import { browserRenewal } from '../browser-scheduler.ts';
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
/** Resultado de una acción: `ok`; `error` (el formulario sigue abierto con la nota); `closed` (la acción ya no aplica: el formulario se cierra). */
export type ActionResult = 'ok' | 'error' | 'closed';

/** Un pendiente del día con sus acciones. */
export function OccurrenceCard({ occ, access, busy, pending, onPending, onLog, onRevert, petId, errorText }: {
  readonly occ: CareOccurrenceView;
  readonly access: MyCareAccessView;
  readonly busy: boolean;
  readonly pending: Pending;
  readonly onPending: (next: Pending) => void;
  readonly onLog: (occ: CareOccurrenceView, status: 'DONE' | 'SKIPPED', note: string) => Promise<ActionResult>;
  readonly onRevert: (occ: CareOccurrenceView, reason: string) => Promise<ActionResult>;
  readonly petId: string;
  readonly errorText: string | null;
}): JSX.Element {
  const key = `${occ.routineId}|${occ.occurrenceTime}`;
  const [text, setText] = useState('');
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
      {canAct ? (
        <div className="grid gap-2">
          {isMedication ? <p id={warnId} className="text-sm font-semibold text-slate-900">{DOUBLE_DOSE_WARNING}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} {...(isMedication ? { describedBy: warnId } : {})} ariaLabel={`Marcar como hecho: ${occ.title} de las ${occ.occurrenceTime}`} onClick={() => void onLog(occ, 'DONE', '').then(settle)}>
              Marcar como hecho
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
export function useCareActions(api: CareApi, reload: (onError: (message: string) => void) => Promise<void>) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending>(null);
  const [actionError, setActionError] = useState<{ readonly key: string; readonly text: string } | null>(null);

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
  const onLog = (petId: string, occ: CareOccurrenceView, status: 'DONE' | 'SKIPPED', note: string): Promise<ActionResult> =>
    run(`${occ.routineId}|${occ.occurrenceTime}`, async () => {
      await api.logEntry(petId, { routineId: occ.routineId, occurrenceDate: occ.occurrenceDate, occurrenceTime: occ.occurrenceTime, status, ...(note === '' ? {} : { note }) });
      return status === 'DONE' ? 'Registrado como hecho.' : 'Registrado como omitido.';
    });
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
  return { error, setError, notice, setNotice, busy, pending, setPending, actionError, onLog, onRevert };
}
