/**
 * Lista de cuentas con contraseña en «Administradores» (021, Bloque O, T3118; REQ-ADM21-010, REQ-ADM21-012, EDGE-021-029, INV-021-009). Muestra usuario, rol (en español) y estado de las cuentas
 * de `passwordAdmins` (dato que ya devuelve `GET /api/admin/administrators`) con «Desactivar» y «Reactivar» sobre las rutas existentes. Desactivar pide confirmación en línea con `StatusBubble`
 * de advertencia (sin ventana modal), recibe el foco al abrirse y lo devuelve al botón al cancelar; desactivar revoca de inmediato las sesiones de la cuenta. Errores y éxitos con `StatusBubble`.
 * Objetivos táctiles >= 44 px. Nunca hay huella ni contraseña en la vista. Sin acciones sobre la propia cuenta (el servidor también lo impide).
 *
 * @implements REQ-ADM21-010, REQ-ADM21-012, EDGE-021-029, INV-021-009
 */
import { useEffect, useRef, useState } from 'react';
import { setPasswordAdminStatus, type PasswordAdminRow } from './admin-password-api.ts';
import { ROLE_LABEL, errorMessage } from './administrators-view.ts';
import { FOCUS_RING, OUTLINE_BUTTON } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export type { PasswordAdminRow } from './admin-password-api.ts';

