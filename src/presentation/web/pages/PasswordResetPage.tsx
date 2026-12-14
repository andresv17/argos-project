/**
 * `/restablecer-clave` (Feature 023, Bloque F, R1, T3740; prototipo aprobado `claude/prototipos-023-r1r2/restablecer-clave.html`; contrato `auth-password-reset` 0.1.0; REQ-INV23-012, REQ-INV23-013, REQ-INV23-014).
 * Dos modos en la misma ruta publica (sin sesion): SIN token en el fragmento = «Olvidé mi contraseña» (solicitar; el resultado es SIEMPRE el mismo mensaje neutro, exista o no la cuenta y sea local o solo-Google);
 * CON `#token=` = definir la clave nueva. El token se lee UNA vez, sale de la URL en el acto (historial y `Referer`) y vive solo en memoria; la clave escrita nunca se guarda ni se repite. Un solo mensaje para enlace
 * inexistente, vencido, usado o reemplazado (404 uniforme).
 *
 * @implements REQ-INV23-012, REQ-INV23-013, REQ-INV23-014, INV-023-012, INV-023-013, EDGE-023-023, EDGE-023-024
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, PasswordField, TextField } from '../components/Field.tsx';
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { createEmailInvitationsApi, EmailInvitationApiError, isInvitableEmail } from '../email-invitations-api.ts';
import { passwordStrength } from '../password-strength.ts';
import { AuthLayout } from './AuthPages.tsx';

/** Textos aprobados en el prototipo. */
export const RESET_TEXT = {
  requestTitle: 'Olvidé mi contraseña',
  requestIntro: 'Escribe el correo de tu cuenta. Si corresponde a una cuenta, te enviaremos las instrucciones para entrar de nuevo.',
  neutral: 'Si el correo corresponde a una cuenta, te enviamos las instrucciones. Revisa tu bandeja de entrada y la carpeta de spam. El enlace dura 30 minutos.',
  sentTitle: 'Revisa tu correo',
  sentHelp: '¿No llegó? Puedes pedirlo de nuevo en unos minutos. Si ingresas con Google, usa ese botón en el inicio de sesión.',
  alwaysSame: 'Por seguridad, siempre mostramos este mismo mensaje.',
  badEmail: 'Escribe un correo con formato válido, por ejemplo nombre@dominio.com.',
  limited: 'Hiciste varios intentos seguidos. Espera unos minutos e inténtalo otra vez.',
  requestFailed: 'No pudimos enviar la solicitud. Revisa tu conexión e inténtalo de nuevo.',
  defineTitle: 'Crea tu contraseña',
  defineIntro: 'Elige una clave que solo tú conozcas; sirve tanto si ya tenías una como si entrabas solo con Google. El enlace funciona una sola vez y dura 30 minutos.',
  weak: 'Esta clave es débil. Usa 10 o más caracteres con mayúscula, número y símbolo.',
  mismatch: 'Las dos claves no coinciden.',
  defineFailed: 'No pudimos cambiar tu clave. Revisa tu conexión e inténtalo de nuevo; el enlace sigue vigente.',
  sessionsNote: 'Al cambiarla cerraremos tus sesiones abiertas en otros dispositivos.',
  goneTitle: 'Este enlace ya no sirve',
  gone: 'El enlace venció, ya se usó o fue reemplazado por uno más reciente. Pide uno nuevo.',
  doneTitle: 'Clave cambiada',
  done: 'Listo, tu clave quedó cambiada. Cerramos tus sesiones abiertas y te enviamos un aviso al correo de la cuenta.',
} as const;

/** Token del fragmento `#token=`; `null` si falta o no tiene forma de token. */
export function readResetToken(hash: string): string | null {
  const token = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash).get('token');
  return token !== null && /^[A-Za-z0-9_-]{20,128}$/.test(token) ? token : null;
}

type RequestState = 'idle' | 'sent' | 'bad' | 'limited' | 'failed';
type DefineState = 'idle' | 'weak' | 'gone' | 'done' | 'failed';

function RequestView(): JSX.Element {
  const api = useMemo(() => createEmailInvitationsApi(), []);
  const statusRef = useRef<HTMLDivElement>(null);
  const [email, setEmail] = useState('');
  const [state, setState] = useState<RequestState>('idle');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (state === 'sent') statusRef.current?.focus();
  }, [state]);
  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (!isInvitableEmail(email)) {
      setState('bad');
      document.getElementById('reset-email')?.focus();
      return;
    }
    setBusy(true);
    api
      .requestPasswordReset(email.trim())
      .then(() => setState('sent'))
      .catch((error: unknown) => setState(error instanceof EmailInvitationApiError && error.status === 429 ? 'limited' : error instanceof EmailInvitationApiError && error.status === 422 ? 'bad' : 'failed'))
      .finally(() => setBusy(false));
  };
  if (state === 'sent') {
    return (
      <div className="grid gap-4">
        <h2 className="text-xl font-bold text-forest">{RESET_TEXT.sentTitle}</h2>
        <div ref={statusRef} tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          <StatusBubble variant="success">{RESET_TEXT.neutral}</StatusBubble>
        </div>
        <p className="text-sm text-slate-800">{RESET_TEXT.sentHelp}</p>
        <Button
          variant="secondary"
          onClick={() => {
            setEmail('');
            setState('idle');
          }}
        >
          Usar otro correo
        </Button>
      </div>
    );
  }
  return (
    <form noValidate aria-label="Olvidé mi contraseña" onSubmit={onSubmit} className="grid gap-4">
      <p className="text-sm text-slate-800">{RESET_TEXT.requestIntro}</p>
      {state === 'limited' ? <StatusBubble variant="warning">{RESET_TEXT.limited}</StatusBubble> : null}
      {state === 'failed' ? <StatusBubble variant="error">{RESET_TEXT.requestFailed}</StatusBubble> : null}
      <p className="text-xs text-text-muted">
        <span aria-hidden="true" className="text-danger">* </span>Campo obligatorio
      </p>
      <TextField id="reset-email" label="Correo electrónico" name="email" type="email" autoComplete="email" required value={email} onChange={(_name, next) => setEmail(next)} errors={state === 'bad' ? { email: RESET_TEXT.badEmail } : {}} />
      <Button type="submit" disabled={busy || state === 'limited'}>
        Enviar instrucciones
      </Button>
      <p className="text-xs text-slate-700">{RESET_TEXT.alwaysSame}</p>
    </form>
  );
}

