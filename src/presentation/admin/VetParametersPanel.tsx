/**
 * Tarjeta «Asistente para veterinarios» de /admin → Parámetros (022, Bloque G, T3385; enmienda admin 1.11.0 APPROVED): interruptor `ai.vet.enabled` con confirmación en línea, INDEPENDIENTE del de «Asistente IA» (INV-022-005),
 * y el campo `ai.vet.daily_quota` (consultas por enlace y por IP al día), con `If-Match`. Mismo patrón que la tarjeta «Sugerencias»; el efecto en el vista compartida es inmediato.
 *
 * @implements REQ-VET22-003, REQ-VET22-004, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { PromptParameterEditor } from './PromptParameterEditor.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { Disclosure, SwitchBlock, resetText } from './param-ui.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import { VET_CARD_PURPOSE, VET_CARD_TITLE, VET_FIELD, VET_LINK_FIELD, VET_SAVED_SUFFIX, VET_TOGGLE_HINT_OFF, VET_TOGGLE_HINT_ON, validateVetQuota } from './vet-parameters-view.ts';

interface CardProps {
  readonly params: readonly ParameterView[];
  readonly viewerId: string | null;
  readonly onSaved: (view: ParameterView) => void;
  readonly onPrecondition: () => void;
  readonly onSessionLost: () => void;
}
type Message = { readonly kind: 'ok' | 'error'; readonly text: string } | null;

function VetQuotaField({ param, onSaved, onPrecondition, onSessionLost }: Pick<CardProps, 'onSaved' | 'onPrecondition' | 'onSessionLost'> & { readonly param: ParameterView }): JSX.Element {
  const text = param.key === 'ai.vet.link_total_cap' ? VET_LINK_FIELD : VET_FIELD;
  const [draft, setDraft] = useState(param.value);
  const [busy, setBusy] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setDraft(param.value), [param.value, param.etag]);
  const submit = async (): Promise<void> => {
    if (busy) return;
    setMessage(null);
    const check = validateVetQuota(draft, param.constraints);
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
    setMessage({ kind: 'ok', text: `${text.heading} ${VET_SAVED_SUFFIX}` });
  };
  return (
      <PromoFieldView
        testId={`param-${param.key}`}
        idPrefix={param.key === 'ai.vet.link_total_cap' ? 'vet-link-cap' : 'vet-daily-quota'}
        heading={text.heading}
        current={param.value}
        fallback={param.default}
        unit={param.key === 'ai.vet.link_total_cap' ? 'consultas por enlace' : 'consultas al día'}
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

export function VetParametersCard({ params, onSaved, onPrecondition, onSessionLost }: CardProps): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'ai.vet.enabled');
  const enabled = enabledParam?.value === 'true';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const toggle = async (): Promise<void> => {
    if (busy || enabledParam === undefined) return;
    setBusy(true);
    setMessage(null);
    const result = await updateParameter('ai.vet.enabled', enabled ? 'false' : 'true', enabledParam.etag);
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
    setMessage({ kind: 'ok', text: result.value.value === 'true' ? 'Asistente para veterinarios habilitado.' : 'Asistente para veterinarios deshabilitado.' });
  };
  const prompt = params.find((p) => p.key === 'ai.vet.system_prompt');
  return (
    <AdminCard titleId="vet-heading" title={VET_CARD_TITLE} purpose={VET_CARD_PURPOSE} testId="vet-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <SwitchBlock
          idBase="vet-switch"
          testId="param-ai.vet.enabled"
          enabled={enabled}
          fallbackEnabled={enabledParam.default === 'true'}
          message={message}
          onAsk={() => setConfirming(true)}
          confirm={
            confirming
              ? { title: enabled ? '¿Deshabilitar el asistente para veterinarios?' : '¿Habilitar el asistente para veterinarios?', hint: enabled ? VET_TOGGLE_HINT_OFF : VET_TOGGLE_HINT_ON, yes: enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar', danger: enabled, busy, onYes: () => void toggle(), onNo: () => setConfirming(false) }
              : null
          }
        />
      ) : null}
      {['ai.vet.daily_quota', 'ai.vet.link_total_cap'].map((key) => {
        const quota = params.find((p) => p.key === key);
        return quota === undefined || !quota.writable ? null : <VetQuotaField key={quota.key} param={quota} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />;
      })}
      {prompt === undefined || !prompt.writable ? null : (
        <Disclosure idBase="vet-prompt" title="Texto base de asistente de veterinario">
          <PromptParameterEditor param={prompt} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
        </Disclosure>
      )}
    </AdminCard>
  );
}
