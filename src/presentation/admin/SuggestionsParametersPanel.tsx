/**
 * Tarjeta «Sugerencias» de /admin → Parámetros (022, T3312; enmienda admin 1.10.0): interruptor con confirmación en línea (INV-022-005; independiente del asistente) y un campo por cada una de las
 * 3 claves restantes (cupo diario, tope de pendientes y texto de cabecera), con `If-Match`. Mismo patrón que la tarjeta «Asistente IA»; el efecto en el portal es inmediato.
 *
 * @implements REQ-SUG22-002, REQ-SUG22-008, REQ-SUG22-010, INV-022-005
 */
import { useEffect, useRef, useState } from 'react';
import { AdminCard } from './AdminCard.tsx';
import { AiField } from './AiParametersPanel.tsx';
import { ParamGroup } from './ParamGroup.tsx';
import { PromoFieldView } from './PromoParameterEditors.tsx';
import { StatusBubble } from './StatusBubble.tsx';
import { SuggestionsCleanup } from './SuggestionsCleanup.tsx';
import { SuggestionsTeamPanel } from './SuggestionsTeamPanel.tsx';
import { canSeeAdministrators, type SelfView } from './administrators-view.ts';
import { updateParameter, type ParameterView } from './parameters-api.ts';
import { SAVE_FAILED, SAVE_PRECONDITION, invalidMessage } from './parameters-view.ts';
import {
  SUGGESTIONS_CARD_PURPOSE,
  SUGGESTIONS_CARD_TITLE,
  SUGGESTIONS_DISABLED_TEXT,
  SUGGESTIONS_ENABLED_TEXT,
  SUGGESTIONS_FIELD,
  SUGGESTIONS_FIELD_KEYS,
  SUGGESTIONS_HEADER_EMPTY,
  SUGGESTIONS_SAVED_SUFFIX,
  SUGGESTIONS_TOGGLE_HINT_OFF,
  SUGGESTIONS_TOGGLE_HINT_ON,
  validateSuggestionsField,
} from './suggestions-parameters-view.ts';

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
    <div className="grid min-w-0 gap-2">
      <p className="text-sm text-text-muted">
        Valor vigente: <span className="font-semibold text-text-primary">{param.value === '' ? SUGGESTIONS_HEADER_EMPTY : param.value}</span>
      </p>
      <PromoFieldView
        testId={`param-${param.key}`}
        idPrefix={`sug-${key.replace(/[^a-z]+/g, '-')}`}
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

/** 023 (T3618, D23-25 e): la tarjeta reune tambien la cabecera (texto y foto), los operadores (agregar y eliminar) y la limpieza de bandeja (solo SUPER_ADMIN); la pestaña Sugerencias solo gestiona las recibidas. */
export function SuggestionsParametersCard({ params, onSaved, onPrecondition, onSessionLost, self = null }: CardProps & { readonly self?: SelfView | null }): JSX.Element {
  const enabledParam = params.find((p) => p.key === 'suggestions.enabled');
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
  return (
    <AdminCard titleId="suggestions-heading" icon="settings" title={SUGGESTIONS_CARD_TITLE} purpose={SUGGESTIONS_CARD_PURPOSE} testId="suggestions-parameters" onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)}>
      {enabledParam !== undefined ? (
        <ParamGroup idBase="sug-block-switch" title="Interruptor" summary={enabled ? SUGGESTIONS_ENABLED_TEXT : SUGGESTIONS_DISABLED_TEXT}>
        <div data-testid="param-suggestions.enabled" className="min-w-0 max-w-full rounded-xl border border-slate-300 bg-white p-4 [overflow-wrap:anywhere]">
          <h4 className="break-words text-base font-semibold text-text-primary">Interruptor de sugerencias</h4>
          <p className="mt-1 text-base font-semibold text-text-primary">{enabled ? SUGGESTIONS_ENABLED_TEXT : SUGGESTIONS_DISABLED_TEXT}</p>
          <p className="mt-1 text-sm text-text-muted">Por defecto: {SUGGESTIONS_DISABLED_TEXT.toLowerCase()}.</p>
          {!confirming ? (
            <div className="mt-3">
              <button ref={toggleRef} type="button" className={enabled ? DANGER_OUTLINE : PRIMARY} onClick={() => setConfirming(true)}>
                {enabled ? 'Deshabilitar las sugerencias' : 'Habilitar las sugerencias'}
              </button>
            </div>
          ) : (
            <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby="confirm-suggestions-toggle" className={`mt-3 rounded-lg border border-slate-300 bg-cream p-3 ${FOCUS_RING}`}>
              <p id="confirm-suggestions-toggle" className="break-words text-base font-semibold text-text-primary">
                {enabled ? '¿Deshabilitar las sugerencias?' : '¿Habilitar las sugerencias?'}
              </p>
              <p className="mt-1 text-sm text-text-primary">{enabled ? SUGGESTIONS_TOGGLE_HINT_OFF : SUGGESTIONS_TOGGLE_HINT_ON}</p>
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
      <ParamGroup idBase="sug-block-quotas" title="Cupos" summary="Sugerencias por persona al día y tope de pendientes.">
        {SUGGESTIONS_FIELD_KEYS.map((key) => {
          const param = params.find((p) => p.key === key);
          return param === undefined || !param.writable ? null : <SuggestionsField key={key} param={param} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />;
        })}
      </ParamGroup>
      {(() => {
        const embedding = params.find((p) => p.key === 'ai.embedding_model');
        return embedding === undefined || !embedding.writable ? null : (
          <ParamGroup idBase="sug-block-grouping" title="Modelo" summary="Modelo de embeddings con el que se agrupan las sugerencias.">
            <AiField param={embedding} onSaved={onSaved} onPrecondition={onPrecondition} onSessionLost={onSessionLost} />
          </ParamGroup>
        );
      })()}
      <SuggestionsTeamPanel onSessionLost={onSessionLost} />
      {canSeeAdministrators(self) ? <SuggestionsCleanup onSessionLost={onSessionLost} onDone={() => undefined} /> : null}
    </AdminCard>
  );
}
