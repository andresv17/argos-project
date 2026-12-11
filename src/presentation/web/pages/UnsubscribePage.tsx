/**
 * `/baja-correo` (Feature 023, Bloque F, R4, T3764; prototipo aprobado `claude/prototipos-023-r4/baja-correo.html`; contrato `email-subscriptions` 0.1.0; REQ-INV23-023, INV-023-012, EDGE-023-027).
 * Pagina publica (sin sesion). El token va en el FRAGMENTO (`#token=`, nunca llega al servidor): se lee UNA vez, sale de la URL en el acto y vive solo en memoria. Al cargar solo se VALIDA (muestra el nombre del tema, sin correo ni nombre del
 * titular); la baja ocurre unicamente con el boton «Confirmar baja» (un prefetch o un escaner de enlaces no baja a nadie). Un enlace ya usado es EXITO (baja idempotente); el 404 uniforme es un solo mensaje, sin distinguir la causa.
 *
 * @implements REQ-INV23-023, INV-023-012, INV-023-013, EDGE-023-027
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../components/Field.tsx';
import { EMAIL_TOPIC_ROWS } from '../components/NotificationEmailPreferences.tsx';
import { StatusBubble } from '../components/StatusBubble.tsx';
import { createEmailListsApi, EmailListsApiError, type EmailListsApi, type UnsubscribeTopic } from '../email-lists-api.ts';
import { AuthLayout } from './AuthPages.tsx';

/** Textos aprobados en el prototipo. */
export const UNSUBSCRIBE_TEXT = {
  title: 'Baja de correo',
  askTitle: '¿Quieres darte de baja?',
  askLead: 'Dejarás de recibir por correo:',
  appNote: 'Tus avisos dentro de la app no cambian.',
  confirm: 'Confirmar baja',
  busyButton: 'Dando de baja…',
  busy: 'Dando de baja, espera un momento.',
  fine: 'Abrir este enlace no te da de baja. Solo se aplica cuando pulsas el botón. Si no fuiste tú, puedes cerrar esta página: no pasa nada.',
  doneTitle: 'Listo: ya no recibirás este tipo de correos',
  done: 'Tu baja quedó registrada.',
  doneHelp: 'Si fue un error, puedes volver a activarlos cuando quieras en Mi cuenta → Preferencias de correo.',
  invalidTitle: 'No pudimos usar este enlace',
  invalid: 'El enlace no es válido o está incompleto.',
  invalidHelp: 'Cópialo completo desde el correo o gestiona tus correos desde tu cuenta.',
  failed: 'No pudimos conectar. Tu baja todavía no se aplicó. Revisa tu conexión e inténtalo de nuevo.',
  retry: 'Reintentar',
  toAccount: 'Ir a Mi cuenta',
  loading: 'Revisando el enlace…',
} as const;

const TOPIC_NAMES: Readonly<Record<UnsubscribeTopic, string>> = {
  NOVEDADES: 'Novedades de Tipi',
  ...(Object.fromEntries(EMAIL_TOPIC_ROWS.map((row) => [row.topic, row.label])) as Record<Exclude<UnsubscribeTopic, 'NOVEDADES'>, string>),
};

/** Token del fragmento `#token=`; `null` si falta o no tiene forma de token de baja. */
export function readUnsubscribeToken(hash: string): string | null {
  const token = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash).get('token');
  return token !== null && /^[A-Za-z0-9_.-]{20,512}$/.test(token) ? token : null;
}

type View = { readonly kind: 'checking' } | { readonly kind: 'ask'; readonly topic: UnsubscribeTopic; readonly busy: boolean; readonly failed: boolean } | { readonly kind: 'done' } | { readonly kind: 'invalid' } | { readonly kind: 'unreachable' };

