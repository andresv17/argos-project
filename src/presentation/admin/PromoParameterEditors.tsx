/**
 * Editores de `public.stats_threshold` y `public.promo_sources` en `#parametros` (015, Bloque G, T2095; REQ-PUB15-002, REQ-PUB15-004; Q15-12, Q15-13). Mismo patrón que el editor de fotos del álbum:
 * `If-Match` con el etag vigente, error junto al campo, confirmación en línea. SUPER_ADMIN y OPERATOR editan (el panel de parámetros no se monta para SUPPORT). Sin umbral en «Visitas y QR» (VR-4).
 *
 * @implements REQ-PUB15-002, REQ-PUB15-004, INV-PUB15-002
 */
import { useEffect, useRef, useState } from 'react';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION } from './parameters-view.ts';
import {
  PROMO_SAVE_INVALID,
  SOURCES_FORMAT_ERROR,
  SOURCES_HEADING,
  SOURCES_HELP,
  SOURCES_LABEL,
  SOURCES_SAVED,
  THRESHOLD_HEADING,
  THRESHOLD_LABEL,
  THRESHOLD_RANGE_FALLBACK,
  THRESHOLD_SAVED,
  canonicalSources,
  thresholdHelp,
  validateThreshold,
} from './promo-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const PRIMARY = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-midnight bg-midnight px-5 text-sm font-semibold text-cream shadow-sm hover:bg-forest sm:w-auto ${FOCUS_RING}`;
const FIELD = `min-h-12 w-full rounded-xl border border-slate-500 bg-white px-3 text-base text-text-primary ${FOCUS_RING}`;

interface EditorProps {
  readonly param: ParameterView;
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
}

interface FieldViewProps {
  readonly testId: string;
  readonly idPrefix: string;
  readonly heading: string;
  readonly label: string;
  readonly help: string;
  readonly draft: string;
  readonly busy: boolean;
  readonly fieldError: string | null;
  readonly message: { readonly kind: 'ok' | 'error'; readonly text: string } | null;
  readonly inputMode?: 'numeric';
  /** Lista cerrada: si llega (no vacía), el campo es un selector nativo en lugar de texto libre. */
  readonly options?: readonly string[] | undefined;
  /** Sufijo visible de cada opción (p. ej. «NO VERIFICADO»). */
  readonly optionSuffix?: string | undefined;
  /** Rótulo visible por valor de opción (el valor enviado no cambia). */
  readonly optionLabels?: Readonly<Record<string, string>> | undefined;
  readonly onDraft: (value: string) => void;
  readonly onSubmit: () => void;
  readonly inputRef: React.RefObject<HTMLInputElement>;
}

/** Vista pura de un editor de un solo campo (sin efectos). */
export function PromoFieldView(props: FieldViewProps): JSX.Element {
  const { idPrefix, fieldError, message } = props;
  return (
    <div data-testid={props.testId} className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
      <h5 className="break-words text-base font-semibold text-text-primary">{props.heading}</h5>
      <form
        className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        <label htmlFor={`${idPrefix}-input`} className="text-sm font-semibold text-text-primary">
          {props.label}
        </label>
        <p id={`${idPrefix}-help`} className="text-sm text-text-muted">
          {props.help}
        </p>
        {props.options !== undefined && props.options.length > 0 ? (
          <select
            id={`${idPrefix}-input`}
            value={props.draft}
            aria-invalid={fieldError !== null ? 'true' : undefined}
            aria-describedby={fieldError !== null ? `${idPrefix}-help ${idPrefix}-error` : `${idPrefix}-help`}
            onChange={(event) => props.onDraft(event.target.value)}
            className={FIELD}
          >
            {props.options.includes(props.draft) ? null : <option value={props.draft}>{props.draft === '' ? 'Sin fijar' : `${props.draft} (valor actual)`}</option>}
            {props.options.map((option) => (
              <option key={option} value={option}>
                {props.optionSuffix === undefined ? (props.optionLabels?.[option] ?? option) : `${option} — ${props.optionSuffix}`}
              </option>
            ))}
          </select>
        ) : (
          <input
            id={`${idPrefix}-input`}
            ref={props.inputRef}
            type="text"
            {...(props.inputMode === undefined ? {} : { inputMode: props.inputMode })}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={props.draft}
            aria-invalid={fieldError !== null ? 'true' : undefined}
            aria-describedby={fieldError !== null ? `${idPrefix}-help ${idPrefix}-error` : `${idPrefix}-help`}
            onChange={(event) => props.onDraft(event.target.value)}
            className={FIELD}
          />
        )}
        {fieldError !== null ? (
          <p id={`${idPrefix}-error`} role="alert" className="text-sm font-medium text-danger">
            {fieldError}
          </p>
        ) : null}
        <div>
          <button type="submit" aria-disabled={props.busy ? 'true' : undefined} className={`${PRIMARY} ${props.busy ? 'opacity-70' : ''}`}>
            {props.busy ? 'Guardando…' : 'Guardar'}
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

function useParameterEditor(props: EditorProps, normalize: (draft: string) => string | null, formatError: string, savedText: string) {
  const { param, onSaved, onPrecondition, onSessionLost } = props;
  const [draft, setDraft] = useState(param.value);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lostRef = useRef(onSessionLost);
  lostRef.current = onSessionLost;
  // Un valor vigente nuevo (guardado o recargado tras un 412) reemplaza el borrador.
  useEffect(() => {
    setDraft(param.value);
  }, [param.value, param.etag]);
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const value = normalize(draft);
    if (value === null) {
      setFieldError(formatError);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await updateParameter(param.key, value, param.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return lostRef.current();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? PROMO_SAVE_INVALID : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: savedText });
  };
  return {
    draft,
    busy,
    fieldError,
    message,
    inputRef,
    onDraft: (value: string): void => {
      setDraft(value);
      setFieldError(null);
    },
    onSubmit: (): void => void submit(),
  };
}

export function StatsThresholdEditor(props: EditorProps): JSX.Element {
  const min = props.param.constraints.min ?? THRESHOLD_RANGE_FALLBACK.min;
  const max = props.param.constraints.max ?? THRESHOLD_RANGE_FALLBACK.max;
  const editor = useParameterEditor(props, (draft) => (validateThreshold(draft, min, max) === null ? draft : null), `Escribe un número entero entre ${min} y ${max}, sin espacios.`, THRESHOLD_SAVED);
  return (
    <PromoFieldView
      testId="param-public.stats_threshold"
      idPrefix="threshold"
      heading={THRESHOLD_HEADING}
      label={THRESHOLD_LABEL}
      help={thresholdHelp(props.param.value, min, max)}
      inputMode="numeric"
      {...editor}
    />
  );
}

export function PromoSourcesEditor(props: EditorProps): JSX.Element {
  const editor = useParameterEditor(props, canonicalSources, SOURCES_FORMAT_ERROR, SOURCES_SAVED);
  return <PromoFieldView testId="param-public.promo_sources" idPrefix="sources" heading={SOURCES_HEADING} label={SOURCES_LABEL} help={SOURCES_HELP} {...editor} />;
}
