/**
 * Editor del texto de la cabecera del portal de sugerencias dentro de la sección «Sugerencias» de /admin (orden de Neo, #34): sustituye al campo que vivía en Parámetros.
 * Sigue usando el parámetro `suggestions.header_text` de la API admin 1.10.0 (con `If-Match`); solo texto, hasta 600 caracteres, sin caracteres de control.
 *
 * @implements REQ-SUG22-010, REQ-CFG9-001
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { fetchParameters, updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_INVALID, SAVE_PRECONDITION } from './parameters-view.ts';
import { SUGGESTIONS_FIELD, SUGGESTIONS_SAVED_SUFFIX, validateSuggestionsField } from './suggestions-parameters-view.ts';

const KEY = 'suggestions.header_text' as const;

export function HeaderTextEditor({ currentText, onSaved, onSessionLost }: { readonly currentText: string; readonly onSaved: () => void; readonly onSessionLost: () => void }): JSX.Element | null {
  const [param, setParam] = useState<ParameterView | null>(null);
  const [draft, setDraft] = useState(currentText);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const text = SUGGESTIONS_FIELD[KEY];
  const load = useCallback(async (): Promise<void> => {
    const result = await fetchParameters();
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') return;
    const found = result.value.find((p) => p.key === KEY) ?? null;
    setParam(found);
    if (found !== null) setDraft(found.value);
  }, [onSessionLost]);
  useEffect(() => {
    void load();
  }, [load]);
  if (param === null || !param.writable) return <p className="whitespace-pre-wrap break-words text-sm text-text-primary" data-testid="header-text">{currentText}</p>;
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validateSuggestionsField(KEY, draft, param.constraints);
    if (!check.ok) {
      setFieldError(check.message);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setBusy(true);
    const result = await updateParameter(KEY, check.value, param.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? SAVE_INVALID : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') void load();
      return;
    }
    setParam(result.value);
    setDraft(result.value.value);
    setMessage({ kind: 'ok', text: `${text.heading} ${SUGGESTIONS_SAVED_SUFFIX}` });
    onSaved();
  };
  return (
    <PromoFieldView
      testId="param-suggestions.header_text"
      idPrefix="sug-header-text"
      heading={text.heading}
      label={text.label}
      help={text.help}
      draft={draft}
      busy={busy}
      fieldError={fieldError}
      message={message}
      onDraft={(value) => {
        setDraft(value);
        setFieldError(null);
      }}
      onSubmit={() => void submit()}
      inputRef={inputRef}
    />
  );
}
