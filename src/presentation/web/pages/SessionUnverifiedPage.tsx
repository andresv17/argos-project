/** @implements SC-015-003 */
/**
 * E4 (015, T2013, acta de /sati): la SPA no pudo verificar la sesión (red caída o 5xx en `GET /auth/me`). Sin datos ni acciones autenticadas
 * (INV-SES15-001); «Reintentar» es manual y hace UNA lectura: no hay reintento automático ni temporizador (INV-SES15-002).
 *
 * @implements REQ-SES15-004, INV-SES15-001, INV-SES15-002, NFR-015-001
 */
import { useEffect, useRef, useState } from 'react';
import { useSession } from '../session.tsx';
import { AuthLayout } from './AuthPages.tsx';

export function SessionUnverifiedPage(): JSX.Element {
  const session = useSession();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  // Al montar, el foco va al encabezado (cambio de contexto); sin temporizadores.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const retry = (): void => {
    if (busy || session.retry === undefined) return;
    setBusy(true);
    setMessage('Comprobando…');
    void session.retry().then(
      () => {
        setBusy(false);
        setMessage('Sigue sin conexión. Inténtalo de nuevo en un momento.');
      },
      () => {
        setBusy(false);
        setMessage('Sigue sin conexión. Inténtalo de nuevo en un momento.');
      },
    );
  };

  return (
    <AuthLayout title="No pudimos verificar tu sesión" titleId="session-unverified-title" titleRef={titleRef}>
      <p key="lead" className="mb-4 text-base text-text-primary">
        Revisa tu conexión y vuelve a intentarlo.
      </p>
      <button
        key="retry"
        type="button"
        aria-disabled={busy}
        onClick={retry}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-midnight px-5 py-4 text-sm font-semibold text-white hover:bg-forest focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2 sm:w-auto"
      >
        {busy ? 'Reintentando…' : 'Reintentar'}
      </button>
      <p key="live" role="status" className="mt-3 text-sm text-text-muted">
        {message}
      </p>
    </AuthLayout>
  );
}
