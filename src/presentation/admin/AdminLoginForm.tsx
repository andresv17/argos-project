/**
 * Acceso de administrador con usuario y contraseña (021, Bloque O, T3124; REQ-ADM21-011, EDGE-021-025, EDGE-021-026): formulario PRINCIPAL de la pantalla de acceso de /admin (el de Google queda como
 * opción secundaria en `AdminPortal`). Mismo mensaje para usuario inexistente, contraseña errónea o cuenta deshabilitada; sin «olvidé mi contraseña» (EXT-21-01). Errores con `StatusBubble`; el foco
 * va al primer campo con error. La contraseña vive solo en el estado del formulario y se borra al terminar.
 *
 * @implements REQ-ADM21-011, EDGE-021-025, EDGE-021-026
 */
import { useRef, useState, type FormEvent, type RefObject } from 'react';
import { passwordLogin } from './admin-password-api.ts';
import { LOGIN_FAILURE, firstInvalidFieldId, validateLoginForm, type FieldErrors, type LoginFailure } from './admin-password-view.ts';
import { PasswordField, PRIMARY_BUTTON, TextField } from './PasswordField.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export interface AdminLoginViewProps {
  readonly username: string;
  readonly password: string;
  readonly showPassword: boolean;
  readonly busy: boolean;
  readonly fieldErrors: FieldErrors<'username' | 'password'>;
  readonly failure: LoginFailure | null;
  readonly userRef?: RefObject<HTMLInputElement> | undefined;
  readonly passRef?: RefObject<HTMLInputElement> | undefined;
  readonly onUsername: (value: string) => void;
  readonly onPassword: (value: string) => void;
  readonly onTogglePassword: () => void;
  readonly onSubmit: () => void;
}

export function AdminLoginView(props: AdminLoginViewProps): JSX.Element {
  const { username, password, showPassword, busy, fieldErrors, failure } = props;
  return (
    <form
      noValidate
      aria-labelledby="lg-title"
      className="mt-6 grid gap-4 text-left"
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <h2 id="lg-title" className="font-display text-xl font-bold text-midnight">
        Entrar a la administración
      </h2>
      <p className="text-sm text-text-muted">Escribe el usuario y la contraseña que te dio quien creó tu cuenta.</p>
      {failure !== null ? <StatusBubble variant={failure === 'LOCKED' ? 'warning' : 'error'}>{LOGIN_FAILURE[failure]}</StatusBubble> : null}
      <TextField id="lg-user" label="Usuario" value={username} onChange={props.onUsername} autoComplete="username" hint="No distingue mayúsculas de minúsculas." error={fieldErrors.username} inputRef={props.userRef} />
      <PasswordField
        id="lg-pass"
        label="Contraseña"
        value={password}
        onChange={props.onPassword}
        autoComplete="current-password"
        error={fieldErrors.password}
        show={showPassword}
        onToggle={props.onTogglePassword}
        inputRef={props.passRef}
      />
      <button type="submit" aria-disabled={busy ? 'true' : undefined} className={`${PRIMARY_BUTTON} w-full ${busy ? 'opacity-70' : ''}`}>
        {busy ? 'Entrando…' : 'Entrar'}
      </button>
    </form>
  );
}

/** `onEntered` se llama tras un acceso correcto: el portal vuelve a leer la sesión y decide entre el portal y el cambio obligatorio. */
export function AdminLoginForm({ onEntered }: { readonly onEntered: () => void }): JSX.Element {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<'username' | 'password'>>({});
  const [failure, setFailure] = useState<LoginFailure | null>(null);
  const userRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);

  const submit = async (): Promise<void> => {
    if (busy) return;
    setFailure(null);
    const errors = validateLoginForm({ username, password });
    setFieldErrors(errors);
    const first = firstInvalidFieldId(['username', 'password'], errors);
    if (first !== null) {
      (first === 'username' ? userRef : passRef).current?.focus();
      return;
    }
    setBusy(true);
    const result = await passwordLogin(username.trim(), password);
    setBusy(false);
    if (result.kind === 'OK') {
      setPassword('');
      onEntered();
      return;
    }
    setFailure(result.kind);
    setPassword('');
    passRef.current?.focus();
  };

  return (
    <AdminLoginView
      username={username}
      password={password}
      showPassword={show}
      busy={busy}
      fieldErrors={fieldErrors}
      failure={failure}
      userRef={userRef}
      passRef={passRef}
      onUsername={setUsername}
      onPassword={setPassword}
      onTogglePassword={() => setShow((v) => !v)}
      onSubmit={() => void submit()}
    />
  );
}
