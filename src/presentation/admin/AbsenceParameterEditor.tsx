/**
 * Editor del parámetro «Días de inactividad para abrir una disputa por ausencia» en `#parametros` (feature 015, Bloque F, T2078, REQ-ADM15-001; acta de diseño
 * `claude/sati-015-blocF-2026-11-29.md` §4, D5 = A). Lo ven `SUPER_ADMIN` y `OPERATOR` (el panel de parámetros no se monta para `SUPPORT`; el servidor responde 403 si llegara). El rango
 * (14 a 180) se lee de las restricciones del servidor y se muestra como ayuda previa, no como parte del error. El motivo aparece y es obligatorio solo cuando el valor nuevo baja.
 *
 * @implements REQ-ADM15-001, INV-ADM15-001
 */
import { useEffect, useRef, useState } from 'react';
import { updateAbsenceParameter, type AbsenceOutcome, type ParameterView } from './parameters-api.ts';
import {
  ABSENCE_FAILED,
  ABSENCE_FORBIDDEN,
  ABSENCE_HEADING,
  ABSENCE_LABEL,
  ABSENCE_NOTE,
  ABSENCE_OUT_OF_RANGE,
  ABSENCE_RANGE_FALLBACK,
  ABSENCE_REASON_INVALID,
  ABSENCE_REASON_LABEL,
  RATE_LIMITED_TEXT,
  REASON_MAX,
  absenceHelp,
  absenceNeedsReason,
  absenceSaved,
  validateAbsenceDays,
} from './governance-view.ts';
import { SAVE_PRECONDITION } from './parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const PRIMARY = `inline-flex min-h-12 w-full items-center justify-center rounded-full border border-midnight bg-midnight px-5 text-sm font-semibold text-cream shadow-sm hover:bg-forest sm:w-auto ${FOCUS_RING}`;
const FIELD = `w-full rounded-lg border border-slate-500 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;

export interface AbsenceViewProps {
  readonly current: string;
  readonly min: number;
  readonly max: number;
  readonly draft: string;
  readonly reason: string;
  readonly busy: boolean;
  readonly fieldError: string | null;
  readonly reasonError: string | null;
  readonly message: { readonly kind: 'ok' | 'error'; readonly text: string } | null;
  readonly onDraft: (value: string) => void;
  readonly onReason: (value: string) => void;
  readonly onSubmit: () => void;
  readonly inputRef?: React.RefObject<HTMLInputElement>;
  readonly reasonRef?: React.RefObject<HTMLTextAreaElement>;
}

/** Vista pura (sin efectos) del editor. */
export function AbsenceParameterView(props: AbsenceViewProps): JSX.Element {
  const { current, min, max, draft, reason, busy, fieldError, reasonError, message } = props;
  const needsReason = absenceNeedsReason(draft, current);
  return (
    <div data-testid="param-care.absence_min_inactive_days" className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
      <h5 className="break-words text-base font-semibold text-text-primary">{ABSENCE_HEADING}</h5>
      <form
        className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        <label htmlFor="absence-days" className="text-sm font-semibold text-text-primary">
          {ABSENCE_LABEL}
        </label>
        <p id="absence-help" className="text-sm text-text-muted">
          {absenceHelp(current, min, max)}
        </p>
        <input
          id="absence-days"
          ref={props.inputRef}
          type="number"
          inputMode="numeric"
          autoComplete="off"
          min={min}
          max={max}
          step={1}
          value={draft}
          aria-invalid={fieldError !== null ? 'true' : undefined}
          aria-describedby={fieldError !== null ? 'absence-help absence-error absence-note' : 'absence-help absence-note'}
          onChange={(event) => props.onDraft(event.target.value)}
          className={`min-h-12 sm:max-w-xs ${FIELD}`}
        />
        {fieldError !== null ? (
          <p id="absence-error" role="alert" className="text-sm font-medium text-danger">
            {fieldError}
          </p>
        ) : null}
        {needsReason ? (
          <div className="grid gap-1">
            <label htmlFor="absence-reason" className="text-sm font-semibold text-text-primary">
              {ABSENCE_REASON_LABEL}
            </label>
            <textarea
              id="absence-reason"
              ref={props.reasonRef}
              value={reason}
              maxLength={REASON_MAX}
              rows={3}
              aria-invalid={reasonError !== null ? 'true' : undefined}
              aria-describedby={reasonError !== null ? 'absence-reason-error' : undefined}
              onChange={(event) => props.onReason(event.target.value)}
              className={`min-h-20 py-2 ${FIELD}`}
            />
            {reasonError !== null ? (
              <p id="absence-reason-error" role="alert" className="text-sm font-medium text-danger">
                {reasonError}
              </p>
            ) : null}
          </div>
        ) : null}
        <p id="absence-note" className="text-sm text-text-muted">
          {ABSENCE_NOTE}
        </p>
        <div>
          <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY} ${busy ? 'opacity-70' : ''}`}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
      <div role="status" className="mt-3 text-sm font-medium text-text-primary">
        {message !== null && message.kind === 'ok' ? message.text : ''}
      </div>
      {message !== null && message.kind === 'error' ? (
        <p role="alert" className="mt-3 text-sm font-medium text-danger">
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

function failureText(result: AbsenceOutcome): string {
  switch (result.kind) {
    case 'PRECONDITION':
      return SAVE_PRECONDITION;
    case 'OUT_OF_RANGE':
      return ABSENCE_OUT_OF_RANGE;
    case 'INVALID':
      return ABSENCE_REASON_INVALID;
    case 'FORBIDDEN':
      return ABSENCE_FORBIDDEN;
    case 'RATE_LIMITED':
      return RATE_LIMITED_TEXT;
    default:
      return ABSENCE_FAILED;
  }
}

export function AbsenceParameterEditor({
  param,
  onSaved,
  onPrecondition,
  onSessionLost,
}: {
  readonly param: ParameterView;
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
}): JSX.Element {
  const min = param.constraints.min ?? ABSENCE_RANGE_FALLBACK.min;
  const max = param.constraints.max ?? ABSENCE_RANGE_FALLBACK.max;
  const [draft, setDraft] = useState(param.value);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;

  // Un valor vigente nuevo (guardado o recargado tras un 412) reemplaza el borrador.
  useEffect(() => {
    setDraft(param.value);
    setReason('');
  }, [param.value, param.etag]);

  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const problem = validateAbsenceDays(draft, min, max);
    setFieldError(problem);
    if (problem !== null) {
      inputRef.current?.focus();
      return;
    }
    const lowering = absenceNeedsReason(draft, param.value);
    if (lowering && reason.trim() === '') {
      setReasonError(ABSENCE_REASON_INVALID);
      reasonRef.current?.focus();
      return;
    }
    setReasonError(null);
    setBusy(true);
    const result = await updateAbsenceParameter(Number(draft), lowering ? reason.trim() : null, param.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return lostRef.current();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: failureText(result) });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: absenceSaved(Number(result.value.value)) });
  };

  return (
    <AbsenceParameterView
      current={param.value}
      min={min}
      max={max}
      draft={draft}
      reason={reason}
      busy={busy}
      fieldError={fieldError}
      reasonError={reasonError}
      message={message}
      onDraft={(value) => {
        setDraft(value);
        setFieldError(null);
      }}
      onReason={(value) => {
        setReason(value);
        setReasonError(null);
      }}
      onSubmit={() => void submit()}
      inputRef={inputRef}
      reasonRef={reasonRef}
    />
  );
}
