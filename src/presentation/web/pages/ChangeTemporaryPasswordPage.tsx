/**
 * Pantalla de cambio obligatorio de la clave temporal (Feature 023, T3579; prototipo aprobado por Neo `cambio-clave-temporal.html`; contrato auth-registration 0.5.0).
 * Dos capas: `ChangeTemporaryPasswordView` (presentación pura, render estático en las pruebas) y `ChangeTemporaryPasswordPage` (sesión, API y navegación).
 * El formulario NO pide la clave actual. En 401 (clave vencida) el formulario se deshabilita y se ofrece «Volver a iniciar sesión»; al éxito el foco pasa al aviso y «Ir al inicio» lleva a `/`.
 *
 * @implements REQ-USR23-009, REQ-USR23-010, INV-023-001
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { BRAND_NAME } from '../brand.ts';
import { Button } from '../components/Field.tsx';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { useSession } from '../session.tsx';
import { createAccountApi } from '../api.ts';
import { submitTemporaryPassword, TEMP_PW_TEXT, type TempPasswordOutcome } from '../temporary-password.ts';

export type TempPasswordStatus = 'IDLE' | TempPasswordOutcome;

export interface ChangeTemporaryPasswordViewProps {
  readonly status: TempPasswordStatus;
  readonly newPassword: string;
  readonly confirm: string;
  readonly mismatch: boolean;
  readonly busy: boolean;
  readonly onChange: (field: 'newPassword' | 'confirm', value: string) => void;
  readonly onSubmit: () => void;
  readonly onLogout: () => void;
  /** «Volver a iniciar sesión» (401) y «Ir al inicio» (éxito). */
  readonly onLogin: () => void;
  readonly onContinue: () => void;
  readonly successRef?: RefObject<HTMLDivElement>;
}

function SecretInput({ id, label, name, value, disabled, invalid, describedBy, onChange }: { readonly id: string; readonly label: string; readonly name: string; readonly value: string; readonly disabled: boolean; readonly invalid: boolean; readonly describedBy: string; readonly onChange: (value: string) => void }): JSX.Element {
  const [visible, setVisible] = useState(false);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-sm font-semibold text-slate-800">
        {label}
        <span aria-hidden="true" className="text-danger"> *</span>
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete="new-password"
          required
          value={value}
          disabled={disabled}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          className="min-h-12 w-full min-w-0 rounded-2xl border border-border-strong bg-white px-4 py-3 text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:opacity-60"
        />
        <button
          type="button"
          disabled={disabled}
          aria-pressed={visible}
          aria-controls={id}
          aria-label={`${visible ? 'Ocultar' : 'Ver'} ${name === 'newPassword' ? 'la nueva clave' : 'la confirmación'}`}
          onClick={() => setVisible((v) => !v)}
          className="min-h-12 min-w-12 shrink-0 rounded-full border border-primary bg-white px-4 text-sm font-semibold text-primary hover:bg-admin-meadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {visible ? 'Ocultar' : 'Ver'}
        </button>
      </div>
    </div>
  );
}

