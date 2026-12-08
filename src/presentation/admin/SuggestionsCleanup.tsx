/**
 * Tarjeta «Limpiar la bandeja» de /admin → Sugerencias (suggestions 0.3.0), calcada de «Reiniciar cuota de escenas»: botón, confirmación en línea y, para vaciar todo, escribir la frase exacta
 * `VACIAR SUGERENCIAS`. Solo cifras en el mensaje (sin texto de sugerencias ni autores). El foco vuelve al botón al cancelar o terminar.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { cleanupAllSuggestions } from './suggestions-api.ts';
import { CLEANUP_BUTTON, CLEANUP_CONFIRM_TITLE, CLEANUP_CONFIRM_YES, CLEANUP_FAILED, CLEANUP_HEADING, CLEANUP_HINT, CLEANUP_PHRASE, CLEANUP_PHRASE_LABEL, CLEANUP_PHRASE_WRONG, cleanupDone } from './suggestions-view.ts';

const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${RING}`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;

export function SuggestionsCleanup({ onSessionLost, onDone }: { readonly onSessionLost: () => void; readonly onDone: () => void }): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'success' | 'error'; readonly text: string } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const phraseRef = useRef<HTMLInputElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) phraseRef.current?.focus();
    else if (wasConfirming.current) buttonRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
  const close = (): void => {
    setConfirming(false);
    setPhrase('');
  };
  const run = async (): Promise<void> => {
    if (busy) return;
    if (phrase !== CLEANUP_PHRASE) return setMessage({ kind: 'error', text: CLEANUP_PHRASE_WRONG });
    setBusy(true);
    setMessage(null);
    const result = await cleanupAllSuggestions(phrase);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    close();
    if (result.kind !== 'OK') return setMessage({ kind: 'error', text: CLEANUP_FAILED });
    setMessage({ kind: 'success', text: cleanupDone(result.value.deletedSuggestions, result.value.deletedGroups) });
    onDone();
  };
  return (
    <section aria-labelledby="suggestions-cleanup-title" data-testid="suggestions-cleanup" className="mt-6 min-w-0 max-w-full rounded-2xl border border-slate-200 bg-slate-50 p-5 [overflow-wrap:anywhere]">
      <h3 id="suggestions-cleanup-title" className="break-words text-base font-semibold text-text-primary">
        {CLEANUP_HEADING}
      </h3>
      <p className="mt-1 text-sm text-text-muted">{CLEANUP_HINT}</p>
      {!confirming ? (
        <div className="mt-3">
          <button ref={buttonRef} type="button" className={OUTLINE} onClick={() => setConfirming(true)}>
            {CLEANUP_BUTTON}
          </button>
        </div>
      ) : (
        <div role="group" aria-labelledby="suggestions-cleanup-confirm" onKeyDown={(e) => e.key === 'Escape' && !busy && close()} className="mt-3 grid gap-2 rounded-lg border border-slate-300 bg-cream p-3">
          <p id="suggestions-cleanup-confirm" className="break-words text-base font-semibold text-text-primary">
            {CLEANUP_CONFIRM_TITLE}
          </p>
          <label htmlFor="suggestions-cleanup-phrase" className="text-sm font-semibold text-text-primary">
            {CLEANUP_PHRASE_LABEL}
          </label>
          <input
            id="suggestions-cleanup-phrase"
            ref={phraseRef}
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            className={`min-h-12 w-full rounded-xl border border-slate-500 bg-white px-3 text-base text-text-primary ${RING}`}
          />
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${DANGER} ${busy ? 'opacity-70' : ''}`} onClick={() => void run()}>
              {busy ? 'Vaciando…' : CLEANUP_CONFIRM_YES}
            </button>
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={() => !busy && close()}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {message === null ? null : (
        <div className="mt-3">
          <StatusBubble variant={message.kind}>{message.text}</StatusBubble>
        </div>
      )}
    </section>
  );
}
