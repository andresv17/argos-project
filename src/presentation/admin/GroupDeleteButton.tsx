/**
 * Botón «Eliminar este grupo» de la bandeja de /admin → Sugerencias (suggestions 0.3.0, `scope: GROUPS` con UN grupo): confirmación en línea sin frase, Escape cancela y el foco vuelve al botón.
 * Reutiliza `POST /api/admin/suggestions/cleanup` (borrado transaccional y auditoría `SUGGESTION_CLEANUP` sin PII). El mensaje lleva solo cifras.
 *
 * @implements REQ-SUG22-012, INV-022-003
 */
import { useEffect, useRef, useState } from 'react';
import { StatusBubble } from './StatusBubble.tsx';
import { cleanupGroups } from './suggestions-api.ts';
import { GROUP_DELETE_BUTTON, GROUP_DELETE_FAILED, GROUP_DELETE_HINT, GROUP_DELETE_QUESTION, GROUP_DELETE_YES, groupDeleted } from './suggestions-view.ts';

const RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${RING}`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;

export function GroupDeleteButton({ groupId, onSessionLost, onDone }: { readonly groupId: string; readonly onSessionLost: () => void; readonly onDone: () => void }): JSX.Element {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'success' | 'error'; readonly text: string } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLDivElement>(null);
  const wasConfirming = useRef(false);
  useEffect(() => {
    if (confirming) confirmRef.current?.focus();
    else if (wasConfirming.current) buttonRef.current?.focus();
    wasConfirming.current = confirming;
  }, [confirming]);
  const run = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await cleanupGroups([groupId]);
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    setConfirming(false);
    if (result.kind !== 'OK') return setMessage({ kind: 'error', text: GROUP_DELETE_FAILED });
    setMessage({ kind: 'success', text: groupDeleted(result.value.deletedSuggestions) });
    onDone();
  };
  return (
    <div className="grid gap-2" data-testid="group-delete">
      {!confirming ? (
        <div>
          <button ref={buttonRef} type="button" className={OUTLINE} onClick={() => setConfirming(true)}>
            {GROUP_DELETE_BUTTON}
          </button>
        </div>
      ) : (
        <div ref={confirmRef} role="group" tabIndex={-1} aria-labelledby={`group-delete-${groupId}`} onKeyDown={(e) => e.key === 'Escape' && !busy && setConfirming(false)} className={`grid gap-2 rounded-lg border border-slate-300 bg-cream p-3 ${RING}`}>
          <p id={`group-delete-${groupId}`} className="break-words text-base font-semibold text-text-primary">
            {GROUP_DELETE_QUESTION}
          </p>
          <p className="text-sm text-text-primary">{GROUP_DELETE_HINT}</p>
          <div className="grid gap-2 sm:flex sm:flex-wrap">
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${DANGER} ${busy ? 'opacity-70' : ''}`} onClick={() => void run()}>
              {busy ? 'Eliminando…' : GROUP_DELETE_YES}
            </button>
            <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={() => !busy && setConfirming(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {message === null ? null : <StatusBubble variant={message.kind}>{message.text}</StatusBubble>}
    </div>
  );
}
