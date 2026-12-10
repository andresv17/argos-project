/**
 * Tarjeta «Asistente para veterinarios» de /admin → Parámetros (022, Bloque G, T3385; enmienda admin 1.11.0 APPROVED): interruptor `ai.vet.enabled` con confirmación en línea, INDEPENDIENTE del de «Asistente IA» (INV-022-005),
 * y el campo `ai.vet.daily_quota` (consultas por enlace y por IP al día), con `If-Match`. Mismo patrón que la tarjeta «Sugerencias»; el efecto en el vista compartida es inmediato.
 *
 * @implements REQ-VET22-003, REQ-VET22-004, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { PromptParameterEditor } from './PromptParameterEditor.tsx';
import { ParamGroup } from './ParamGroup.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import { VET_CARD_PURPOSE, VET_CARD_TITLE, VET_DISABLED_TEXT, VET_ENABLED_TEXT, VET_FIELD, VET_LINK_FIELD, VET_SAVED_SUFFIX, VET_TOGGLE_HINT_OFF, VET_TOGGLE_HINT_ON, validateVetQuota } from './vet-parameters-view.ts';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const PRIMARY = `${BUTTON} border-midnight bg-midnight text-cream shadow-sm hover:bg-forest`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER_OUTLINE = `${BUTTON} border-danger bg-white text-danger hover:border-red-800 hover:text-red-800`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;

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
    <div className="grid min-w-0 gap-2">
      <p className="text-sm text-text-muted">
        Valor vigente: <span className="font-semibold text-text-primary">{param.value}</span>
      </p>
      <PromoFieldView
        testId={`param-${param.key}`}
        idPrefix={param.key === 'ai.vet.link_total_cap' ? 'vet-link-cap' : 'vet-daily-quota'}
        heading={text.heading}
        label={text.label}
        help={text.help}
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
    </div>
  );
}

export function VetParametersCard({ params, onSaved, onPrecondition, onSessionLost }: CardProps): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'ai.vet.enabled');
  const enabled = enabledParam?.value === 'true';
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
    else if (wasConfirming.current) toggleRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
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
  return (
    <AdminCard titleId="vet-heading" icon="settings" title={VET_CARD_TITLE} purpose={VET_CARD_PURPOSE} testId="vet-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <ParamGroup idBase="vet-block-switch" title="Interruptor" summary={enabled ? VET_ENABLED_TEXT : VET_DISABLED_TEXT}>
        <div data-testid="param-ai.vet.enabled" className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
          <h4 className="break-words text-base font-semibold text-text-primary">Interruptor del asistente para veterinarios</h4>
          <p className="mt-1 text-base font-semibold text-text-primary">{enabled ? VET_ENABLED_TEXT : VET_DISABLED_TEXT}</p>
          <p className="mt-1 text-sm text-text-muted">Por defecto: {VET_DISABLED_TEXT.toLowerCase()}.</p>
          {!confirming ? (
            <div className="mt-3">
              <button ref={toggleRef} type="button" className={enabled ? DANGER_OUTLINE : PRIMARY} onClick={() => setConfirming(true)}>
                {enabled ? 'Deshabilitar el asistente para veterinarios' : 'Habilitar el asistente para veterinarios'}
              </button>
            </div>
          ) : (
            <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby="confirm-vet-toggle" className={`mt-3 rounded-lg border border-slate-300 bg-cream p-3 ${FOCUS_RING}`}>
              <p id="confirm-vet-toggle" className="break-words text-base font-semibold text-text-primary">
                {enabled ? '¿Deshabilitar el asistente para veterinarios?' : '¿Habilitar el asistente para veterinarios?'}
              </p>
              <p className="mt-1 text-sm text-text-primary">{enabled ? VET_TOGGLE_HINT_OFF : VET_TOGGLE_HINT_ON}</p>
              <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${enabled ? DANGER : PRIMARY} ${busy ? 'opacity-70' : ''}`} onClick={() => void toggle()}>
                  {busy ? 'Guardando…' : enabled ? 'Confirmar deshabilitar' : 'Confirmar habilitar'}
                </button>
                <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={() => !busy && setConfirming(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
          {message === null ? null : (
            <div className="mt-3">
              <StatusBubble variant={message.kind === 'ok' ? 'success' : 'error'}>{message.text}</StatusBubble>
            </div>
          )}
        </div>
        </ParamGroup>
      ) : null}
      {(() => {
        const fields = ['ai.vet.daily_quota', 'ai.vet.link_total_cap'].map((key) => params.find((p) => p.key === key)).filter((p): p is ParameterView => p !== undefined && p.writable);
        return fields.length === 0 ? null : (
          <ParamGroup idBase="vet-block-quota" title="Cupo" summary="Consultas al día y consultas por enlace.">
            {fields.map((quota) => (
              <VetQuotaField key={quota.key} param={quota} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
            ))}
          </ParamGroup>
        );
      })()}
      {(() => {
        const prompt = params.find((p) => p.key === 'ai.vet.system_prompt');
        return prompt === undefined || !prompt.writable ? null : (
          <ParamGroup idBase="vet-block-prompt" title="Instrucciones" summary="Rol, tono y alcance de ayuda del asistente (las reglas de seguridad son fijas).">
            <PromptParameterEditor param={prompt} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
          </ParamGroup>
        );
      })()}
    </AdminCard>
  );
}
