/**
 * Tarjeta «Limpiar la bandeja» de /admin → Sugerencias (suggestions 0.3.0), calcada de «Reiniciar cuota de escenas»: botón, confirmación en línea y, para vaciar todo, escribir la frase exacta
 * `VACIAR SUGERENCIAS`. Solo cifras en el mensaje (sin texto de sugerencias ni autores). El foco vuelve al botón al cancelar o terminar.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { DANGER, FIELD, FIELD_LABEL, ROW, ROW_TITLE } from './param-ui.tsx';
import { cleanupAllSuggestions } from './suggestions-api.ts';
import { CLEANUP_BUTTON, CLEANUP_FAILED, CLEANUP_HEADING, CLEANUP_HINT, CLEANUP_PHRASE, CLEANUP_PHRASE_LABEL, CLEANUP_PHRASE_WRONG, cleanupDone } from './suggestions-view.ts';

/** Zona de peligro del prototipo T3614: borde danger de 2 px, el campo con la frase siempre visible y el botón «Vaciar sugerencias» deshabilitado (aria-disabled) hasta que la frase coincide. */
export function SuggestionsCleanup({ onSessionLost, onDone }: { readonly onSessionLost: () => void; readonly onDone: () => void }): JSX.Element {
  const [phrase, setPhrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'success' | 'error'; readonly text: string } | null>(null);
  const phraseRef = useRef<HTMLInputElement>(null);
  const ready = phrase === CLEANUP_PHRASE;
  const run = async (): Promise<void> => {
    if (busy) return;
    if (!ready) {
      setMessage({ kind: 'error', text: CLEANUP_PHRASE_WRONG });
      phraseRef.current?.focus();
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await cleanupAllSuggestions(phrase);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    setPhrase('');
    if (result.kind !== 'OK') return setMessage({ kind: 'error', text: CLEANUP_FAILED });
    setMessage({ kind: 'success', text: cleanupDone(result.value.deletedSuggestions, result.value.deletedGroups) });
    onDone();
  };
  return (
    <div data-testid="suggestions-cleanup" className={ROW}>
      <section aria-labelledby="suggestions-cleanup-title" className="grid min-w-0 gap-3 rounded-2xl border-2 border-danger bg-white p-4">
        <h5 id="suggestions-cleanup-title" className={`${ROW_TITLE} !text-danger`}>
          {CLEANUP_HEADING}
        </h5>
        <p className="text-sm text-text-muted">{CLEANUP_HINT}</p>
        <div className="grid gap-1">
          <label htmlFor="suggestions-cleanup-phrase" className={FIELD_LABEL}>
            {CLEANUP_PHRASE_LABEL}
          </label>
          <input
            id="suggestions-cleanup-phrase"
            ref={phraseRef}
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            className={FIELD}
          />
        </div>
        <div>
          <button type="button" aria-disabled={busy || !ready ? 'true' : undefined} className={`${DANGER} ${busy || !ready ? 'cursor-not-allowed !border-slate-200 !bg-slate-100 !text-text-muted hover:!bg-slate-100' : ''}`} onClick={() => void run()}>
            {busy ? 'Vaciando…' : CLEANUP_BUTTON}
          </button>
        </div>
        {message === null ? null : <StatusBubble variant={message.kind}>{message.text}</StatusBubble>}
      </section>
    </div>
  );
}
