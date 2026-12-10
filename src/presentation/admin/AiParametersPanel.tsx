/**
 * Tarjeta «Asistente IA» de /admin → Parámetros (022, T3271; enmienda admin 1.8.0): interruptor con confirmación en línea (INV-022-005; el servidor responde 422 si se enciende con el proveedor real
 * sin modelo o sin tope USD fijados) y un campo por cada una de las 8 claves restantes (cupos, tope global, modelo, embeddings, tope mensual en USD enteros, alerta y tarifas estimadas), con
 * `If-Match`. Mismo patrón que los editores de «Cuentas, estadísticas y visitas»; el efecto en el portal es inmediato.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { PromptParameterEditor } from './PromptParameterEditor.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { Disclosure, SwitchBlock, resetText } from './param-ui.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import {
  AI_CARD_PURPOSE,
  AI_CARD_TITLE,
  AI_FIELD,
  AI_PERIOD_LABEL,
  AI_ROWS_AFTER_PROMPT,
  AI_ROWS_BEFORE_PROMPT,
  AI_UNIT,
  aiOptionsFor,
  aiDefaultFor,
  aiFormValue,
  aiShownValue,
  AI_SAVED_SUFFIX,
  AI_TOGGLE_BLOCKED,
  AI_TOGGLE_HINT_OFF,
  AI_TOGGLE_HINT_ON,
  validateAiField,
  type AiKey,
} from './ai-parameters-view.ts';

interface CardProps {
  readonly params: readonly ParameterView[];
  readonly viewerId: string | null;
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
}
type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

export function AiField({ param, onSaved, onPrecondition, onSessionLost }: Pick<CardProps, 'onSaved' | 'onPrecondition' | 'onSessionLost'> & { readonly param: ParameterView }): JSX.Element {
  const key = param.key as Exclude<AiKey, 'ai.owner.enabled'>;
  const text = AI_FIELD[key];
  const options = aiOptionsFor(key);
  const initial = (value: string): string => (value === '' && options !== undefined ? aiDefaultFor(key) ?? '' : aiFormValue(key, value));
  const defaultValue = param.default !== '' ? param.default : (aiDefaultFor(key) ?? '');
  const [draft, setDraft] = useState(initial(param.value));
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(initial(param.value)), [param.value, param.etag]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validateAiField(key, draft, param.constraints);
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
    setMessage({ kind: 'ok', text: `${text.heading} ${AI_SAVED_SUFFIX}` });
  };
  const unit = AI_UNIT[key];
  return (
    <PromoFieldView
      testId={`param-${param.key}`}
      idPrefix={`ai-${key.replace(/[^a-z]+/g, '-')}`}
      heading={text.heading}
      current={aiShownValue(key, param.value)}
      fallback={aiShownValue(key, defaultValue)}
      draft={draft}
      busy={busy}
      fieldError={fieldError}
      message={message}
      {...(unit === undefined ? {} : { unit })}
      {...(text.kind === 'integer' ? { inputMode: (key === 'ai.cost_input_micro_usd_per_mtok' || key === 'ai.cost_output_micro_usd_per_mtok' ? 'decimal' : 'numeric') as 'numeric' | 'decimal' } : {})}
      {...(options === undefined ? {} : { options })}
      {...(key === 'ai.global_quota_period' ? { optionLabels: AI_PERIOD_LABEL } : {})}
      onReset={() => {
        setDraft(aiFormValue(key, defaultValue));
        setFieldError(null);
        setMessage({ kind: 'ok', text: resetText(aiShownValue(key, defaultValue)) });
      }}
      onDraft={(value) => {
        setDraft(value);
        setFieldError(null);
      }}
      onSubmit={() => void submit()}
      inputRef={inputRef}
    />
  );
}

export function AiParametersCard({ params, onSaved, onPrecondition, onSessionLost, footer = null }: CardProps & { readonly footer?: React.ReactNode }): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'ai.owner.enabled');
  const enabled = enabledParam?.value === 'true';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const toggle = async (): Promise<void> => {
    if (busy || enabledParam === undefined) return;
    setBusy(true);
    setMessage(null);
    const result = await updateParameter('ai.owner.enabled', enabled ? 'false' : 'true', enabledParam.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? invalidMessage(result, AI_TOGGLE_BLOCKED) : SAVE_FAILED });
      setConfirming(false);
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setConfirming(false);
    setMessage({ kind: 'ok', text: result.value.value === 'true' ? 'Asistente habilitado.' : 'Asistente deshabilitado.' });
  };
  const rows = (keys: ReadonlyArray<Exclude<AiKey, 'ai.owner.enabled'>>): Array<JSX.Element | null> =>
    keys.map((key) => {
      const param = params.find((p) => p.key === key);
      return param === undefined || !param.writable ? null : <AiField key={key} param={param} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />;
    });
  const prompt = params.find((p) => p.key === 'ai.owner.system_prompt');
  return (
    <AdminCard titleId="ai-heading" title={AI_CARD_TITLE} purpose={AI_CARD_PURPOSE} testId="ai-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <SwitchBlock
          idBase="ai-switch"
          testId="param-ai.owner.enabled"
          enabled={enabled}
          fallbackEnabled={enabledParam.default === 'true'}
          message={message}
          onAsk={() => setConfirming(true)}
          confirm={
            confirming
              ? { title: enabled ? '¿Deshabilitar el asistente?' : '¿Habilitar el asistente?', hint: enabled ? AI_TOGGLE_HINT_OFF : AI_TOGGLE_HINT_ON, yes: enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar', danger: enabled, busy, onYes: () => void toggle(), onNo: () => setConfirming(false) }
              : null
          }
        />
      ) : null}
      {rows(AI_ROWS_BEFORE_PROMPT)}
      {prompt === undefined || !prompt.writable ? null : (
        <Disclosure idBase="ai-prompt" title="Texto base de asistente de usuario">
          <PromptParameterEditor param={prompt} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
        </Disclosure>
      )}
      {rows(AI_ROWS_AFTER_PROMPT)}
      {footer}
    </AdminCard>
  );
}