/** Presentación pura de los estados del prototipo: inicial, 422 débil, 422 igual a la temporal, 401 vencida, error de red o servidor y éxito. */
export function ChangeTemporaryPasswordView({ status, newPassword, confirm, mismatch, busy, onChange, onSubmit, onLogout, onLogin, onContinue, successRef }: ChangeTemporaryPasswordViewProps): JSX.Element {
  const done = status === 'OK';
  const expired = status === 'EXPIRED';
  const fieldError = status === 'WEAK' ? TEMP_PW_TEXT.weak : status === 'SAME' ? TEMP_PW_TEXT.same : undefined;
  const frozen = busy || expired;
  return (
    <main id="main" className="mx-auto grid w-full max-w-md gap-4 px-4 py-8">
      <section aria-labelledby="temp-pw-title" className="grid gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold text-forest">{BRAND_NAME}</span>
          <Button variant="secondary" onClick={onLogout}>
            Cerrar sesión
          </Button>
        </div>
        <h1 id="temp-pw-title" className="text-2xl font-bold text-forest">
          {done ? TEMP_PW_TEXT.doneTitle : TEMP_PW_TEXT.title}
        </h1>
        {done ? (
          <>
            <div ref={successRef} tabIndex={-1} id="temp-pw-ok" className="outline-none focus-visible:ring-2 focus-visible:ring-terracota">
              <StatusBubble variant="success">{TEMP_PW_TEXT.success}</StatusBubble>
            </div>
            <Button onClick={onContinue}>Ir al inicio</Button>
          </>
        ) : (
          <>
            <p className="text-sm text-slate-800">{TEMP_PW_TEXT.intro}</p>
            <p className="rounded-xl border border-slate-300 bg-clay p-3 text-sm text-slate-800">{TEMP_PW_TEXT.expiryNote}</p>
            {expired ? <StatusBubble variant="warning">{TEMP_PW_TEXT.expired}</StatusBubble> : null}
            {status === 'FAILED' ? <StatusBubble variant="error">{TEMP_PW_TEXT.failed}</StatusBubble> : null}
            {fieldError === undefined ? null : <StatusBubble variant="error">{fieldError}</StatusBubble>}
            <form
              noValidate
              aria-label="Cambiar la clave temporal"
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                onSubmit();
              }}
              className="grid gap-4"
            >
              <p className="text-xs text-text-muted">
                <span aria-hidden="true" className="text-danger">* </span>Campo obligatorio
              </p>
              <SecretInput id="temp-pw-new" name="newPassword" label="Nueva clave" value={newPassword} disabled={frozen} invalid={fieldError !== undefined} describedBy="temp-pw-new-strength" onChange={(v) => onChange('newPassword', v)} />
              <PasswordStrengthMeter id="temp-pw-new" value={newPassword} />
              <SecretInput id="temp-pw-confirm" name="confirm" label="Confirmar la nueva clave" value={confirm} disabled={frozen} invalid={mismatch} describedBy={mismatch ? 'temp-pw-confirm-error' : 'temp-pw-new-strength'} onChange={(v) => onChange('confirm', v)} />
              {mismatch ? (
                <p id="temp-pw-confirm-error" className="text-sm font-semibold text-red-800">
                  {TEMP_PW_TEXT.mismatch}
                </p>
              ) : null}
              <div className="grid gap-3">
                <Button type="submit" disabled={frozen}>
                  Cambiar clave
                </Button>
                {expired ? (
                  <Button variant="secondary" onClick={onLogin}>
                    Volver a iniciar sesión
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-slate-700">{TEMP_PW_TEXT.noCurrent}</p>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

export function ChangeTemporaryPasswordPage(): JSX.Element {
  const session = useSession();
  const navigate = useNavigate();
  const api = useMemo(() => createAccountApi(), []);
  const [status, setStatus] = useState<TempPasswordStatus>('IDLE');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [busy, setBusy] = useState(false);
  const successRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (status === 'OK') successRef.current?.focus();
  }, [status]);

  // Sin sesión restringida (p. ej. se abrió la ruta a mano) no hay nada que cambiar aquí; tras el éxito la pantalla se queda hasta «Ir al inicio».
  if (session.passwordChangeRequired !== true && status === 'IDLE') return <Navigate to="/" replace />;

  const onSubmit = (): void => {
    if (newPassword !== confirm) {
      setMismatch(true);
      document.getElementById('temp-pw-confirm')?.focus();
      return;
    }
    setMismatch(false);
    setBusy(true);
    void submitTemporaryPassword(api, newPassword)
      .then((outcome) => {
        setStatus(outcome);
        if (outcome === 'OK') {
          setNewPassword('');
          setConfirm('');
        } else if (outcome === 'WEAK' || outcome === 'SAME') document.getElementById('temp-pw-new')?.focus();
      })
      .finally(() => setBusy(false));
  };

  return (
    <ChangeTemporaryPasswordView
      status={status}
      newPassword={newPassword}
      confirm={confirm}
      mismatch={mismatch && newPassword !== confirm}
      busy={busy}
      onChange={(field, value) => {
        if (field === 'newPassword') setNewPassword(value);
        else setConfirm(value);
        setMismatch(false);
      }}
      onSubmit={onSubmit}
      onLogout={() => void session.logout().then(() => navigate('/login', { replace: true }))}
      onLogin={() => void session.logout().then(() => navigate('/login', { replace: true }))}
      onContinue={() => {
        session.completePasswordChange?.();
        navigate('/', { replace: true });
      }}
      successRef={successRef}
    />
  );
}
