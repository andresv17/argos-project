/**
 * Reinicio de cuota de ADMINISTRADORES de una tarjeta de uso de `/admin → Parámetros` (023, Bloque D, T3618; prototipo T3614 aprobado por Neo; REQ-ADM23-010, D23-25 c). Solo se monta para `SUPER_ADMIN`
 * (el servidor lo vuelve a exigir). Reinicia a TODOS los `SUPER_ADMIN` a la vez y nunca a usuarios. Confirmación en línea con casilla (sin ventana modal): el foco pasa al panel y vuelve al botón al cerrar.
 *
 * @implements REQ-ADM23-010, REQ-ADM23-009
 */
import { useEffect, useRef, useState } from 'react';
import type { ParamOutcome } from './parameters-api.ts';
import { StatusBubble } from './StatusBubble.tsx';

export const RESET_ADMINS_LABEL = 'Reiniciar cuota de administradores';
export const RESET_ADMINS_CONFIRM_TITLE = 'Confirmar reinicio';
export const RESET_ADMINS_CONFIRM_TEXT = 'Se pondrá a cero el consumo de todos los SUPER_ADMIN. Queda un registro de auditoría sin datos personales.';
export const RESET_ADMINS_CHECK = 'Entiendo el alcance y quiero reiniciar la cuota.';
export const RESET_ADMINS_NEED_CHECK = 'Marca la casilla para confirmar el reinicio.';
export const RESET_ADMINS_DONE = 'Cuota reiniciada para todos los SUPER_ADMIN. Quedó registrado en la auditoría.';
export const RESET_ADMINS_FAILED = 'No se pudo reiniciar la cuota. Inténtalo de nuevo.';
export const RESET_ADMINS_CONFLICT = 'Otra operación cambió el contador mientras se reiniciaba. Inténtalo de nuevo.';

const FOCUS_RING = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';
const BUTTON = `inline-flex min-h-12 w-full items-center justify-center rounded-xl border px-5 text-sm font-semibold sm:w-auto ${FOCUS_RING}`;
const OUTLINE = `${BUTTON} border-midnight bg-white text-midnight hover:bg-admin-meadow`;
const DANGER = `${BUTTON} border-danger bg-danger text-white hover:bg-red-800`;

export function AdministratorsQuotaReset({ idBase, run, onSessionLost }: { readonly idBase: string; readonly run: () => Promise<ParamOutcome<unknown>>; readonly onSessionLost: () => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ readonly kind: 'ok' | 'error'; readonly text: string } | null>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const checkRef = useRef<HTMLInputElement>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) checkRef.current?.focus();
    else if (wasOpen.current) openRef.current?.focus();
    wasOpen.current = open;
  }, [open]);
  const close = (): void => {
    if (busy) return;
    setOpen(false);
    setChecked(false);
  };
  const confirm = async (): Promise<void> => {
    if (busy) return;
    if (!checked) {
      setMessage({ kind: 'error', text: RESET_ADMINS_NEED_CHECK });
      checkRef.current?.focus();
      return;
    }
    setBusy(true);
    setMessage(null);
    const result = await run();
    setBusy(false);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind !== 'OK') {
      setMessage({ kind: 'error', text: result.kind === 'CONFLICT' ? RESET_ADMINS_CONFLICT : RESET_ADMINS_FAILED });
      return;
    }
    setOpen(false);
    setChecked(false);
    setMessage({ kind: 'ok', text: RESET_ADMINS_DONE });
  };
  return (
    <div data-testid={`${idBase}-admins-reset`} className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-5" onKeyDown={(e) => e.key === 'Escape' && close()}>
      <h5 className="break-words text-base font-semibold text-text-primary">{RESET_ADMINS_LABEL}</h5>
      <div>
        <button ref={openRef} type="button" aria-expanded={open ? 'true' : 'false'} aria-controls={`${idBase}-admins-panel`} className={OUTLINE} onClick={() => (open ? close() : setOpen(true))}>
          {RESET_ADMINS_LABEL}
        </button>
      </div>
      <div id={`${idBase}-admins-panel`} role="group" aria-labelledby={`${idBase}-admins-title`} hidden={!open} className="grid gap-3 rounded-xl border border-slate-300 bg-cream p-4">
        <h5 id={`${idBase}-admins-title`} className="break-words text-base font-semibold text-text-primary">
          {RESET_ADMINS_CONFIRM_TITLE}
        </h5>
        <p className="text-sm text-text-primary">{RESET_ADMINS_CONFIRM_TEXT}</p>
        <div className="flex min-h-12 items-center gap-3">
          <input ref={checkRef} id={`${idBase}-admins-ok`} type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className={`h-5 w-5 ${FOCUS_RING}`} />
          <label htmlFor={`${idBase}-admins-ok`} className="text-sm font-semibold text-text-primary">
            {RESET_ADMINS_CHECK}
          </label>
        </div>
        <div className="grid gap-2 sm:flex sm:flex-wrap">
          <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${DANGER} ${busy ? 'opacity-70' : ''}`} onClick={() => void confirm()}>
            {busy ? 'Reiniciando…' : RESET_ADMINS_CONFIRM_TITLE}
          </button>
          <button type="button" aria-disabled={busy ? 'true' : undefined} className={OUTLINE} onClick={close}>
            Cancelar
          </button>
        </div>
      </div>
      {message === null ? null : message.kind === 'error' ? (
        <StatusBubble variant="error">{message.text}</StatusBubble>
      ) : (
        <StatusBubble variant="success">{message.text}</StatusBubble>
      )}
    </div>
  );
}