const STATUS_TEXT: Readonly<Record<PasswordAdminRow['status'], string>> = { ACTIVE: 'Activo', DISABLED: 'Desactivado' };
const DANGER_OUTLINE = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-full border border-danger bg-white px-5 text-sm font-semibold text-danger hover:bg-admin-cream sm:w-auto ${FOCUS_RING}`;
const DANGER = `inline-flex min-h-12 min-w-12 w-full items-center justify-center rounded-full border border-danger bg-danger px-5 text-sm font-semibold text-white hover:bg-red-800 sm:w-auto ${FOCUS_RING}`;

export interface PasswordAdminListViewProps {
  readonly items: readonly PasswordAdminRow[];
  /** Identificador de la cuenta de quien mira, si es una cuenta con contraseña: sin acciones sobre ella. */
  readonly selfId: string | null;
  readonly confirmingId: string | null;
  readonly busy: boolean;
  /** Código `ERR-*` del último intento fallido (o `null`). */
  readonly failure: string | null;
  readonly done: string | null;
  readonly onDisable: (row: PasswordAdminRow) => void;
  readonly onConfirm: (row: PasswordAdminRow) => void;
  readonly onCancel: () => void;
  readonly onReactivate: (row: PasswordAdminRow) => void;
  readonly confirmRef?: React.RefObject<HTMLDivElement> | undefined;
}

export function PasswordAdminListView(props: PasswordAdminListViewProps): JSX.Element {
  const { items, selfId, confirmingId, busy } = props;
  return (
    <section aria-labelledby="pwd-admins-heading" className="mt-6 grid gap-3">
      <h3 id="pwd-admins-heading" className="text-base font-semibold text-text-primary">
        Cuentas con contraseña
      </h3>
      {props.failure !== null ? <StatusBubble variant="error">{errorMessage(props.failure)}</StatusBubble> : null}
      {props.done !== null ? <StatusBubble variant="success">{props.done}</StatusBubble> : null}
      {items.length === 0 ? (
        <p className="text-base text-text-primary">Aún no hay cuentas con contraseña.</p>
      ) : (
        <ul className="grid grid-cols-[minmax(0,1fr)] gap-3" aria-label="Cuentas con contraseña">
          {items.map((row) => {
            const isSelf = row.accountId === selfId;
            const confirming = confirmingId === row.accountId;
            return (
              <li key={row.accountId} data-testid="password-admin-row" className="rounded-2xl border border-slate-100 bg-white p-4">
                <p className="break-words text-base font-semibold text-midnight">{row.username}</p>
                <p className="mt-1 text-sm text-text-muted">
                  <span data-testid="password-admin-status">{STATUS_TEXT[row.status]}</span> · {ROLE_LABEL[row.role]}
                  {isSelf ? ' · Tú' : ''}
                </p>
                {row.mustChangePassword && row.status === 'ACTIVE' ? <p className="mt-1 text-sm text-text-muted">Debe cambiar la contraseña temporal en su primer acceso.</p> : null}
                {confirming ? (
                  <div ref={props.confirmRef} role="group" tabIndex={-1} aria-labelledby={`pwd-confirm-${row.accountId}`} className={`mt-3 grid gap-3 ${FOCUS_RING}`}>
                    <StatusBubble variant="warning">
                      <span id={`pwd-confirm-${row.accountId}`} className="block font-semibold">
                        ¿Desactivar la cuenta {row.username}?
                      </span>
                      Se cerrará sus sesiones de inmediato y no podrá entrar hasta que la reactives. No se borra nada.
                    </StatusBubble>
                    <div className="grid gap-2 sm:flex sm:flex-wrap">
                      <button type="button" aria-disabled={busy ? 'true' : undefined} className={`${DANGER} ${busy ? 'opacity-70' : ''}`} onClick={() => props.onConfirm(row)}>
                        {busy ? 'Guardando…' : 'Sí, desactivar'}
                      </button>
                      <button type="button" aria-label={`Cancelar: ${row.username}`} aria-disabled={busy ? 'true' : undefined} className={OUTLINE_BUTTON} onClick={props.onCancel}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : isSelf ? null : (
                  <div className="mt-3 grid gap-2 sm:flex sm:flex-wrap">
                    {row.status === 'ACTIVE' ? (
                      <button type="button" data-action="DISABLE" data-account-id={row.accountId} aria-label={`Desactivar a ${row.username}`} aria-disabled={busy ? 'true' : undefined} className={`${DANGER_OUTLINE} ${busy ? 'opacity-70' : ''}`} onClick={() => props.onDisable(row)}>
                        Desactivar
                      </button>
                    ) : (
                      <button type="button" data-action="REACTIVATE" data-account-id={row.accountId} aria-label={`Reactivar a ${row.username}`} aria-disabled={busy ? 'true' : undefined} className={`${OUTLINE_BUTTON} ${busy ? 'opacity-70' : ''}`} onClick={() => props.onReactivate(row)}>
                        Reactivar
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export interface PasswordAdminListProps {
  readonly items: readonly PasswordAdminRow[];
  readonly selfId: string | null;
  /** Tras una escritura correcta: recarga la lista (el padre vuelve a pedir `GET /administrators`). */
  readonly onChanged: () => Promise<void>;
  readonly onSessionLost: () => void;
}

export function PasswordAdminList({ items, selfId, onChanged, onSessionLost }: PasswordAdminListProps): JSX.Element {
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [restoreFocus, setRestoreFocus] = useState(0);
  const confirmRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<string | null>(null);

  useEffect(() => {
    if (confirmingId !== null) confirmRef.current?.focus();
  }, [confirmingId]);
  useEffect(() => {
    if (restoreFocus === 0 || confirmingId !== null || triggerRef.current === null) return;
    document.querySelector<HTMLElement>(`[data-account-id="${triggerRef.current}"]`)?.focus();
  }, [restoreFocus, confirmingId]);

  const run = async (row: PasswordAdminRow, to: 'ACTIVE' | 'DISABLED'): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setFailure(null);
    setDone(null);
    const result = await setPasswordAdminStatus(row.accountId, to);
    setBusy(false);
    setConfirmingId(null);
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    if (result.kind === 'ERROR') {
      setFailure(result.code ?? 'ERR-UNKNOWN');
      return;
    }
    setDone(to === 'DISABLED' ? `La cuenta ${row.username} quedó desactivada.` : `La cuenta ${row.username} quedó activa de nuevo.`);
    await onChanged();
    setRestoreFocus((n) => n + 1);
  };

  return (
    <PasswordAdminListView
      items={items}
      selfId={selfId}
      confirmingId={confirmingId}
      busy={busy}
      failure={failure}
      done={done}
      confirmRef={confirmRef}
      onDisable={(row) => {
        triggerRef.current = row.accountId;
        setFailure(null);
        setDone(null);
        setConfirmingId(row.accountId);
      }}
      onConfirm={(row) => void run(row, 'DISABLED')}
      onCancel={() => {
        setConfirmingId(null);
        setRestoreFocus((n) => n + 1);
      }}
      onReactivate={(row) => {
        triggerRef.current = row.accountId;
        void run(row, 'ACTIVE');
      }}
    />
  );
}
