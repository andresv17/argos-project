/**
 * `/verificar-correo` (Feature 023, Bloque F, T3811; D23-19, REQ-AUT23-010): confirma el correo con el token del enlace, que llega en el FRAGMENTO (`#token=`), se lee una vez y se quita de la URL. Pública (sin sesión).
 * Un solo mensaje para token inválido, vencido o usado. Reenvío con usuario/correo y contraseña (como el login): la respuesta es la misma exista o no la cuenta. El token y la contraseña viven solo en memoria.
 *
 * @implements REQ-AUT23-010, EDGE-023-021, INV-023-004
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, PasswordField, TextField } from '../components/Field.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { createEmailInvitationsApi } from '../email-invitations-api.ts';
import { AuthLayout } from './AuthPages.tsx';

export const VERIFY_OK_MESSAGE = 'Listo. Tu correo quedó confirmado.';
export const VERIFY_INVALID_MESSAGE = 'Este enlace ya no sirve. Puede haber vencido o ya haberse usado. Pide uno nuevo con tu usuario y tu contraseña.';
export const VERIFY_RESENT_MESSAGE = 'Si tu cuenta tiene un correo por confirmar, te enviamos un enlace nuevo. Revisa tu bandeja.';
export const VERIFY_RESEND_FAILED = 'No se pudo completar la acción. Inténtalo de nuevo en un momento.';

/** Token del fragmento `#token=`; `null` si falta o no tiene forma de token. */
export function readVerificationToken(hash: string): string | null {
  const token = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash).get('token');
  return token !== null && /^[A-Za-z0-9_-]{20,128}$/.test(token) ? token : null;
}

export function VerifyEmailPage(): JSX.Element {
  const api = useMemo(() => createEmailInvitationsApi(), []);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [state, setState] = useState<'checking' | 'ok' | 'invalid' | 'none'>('checking');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [resent, setResent] = useState<'idle' | 'sent' | 'failed'>('idle');
  const [busy, setBusy] = useState(false);
  // El token se lee UNA vez al montar (en el primer render, antes de que el efecto borre el fragmento): en StrictMode el efecto corre dos veces y la segunda ya no vería el hash.
  const [token] = useState<string | null>(() => (typeof window === 'undefined' ? null : readVerificationToken(window.location.hash)));
  // La verificación se dispara UNA sola vez por montaje: la promesa vive en un ref, que sobrevive al doble montaje de StrictMode.
  const verification = useRef<Promise<void> | null>(null);
  useEffect(() => {
    titleRef.current?.focus();
    if (token === null) {
      setState('none');
      return;
    }
    // El token sale de la URL en cuanto se lee (no queda en el historial ni en Referer).
    if (window.location.hash !== '') window.history.replaceState(null, '', window.location.pathname);
    verification.current ??= api.verifyEmail(token);
    let live = true;
    verification.current.then(
      () => live && setState('ok'),
      () => live && setState('invalid'),
    );
    return () => {
      live = false;
    };
  }, [api, token]);
  const onResend = (event: FormEvent): void => {
    event.preventDefault();
    setBusy(true);
    api
      .resendVerification(identifier.trim(), password)
      .then(() => setResent('sent'))
      .catch(() => setResent('failed'))
      .finally(() => {
        setBusy(false);
        setPassword('');
      });
  };
  return (
    <AuthLayout title="Confirmar correo" titleId="verify-email-title" titleRef={titleRef} back={{ to: '/login', label: 'Volver al acceso' }}>
      {state === 'checking' ? <p className="text-sm text-slate-800">Confirmando tu correo…</p> : null}
      {state === 'ok' ? (
        <div className="grid gap-3">
          <StatusBubble variant="success">{VERIFY_OK_MESSAGE}</StatusBubble>
          <p className="text-sm text-slate-800">Cuando se revise tu solicitud podrás entrar con tu usuario y tu contraseña.</p>
          <Link to="/login" className="font-semibold text-primary underline">
            Ir a iniciar sesión
          </Link>
        </div>
      ) : null}
      {state === 'invalid' || state === 'none' ? (
        <div className="grid gap-4">
          {state === 'invalid' ? <StatusBubble variant="warning">{VERIFY_INVALID_MESSAGE}</StatusBubble> : <p className="text-sm text-slate-800">Revisa tu correo: te enviamos un enlace para confirmarlo. Si no te llegó, pide uno nuevo.</p>}
          <form noValidate aria-label="Reenviar enlace de verificación" onSubmit={onResend} className="grid gap-3">
            <TextField id="verify-identifier" label="Usuario o correo" name="identifier" autoComplete="username" value={identifier} onChange={(_name, next) => setIdentifier(next)} errors={{}} />
            <PasswordField id="verify-password" label="Contraseña" name="password" autoComplete="current-password" value={password} onChange={(_name, next) => setPassword(next)} errors={{}} />
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={busy || identifier.trim() === '' || password === ''}>
                Reenviar enlace
              </Button>
            </div>
            {resent === 'sent' ? <StatusBubble variant="success">{VERIFY_RESENT_MESSAGE}</StatusBubble> : null}
            {resent === 'failed' ? <StatusBubble variant="error">{VERIFY_RESEND_FAILED}</StatusBubble> : null}
          </form>
        </div>
      ) : null}
    </AuthLayout>
  );
}
