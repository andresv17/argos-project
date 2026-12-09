/**
 * Asistente del veterinario en la vista compartida pública (022, Bloque G, #28, T3385; REQ-VET22-001, REQ-VET22-003, REQ-VET22-004, EDGE-022-009): chat de SOLO LECTURA bajo el resumen. Sin cuenta ni
 * consentimiento: el aviso de proveedor (el mismo corto de `assistant-2`, §6.1) se muestra SIEMPRE antes del campo. Si el servidor responde 404 al estado (función apagada, enlace sin autoridad o
 * inexistente) la sección se OCULTA por completo (D22-06 a); no se pinta en gris. Nada se guarda: la memoria de turnos vive solo en la página. Las respuestas se pintan como TEXTO.
 *
 * @implements REQ-VET22-001, REQ-VET22-003, REQ-VET22-004, EDGE-022-009, INV-022-007
 */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ASSISTANT_DISCLAIMER, ASSISTANT_NOTICE_INTRO, ASSISTANT_NOTICE_LEGAL_LEAD, ASSISTANT_NOTICE_TITLE, ASSISTANT_SEND, QUESTION_INVALID_TEXT, TYPING_TEXT, quotaLine, validateDraft } from '../assistant-view.ts';
import { createSharedAssistantApi, type SharedAssistantApi, type SharedAssistantFailure, type SharedAssistantStatusData } from '../shared-assistant-api.ts';
import { Button } from './Field.tsx';
import { NoticeLegalLine } from './NoticeLegalLine.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export const SHARED_ASSISTANT_TITLE = 'Pregúntale al asistente';
export const SHARED_ASSISTANT_LABEL = 'Tu pregunta sobre las mascotas de este enlace';
/** PROPUESTA de /keymaker (sin texto aprobado): errores de la vista pública. */
export const SHARED_ASSISTANT_ERRORS: Readonly<Record<'QUOTA' | 'UNAVAILABLE' | 'FAILED', string>> = {
  QUOTA: 'Este enlace o esta conexión ya usaron todas las consultas de hoy. Vuelve a intentarlo mañana a partir de las 00:00 (hora de Bogotá).',
  UNAVAILABLE: 'El asistente no puede responder ahora. Esta consulta no gastó tu cuota; inténtalo de nuevo en un rato.',
  FAILED: 'No se pudo enviar la pregunta. Inténtalo de nuevo.',
};
interface Turn {
  readonly question: string;
  readonly answer: string;
  readonly refused: boolean;
}

