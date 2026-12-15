/**
 * Pantallas de estado de la solicitud (Feature 009, `[GH:#18]`, T1249): `/solicitud-en-revision` («Tu solicitud está en revisión») y `/solicitud-no-aprobada` («Tu solicitud no fue aprobada.»;
 * textos aprobados `D9-18`). Son públicas, sin sesión y sin marco de aplicación: no consultan mascotas, hogares ni escena. Sin formulario, botón ni campo: solo avisa de la purga automática a los 30 días.
 * El foco entra en el encabezado al abrir (WCAG 2.4.3).
 *
 * @implements REQ-APR9-001, REQ-APR9-002, NFR-009-001; SC-009-001, SC-009-002, EDGE-024-010
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ACCOUNT_STATUS_TITLE, type PendingAccountStatus } from '../account-status.ts';
import { APPROVED_NOTICE_REASON, readRegistrationStatus, type RegistrationStatus } from '../registration-status-api.ts';
import { AuthLayout } from './AuthPages.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';

const LEAD: Readonly<Record<PendingAccountStatus, string>> = {
  PENDING: 'Cuando se revise tu solicitud, podrás entrar con el mismo usuario y la misma contraseña, o con Google. Mientras tanto no tienes acceso a Tipi. No te enviaremos correo: vuelve a entrar más tarde para ver el resultado.',
  REJECTED: 'Con esta cuenta no puedes entrar a Tipi.',
};

/**
 * 024-02 (REQ-ACC24-001, REQ-ACC24-002, EDGE-024-010): al abrir «en revisión» se consulta el estado de la PROPIA solicitud (cookie de ticket `HttpOnly`, la SPA no la ve). Aprobada: redirige a `/login` con el aviso
 * «Tu cuenta ya fue aprobada» (estado de navegación en memoria, sin identidad ni almacenamiento). Sin cookie o con cualquier fallo (404 indistinto): botón «Iniciar sesión». Pendiente o rechazada no cambian.
 */
export function AccountStatusPage({ status, readStatus = readRegistrationStatus }: { readonly status: PendingAccountStatus; readonly readStatus?: () => Promise<RegistrationStatus | null> }): JSX.Element {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navigate = useNavigate();
  const [degraded, setDegraded] = useState(false);
  useEffect(() => {
    titleRef.current?.focus();
  }, []);
  useEffect(() => {
    if (status !== 'PENDING') return;
    let alive = true;
    void readStatus().then((current) => {
      if (!alive) return;
      if (current === 'APPROVED') navigate('/login', { replace: true, state: { reason: APPROVED_NOTICE_REASON } });
      else if (current === null) setDegraded(true);
    });
    return () => {
      alive = false;
    };
    // Una consulta al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <AuthLayout title={ACCOUNT_STATUS_TITLE[status]} titleId="account-status-title" titleRef={titleRef} back={{ to: '/login', label: 'Volver al acceso' }}>
      {status === 'REJECTED' ? <StatusBubble variant="warning">{LEAD[status]}</StatusBubble> : <p className="text-sm text-slate-800">{LEAD[status]}</p>}
      {status === 'PENDING' ? (
        <p className="mt-3 text-sm text-slate-800">
          Si te pedimos confirmar tu correo, revisa tu bandeja y abre el enlace.{' '}
          <Link to="/verificar-correo" className="font-semibold text-primary underline">
            Reenviar enlace
          </Link>
        </p>
      ) : null}
      {degraded ? (
        <p className="mt-3 text-sm text-slate-800">
          Si ya te aprobaron,{' '}
          <Link to="/login" className="inline-flex min-h-12 items-center font-semibold text-primary underline">
            Iniciar sesión
          </Link>
        </p>
      ) : null}
      <section aria-labelledby="account-status-privacy" className="mt-4 grid gap-3 rounded-3xl border border-slate-200 bg-white p-6 shadow-glass">
        <h3 id="account-status-privacy" className="text-base font-semibold text-primary">
          Tus datos
        </h3>
        <p className="text-sm text-slate-800">
          Esta solicitud se suprime sola a los 30 días.
        </p>
      </section>
    </AuthLayout>
  );
}
