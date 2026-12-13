/**
 * Tarjeta «Sugerencias» de /admin → Parámetros (022, T3312; enmienda admin 1.10.0): interruptor con confirmación en línea (INV-022-005; independiente del asistente) y un campo por cada una de las
 * 3 claves restantes (cupo diario, tope de pendientes y texto de cabecera), con `If-Match`. Mismo patrón que la tarjeta «Asistente IA»; el efecto en el portal es inmediato.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { AiField } from './AiParametersPanel.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { Disclosure, SwitchBlock, resetText } from './param-ui.tsx';
import { SuggestionsCleanup } from './SuggestionsCleanup.tsx';
import { SuggestionsTeamPanel } from './SuggestionsTeamPanel.tsx';
import { canSeeAdministrators, type SelfView } from './administrators-view.ts';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import {
  SUGGESTIONS_CARD_PURPOSE,
  SUGGESTIONS_CARD_TITLE,
  SUGGESTIONS_FIELD,
  SUGGESTIONS_FIELD_KEYS,
  SUGGESTIONS_HEADER_EMPTY,
  SUGGESTIONS_SAVED_SUFFIX,
  SUGGESTIONS_TOGGLE_HINT_OFF,
  SUGGESTIONS_TOGGLE_HINT_ON,
  SUGGESTIONS_UNIT,
  validateSuggestionsField,
} from './suggestions-parameters-view.ts';

interface CardProps {
  readonly params: readonly ParameterView[];
  readonly viewerId: string | null;
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
}
type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

function SuggestionsField({ param, onSaved, onPrecondition, onSessionLost }: Pick<CardProps, 'onSaved' | 'onPrecondition' | 'onSessionLost'> & { readonly param: ParameterView }): JSX.Element {
  const key = param.key as keyof typeof SUGGESTIONS_FIELD;
  const text = SUGGESTIONS_FIELD[key];
  const [draft, setDraft] = useState(param.value);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(param.value), [param.value, param.etag]);
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validateSuggestionsField(key, draft, param.constraints);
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
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? invalidMessage(result) : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: `${text.heading} ${SUGGESTIONS_SAVED_SUFFIX}` });
  };
  return (
      <PromoFieldView
        testId={`param-${param.key}`}
        idPrefix={`sug-${key.replace(/[^a-z]+/g, '-')}`}
        heading={text.heading}
        current={param.value === '' ? SUGGESTIONS_HEADER_EMPTY : param.value}
        fallback={param.default === '' ? SUGGESTIONS_HEADER_EMPTY : param.default}
        {...(SUGGESTIONS_UNIT[key] === undefined ? {} : { unit: SUGGESTIONS_UNIT[key] })}
        onReset={() => {
          setDraft(param.default);
          setFieldError(null);
          setMessage({ kind: 'ok', text: resetText(param.default) });
        }}
        draft={draft}
        busy={busy}
        fieldError={fieldError}
        message={message}
        {...(text.kind === 'integer' ? { inputMode: 'numeric' as const } : {})}
        onDraft={(value) => {
          setDraft(value);
          setFieldError(null);
        }}
        onSubmit={() => void submit()}
        inputRef={inputRef}
      />
  );
}

/** 023 (T3618, D23-25 e): la tarjeta reune tambien la cabecera (texto y foto), los operadores (agregar y eliminar) y la limpieza de bandeja (solo SUPER_ADMIN); la pestaña Sugerencias solo gestiona las recibidas. */
export function SuggestionsParametersCard({ params, onSaved, onPrecondition, onSessionLost, self = null }: CardProps & { readonly self?: SelfView | null }): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'suggestions.enabled');
  const enabled = enabledParam?.value === 'true';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const toggle = async (): Promise<void> => {
    if (busy || enabledParam === undefined) return;
    setBusy(true);
    setMessage(null);
    const result = await updateParameter('suggestions.enabled', enabled ? 'false' : 'true', enabledParam.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? invalidMessage(result) : SAVE_FAILED });
      setConfirming(false);
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setConfirming(false);
    setMessage({ kind: 'ok', text: result.value.value === 'true' ? 'Sugerencias habilitadas.' : 'Sugerencias deshabilitadas.' });
  };
  const embedding = params.find((p) => p.key === 'ai.embedding_model');
  return (
    <AdminCard titleId="suggestions-heading" title={SUGGESTIONS_CARD_TITLE} purpose={SUGGESTIONS_CARD_PURPOSE} testId="suggestions-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <SwitchBlock
          idBase="sug-switch"
          testId="param-suggestions.enabled"
          enabled={enabled}
          fallbackEnabled={enabledParam.default === 'true'}
          message={message}
          onAsk={() => setConfirming(true)}
          confirm={
            confirming
              ? { title: enabled ? '¿Deshabilitar las sugerencias?' : '¿Habilitar las sugerencias?', hint: enabled ? SUGGESTIONS_TOGGLE_HINT_OFF : SUGGESTIONS_TOGGLE_HINT_ON, yes: enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar', danger: enabled, busy, onYes: () => void toggle(), onNo: () => setConfirming(false) }
              : null
          }
        />
      ) : null}
      {SUGGESTIONS_FIELD_KEYS.map((key) => {
        const param = params.find((p) => p.key === key);
        return param === undefined || !param.writable ? null : <SuggestionsField key={key} param={param} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />;
      })}
      <Disclosure idBase="sug-team" title="Cabecera y operadores">
        <SuggestionsTeamPanel onSessionLost={onSessionLost} />
      </Disclosure>
      {embedding === undefined || !embedding.writable ? null : <AiField param={embedding} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />}
      {canSeeAdministrators(self) ? <SuggestionsCleanup onSessionLost={onSessionLost} onDone={() => undefined} /> : null}
    </AdminCard>
  );
}