/** Vista presentacional (sin red ni efectos). */
export function SharedAssistantView(props: {
  readonly status: SharedAssistantStatusData;
  readonly draft: string;
  readonly turns: readonly Turn[];
  readonly pending: boolean;
  readonly error: string | null;
  readonly remaining: number;
  readonly onDraft: (value: string) => void;
  readonly onSubmit: () => void;
  readonly textareaRef?: React.RefObject<HTMLTextAreaElement>;
}): JSX.Element {
  const exhausted = props.remaining <= 0;
  return (
    <section aria-labelledby="shared-assistant-title" data-testid="shared-assistant" className="mx-auto mt-6 grid max-w-3xl min-w-0 gap-4 rounded-block border border-hairline bg-white p-4 sm:p-6 print-hide [overflow-wrap:anywhere]">
      <h2 id="shared-assistant-title" className="font-display text-2xl tracking-tight text-midnight">
        {SHARED_ASSISTANT_TITLE}
      </h2>
      <div className="grid gap-2 rounded-block border border-hairline bg-cream p-3" role="group" aria-labelledby="shared-assistant-notice-title">
        <h3 id="shared-assistant-notice-title" className="text-base font-semibold text-midnight">
          {ASSISTANT_NOTICE_TITLE}
        </h3>
        <p className="text-sm text-slate-800">{ASSISTANT_NOTICE_INTRO}</p>
        <NoticeLegalLine lead={ASSISTANT_NOTICE_LEGAL_LEAD} />
      </div>
      <p className="text-sm text-text-muted">{ASSISTANT_DISCLAIMER}</p>
      {/* Orden de Neo (2026-12-08): el chat vive en su propia tarjeta independiente (historial con scroll propio + campo), separada del aviso y de la cuota. */}
      <div data-testid="shared-assistant-chat" className="grid min-w-0 gap-3 rounded-block border border-hairline bg-cream/60 p-3 sm:p-4">
        <div role="log" aria-live="polite" aria-label="Conversación con el asistente" tabIndex={0} className="grid max-h-80 min-h-[4rem] content-start gap-3 overflow-y-auto rounded-block bg-white p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          {props.turns.length === 0 && !props.pending ? <p className="text-sm text-text-muted">Aquí aparecerá la conversación.</p> : null}
          {props.turns.map((turn, index) => (
            <div key={index} className="grid min-w-0 gap-2">
              <p className="ml-auto max-w-[85%] whitespace-pre-wrap break-words rounded-block bg-midnight/10 px-3 py-2 text-sm font-semibold text-midnight">{turn.question}</p>
              <p className="mr-auto max-w-[85%] whitespace-pre-wrap break-words rounded-block border border-hairline bg-white px-3 py-2 text-sm text-slate-800">{turn.answer}</p>
            </div>
          ))}
          {props.pending ? <p className="text-sm text-text-muted">{TYPING_TEXT}</p> : null}
        </div>
      {props.error === null ? null : <StatusBubble variant="error">{props.error}</StatusBubble>}
      <form
        noValidate
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          props.onSubmit();
        }}
        className="grid gap-2"
      >
        <label htmlFor="shared-assistant-question" className="text-sm font-semibold text-slate-800">
          {SHARED_ASSISTANT_LABEL}
        </label>
        <textarea
          id="shared-assistant-question"
          ref={props.textareaRef}
          rows={3}
          maxLength={props.status.limits.maxQuestionChars}
          value={props.draft}
          disabled={props.pending || exhausted}
          onChange={(e) => props.onDraft(e.target.value)}
          className="min-h-[96px] w-full rounded-block border border-border-strong bg-white px-4 py-3 text-sm text-slate-800 disabled:cursor-not-allowed disabled:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
        />
        <p className="text-xs text-text-muted">{exhausted ? SHARED_ASSISTANT_ERRORS.QUOTA : quotaLine(props.remaining, props.status.quota.dailyLimit)}</p>
        <div>
          <Button type="submit" disabled={props.pending || exhausted}>
            {ASSISTANT_SEND}
          </Button>
        </div>
      </form>
      </div>
    </section>
  );
}

/** Contenedor: pide el estado; ante cualquier 404 (o fallo) no pinta nada. */
export function SharedAssistant({ token, api }: { readonly token: string; readonly api?: SharedAssistantApi }): JSX.Element | null {
  const client = useRef(api ?? createSharedAssistantApi());
  const [status, setStatus] = useState<SharedAssistantStatusData | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [draft, setDraft] = useState('');
  const [turns, setTurns] = useState<readonly Turn[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    void client.current.status(token).then((result) => {
      if (!active || !result.ok) return;
      setStatus(result.value);
      setRemaining(result.value.quota.remaining);
    });
    return () => {
      active = false;
    };
  }, [token]);

  if (status === null) return null;
  const submit = async (): Promise<void> => {
    if (pending) return;
    const checked = validateDraft(draft);
    if (!checked.ok) return setError(QUESTION_INVALID_TEXT);
    setError(null);
    setPending(true);
    const result = await client.current.ask(token, checked.question, turns.slice(-status.limits.maxTurns).map((t) => ({ question: t.question, answer: t.answer })));
    setPending(false);
    if (!result.ok) {
      if (result.failure === 'HIDDEN') return setStatus(null);
      const kind: SharedAssistantFailure = result.failure;
      if (kind === 'QUOTA') setRemaining(0);
      return setError(kind === 'INVALID' ? QUESTION_INVALID_TEXT : SHARED_ASSISTANT_ERRORS[kind === 'QUOTA' ? 'QUOTA' : kind === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'FAILED']);
    }
    setTurns((prev) => [...prev, { question: checked.question, answer: result.value.answer, refused: result.value.refused }].slice(-status.limits.maxTurns));
    setRemaining(result.value.remainingQuota);
    setDraft('');
    textareaRef.current?.focus();
  };
  return <SharedAssistantView status={status} draft={draft} turns={turns} pending={pending} error={error} remaining={remaining} onDraft={setDraft} onSubmit={() => void submit()} textareaRef={textareaRef} />;
}
