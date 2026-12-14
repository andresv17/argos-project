/**
 * «Mi cuenta» (Seguridad): crear la contrasena local de una cuenta solo-Google y desvincular Google (Feature 024, Bloque D, T3977, GH #180; prototipo aprobado por Neo `claude/prototipos-024-bloque-d/index.html`,
 * puntos 1 a 7; `account-credentials` 0.1.1 y `error-catalog` 0.2.2 APPROVED).
 * - Crear contrasena en DOS pasos: (1) reautenticacion reciente con Google (`POST /account/password/create/reauth`; la SPA navega a Google y vuelve a Seguridad con `?reauth=password`), (2) elegir la contrasena. Sin boton de ojo: la contrasena nunca se muestra.
 * - Desvincular Google: boton con `aria-disabled` y la razon visible (`aria-describedby`) cuando falta contrasena o correo local verificado (se puede enfocar y leer; al activarlo muestra el texto del 409 sin llamar a la red).
 * - Alerta «Falta confirmar tu correo local» con «Reenviar enlace» (flujo de 023, `account-email-verification`).
 * - El aviso GOOGLE_UNLINKED / PASSWORD_CREATED lo envia el servidor (best-effort, post-commit, solo a correos locales; sin reintento: DECISION-NEO-2026-12-14-D); la interfaz solo informa que se envio un aviso de seguridad.
 * Presentacion pura (vistas exportadas, render estatico en las pruebas) + un contenedor con el estado. Sin temporizadores ni almacenamiento (INV-AUTH2-002).
 *
 * @implements REQ-CRD24-002, REQ-CRD24-003, INV-024-005, EDGE-024-008, EDGE-024-030, EDGE-024-031, NFR-024-A11Y
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createAccountApi } from '../api.ts';
import { CREDENTIAL_MESSAGES, createAccountCredentialsApi, credentialsFeedback, type CredentialsFeedback } from '../account-credentials-api.ts';
import { passwordStrength, PASSWORD_RULE_LABEL, type PasswordRuleId } from '../password-strength.ts';
import { readSelfEmails, requestOwnEmailVerification } from '../self-emails.ts';
import { useSession } from '../session.tsx';
import { cooldownNotice, VERIFICATION_FAILED_MESSAGE, VERIFICATION_SENT_MESSAGE } from './AccountEmailVerification.tsx';
import { Button, PasswordField } from './Field.tsx';
import { GLASS_CARD } from './PortalHero.tsx';
import { StatusBubble } from './StatusBubble.tsx';

const CARD = `${GLASS_CARD} grid gap-4 rounded-panel p-card shadow-sm sm:p-10`;
const H2 = 'font-display text-2xl tracking-tight text-midnight';
const H3 = 'text-lg font-semibold text-midnight';
const FOCUS_H = 'focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2';

/** Textos de la interfaz (copy aprobado en el prototipo; los de error salen del catalogo 024). */
export const COPY = {
  createTitle: 'Contraseña',
  createStep1Title: 'Crear contraseña',
  createStep1Lead: 'Para tu seguridad, primero confirma que eres tú con Google.',
  rulesLabel: 'Requisitos de la contraseña',
  newPasswordHint: '10 a 128 caracteres, con una mayúscula, un número y un símbolo.',
  newPasswordError: 'Usa entre 10 y 128 caracteres, con una mayúscula, un número y un símbolo.',
  confirmError: 'Las contraseñas no coinciden.',
  createdTitle: 'Contraseña creada',
  createdBody: 'Ya puedes entrar con tu contraseña. Cerramos tus otras sesiones por seguridad; esta sigue abierta. Te enviamos un aviso de seguridad a tu correo.',
  unlinkedTitle: 'Google desvinculado',
  unlinkedBody: 'Ya no entras con Google. Desde ahora entras con tu usuario y contraseña. Te enviamos un aviso a tu correo local por si no fuiste tú.',
  noPasswordWhy: 'Primero crea una contraseña: sin ella te quedarías sin forma de entrar.',
  noLocalEmailWhy: CREDENTIAL_MESSAGES['ERR-CRD24-NO-LOCAL-EMAIL'],
  localPendingTitle: 'Falta confirmar tu correo local',
  securityNote: 'Cuando creas una contraseña o desvinculas Google, enviamos un aviso de seguridad a tu correo.',
} as const;

