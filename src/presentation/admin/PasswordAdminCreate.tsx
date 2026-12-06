/**
 * Alta de administrador con usuario y contraseña temporal (021, Bloque O, T3124; REQ-ADM21-010, DD-21-19, INV-021-009, NFR-021-007). Segunda opción de alta del panel «Administradores». La temporal sale
 * UNA vez en una ventana modal que NO se cierra con Esc ni con clic fuera: solo con «Cerrar y ocultar», que queda deshabilitado hasta marcar la casilla «Ya la copié» (objetivo táctil >= 44 px). Al
 * cerrar, el valor se borra del estado y por tanto del DOM; nunca se escribe en almacenamiento, historial ni registros. Etiquetas de rol en español; errores y éxitos con `StatusBubble`.
 *
 * @implements REQ-ADM21-010, INV-021-009, NFR-021-007
 */
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type RefObject } from 'react';
import { createPasswordAdmin } from './admin-password-api.ts';
import { CREATE_FAILURE, USERNAME_INVALID_TEXT, validateUsername, type CreateFailure, type FieldErrors } from './admin-password-view.ts';
import { ROLE_LABEL, type PlatformRole } from './administrators-view.ts';
import { FIELD_CLASS, FOCUS_RING, OUTLINE_BUTTON, PRIMARY_BUTTON, TextField } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export type CopyState = 'IDLE' | 'COPIED' | 'FAILED';
export interface CreatedAccount {
  readonly username: string;
  readonly temporaryPassword: string;
}

const USERNAME_EMPTY_CREATE = 'Escribe el usuario de la nueva cuenta.';

export interface TemporaryPasswordDialogProps {
  readonly username: string;
  readonly password: string;
  readonly acknowledged: boolean;
  readonly copyState: CopyState;
  readonly onCopy: () => void;
  readonly onAcknowledge: (value: boolean) => void;
  readonly onClose: () => void;
}

/** Atrapa Tab dentro de la ventana; NO maneja Esc: la ventana solo se cierra con el botón (decisión de Neo). */
function trapTab(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.key !== 'Tab') return;
  const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'));
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (first === undefined || last === undefined) return;
  const active = document.activeElement;
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

export function TemporaryPasswordDialog(props: TemporaryPasswordDialogProps): JSX.Element {
  const { username, password, acknowledged, copyState } = props;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-midnight/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="al-temp-title" onKeyDown={trapTab} className="grid w-full max-w-lg gap-4 rounded-3xl border border-hairline bg-white p-6 shadow-2xl">
        <h3 id="al-temp-title" className="break-words font-display text-xl font-bold text-midnight">
          Cuenta creada: {username}
        </h3>
        <StatusBubble variant="warning">
          <span className="block font-semibold">Se muestra una sola vez</span>
          Cópiala ahora y entrégala a la persona. No la guardamos: si la pierdes, tendrás que crear otra cuenta con otro usuario.
        </StatusBubble>
        <div className="grid gap-1">
          <label htmlFor="al-temp" className="text-sm font-medium text-text-primary">
            Contraseña temporal
          </label>
          <div className="flex flex-wrap gap-2">
            <input id="al-temp" data-temp-password type="text" readOnly value={password} autoComplete="off" spellCheck={false} aria-describedby="al-temp-hint" className={`${FIELD_CLASS} flex-1 basis-56 border-2 border-dashed border-primary font-mono text-lg font-semibold`} />
            <button type="button" className={OUTLINE_BUTTON} onClick={props.onCopy}>
              Copiar contraseña
            </button>
          </div>
          <span id="al-temp-hint" className="text-sm text-text-muted">
            Debe cambiarla en su primer acceso.
          </span>
        </div>
        {copyState === 'COPIED' ? <StatusBubble variant="success">Contraseña copiada.</StatusBubble> : null}
        {copyState === 'FAILED' ? <StatusBubble variant="error">No se pudo copiar. Selecciona la contraseña y cópiala a mano.</StatusBubble> : null}
        <div className="flex items-start gap-3">
          <input id="al-ok" type="checkbox" checked={acknowledged} onChange={(event) => props.onAcknowledge(event.target.checked)} className={`h-11 w-11 shrink-0 accent-forest ${FOCUS_RING}`} />
          <label htmlFor="al-ok" className="flex min-h-11 flex-1 items-center text-sm font-semibold text-text-primary">
            Ya la copié y la entregué.
          </label>
        </div>
        <button type="button" disabled={!acknowledged} onClick={props.onClose} className={`${PRIMARY_BUTTON} disabled:cursor-not-allowed disabled:border-slate-500 disabled:bg-slate-200 disabled:text-slate-700`}>
          Cerrar y ocultar
        </button>
      </div>
    </div>
  );
}

export interface PasswordAdminCreateViewProps {
  readonly roles: readonly PlatformRole[];
  readonly username: string;
  readonly role: PlatformRole;
  readonly busy: boolean;
  readonly fieldErrors: FieldErrors<'username'>;
  readonly failure: CreateFailure | null;
  readonly created: CreatedAccount | null;
  readonly acknowledged: boolean;
  readonly copyState: CopyState;
  /** Nombre de la cuenta recién creada tras cerrar la ventana (sin contraseña). */
  readonly closedUsername: string | null;
  readonly userRef?: RefObject<HTMLInputElement> | undefined;
  readonly anotherRef?: RefObject<HTMLButtonElement> | undefined;
  readonly onUsername: (value: string) => void;
  readonly onRole: (role: PlatformRole) => void;
  readonly onSubmit: () => void;
  readonly onCopy: () => void;
  readonly onAcknowledge: (value: boolean) => void;
  readonly onClose: () => void;
  readonly onCreateAnother: () => void;
}

