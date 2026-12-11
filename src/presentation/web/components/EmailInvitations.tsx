/**
 * «Invitar por correo» y «Invitaciones pendientes» de «Mi cuenta» (Feature 023, Bloque F, T3631; prototipo T3621 aprobado; REQ-INV23-002, REQ-INV23-005, REQ-INV23-010, INV-023-004).
 * - Un campo de correo (≤ 254) y una confirmación NEUTRA siempre igual: no dice si el correo ya tiene cuenta, si se envió o si se alcanzó un tope de IP. Solo se valida el formato localmente.
 * - La lista muestra «Invitación por correo · código xxxxxxxx» (el correo no se guarda en claro), estado y vencimiento, con Reenviar (rota el enlace; pide escribir otra vez el correo) y Revocar (con confirmación).
 *
 * @implements REQ-INV23-002, REQ-INV23-005, REQ-INV23-010, INV-023-004
 */
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { EmailInvitationApiError, createEmailInvitationsApi, emailInvitationProblemMessage, isInvitableEmail, type EmailInvitationRow, type EmailInvitationsApi } from '../email-invitations-api.ts';
import { Button, TextField } from './Field.tsx';
import { GLASS_CARD } from './PortalHero.tsx';
import { StatusBubble } from './StatusBubble.tsx';

export const INVITE_NEUTRAL_MESSAGE = 'Listo. Si el correo puede recibir la invitación, le llegará en unos minutos. Puedes seguir su estado en «Invitaciones pendientes».';
export const INVITE_FORMAT_MESSAGE = 'Escribe un correo válido, por ejemplo nombre@ejemplo.com.';
export const INVITE_RESENT_MESSAGE = 'Enlace nuevo enviado. El enlace anterior ya no funciona.';
export const PENDING_EMPTY_MESSAGE = 'No tienes invitaciones pendientes por correo.';

const CARD = `${GLASS_CARD} grid gap-4 rounded-panel p-card shadow-sm sm:p-10`;
const H2 = 'font-display text-2xl tracking-tight text-midnight';

const formatDay = (iso: string): string => new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' }).format(Date.parse(iso));

export interface InviteByEmailViewProps {
  readonly value: string;
  readonly busy: boolean;
  readonly error?: string | undefined;
  readonly notice: string | null;
  readonly onChange: (value: string) => void;
  readonly onSubmit: () => void;
}

/** Formulario de envío (presentación pura). */
export function InviteByEmailView({ value, busy, error, notice, onChange, onSubmit }: InviteByEmailViewProps): JSX.Element {
  return (
    <section aria-labelledby="invite-email-title" className={CARD}>
      <h2 id="invite-email-title" className={H2}>
        Invitar por correo
      </h2>
      <p className="text-sm text-slate-700">Invita a alguien a unirse a Tipi. Le llegará un enlace de registro que vale 7 días.</p>
      <form
        noValidate
        aria-label="Invitar por correo"
        onSubmit={(event: FormEvent) => {
          event.preventDefault();
          onSubmit();
        }}
        className="grid gap-3"
      >
        <TextField
          id="invite-email"
          label="Correo de la persona"
          hint="Máximo 254 caracteres."
          name="email"
          type="email"
          autoComplete="off"
          required
          errorIcon
          value={value}
          onChange={(_name, next) => onChange(next)}
          errors={error === undefined ? {} : { email: error }}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={busy}>
            Enviar invitación
          </Button>
        </div>
        {notice === null ? null : <StatusBubble variant="success">{notice}</StatusBubble>}
      </form>
    </section>
  );
}

export interface PendingInvitationsViewProps {
  readonly items: readonly EmailInvitationRow[];
  readonly busyId: string | null;
  /** Fila con la confirmación de revocar abierta. */
  readonly confirmingId: string | null;
  /** Fila con el reenvío abierto (pide el correo otra vez). */
  readonly resendingId: string | null;
  readonly resendValue: string;
  readonly message: { readonly id: string; readonly variant: 'success' | 'error'; readonly text: string } | null;
  readonly onResendStart: (id: string) => void;
  readonly onResendChange: (value: string) => void;
  readonly onResendSubmit: (id: string) => void;
  readonly onResendCancel: () => void;
  readonly onRevokeStart: (id: string) => void;
  readonly onRevokeConfirm: (id: string) => void;
  readonly onRevokeCancel: () => void;
}