export type CredentialsMode = 'rest' | 'create1' | 'create2' | 'unlink';
export interface CredentialsNotice {
  readonly title: string;
  readonly body: string;
}

const RULE_IDS: readonly PasswordRuleId[] = ['length', 'upper', 'digit', 'symbol'];

/** Lista de requisitos de la contrasena: texto + marca (no solo color). */
export function PasswordRules({ password }: { readonly password: string }): JSX.Element {
  const met = passwordStrength(password).met;
  return (
    <ul aria-label={COPY.rulesLabel} className="grid gap-1 text-sm">
      {RULE_IDS.map((id) => (
        <li key={id} data-rule={id} data-met={met[id]} className={met[id] ? 'text-primary' : 'text-text-muted'}>
          <span aria-hidden="true">{met[id] ? '✓ ' : '○ '}</span>
          {PASSWORD_RULE_LABEL[id]}: {met[id] ? 'cumple' : 'pendiente'}
        </li>
      ))}
    </ul>
  );
}

function Stepper({ step }: { readonly step: 1 | 2 }): JSX.Element {
  const labels = ['Confirmar con Google', 'Elegir contraseña'] as const;
  return (
    <ol aria-label="Pasos" className="flex flex-wrap gap-2 text-sm">
      {labels.map((label, index) => (
        <li key={label} {...(index + 1 === step ? { 'aria-current': 'step' as const } : {})} className={`rounded-full border px-3 py-1 ${index + 1 === step ? 'border-primary font-semibold text-primary' : 'border-border-strong text-text-muted'}`}>
          Paso {index + 1}: {label}
        </li>
      ))}
    </ol>
  );
}

