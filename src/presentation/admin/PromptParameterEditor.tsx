/**
 * Editor de un prompt de sistema de /admin → Parámetros (022, T3414; admin 1.12.0): área de texto con el valor vigente (o el texto por defecto visible), contador `n/2000`, «Restaurar texto por
 * defecto» (reescribe el defecto vigente que viaja en `default`; no hay operación nueva), aviso fijo de no incluir claves, datos personales ni reglas de seguridad, y `If-Match`.
 * El texto vive solo en este formulario (nada en almacenes del navegador) y se pinta como texto.
 *
 * @implements REQ-IAD22-015, REQ-VET22-006, INV-022-011
 */
import { useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_INVALID, SAVE_PRECONDITION } from './parameters-view.ts';
import { PROMPT_DEFAULT_LABEL, PROMPT_RESTORE, PROMPT_RESTORED, PROMPT_SAVED_SUFFIX, PROMPT_TEXT, PROMPT_WARNING, isPromptKey, promptCounter, validatePromptDraft } from './prompt-parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

export interface PromptViewProps {
  readonly param: ParameterView;
  readonly draft: string;
  readonly busy: boolean;
  readonly fieldError: string | null;
  readonly message: Message;
  readonly onDraft: (value: string) => void;
  readonly onSubmit: () => void;
  readonly onRestore: () => void;
  readonly inputRef?: React.RefObject<HTMLTextAreaElement>;
}

/** Vista presentacional (sin red ni efectos). */
export function PromptEditorView(props: PromptViewProps): JSX.Element {
  const { param, draft, fieldError, message } = props;
  const key = isPromptKey(param.key) ? param.key : 'ai.owner.system_prompt';
  const text = PROMPT_TEXT[key];
  const id = `prompt-${key.replace(/[^a-z]+/g, '-')}`;
  const max = param.constraints.max ?? 2000;
  return (
    <div data-testid={`param-${param.key}`} className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
      <h5 className="break-words text-base font-semibold text-text-primary">{text.heading}</h5>
      <form
        className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit();
        }}
      >
        <label htmlFor={`${id}-input`} className="text-sm font-semibold text-text-primary">
          {text.label}
        </label>
        <p id={`${id}-help`} className="text-sm text-text-muted">
          {text.help}
        </p>
        <p id={`${id}-warning`} className="rounded-lg border border-slate-300 bg-cream p-2 text-sm text-text-primary">
          {PROMPT_WARNING}
        </p>
        <textarea
          id={`${id}-input`}
          ref={props.inputRef}
          rows={9}
          maxLength={max + 200}
          spellCheck
          value={draft}
          aria-invalid={fieldError !== null ? 'true' : undefined}
          aria-describedby={fieldError !== null ? `${id}-help ${id}-warning ${id}-error ${id}-counter` : `${id}-help ${id}-warning ${id}-counter`}
          onChange={(event) => props.onDraft(event.target.value)}
          className={`min-h-48 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-text-primary ${FOCUS_RING}`}
        />
        <p id={`${id}-counter`} className="text-sm text-text-muted" aria-live="polite">
          {promptCounter(draft.length, max)}
        </p>
        {fieldError !== null ? (
          <div id={`${id}-error`}>
            <StatusBubble variant="error">{fieldError}</StatusBubble>
          </div>
        ) : null}
        <details className="rounded-lg border border-slate-300 bg-white p-2">
          <summary className={`cursor-pointer text-sm font-semibold text-text-primary ${FOCUS_RING}`}>{PROMPT_DEFAULT_LABEL}</summary>
          <p data-testid={`${id}-default`} className="mt-2 whitespace-pre-wrap break-words text-sm text-text-muted">
            {param.default}
          </p>
        </details>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <button type="submit" aria-disabled={props.busy ? 'true' : undefined} className={`${PRIMARY} ${props.busy ? 'opacity-70' : ''}`}>
            {props.busy ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" aria-disabled={props.busy ? 'true' : undefined} className={OUTLINE} onClick={() => !props.busy && props.onRestore()}>
            {PROMPT_RESTORE}
          </button>
        </div>
      </form>
      {message === null ? null : (
        <div className="mt-3">
          <StatusBubble variant={message.kind === 'ok' ? 'success' : 'error'}>{message.text}</StatusBubble>
        </div>
      )}
    </div>
  );
}

export function PromptParameterEditor({ param, onSaved, onPrecondition, onSessionLost }: { readonly param: ParameterView; readonly onSaved: (view: ParameterView) => void; readonly onPrecondition: () => void; readonly onSessionLost: () => void }): JSX.Element {
  const key = isPromptKey(param.key) ? param.key : 'ai.owner.system_prompt';
  const [draft, setDraft] = useState(param.value);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => setDraft(param.value), [param.value, param.etag]);
  const save = async (value: string, ok: string): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validatePromptDraft(value, param.constraints);
    if (!check.ok) {
      setFieldError(check.message);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await updateParameter(param.key, check.value, param.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? SAVE_INVALID : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: ok });
  };
  return (
    <PromptEditorView
      param={param}
      draft={draft}
      busy={busy}
      fieldError={fieldError}
      message={message}
      onDraft={(value) => {
        setDraft(value);
        setFieldError(null);
      }}
      onSubmit={() => void save(draft, `${PROMPT_TEXT[key].heading} ${PROMPT_SAVED_SUFFIX}`)}
      onRestore={() => {
        setDraft(param.default);
        void save(param.default, PROMPT_RESTORED);
      }}
      inputRef={inputRef}
    />
  );
}
