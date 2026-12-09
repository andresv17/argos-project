/**
 * Tarjeta «Asistente IA» de /admin → Parámetros (022, T3271; enmienda admin 1.8.0): interruptor con confirmación en línea (INV-022-005; el servidor responde 422 si se enciende con el proveedor real
 * sin modelo o sin tope USD fijados) y un campo por cada una de las 8 claves restantes (cupos, tope global, modelo, embeddings, tope mensual en USD enteros, alerta y tarifas estimadas), con
 * `If-Match`. Mismo patrón que los editores de «Cuentas, estadísticas y visitas»; el efecto en el portal es inmediato.
 *
 * @implements REQ-IAD22-004, REQ-IAD22-005, REQ-IAD22-008, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { ParamGroup } from './ParamGroup.tsx';
import { PromptParameterEditor } from './PromptParameterEditor.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_INVALID, SAVE_PRECONDITION } from './parameters-view.ts';
import {
  AI_CARD_PURPOSE,
  AI_CARD_TITLE,
  AI_DISABLED_TEXT,
  AI_ENABLED_TEXT,
  AI_FIELD,
  AI_GROUPS,
  aiOptionsFor,
  aiDefaultFor,
  aiHelpFor,
  AI_OPTIONS_HELP,
  AI_OPTION_UNVERIFIED,
  AI_SAVED_SUFFIX,
  AI_TOGGLE_BLOCKED,
  AI_TOGGLE_HINT_OFF,
  AI_TOGGLE_HINT_ON,
  aiDisplayValue,
  validateAiField,
  type AiKey,
} from './ai-parameters-view.ts';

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

export function AiField({ param, onSaved, onPrecondition, onSessionLost }: Pick<CardProps, 'onSaved' | 'onPrecondition' | 'onSessionLost'> & { readonly param: ParameterView }): JSX.Element {
  const key = param.key as Exclude<AiKey, 'ai.owner.enabled'>;
  const text = AI_FIELD[key];
  const options = aiOptionsFor(key);
  const initial = (value: string): string => (value === '' && options !== undefined ? aiDefaultFor(key) ?? '' : value);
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
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? SAVE_INVALID : SAVE_FAILED });
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setMessage({ kind: 'ok', text: `${text.heading} ${AI_SAVED_SUFFIX}` });
  };
  return (
    <div className="grid min-w-0 gap-2">
      <p className="text-sm text-text-muted">
        Valor vigente: <span className="font-semibold text-text-primary">{aiDisplayValue(param)}</span>
      </p>
      <PromoFieldView
        testId={`param-${param.key}`}
        idPrefix={`ai-${key.replace(/[^a-z]+/g, '-')}`}
        heading={text.heading}
        label={text.label}
        help={options === undefined || key === 'ai.model' ? aiHelpFor(key, param.value) : `${aiHelpFor(key, param.value)} ${AI_OPTIONS_HELP}`}
        draft={draft}
        busy={busy}
        fieldError={fieldError}
        message={message}
        {...(text.kind === 'integer' ? { inputMode: 'numeric' as const } : {})}
        {...(options === undefined ? {} : key === 'ai.model' ? { options } : { options, optionSuffix: AI_OPTION_UNVERIFIED })}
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

export function AiParametersCard({ params, onSaved, onPrecondition, onSessionLost }: CardProps): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'ai.owner.enabled');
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
    const result = await updateParameter('ai.owner.enabled', enabled ? 'false' : 'true', enabledParam.etag);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'PRECONDITION' ? SAVE_PRECONDITION : result.kind === 'INVALID' ? AI_TOGGLE_BLOCKED : SAVE_FAILED });
      setConfirming(false);
      if (result.kind === 'PRECONDITION') onPrecondition();
      return;
    }
    onSaved(result.value);
    setConfirming(false);
    setMessage({ kind: 'ok', text: result.value.value === 'true' ? 'Asistente habilitado.' : 'Asistente deshabilitado.' });
  };
  return (
    <AdminCard titleId="ai-heading" icon="settings" title={AI_CARD_TITLE} purpose={AI_CARD_PURPOSE} testId="ai-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <ParamGroup idBase="ai-block-switch" title="Interruptor" summary={enabled ? AI_ENABLED_TEXT : AI_DISABLED_TEXT}>
        <div data-testid="param-ai.owner.enabled" className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
          <h4 className="break-words text-base font-semibold text-text-primary">Interruptor del asistente</h4>
          <p className="mt-1 text-base font-semibold text-text-primary">{enabled ? AI_ENABLED_TEXT : AI_DISABLED_TEXT}</p>
          <p className="mt-1 text-sm text-text-muted">Por defecto: {AI_DISABLED_TEXT.toLowerCase()}.</p>
          {!confirming ? (
            <div className="mt-3">
              <button ref={toggleRef} type="button" className={enabled ? DANGER_OUTLINE : PRIMARY} onClick={() => setConfirming(true)}>
                {enabled ? 'Deshabilitar el asistente' : 'Habilitar el asistente'}
              </button>
            </div>
          ) : (
            <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby="confirm-ai-toggle" className="mt-3 rounded-lg border border-slate-300 bg-cream p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
              <p id="confirm-ai-toggle" className="break-words text-base font-semibold text-text-primary">
                {enabled ? '¿Deshabilitar el asistente?' : '¿Habilitar el asistente?'}
              </p>
              <p className="mt-1 text-sm text-text-primary">{enabled ? AI_TOGGLE_HINT_OFF : AI_TOGGLE_HINT_ON}</p>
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
      {AI_GROUPS.map((group) => {
        const fields = group.keys.map((key) => params.find((p) => p.key === key)).filter((p): p is ParameterView => p !== undefined && p.writable);
        return fields.length === 0 ? null : (
          <ParamGroup key={group.id} idBase={`ai-block-${group.id}`} title={group.title} summary={group.summary}>
            {fields.map((param) => (
              <AiField key={param.key} param={param} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
            ))}
          </ParamGroup>
        );
      })}
      {(() => {
        const prompt = params.find((p) => p.key === 'ai.owner.system_prompt');
        return prompt === undefined || !prompt.writable ? null : (
          <ParamGroup idBase="ai-block-prompt" title="Instrucciones" summary="Rol, tono y alcance de ayuda del asistente (las reglas de seguridad son fijas).">
            <PromptParameterEditor param={prompt} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
          </ParamGroup>
        );
      })()}
    </AdminCard>
  );
}