function Badge({ ok, children }: { readonly ok: boolean; readonly children: string }): JSX.Element {
  return (
    <span className={`inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-sm font-semibold ${ok ? 'bg-pastel-mint text-primary' : 'bg-slate-200 text-slate-800'}`}>
      <span aria-hidden="true">{ok ? '✓' : '○'}</span>
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Crear contrasena */

export interface CreatePasswordViewProps {
  readonly mode: CredentialsMode;
  readonly googleAddress: string | null;
  /** Paso 1. */
  readonly reauthBusy: boolean;
  readonly reauthMessage: string | null;
  /** Paso 2. */
  readonly values: { readonly newPassword: string; readonly confirm: string };
  readonly errors: { readonly newPassword?: string; readonly confirm?: string };
  readonly message: string | null;
  readonly busy: boolean;
  readonly onStart: () => void;
  readonly onReauth: () => void;
  readonly onChange: (name: 'newPassword' | 'confirm', value: string) => void;
  readonly onSubmit: (event: FormEvent) => void;
  readonly onCancel: () => void;
}

/** Tarjeta «Contraseña» de una cuenta sin contrasena local: reposo, paso 1 y paso 2. */
export function CreatePasswordView(p: CreatePasswordViewProps): JSX.Element {
  const { mode } = p;
  const fieldErrors = [p.errors.newPassword === undefined ? null : { id: 'create-password-newPassword', text: `Nueva contraseña: ${p.errors.newPassword}` }, p.errors.confirm === undefined ? null : { id: 'create-password-confirm', text: `Repite la contraseña: ${p.errors.confirm}` }].filter((x): x is { id: string; text: string } => x !== null);
  if (mode === 'rest') {
    return (
      <section aria-labelledby="create-password-title" data-create-password className={CARD}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="create-password-title" className={H2}>
            {COPY.createTitle}
          </h2>
          <Badge ok={false}>Sin crear</Badge>
        </div>
        <p className="max-w-prose text-sm">Crea una contraseña para entrar también sin Google. Antes te pediremos confirmar con Google.</p>
        <div>
          <Button id="create-password-start" onClick={p.onStart}>
            Crear contraseña
          </Button>
        </div>
      </section>
    );
  }
  if (mode === 'create1') {
    return (
      <section aria-labelledby="create-password-title" aria-busy={p.reauthBusy} data-create-password className={CARD}>
        <h2 id="create-password-title" tabIndex={-1} className={`${H2} ${FOCUS_H}`}>
          {COPY.createStep1Title}
        </h2>
        <p className="max-w-prose text-sm">{COPY.createStep1Lead}</p>
        <Stepper step={1} />
        <StatusBubble variant="error">{p.reauthMessage ?? undefined}</StatusBubble>
        <p className="max-w-prose text-sm">
          Te llevaremos a Google para confirmar la cuenta{p.googleAddress === null ? '' : ` ${p.googleAddress}`}. No compartimos tu contraseña con Google ni al revés.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button id="create-password-reauth" onClick={p.onReauth} disabled={p.reauthBusy}>
            {p.reauthBusy ? 'Abriendo Google…' : 'Confirmar con Google'}
          </Button>
          <Button variant="secondary" onClick={p.onCancel} disabled={p.reauthBusy}>
            Cancelar
          </Button>
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="create-password-title" aria-busy={p.busy} data-create-password className={CARD}>
      <h2 id="create-password-title" tabIndex={-1} className={`${H2} ${FOCUS_H}`}>
        {COPY.createStep1Title}
      </h2>
      <Stepper step={2} />
      {fieldErrors.length === 0 ? null : (
        <div id="create-password-summary" role="alert" tabIndex={-1} className={`grid gap-1 rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900 ${FOCUS_H}`}>
          <p className="font-semibold">Revisa {fieldErrors.length === 1 ? '1 campo' : `${fieldErrors.length} campos`} antes de continuar</p>
          <ul className="list-disc pl-5">
            {fieldErrors.map((e) => (
              <li key={e.id}>
                <a href={`#${e.id}`} className="underline">
                  {e.text}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {p.message === null ? null : (
        <div id="create-password-message" role="alert" tabIndex={-1} className={`rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900 ${FOCUS_H}`}>
          {p.message}
        </div>
      )}
      <form noValidate aria-label="Crear contraseña" onSubmit={p.onSubmit} className="grid gap-3">
        <PasswordField id="create-password-newPassword" label="Nueva contraseña" name="newPassword" autoComplete="new-password" required revealable={false} disabled={p.busy} hint={COPY.newPasswordHint} value={p.values.newPassword} onChange={(_name, value) => p.onChange('newPassword', value)} errors={p.errors.newPassword === undefined ? {} : { newPassword: p.errors.newPassword }} />
        <PasswordRules password={p.values.newPassword} />
        <PasswordField id="create-password-confirm" label="Repite la contraseña" name="confirm" autoComplete="new-password" required revealable={false} disabled={p.busy} value={p.values.confirm} onChange={(_name, value) => p.onChange('confirm', value)} errors={p.errors.confirm === undefined ? {} : { confirm: p.errors.confirm }} />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={p.busy}>
            {p.busy ? 'Guardando…' : 'Crear contraseña'}
          </Button>
          <Button variant="secondary" onClick={p.onCancel} disabled={p.busy}>
            Cancelar
          </Button>
        </div>
      </form>
    </section>
  );
}

/** El 409 «ya tiene contrasena» (otra pestana): no se cambia nada. */
export function PasswordAlreadySetView({ onBack }: { readonly onBack: () => void }): JSX.Element {
  return (
    <section aria-labelledby="create-password-title" data-create-password className={CARD}>
      <h2 id="create-password-title" tabIndex={-1} className={`${H2} ${FOCUS_H}`}>
        Crear contraseña
      </h2>
      <div id="create-password-message" role="alert" tabIndex={-1} className={`grid gap-1 rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900 ${FOCUS_H}`}>
        <p className="font-semibold">Tu cuenta ya tiene contraseña</p>
        <p>La creaste en otra pestaña o dispositivo. No cambiamos nada. Si no la recuerdas, usa «Olvidé mi contraseña».</p>
      </div>
      <div>
        <Button onClick={onBack}>Volver a Mi cuenta</Button>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Google (estado, desvincular) */

export interface GoogleAccessViewProps {
  readonly mode: CredentialsMode;
  readonly hasPassword: boolean;
  readonly googleAddress: string | null;
  readonly local: { readonly address: string; readonly verified: boolean } | null;
  /** Texto del 409 mostrado al activar el boton deshabilitado (sin llamar a la red). */
  readonly blockedMessage: string | null;
  readonly resend: { readonly busy: boolean; readonly notice: { readonly variant: 'success' | 'error'; readonly text: string } | null };
  readonly password: string;
  readonly passwordError: string | null;
  readonly message: string | null;
  readonly busy: boolean;
  readonly onUnlinkStart: () => void;
  readonly onResend: () => void;
  readonly onPasswordChange: (value: string) => void;
  readonly onSubmit: (event: FormEvent) => void;
  readonly onCancel: () => void;
}

/** Por que «Desvincular Google» no esta disponible (`null` = disponible): INV-024-005 y D24-13. */
export function unlinkBlockReason(hasPassword: boolean, local: { readonly verified: boolean } | null): string | null {
  if (!hasPassword) return COPY.noPasswordWhy;
  if (local === null || !local.verified) return COPY.noLocalEmailWhy;
  return null;
}

/** Tarjeta «Google vinculado» (conserva el titulo y `data-google-link` de T1122) con la accion de desvincular. */
export function GoogleAccessView(p: GoogleAccessViewProps): JSX.Element {
  const why = unlinkBlockReason(p.hasPassword, p.local);
  if (p.mode === 'unlink') {
    return (
      <section aria-labelledby="google-linked-title" aria-busy={p.busy} data-google-link className={CARD}>
        <h2 id="google-linked-title" tabIndex={-1} className={`${H2} ${FOCUS_H}`}>
          Desvincular Google
        </h2>
        <p className="max-w-prose text-sm">Dejarás de entrar con{p.googleAddress === null ? ' Google' : ` ${p.googleAddress}`}.</p>
        <div className="grid gap-1 rounded-2xl border-2 border-blue-700 bg-blue-50 p-4 text-sm text-[#1E3A5F]">
          <p className="font-semibold">Qué pasa al desvincular</p>
          <ul className="list-disc pl-5">
            <li>Entras solo con tu usuario y contraseña.</li>
            <li>Te enviamos un aviso a {p.local === null ? 'tu correo local' : p.local.address}.</li>
            <li>Si tu correo principal era el de Google, vuelve a ser tu correo local.</li>
          </ul>
        </div>
        {p.message === null ? null : (
          <div id="unlink-google-message" role="alert" tabIndex={-1} className={`rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900 ${FOCUS_H}`}>
            {p.message}
          </div>
        )}
        <form noValidate aria-label="Desvincular Google" onSubmit={p.onSubmit} className="grid gap-3">
          <PasswordField id="unlink-google-currentPassword" label="Contraseña actual" name="currentPassword" autoComplete="current-password" required revealable={false} disabled={p.busy} hint="La pedimos para confirmar que eres tú." value={p.password} onChange={(_name, value) => p.onPasswordChange(value)} errors={p.passwordError === null ? {} : { currentPassword: p.passwordError }} />
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="danger" disabled={p.busy}>
              {p.busy ? 'Desvinculando…' : 'Desvincular Google'}
            </Button>
            <Button variant="secondary" onClick={p.onCancel} disabled={p.busy}>
              Cancelar
            </Button>
          </div>
        </form>
      </section>
    );
  }
  const pending = p.local !== null && !p.local.verified;
  return (
    <section aria-labelledby="google-linked-title" data-google-link className={CARD}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="google-linked-title" tabIndex={-1} className={`${H2} ${FOCUS_H}`}>
          Google vinculado
        </h2>
        <Badge ok>Vinculado</Badge>
      </div>
      <p className="max-w-prose text-sm">Tu cuenta está vinculada con Google{p.googleAddress === null ? '' : ` (${p.googleAddress})`}: puedes entrar con ella desde la pantalla de acceso.</p>
      {pending && p.local !== null ? (
        <div data-local-email-pending className="grid gap-2 rounded-2xl border-2 border-blue-700 bg-blue-50 p-4 text-sm text-[#1E3A5F]">
          <p className="font-semibold">{COPY.localPendingTitle}</p>
          <p>Te enviamos un enlace a {p.local.address}. Mientras no lo confirmes, no podrás desvincular Google.</p>
          <div>
            <Button variant="secondary" onClick={p.onResend} disabled={p.resend.busy}>
              Reenviar enlace
            </Button>
          </div>
          <StatusBubble variant={p.resend.notice?.variant ?? 'success'}>{p.resend.notice?.text}</StatusBubble>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        {why === null ? (
          <Button id="unlink-google-start" variant="danger" onClick={p.onUnlinkStart}>
            Desvincular Google
          </Button>
        ) : (
          <button
            type="button"
            id="unlink-google-start"
            aria-disabled="true"
            aria-describedby="unlink-google-why"
            onClick={p.onUnlinkStart}
            className="min-h-12 rounded-full border border-slate-400 bg-slate-100 px-5 text-sm font-semibold text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-terracota focus-visible:ring-offset-2"
          >
            Desvincular Google
          </button>
        )}
      </div>
      {why === null ? null : (
        <p id="unlink-google-why" className="max-w-prose text-sm text-text-muted">
          {why}
        </p>
      )}
      {p.blockedMessage === null ? null : (
        <div id="unlink-google-blocked" role="alert" tabIndex={-1} className={`rounded-2xl border-2 border-red-700 bg-red-50 p-4 text-sm text-red-900 ${FOCUS_H}`}>
          {p.blockedMessage}
        </div>
      )}
      <p className="max-w-prose text-sm text-text-muted">{COPY.securityNote}</p>
    </section>
  );
}

export function CredentialsNoticeView({ notice }: { readonly notice: CredentialsNotice }): JSX.Element {
  return (
    <section aria-labelledby="credentials-notice-title" className={CARD}>
      <h2 id="credentials-notice-title" tabIndex={-1} className={`${H3} ${FOCUS_H}`}>
        {notice.title}
      </h2>
      <StatusBubble variant="success">{notice.body}</StatusBubble>
    </section>
  );
}

/* ------------------------------------------------------------------ Contenedor */

const googleReturn = (search: string): boolean => new URLSearchParams(search).get('reauth') === 'password';

/** Contenedor de Seguridad: estado de los dos flujos. Siempre montado (el aviso de exito sobrevive al cambio de `authMethods`). */
export function AccountCredentialsSection({ hasPassword, hasGoogle }: { readonly hasPassword: boolean; readonly hasGoogle: boolean }): JSX.Element | null {
  const { user, refresh } = useSession();
  const credentials = useMemo(() => createAccountCredentialsApi(), []);
  const accountApi = useMemo(() => createAccountApi(), []);
  const emails = readSelfEmails(user);
  const local = emails?.local ?? null;
  const googleAddress = emails?.google?.address ?? null;
  const returnedFromGoogle = typeof window !== 'undefined' && googleReturn(window.location.search);
  const [mode, setMode] = useState<CredentialsMode>(() => (returnedFromGoogle && !hasPassword && hasGoogle ? 'create2' : 'rest'));
  const [notice, setNotice] = useState<CredentialsNotice | null>(null);
  const [already, setAlready] = useState(false);
  const [reauthBusy, setReauthBusy] = useState(false);
  const [reauthMessage, setReauthMessage] = useState<string | null>(null);
  const [values, setValues] = useState({ newPassword: '', confirm: '' });
  const [errors, setErrors] = useState<{ newPassword?: string; confirm?: string }>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [unlinkPassword, setUnlinkPassword] = useState('');
  const [unlinkError, setUnlinkError] = useState<string | null>(null);
  const [blockedMessage, setBlockedMessage] = useState<string | null>(null);
  const [resend, setResend] = useState<GoogleAccessViewProps['resend']>({ busy: false, notice: null });
  /** Peticiones de foco (WCAG 2.4.3, 3.3.1): el efecto actua tras el render. Sin temporizadores (REQ-UI-002). */
  const [focusTarget, setFocusTarget] = useState<{ readonly id: string; readonly n: number } | null>(null);
  useEffect(() => {
    if (focusTarget !== null) document.getElementById(focusTarget.id)?.focus();
  }, [focusTarget]);
  const focus = (id: string): void => setFocusTarget((t) => ({ id, n: (t?.n ?? 0) + 1 }));
  // La marca `reauth=password` solo abre el paso 2 una vez: se quita de la URL para que recargar no la repita.
  useEffect(() => {
    if (returnedFromGoogle) {
      const url = new URL(window.location.href);
      url.searchParams.delete('reauth');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
    // Solo al montar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (mode === 'create2' && returnedFromGoogle) focus('create-password-title');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetCreate = (): void => {
    setValues({ newPassword: '', confirm: '' });
    setErrors({});
    setMessage(null);
    setReauthMessage(null);
  };
  const toRest = (id: string): void => {
    setMode('rest');
    setAlready(false);
    setUnlinkPassword('');
    setUnlinkError(null);
    setMessage(null);
    setBlockedMessage(null);
    resetCreate();
    focus(id);
  };

  const startReauth = (): void => {
    setReauthBusy(true);
    setReauthMessage(null);
    credentials
      .startCreatePasswordReauth()
      .then((url) => window.location.assign(url))
      .catch((error: unknown) => {
        setReauthMessage(credentialsFeedback(error, 'reauth').message);
        setReauthBusy(false);
        focus('create-password-title');
      });
  };
  const onCreateSubmit = (event: FormEvent): void => {
    event.preventDefault();
    const next: { newPassword?: string; confirm?: string } = {};
    if (passwordStrength(values.newPassword).level !== 'STRONG') next.newPassword = COPY.newPasswordError;
    if (values.confirm !== values.newPassword) next.confirm = COPY.confirmError;
    setErrors(next);
    setMessage(null);
    if (next.newPassword !== undefined || next.confirm !== undefined) {
      focus('create-password-summary');
      return;
    }
    setBusy(true);
    credentials
      .createPassword(values.newPassword)
      .then(async () => {
        // La contrasena ya cumplio su funcion: no se conserva en el estado.
        resetCreate();
        setMode('rest');
        setNotice({ title: COPY.createdTitle, body: COPY.createdBody });
        await refresh?.();
        focus('credentials-notice-title');
      })
      .catch((error: unknown) => {
        const feedback: CredentialsFeedback = credentialsFeedback(error, 'create');
        if (feedback.kind === 'already') {
          setAlready(true);
          focus('create-password-title');
        } else if (feedback.kind === 'reauth') {
          setReauthMessage('La confirmación con Google venció. Vuelve a confirmar para continuar.');
          setMode('create1');
          focus('create-password-title');
        } else if (feedback.kind === 'field') {
          setErrors({ newPassword: feedback.message });
          focus('create-password-summary');
        } else {
          setMessage(feedback.message);
          focus('create-password-message');
        }
      })
      .finally(() => setBusy(false));
  };

  const onUnlinkStart = (): void => {
    const why = unlinkBlockReason(hasPassword, local);
    if (why !== null) {
      // El boton esta `aria-disabled`: se muestra el texto del 409 y no se llama a la red.
      setBlockedMessage(why);
      focus('unlink-google-blocked');
      return;
    }
    setBlockedMessage(null);
    setMode('unlink');
    focus('google-linked-title');
  };
  const onUnlinkSubmit = (event: FormEvent): void => {
    event.preventDefault();
    setMessage(null);
    setUnlinkError(null);
    if (unlinkPassword === '') {
      setUnlinkError('Escribe tu contraseña actual para continuar.');
      focus('unlink-google-currentPassword');
      return;
    }
    setBusy(true);
    credentials
      .unlinkGoogle(unlinkPassword)
      .then(async () => {
        setUnlinkPassword('');
        setMode('rest');
        setNotice({ title: COPY.unlinkedTitle, body: COPY.unlinkedBody });
        await refresh?.();
        focus('credentials-notice-title');
      })
      .catch((error: unknown) => {
        const feedback = credentialsFeedback(error, 'unlink');
        if (feedback.kind === 'field') {
          setUnlinkError(feedback.message);
          focus('unlink-google-currentPassword');
        } else if (feedback.kind === 'notLinked') {
          setUnlinkPassword('');
          setMode('rest');
          setNotice({ title: COPY.unlinkedTitle, body: feedback.message });
          void refresh?.();
          focus('credentials-notice-title');
        } else {
          setMessage(feedback.message);
          focus('unlink-google-message');
        }
      })
      .finally(() => setBusy(false));
  };
  const onResend = (): void => {
    setResend({ busy: true, notice: null });
    void requestOwnEmailVerification(accountApi).then((outcome) => {
      if (outcome.kind === 'REQUESTED') setResend({ busy: false, notice: { variant: 'success', text: VERIFICATION_SENT_MESSAGE } });
      else if (outcome.kind === 'COOLDOWN') setResend({ busy: false, notice: cooldownNotice(outcome.retryAfterSeconds) });
      else setResend({ busy: false, notice: { variant: 'error', text: VERIFICATION_FAILED_MESSAGE } });
    });
  };

  const showCreate = !hasPassword && hasGoogle;
  if (!showCreate && !hasGoogle && notice === null) return null;
  return (
    <>
      {notice === null ? null : <CredentialsNoticeView notice={notice} />}
      {showCreate && already ? <PasswordAlreadySetView onBack={() => toRest('create-password-start')} /> : null}
      {showCreate && !already ? (
        <CreatePasswordView
          mode={mode === 'unlink' ? 'rest' : mode}
          googleAddress={googleAddress}
          reauthBusy={reauthBusy}
          reauthMessage={reauthMessage}
          values={values}
          errors={errors}
          message={message}
          busy={busy}
          onStart={() => {
            setNotice(null);
            setMode('create1');
            focus('create-password-title');
          }}
          onReauth={startReauth}
          onChange={(name, value) => setValues((v) => ({ ...v, [name]: value }))}
          onSubmit={onCreateSubmit}
          onCancel={() => toRest('create-password-start')}
        />
      ) : null}
      {hasGoogle ? (
        <GoogleAccessView
          mode={mode === 'unlink' ? 'unlink' : 'rest'}
          hasPassword={hasPassword}
          googleAddress={googleAddress}
          local={local}
          blockedMessage={blockedMessage}
          resend={resend}
          password={unlinkPassword}
          passwordError={unlinkError}
          message={message}
          busy={busy}
          onUnlinkStart={() => {
            setNotice(null);
            onUnlinkStart();
          }}
          onResend={onResend}
          onPasswordChange={setUnlinkPassword}
          onSubmit={onUnlinkSubmit}
          onCancel={() => toRest('unlink-google-start')}
        />
      ) : null}
    </>
  );
}