export function UnsubscribeView({ view, onConfirm }: { readonly view: View; readonly onConfirm: () => void }): JSX.Element {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (view.kind === 'done' || view.kind === 'invalid') headingRef.current?.focus();
  }, [view.kind]);
  if (view.kind === 'checking') return <p aria-live="polite" className="text-sm text-slate-800">{UNSUBSCRIBE_TEXT.loading}</p>;
  if (view.kind === 'done') {
    return (
      <div className="grid gap-4">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-forest outline-none focus-visible:ring-2 focus-visible:ring-terracota">{UNSUBSCRIBE_TEXT.doneTitle}</h2>
        <StatusBubble variant="success">{UNSUBSCRIBE_TEXT.done}</StatusBubble>
        <p className="text-sm text-slate-800">{UNSUBSCRIBE_TEXT.doneHelp}</p>
        <Link to="/cuenta?tab=preferencias" className="inline-flex min-h-12 items-center font-semibold text-primary underline">{UNSUBSCRIBE_TEXT.toAccount}</Link>
      </div>
    );
  }
  if (view.kind === 'invalid' || view.kind === 'unreachable') {
    return (
      <div className="grid gap-4">
        <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-forest outline-none focus-visible:ring-2 focus-visible:ring-terracota">{UNSUBSCRIBE_TEXT.invalidTitle}</h2>
        <StatusBubble variant="warning">{view.kind === 'invalid' ? UNSUBSCRIBE_TEXT.invalid : UNSUBSCRIBE_TEXT.failed}</StatusBubble>
        <p className="text-sm text-slate-800">{UNSUBSCRIBE_TEXT.invalidHelp}</p>
        <Link to="/cuenta?tab=preferencias" className="inline-flex min-h-12 items-center font-semibold text-primary underline">{UNSUBSCRIBE_TEXT.toAccount}</Link>
      </div>
    );
  }
  return (
    <div className="grid gap-4">
      <h2 className="text-xl font-bold text-forest">{UNSUBSCRIBE_TEXT.askTitle}</h2>
      <p className="text-sm text-slate-800">
        {UNSUBSCRIBE_TEXT.askLead} <strong>{TOPIC_NAMES[view.topic]}</strong>.
      </p>
      <p className="text-sm text-slate-800">{UNSUBSCRIBE_TEXT.appNote}</p>
      {view.busy ? <StatusBubble variant="guide">{UNSUBSCRIBE_TEXT.busy}</StatusBubble> : null}
      {view.failed ? <StatusBubble variant="error">{UNSUBSCRIBE_TEXT.failed}</StatusBubble> : null}
      <div>
        <Button type="button" onClick={onConfirm} disabled={view.busy}>
          {view.busy ? UNSUBSCRIBE_TEXT.busyButton : view.failed ? UNSUBSCRIBE_TEXT.retry : UNSUBSCRIBE_TEXT.confirm}
        </Button>
      </div>
      <p className="text-xs text-slate-700">{UNSUBSCRIBE_TEXT.fine}</p>
    </div>
  );
}

export function UnsubscribePage({ api: apiProp }: { readonly api?: EmailListsApi }): JSX.Element {
  const api = useMemo(() => apiProp ?? createEmailListsApi(), [apiProp]);
  const titleRef = useRef<HTMLHeadingElement>(null);
  // El token se lee UNA vez al montar y la URL se limpia en el acto (no queda en el historial ni en `Referer`).
  const token = useRef<string | null>(typeof window === 'undefined' ? null : readUnsubscribeToken(window.location.hash));
  const [view, setView] = useState<View>(() => (token.current === null ? { kind: 'invalid' } : { kind: 'checking' }));
  useEffect(() => {
    if (window.location.hash !== '') window.history.replaceState(null, '', window.location.pathname);
    if (token.current === null) return;
    let live = true;
    api
      .validateUnsubscribe(token.current)
      .then((topic) => live && setView({ kind: 'ask', topic, busy: false, failed: false }))
      .catch((error: unknown) => live && setView({ kind: error instanceof EmailListsApiError && error.status === 404 ? 'invalid' : 'unreachable' }));
    return () => {
      live = false;
    };
  }, [api]);
  const confirm = (): void => {
    const current = token.current;
    if (current === null || view.kind !== 'ask') return;
    setView({ ...view, busy: true, failed: false });
    api
      .unsubscribe(current)
      .then(() => {
        token.current = null; // el token ya cumplio: sale de la memoria
        setView({ kind: 'done' });
      })
      .catch((error: unknown) => setView(error instanceof EmailListsApiError && error.status === 404 ? { kind: 'invalid' } : { ...view, busy: false, failed: true }));
  };
  return (
    <AuthLayout title={UNSUBSCRIBE_TEXT.title} titleId="unsubscribe-title" titleRef={titleRef}>
      <UnsubscribeView view={view} onConfirm={confirm} />
    </AuthLayout>
  );
}