export function PasswordAdminCreateView(props: PasswordAdminCreateViewProps): JSX.Element {
  const { roles, username, role, busy, fieldErrors, failure, created, closedUsername } = props;
  return (
    <section aria-labelledby="al-title" className="mt-6 grid gap-4 rounded-2xl border border-hairline bg-admin-cream p-5">
      <h3 id="al-title" className="text-base font-semibold text-text-primary">
        Nuevo administrador con contraseña
      </h3>
      {closedUsername !== null ? (
        <>
          <StatusBubble variant="success">
            <span className="block font-semibold">Administrador creado</span>
            La cuenta {closedUsername} está activa. Deberá cambiar la contraseña temporal en su primer acceso.
          </StatusBubble>
          <div>
            <button type="button" ref={props.anotherRef} className={OUTLINE_BUTTON} onClick={props.onCreateAnother}>
              Crear otro administrador
            </button>
          </div>
        </>
      ) : (
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            props.onSubmit();
          }}
        >
          <p className="text-sm text-text-primary">Se crea una contraseña temporal que verás una sola vez. La persona deberá cambiarla en su primer acceso.</p>
          {failure !== null ? <StatusBubble variant="error">{CREATE_FAILURE[failure]}</StatusBubble> : null}
          <TextField id="al-user" label="Usuario" value={username} onChange={props.onUsername} autoComplete="off" hint="Entre 3 y 64 caracteres. No distingue mayúsculas de minúsculas." error={fieldErrors.username} inputRef={props.userRef} />
          <div className="grid gap-1">
            <label htmlFor="al-role" className="text-sm font-medium text-text-primary">
              Rol
            </label>
            <select id="al-role" value={role} onChange={(event) => props.onRole(event.target.value as PlatformRole)} className={FIELD_CLASS}>
              {roles.map((value) => (
                <option key={value} value={value}>
                  {ROLE_LABEL[value]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY_BUTTON} w-full sm:w-auto ${busy ? 'opacity-70' : ''}`}>
              {busy ? 'Creando…' : 'Crear administrador'}
            </button>
          </div>
        </form>
      )}
      {created !== null ? (
        <TemporaryPasswordDialog username={created.username} password={created.temporaryPassword} acknowledged={props.acknowledged} copyState={props.copyState} onCopy={props.onCopy} onAcknowledge={props.onAcknowledge} onClose={props.onClose} />
      ) : null}
    </section>
  );
}

export function PasswordAdminCreate({ roles, onSessionLost }: { readonly roles: readonly PlatformRole[]; readonly onSessionLost: () => void }): JSX.Element {
  const [username, setUsername] = useState('');
  const [role, setRole] = useState<PlatformRole>(roles.includes('SUPPORT') ? 'SUPPORT' : (roles[0] ?? 'SUPPORT'));
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<'username'>>({});
  const [failure, setFailure] = useState<CreateFailure | null>(null);
  const [created, setCreated] = useState<CreatedAccount | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>('IDLE');
  const [closedUsername, setClosedUsername] = useState<string | null>(null);
  const [anotherCount, setAnotherCount] = useState(0);
  const userRef = useRef<HTMLInputElement>(null);
  const anotherRef = useRef<HTMLButtonElement>(null);

  // Al abrirse la ventana el foco entra en ella (la contraseña, de solo lectura y seleccionable).
  useEffect(() => {
    if (created !== null) document.querySelector<HTMLInputElement>('[data-temp-password]')?.focus();
  }, [created]);
  useEffect(() => {
    if (closedUsername !== null) anotherRef.current?.focus();
  }, [closedUsername]);
  useEffect(() => {
    if (anotherCount > 0) userRef.current?.focus();
  }, [anotherCount]);

  const submit = async (): Promise<void> => {
    if (busy) return;
    setFailure(null);
    const verdict = validateUsername(username);
    if (verdict !== null) {
      setFieldErrors({ username: verdict === 'EMPTY' ? USERNAME_EMPTY_CREATE : USERNAME_INVALID_TEXT });
      userRef.current?.focus();
      return;
    }
    setFieldErrors({});
    setBusy(true);
    const result = await createPasswordAdmin(username.trim(), role);
    setBusy(false);
    if (result.kind === 'OK') {
      setCreated({ username: result.username, temporaryPassword: result.temporaryPassword });
      setAcknowledged(false);
      setCopyState('IDLE');
      setUsername('');
      return;
    }
    if (result.kind === 'SESSION_LOST') return onSessionLost();
    setFailure(result.kind);
    if (result.kind === 'TAKEN' || result.kind === 'INVALID') setFieldErrors({ username: CREATE_FAILURE[result.kind] });
    userRef.current?.focus();
  };

  const copy = async (): Promise<void> => {
    if (created === null) return;
    try {
      await navigator.clipboard.writeText(created.temporaryPassword);
      setCopyState('COPIED');
    } catch {
      setCopyState('FAILED');
    }
  };

  const close = (): void => {
    if (!acknowledged) return;
    const name = created?.username ?? '';
    setCreated(null);
    setAcknowledged(false);
    setCopyState('IDLE');
    setClosedUsername(name);
  };

  return (
    <PasswordAdminCreateView
      roles={roles}
      username={username}
      role={role}
      busy={busy}
      fieldErrors={fieldErrors}
      failure={failure}
      created={created}
      acknowledged={acknowledged}
      copyState={copyState}
      closedUsername={closedUsername}
      userRef={userRef}
      anotherRef={anotherRef}
      onUsername={setUsername}
      onRole={setRole}
      onSubmit={() => void submit()}
      onCopy={() => void copy()}
      onAcknowledge={setAcknowledged}
      onClose={close}
      onCreateAnother={() => {
        setClosedUsername(null);
        setFailure(null);
        setAnotherCount((n) => n + 1);
      }}
    />
  );
}