/** Lista de pendientes (presentación pura). */
export function PendingInvitationsView(props: PendingInvitationsViewProps): JSX.Element {
  const { items, busyId, confirmingId, resendingId, resendValue, message } = props;
  return (
    <section aria-labelledby="invite-pending-title" className={CARD}>
      <h2 id="invite-pending-title" className={H2}>
        Invitaciones pendientes
      </h2>
      <p className="text-sm text-slate-700">Aún no han creado su cuenta. Cada enlace vence a los 7 días.</p>
      {items.length === 0 ? <p className="text-sm text-slate-800">{PENDING_EMPTY_MESSAGE}</p> : null}
      <ul className="grid gap-3">
        {items.map((item) => (
          <li key={item.id} className="grid gap-2 rounded-2xl border border-slate-200 bg-white/70 p-3">
            <p className="text-sm font-semibold text-slate-900">
              Invitación por correo · código {item.code} <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-800">{item.status === 'EXPIRED' ? 'Vencida' : 'Pendiente'}</span>
            </p>
            <p className="text-xs text-slate-700">
              Enviada: {formatDay(item.createdAt)} · {item.status === 'EXPIRED' ? 'Venció' : 'Vence'}: {formatDay(item.expiresAt)}
            </p>
            {confirmingId === item.id ? (
              <div role="group" aria-label={`Revocar la invitación ${item.code}`} className="grid gap-2">
                <p className="text-sm text-slate-900">¿Revocar esta invitación? El enlace dejará de funcionar y la persona no podrá usarlo para registrarse.</p>
                <div className="flex flex-wrap gap-3">
                  <Button type="button" disabled={busyId === item.id} onClick={() => props.onRevokeConfirm(item.id)}>
                    Sí, revocar
                  </Button>
                  <Button type="button" variant="secondary" onClick={props.onRevokeCancel}>
                    Cancelar
                  </Button>
                </div>
              </div>
            ) : resendingId === item.id ? (
              <form
                noValidate
                aria-label={`Reenviar la invitación ${item.code}`}
                onSubmit={(event: FormEvent) => {
                  event.preventDefault();
                  props.onResendSubmit(item.id);
                }}
                className="grid gap-2"
              >
                <TextField id={`resend-email-${item.id}`} label="Escribe otra vez el correo" hint="No lo guardamos, por eso hay que escribirlo de nuevo para reenviar." name="email" type="email" autoComplete="off" value={resendValue} onChange={(_name, next) => props.onResendChange(next)} errors={{}} />
                <div className="flex flex-wrap gap-3">
                  <Button type="submit" disabled={busyId === item.id}>
                    Reenviar enlace
                  </Button>
                  <Button type="button" variant="secondary" onClick={props.onResendCancel}>
                    Cancelar
                  </Button>
                </div>
              </form>
            ) : (
              <div className="flex flex-wrap gap-3">
                {item.status === 'EXPIRED' ? null : (
                  <Button type="button" variant="secondary" disabled={busyId === item.id} onClick={() => props.onResendStart(item.id)}>
                    Reenviar
                  </Button>
                )}
                <Button type="button" variant="secondary" disabled={busyId === item.id} onClick={() => props.onRevokeStart(item.id)}>
                  Revocar
                </Button>
              </div>
            )}
            {message !== null && message.id === item.id ? <StatusBubble variant={message.variant}>{message.text}</StatusBubble> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

const failureText = (cause: unknown): string => (cause instanceof EmailInvitationApiError ? emailInvitationProblemMessage(cause.code) : emailInvitationProblemMessage(''));

/** Contenedor con estado; `api` inyectable en pruebas (referencia estable, lección PR #101). */
export function EmailInvitationsSection({ api: apiProp }: { readonly api?: EmailInvitationsApi } = {}): JSX.Element {
  const api = useMemo(() => apiProp ?? createEmailInvitationsApi(), [apiProp]);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<readonly EmailInvitationRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resendValue, setResendValue] = useState('');
  const [message, setMessage] = useState<PendingInvitationsViewProps['message']>(null);

  const reload = useCallback(async (): Promise<void> => {
    try {
      setItems(await api.list());
    } catch {
      setItems([]); // sin lista no se muestra nada; el formulario sigue disponible
    }
  }, [api]);
  useEffect(() => {
    void reload();
  }, [reload]);

  const onSubmit = (): void => {
    setNotice(null);
    if (!isInvitableEmail(email)) {
      setError(INVITE_FORMAT_MESSAGE);
      document.getElementById('invite-email')?.focus();
      return;
    }
    setError(undefined);
    setBusy(true);
    api
      .send(email.trim())
      .then(async () => {
        setEmail('');
        setNotice(INVITE_NEUTRAL_MESSAGE); // siempre el mismo texto, exista o no la cuenta
        await reload();
      })
      .catch((cause: unknown) => setError(failureText(cause)))
      .finally(() => setBusy(false));
  };
  const onResendSubmit = (id: string): void => {
    if (!isInvitableEmail(resendValue)) {
      setMessage({ id, variant: 'error', text: INVITE_FORMAT_MESSAGE });
      return;
    }
    setBusyId(id);
    api
      .resend(id, resendValue.trim())
      .then(async () => {
        setResendingId(null);
        setResendValue('');
        setMessage({ id, variant: 'success', text: INVITE_RESENT_MESSAGE });
        await reload();
      })
      .catch((cause: unknown) => setMessage({ id, variant: 'error', text: failureText(cause) }))
      .finally(() => setBusyId(null));
  };
  const onRevokeConfirm = (id: string): void => {
    setBusyId(id);
    api
      .revoke(id)
      .then(async () => {
        setConfirmingId(null);
        setMessage(null);
        await reload();
      })
      .catch((cause: unknown) => setMessage({ id, variant: 'error', text: failureText(cause) }))
      .finally(() => setBusyId(null));
  };
  return (
    <>
      <InviteByEmailView value={email} busy={busy} error={error} notice={notice} onChange={(next) => { setEmail(next); setError(undefined); }} onSubmit={onSubmit} />
      <PendingInvitationsView
        items={items}
        busyId={busyId}
        confirmingId={confirmingId}
        resendingId={resendingId}
        resendValue={resendValue}
        message={message}
        onResendStart={(id) => { setResendingId(id); setConfirmingId(null); setResendValue(''); setMessage(null); }}
        onResendChange={setResendValue}
        onResendSubmit={onResendSubmit}
        onResendCancel={() => { setResendingId(null); setMessage(null); }}
        onRevokeStart={(id) => { setConfirmingId(id); setResendingId(null); setMessage(null); }}
        onRevokeConfirm={onRevokeConfirm}
        onRevokeCancel={() => setConfirmingId(null)}
      />
    </>
  );
}
