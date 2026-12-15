/**
 * Editores de `public.stats_threshold` y `public.promo_sources` en `#parametros` (015, Bloque G, T2095; REQ-PUB15-002, REQ-PUB15-004; Q15-12, Q15-13). Mismo patrón que el editor de fotos del álbum:
 * `If-Match` con el etag vigente, error junto al campo, confirmación en línea. SUPER_ADMIN y OPERATOR editan (el panel de parámetros no se monta para SUPPORT). Sin umbral en «Visitas y QR» (VR-4).
 *
 * @implements REQ-PUB15-002, REQ-PUB15-004, INV-PUB15-002
 */
import { useEffect, useRef, useState } from 'react';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { Chips, FIELD, resetText, FIELD_LABEL, PRIMARY, OUTLINE, ROW, ROW_TITLE, SELECT_FIELD } from './param-ui.tsx';
import { PARAMETER_HELP, SAVE_FAILED, SAVE_PRECONDITION } from './parameters-view.ts';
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
  /** Se acepta por compatibilidad: el prototipo rotula siempre «Nuevo valor». */
  readonly label?: string;
  /** Ayuda larga: ya no se pinta bajo la fila (prototipo T3614); el error de validación lleva el rango. */
  readonly help?: string;
  readonly draft: string;
  readonly busy: boolean;
  readonly fieldError: string | null;
  readonly message: { readonly kind: 'ok' | 'error'; readonly text: string } | null;
  readonly inputMode?: 'numeric' | 'decimal';
  /** Lista cerrada: si llega (no vacía), el campo es un selector nativo en lugar de texto libre. */
  readonly options?: readonly string[] | undefined;
  /** Sufijo visible de cada opción (p. ej. «NO VERIFICADO»). */
  readonly optionSuffix?: string | undefined;
  /** Rótulo visible por valor de opción (el valor enviado no cambia). */
  readonly optionLabels?: Readonly<Record<string, string>> | undefined;
  /** «Valor vigente» y «Por defecto» ya formateados; sin ellos no se pintan los mosaicos. */
  readonly current?: string | undefined;
  readonly fallback?: string | undefined;
  /** Unidad junto al campo («días», «USD al mes»…). */
  readonly unit?: string | undefined;
  /** Si llega, aparece «Restablecer al valor por defecto» (solo reescribe el borrador; falta guardar). */
  readonly onReset?: (() => void) | undefined;
  readonly children?: React.ReactNode;
  readonly onDraft: (value: string) => void;
  readonly onSubmit: () => void;
  readonly inputRef: React.RefObject<HTMLInputElement>;
}

/** 024 (T4014): descripcion no tecnica de la clave (si la tiene), derivada del `data-testid` `param-<clave>`. */
export function ParameterHelp({ testId }: { readonly testId: string }): JSX.Element | null {
  const key = testId.replace(/^param-/, '') as keyof typeof PARAMETER_HELP;
  const text = PARAMETER_HELP[key];
  return text === undefined ? null : (
    <p className="text-sm text-text-muted" data-testid={`param-help-${key}`}>
      {text}
    </p>
  );
}

/** Vista pura de una fila plana de parámetro (sin efectos): título, mosaicos, «Nuevo valor» con unidad, Guardar y «Restablecer al valor por defecto». */
export function PromoFieldView(props: FieldViewProps): JSX.Element {
  const { idPrefix, fieldError, message } = props;
  const describedBy = fieldError !== null ? `${idPrefix}-error` : undefined;
  const labelledBy = `${idPrefix}-label ${idPrefix}-title`;
  return (
    <div data-testid={props.testId} className={ROW}>
      <h5 id={`${idPrefix}-title`} className={ROW_TITLE}>
        {props.heading}
      </h5>
      <ParameterHelp testId={props.testId} />
      {props.current !== undefined && props.fallback !== undefined ? <Chips title={props.heading} current={props.current} fallback={props.fallback} /> : null}
      <form
        className="grid min-w-0 gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        <div className="grid gap-1">
          <label id={`${idPrefix}-label`} htmlFor={`${idPrefix}-input`} className={FIELD_LABEL}>
            Nuevo valor
          </label>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            {props.options !== undefined && props.options.length > 0 ? (
              <select
                id={`${idPrefix}-input`}
                value={props.draft}
                aria-labelledby={labelledBy}
                aria-invalid={fieldError !== null ? 'true' : undefined}
                aria-describedby={describedBy}
                onChange={(event) => props.onDraft(event.target.value)}
                className={SELECT_FIELD}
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
                aria-labelledby={labelledBy}
                aria-invalid={fieldError !== null ? 'true' : undefined}
                aria-describedby={describedBy}
                onChange={(event) => props.onDraft(event.target.value)}
                className={`${FIELD} ${props.unit !== undefined ? 'max-w-40' : ''}`}
              />
            )}
            {props.unit !== undefined ? <span className="text-sm text-text-muted">{props.unit}</span> : null}
          </div>
        </div>
        {fieldError !== null ? (
          <p id={`${idPrefix}-error`} role="alert" className="text-sm font-semibold text-danger">
            {fieldError}
          </p>
        ) : null}
        {props.children}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" aria-describedby={`${idPrefix}-title`} aria-disabled={props.busy ? 'true' : undefined} className={`${PRIMARY} ${props.busy ? 'opacity-70' : ''}`}>
            {props.busy ? 'Guardando…' : 'Guardar'}
          </button>
          {props.onReset !== undefined ? (
            <button type="button" aria-describedby={`${idPrefix}-title`} aria-disabled={props.busy ? 'true' : undefined} className={OUTLINE} onClick={() => !props.busy && props.onReset?.()}>
              Restablecer al valor por defecto
            </button>
          ) : null}
        </div>
      </form>
      <div role="status" className="text-sm font-semibold text-text-primary empty:hidden">
        {message !== null && message.kind === 'ok' ? message.text : ''}
      </div>
      {message !== null && message.kind === 'error' ? (
        <p role="alert" className="text-sm font-semibold text-danger">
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
    current: param.value,
    fallback: param.default,
    onReset: (): void => {
      setDraft(param.default);
      setFieldError(null);
      setMessage({ kind: 'ok', text: resetText(param.default) });
    },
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
      unit="cuentas"
      {...editor}
    />
  );
}

export function PromoSourcesEditor(props: EditorProps): JSX.Element {
  const editor = useParameterEditor(props, canonicalSources, SOURCES_FORMAT_ERROR, SOURCES_SAVED);
  return <PromoFieldView testId="param-public.promo_sources" idPrefix="sources" heading={SOURCES_HEADING} label={SOURCES_LABEL} help={SOURCES_HELP} {...editor} />;
}