function DefineView({ token }: { readonly token: string }): JSX.Element {
  const api = useMemo(() => createEmailInvitationsApi(), []);
  const statusRef = useRef<HTMLDivElement>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [mismatch, setMismatch] = useState(false);
  const [state, setState] = useState<DefineState>('idle');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (state === 'done') statusRef.current?.focus();
  }, [state]);
  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (password !== confirm) {
      setMismatch(true);
      document.getElementById('reset-confirm')?.focus();
      return;
    }
    if (passwordStrength(password).level !== 'STRONG') {
      setState('weak');
      document.getElementById('reset-new')?.focus();
      return;
    }
    setBusy(true);
    api
      .confirmPasswordReset(token, password)
      .then(() => {
        setPassword('');
        setConfirm('');
        setState('done');
      })
      .catch((error: unknown) => setState(error instanceof EmailInvitationApiError && error.status === 404 ? 'gone' : error instanceof EmailInvitationApiError && error.status === 422 ? 'weak' : 'failed'))
      .finally(() => setBusy(false));
  };
  if (state === 'done') {
    return (
      <div className="grid gap-4">
        <h2 className="text-xl font-bold text-forest">{RESET_TEXT.doneTitle}</h2>
        <div ref={statusRef} tabIndex={-1} className="outline-none focus-visible:ring-2 focus-visible:ring-terracota">
          <StatusBubble variant="success">{RESET_TEXT.done}</StatusBubble>
        </div>
        <Link to="/login" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
          Iniciar sesión
        </Link>
      </div>
    );
  }
  if (state === 'gone') {
    return (
      <div className="grid gap-4">
        <h2 className="text-xl font-bold text-forest">{RESET_TEXT.goneTitle}</h2>
        <StatusBubble variant="warning">{RESET_TEXT.gone}</StatusBubble>
        <Link to="/restablecer-clave" className="inline-flex min-h-12 items-center justify-center rounded-full bg-midnight px-5 font-semibold text-white hover:bg-forest">
          Pedir un enlace nuevo
        </Link>
        <Link to="/login" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
          Ir a iniciar sesión
        </Link>
      </div>
    );
  }
  return (
    <form noValidate aria-label="Definir clave nueva" onSubmit={onSubmit} className="grid gap-4">
      <h2 className="text-xl font-bold text-forest">{RESET_TEXT.defineTitle}</h2>
      <p className="text-sm text-slate-800">{RESET_TEXT.defineIntro}</p>
      {state === 'weak' ? <StatusBubble variant="error">{RESET_TEXT.weak}</StatusBubble> : null}
      {state === 'failed' ? <StatusBubble variant="error">{RESET_TEXT.defineFailed}</StatusBubble> : null}
      <p className="text-xs text-text-muted">
        <span aria-hidden="true" className="text-danger">* </span>Campos obligatorios
      </p>
      <PasswordField
        id="reset-new"
        label="Nueva clave"
        name="newPassword"
        autoComplete="new-password"
        required
        value={password}
        onChange={(_name, next) => {
          setPassword(next);
          if (state === 'weak') setState('idle');
        }}
        errors={state === 'weak' ? { newPassword: RESET_TEXT.weak } : {}}
      />
      <PasswordStrengthMeter id="reset-new" value={password} />
      <PasswordField
        id="reset-confirm"
        label="Confirmar la nueva clave"
        name="confirm"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(_name, next) => {
          setConfirm(next);
          setMismatch(false);
        }}
        errors={mismatch ? { confirm: RESET_TEXT.mismatch } : {}}
      />
      <Button type="submit" disabled={busy}>
        Cambiar clave
      </Button>
      <p className="text-xs text-slate-700">{RESET_TEXT.sessionsNote}</p>
    </form>
  );
}

export function PasswordResetPage(): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null);
  // El token se lee UNA vez al montar y la URL se limpia en el acto (no queda en el historial ni en `Referer`).
  const [token] = useState<string | null>(() => (typeof window === 'undefined' ? null : readResetToken(window.location.hash)));
  useEffect(() => {
    titleRef.current?.focus();
    if (window.location.hash !== '') window.history.replaceState(null, '', window.location.pathname);
  }, []);
  return (
    <AuthLayout title={token === null ? RESET_TEXT.requestTitle : 'Restablecer clave'} titleId="password-reset-title" titleRef={titleRef} back={{ to: '/login', label: 'Volver al acceso' }}>
      {token === null ? <RequestView /> : <DefineView token={token} />}
    </AuthLayout>
  );
}
